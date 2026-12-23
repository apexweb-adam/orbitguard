import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { check, explain, record, type Policy, type Reason, type Usage } from "../../policy/src/policy.ts";
import { formatXlm, type X402Challenge } from "./x402-server.ts";

const execFileAsync = promisify(execFile);

export interface PayRequest {
  contractId: string;
  agent: string;
  payee: string;
  amountStroops: bigint;
  resource: string;
}

export interface PayExecutor {
  pay(req: PayRequest): Promise<{ txHash: string }>;
}

export class SimulatedPayExecutor implements PayExecutor {
  async pay(req: PayRequest): Promise<{ txHash: string }> {
    const hash = crypto
      .createHash("sha256")
      .update(`${req.contractId}:${req.agent}:${req.payee}:${req.amountStroops}:${req.resource}:${Date.now()}`)
      .digest("hex");
    return { txHash: `sim_${hash.slice(0, 24)}` };
  }
}

export class SorobanCliPayExecutor implements PayExecutor {
  private readonly sourceAccount: string;
  private readonly network: string;

  constructor(opts: { sourceAccount: string; network?: string }) {
    if ((opts.network ?? "testnet") !== "testnet") {
      throw new Error("OrbitGuard demo refuses to run on non-testnet networks");
    }
    this.sourceAccount = opts.sourceAccount;
    this.network = "testnet";
  }

  async pay(req: PayRequest): Promise<{ txHash: string }> {
    const args = [
      "contract",
      "invoke",
      "--id",
      req.contractId,
      "--source-account",
      this.sourceAccount,
      "--network",
      this.network,
      "--",
      "pay",
      "--agent",
      req.agent,
      "--merchant",
      req.payee,
      "--amount",
      req.amountStroops.toString(),
    ];
    const { stdout, stderr } = await execFileAsync("stellar", args, { timeout: 45_000 });
    const combined = `${stdout}\n${stderr}`;
    const match = combined.match(/\b([0-9a-f]{64})\b/i);
    return { txHash: match?.[1] ?? `testnet_${crypto.randomBytes(8).toString("hex")}` };
  }
}

export interface AgentCallEvent {
  atUtc: string;
  resource: string;
  label: string;
  payee: string;
  amountXlm: string;
  amountStroops: string;
  status: "paid" | "refused";
  reason: Reason;
  explanation: string;
  remainingTodayXlm: string;
  txHash?: string;
  httpStatus: number;
  responsePreview?: unknown;
}

export class OrbitGuardAgentClient {
  public policy: Policy;
  public usage: Usage;
  public readonly events: AgentCallEvent[] = [];
  private readonly executor: PayExecutor;
  private readonly nowFn: () => number;

  constructor(opts: { policy: Policy; usage: Usage; executor: PayExecutor; nowFn?: () => number }) {
    this.policy = opts.policy;
    this.usage = opts.usage;
    this.executor = opts.executor;
    this.nowFn = opts.nowFn ?? (() => Math.floor(Date.now() / 1000));
  }

  async fetchPaid(url: string): Promise<AgentCallEvent> {
    const initial = await fetch(url);
    const now = this.nowFn();
    const atUtc = new Date(now * 1000).toISOString();

    if (initial.status !== 402) {
      throw new Error(`Expected HTTP 402 from ${url}, got ${initial.status}`);
    }

    const body = (await initial.json()) as { challenge: X402Challenge };
    const ch = body.challenge;
    const amountStroops = BigInt(ch.amountStroops);

    const decision = check(this.policy, this.usage, {
      merchant: ch.payee,
      amount: amountStroops,
      at: now,
    });

    if (!decision.allowed) {
      const ev: AgentCallEvent = {
        atUtc,
        resource: ch.resource,
        label: ch.label,
        payee: ch.payee,
        amountXlm: ch.amountXlm,
        amountStroops: ch.amountStroops,
        status: "refused",
        reason: decision.reason,
        explanation: explain(decision),
        remainingTodayXlm: formatXlm(decision.remainingToday),
        httpStatus: 402,
      };
      this.events.push(ev);
      return ev;
    }

    const { txHash } = await this.executor.pay({
      contractId: ch.contractId,
      agent: this.policy.agent,
      payee: ch.payee,
      amountStroops,
      resource: ch.resource,
    });

    this.usage = record(this.policy, this.usage, {
      merchant: ch.payee,
      amount: amountStroops,
      at: now,
    });

    const paidResp = await fetch(url, {
      headers: { "x-payment-proof": `${txHash}:${ch.nonce}` },
    });
    const paidJson = (await paidResp.json()) as { data?: unknown };

    const ev: AgentCallEvent = {
      atUtc,
      resource: ch.resource,
      label: ch.label,
      payee: ch.payee,
      amountXlm: ch.amountXlm,
      amountStroops: ch.amountStroops,
      status: "paid",
      reason: "ok",
      explanation: "allowed by OrbitGuard policy & settled",
      remainingTodayXlm: formatXlm(decision.remainingToday),
      txHash,
      httpStatus: paidResp.status,
      responsePreview: paidJson.data,
    };
    this.events.push(ev);
    return ev;
  }
}
