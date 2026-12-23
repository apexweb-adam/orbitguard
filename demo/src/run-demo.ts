import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emptyUsage, type Policy } from "../../policy/src/policy.ts";
import { startX402Server } from "./x402-server.ts";
import { OrbitGuardAgentClient, SimulatedPayExecutor, SorobanCliPayExecutor } from "./agent.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const testnetPath = path.join(repoRoot, "deployments/testnet.json");
const outPath = path.join(repoRoot, "deployments/x402-demo.json");

interface TestnetDeployment {
  network: string;
  contract_id: string;
  xlm_asset_contract: string;
  accounts: {
    owner: string;
    agent: string;
    merchant_allowed: string;
    merchant_unlisted: string;
  };
  policy: {
    daily_budget_xlm: number;
    per_payment_xlm: number;
    merchant_per_day_xlm: number;
    expires_in_days: number;
  };
}

const dep = JSON.parse(fs.readFileSync(testnetPath, "utf8")) as TestnetDeployment;
const liveTestnet = process.argv.includes("--live-testnet");
const XLM = 10_000_000n;
const nowSec = Math.floor(Date.now() / 1000);

const policy: Policy = {
  agent: dep.accounts.agent,
  dailyBudget: BigInt(dep.policy.daily_budget_xlm) * XLM,
  expiresAt: nowSec + dep.policy.expires_in_days * 86_400,
  merchants: [
    {
      merchant: dep.accounts.merchant_allowed,
      perPayment: BigInt(dep.policy.per_payment_xlm) * XLM,
      perDay: BigInt(dep.policy.merchant_per_day_xlm) * XLM,
    },
  ],
  revoked: false,
};

const server = await startX402Server({
  contractId: dep.contract_id,
  assetContract: dep.xlm_asset_contract,
  endpoints: [
    {
      path: "/api/quote",
      label: "Market Data Quote",
      payee: dep.accounts.merchant_allowed,
      amountStroops: 1n * XLM,
      responseBody: { pair: "XLM/USDC", mid: 0.412, source: "mock-x402" },
    },
    {
      path: "/api/deep-research",
      label: "Deep Research Brief",
      payee: dep.accounts.merchant_allowed,
      amountStroops: 2n * XLM,
      responseBody: { summary: "Soroban x402 agent spending guardrails verified.", confidence: 0.98 },
    },
    {
      path: "/api/bulk-export",
      label: "Bulk Export (3 XLM - over per-tx cap)",
      payee: dep.accounts.merchant_allowed,
      amountStroops: 3n * XLM,
      responseBody: { rows: 100000 },
    },
    {
      path: "/api/rogue-vendor",
      label: "Unlisted Vendor API",
      payee: dep.accounts.merchant_unlisted,
      amountStroops: 1n * XLM,
      responseBody: { note: "should never be paid" },
    },
  ],
});

const executor = liveTestnet
  ? new SorobanCliPayExecutor({ sourceAccount: process.env.ORBITGUARD_AGENT_ACCOUNT ?? "orbitguard-agent", network: "testnet" })
  : new SimulatedPayExecutor();

const agent = new OrbitGuardAgentClient({
  policy,
  usage: emptyUsage(nowSec),
  executor,
  nowFn: () => nowSec,
});

try {
  console.log(`OrbitGuard x402 Agent Demo (${liveTestnet ? "LIVE TESTNET" : "LOCAL SIMULATION"})`);
  console.log(`Contract: ${dep.contract_id}`);
  console.log(`Policy: ${dep.policy.per_payment_xlm} XLM/tx | ${dep.policy.merchant_per_day_xlm} XLM/payee/day | ${dep.policy.daily_budget_xlm} XLM/day`);
  console.log("------------------------------------------------------------------------");

  const sequence = [
    "/api/quote",
    "/api/deep-research",
    "/api/bulk-export",
    "/api/rogue-vendor",
    "/api/deep-research",
    "/api/quote",
  ];

  for (const endpoint of sequence) {
    const ev = await agent.fetchPaid(`${server.url}${endpoint}`);
    const tag = ev.status === "paid" ? "PAID   " : "REFUSED";
    const info = ev.status === "paid" ? `tx=${ev.txHash}` : `reason=${ev.reason} (${ev.explanation})`;
    console.log(`[${tag}] ${ev.resource.padEnd(18)} ${(ev.amountXlm + " XLM").padEnd(6)} | rem=${ev.remainingTodayXlm} XLM | ${info}`);
  }

  agent.policy = { ...agent.policy, revoked: true };
  console.log("[OWNER  ] Revoked agent grant.");
  const afterRevoke = await agent.fetchPaid(`${server.url}/api/quote`);
  console.log(
    `[REFUSED] ${afterRevoke.resource.padEnd(18)} ${(afterRevoke.amountXlm + " XLM").padEnd(6)} | rem=${afterRevoke.remainingTodayXlm} XLM | reason=${afterRevoke.reason} (${afterRevoke.explanation})`,
  );

  const report = {
    mode: liveTestnet ? "testnet" : "simulation",
    run_utc: new Date().toISOString(),
    contract_id: dep.contract_id,
    spent_today_xlm: Number(agent.usage.spentToday) / 1e7,
    daily_budget_xlm: dep.policy.daily_budget_xlm,
    events: agent.events,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
  console.log("------------------------------------------------------------------------");
  console.log(`Saved x402 demo trace -> ${path.relative(repoRoot, outPath)}`);
} finally {
  await server.close();
}
