import { describe, it, expect } from "vitest";
import { emptyUsage, type Policy } from "../../policy/src/policy.ts";
import { startX402Server } from "../src/x402-server.ts";
import { OrbitGuardAgentClient, SimulatedPayExecutor } from "../src/agent.ts";
import { startDashboardServer } from "../src/dashboard.ts";

const XLM = 10_000_000n;
const ALLOWED = "GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ";
const UNLISTED = "GAXSYDVVHEIPQDYLUJEF3MWF5ZCD6Z7JSK4RMDQWJDDHQXEF3B5BFLFG";
const AGENT = "GASM6RAOAQLIE437KCQ5ENDCBO4LXKWH5CIFJ5PK4LLNHK3APYQ3IBBN";

describe("OrbitGuard x402 Agent & Dashboard", () => {
  it("enforces caps, allowlist, daily limit, and revocation over real HTTP 402", async () => {
    const now = 1_765_900_000;
    const server = await startX402Server({
      contractId: "CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4",
      assetContract: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      endpoints: [
        { path: "/q", label: "Quote", payee: ALLOWED, amountStroops: 1n * XLM, responseBody: { ok: 1 } },
        { path: "/r", label: "Research", payee: ALLOWED, amountStroops: 2n * XLM, responseBody: { ok: 2 } },
        { path: "/big", label: "Bulk", payee: ALLOWED, amountStroops: 3n * XLM, responseBody: { ok: 3 } },
        { path: "/bad", label: "Rogue", payee: UNLISTED, amountStroops: 1n * XLM, responseBody: { ok: 4 } },
      ],
    });

    const policy: Policy = {
      agent: AGENT,
      dailyBudget: 6n * XLM,
      expiresAt: now + 86_400,
      merchants: [{ merchant: ALLOWED, perPayment: 2n * XLM, perDay: 5n * XLM }],
      revoked: false,
    };

    const agent = new OrbitGuardAgentClient({
      policy,
      usage: emptyUsage(now),
      executor: new SimulatedPayExecutor(),
      nowFn: () => now,
    });

    try {
      const e1 = await agent.fetchPaid(`${server.url}/q`);
      expect(e1.status).toBe("paid");
      expect(e1.httpStatus).toBe(200);
      expect(e1.remainingTodayXlm).toBe("5");

      const e2 = await agent.fetchPaid(`${server.url}/r`);
      expect(e2.status).toBe("paid");
      expect(e2.remainingTodayXlm).toBe("3");

      const e3 = await agent.fetchPaid(`${server.url}/big`);
      expect(e3.status).toBe("refused");
      expect(e3.reason).toBe("over_per_payment_cap");

      const e4 = await agent.fetchPaid(`${server.url}/bad`);
      expect(e4.status).toBe("refused");
      expect(e4.reason).toBe("merchant_not_allowed");

      const e5 = await agent.fetchPaid(`${server.url}/r`);
      expect(e5.status).toBe("paid");
      expect(e5.remainingTodayXlm).toBe("1");

      const e6 = await agent.fetchPaid(`${server.url}/q`);
      expect(e6.status).toBe("refused");
      expect(e6.reason).toBe("over_merchant_daily_cap");

      agent.policy = { ...agent.policy, revoked: true };
      const e7 = await agent.fetchPaid(`${server.url}/q`);
      expect(e7.status).toBe("refused");
      expect(e7.reason).toBe("revoked");

      const replay = await fetch(`${server.url}/q`, { headers: { "x-payment-proof": "forged_tx:badnonce" } });
      expect(replay.status).toBe(402);
    } finally {
      await server.close();
    }
  });

  it("renders dashboard HTML and JSON state", async () => {
    const dash = await startDashboardServer(0);
    try {
      const htmlRes = await fetch(dash.url);
      expect(htmlRes.status).toBe(200);
      const html = await htmlRes.text();
      expect(html).toContain("OrbitGuard — Spending Policies for AI Agents");
      expect(html).toContain("CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4");

      const jsonRes = await fetch(`${dash.url}/api/state`);
      expect(jsonRes.status).toBe(200);
      const state = (await jsonRes.json()) as { testnet: { contract_id: string } };
      expect(state.testnet.contract_id).toBe("CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4");
    } finally {
      await dash.close();
    }
  });
});
