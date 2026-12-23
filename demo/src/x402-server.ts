import http from "node:http";
import crypto from "node:crypto";

export interface X402EndpointSpec {
  path: string;
  label: string;
  payee: string;
  amountStroops: bigint;
  responseBody: Record<string, unknown>;
}

export interface X402Challenge {
  scheme: "stellar-soroban-orbitguard";
  network: "testnet";
  contractId: string;
  assetContract: string;
  payee: string;
  amountStroops: string;
  amountXlm: string;
  resource: string;
  label: string;
  nonce: string;
}

export interface X402ServerOptions {
  contractId: string;
  assetContract: string;
  endpoints: X402EndpointSpec[];
  verifyProof?: (proof: { txHash: string; nonce: string; challenge: X402Challenge }) => Promise<boolean> | boolean;
}

export interface StartedX402Server {
  url: string;
  port: number;
  close: () => Promise<void>;
}

export function formatXlm(stroops: bigint): string {
  const whole = stroops / 10_000_000n;
  const frac = (stroops % 10_000_000n).toString().padStart(7, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

export async function startX402Server(opts: X402ServerOptions, port = 0): Promise<StartedX402Server> {
  const byPath = new Map(opts.endpoints.map((e) => [e.path, e]));
  const pendingNonces = new Map<string, X402Challenge>();

  const server = http.createServer(async (req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0] ?? "/";
    const spec = byPath.get(urlPath);
    if (!spec) {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "not_found", path: urlPath }));
      return;
    }

    const proofHeader = req.headers["x-payment-proof"];
    if (typeof proofHeader === "string" && proofHeader.includes(":")) {
      const [txHash, nonce] = proofHeader.split(":", 2);
      const challenge = nonce ? pendingNonces.get(nonce) : undefined;
      if (txHash && nonce && challenge && challenge.resource === urlPath) {
        const ok = opts.verifyProof ? await opts.verifyProof({ txHash, nonce, challenge }) : txHash.length >= 8;
        if (ok) {
          pendingNonces.delete(nonce);
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              paid: true,
              txHash,
              resource: urlPath,
              amountXlm: challenge.amountXlm,
              data: spec.responseBody,
            }),
          );
          return;
        }
      }
      res.writeHead(402, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "invalid_or_reused_payment_proof" }));
      return;
    }

    const nonce = crypto.randomBytes(8).toString("hex");
    const challenge: X402Challenge = {
      scheme: "stellar-soroban-orbitguard",
      network: "testnet",
      contractId: opts.contractId,
      assetContract: opts.assetContract,
      payee: spec.payee,
      amountStroops: spec.amountStroops.toString(),
      amountXlm: formatXlm(spec.amountStroops),
      resource: urlPath,
      label: spec.label,
      nonce,
    };
    pendingNonces.set(nonce, challenge);

    res.writeHead(402, {
      "content-type": "application/json",
      "www-authenticate": `X402 scheme="stellar-soroban-orbitguard", network="testnet", contract="${opts.contractId}"`,
    });
    res.end(JSON.stringify({ error: "payment_required", challenge }));
  });

  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("unexpected server address");

  return {
    url: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}
