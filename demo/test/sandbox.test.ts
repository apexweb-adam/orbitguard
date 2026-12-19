import { describe, expect, it } from "vitest";
import { PolicySandbox, SandboxError } from "../src/sandbox.ts";
import { startDashboardServer } from "../src/dashboard.ts";

const now = 1_797_000_000;

describe("PolicySandbox", () => {
  it("reproduces the demo: 3 paid then typed refusals", () => {
    const s = new PolicySandbox(() => now);
    expect(s.request({ endpoint: "quote" }).status).toBe("paid");
    expect(s.request({ endpoint: "deep-research" }).status).toBe("paid");
    expect(s.request({ endpoint: "bulk-export" }).reason).toBe("over_per_payment_cap");
    expect(s.request({ endpoint: "rogue-vendor" }).reason).toBe("merchant_not_allowed");
    expect(s.request({ endpoint: "deep-research" }).status).toBe("paid");
    expect(s.request({ endpoint: "quote" }).reason).toBe("over_merchant_daily_cap");
    expect(s.view().spentTodayXlm).toBe("5");
    s.configure({ revoked: true });
    const r = s.request({ endpoint: "quote" });
    expect(r.reason).toBe("revoked");
    expect(r.http.at(-1)).toContain("refuses to sign");
  });
  it("expired, over_daily_budget, non_positive_amount and cap toggles", () => {
    const s = new PolicySandbox(() => now);
    s.configure({ expired: true });
    expect(s.request({ endpoint: "quote" }).reason).toBe("expired");
    s.configure({ expired: false, dailyBudgetXlm: 1.5, merchantPerDayXlm: 100 });
    expect(s.request({ endpoint: "quote" }).status).toBe("paid");
    expect(s.request({ endpoint: "quote" }).reason).toBe("over_daily_budget");
    expect(s.request({ endpoint: "quote", amountXlm: 0 }).reason).toBe("non_positive_amount");
    s.configure({ perPaymentXlm: 5, dailyBudgetXlm: 100 });
    expect(s.request({ endpoint: "bulk-export" }).status).toBe("paid");
    expect(s.view().events[0]!.n).toBe(5);
  });
  it("validates input and resets", () => {
    const s = new PolicySandbox(() => now);
    expect(() => s.request({ endpoint: "nope" })).toThrow(SandboxError);
    expect(() => s.configure({ dailyBudgetXlm: -1 })).toThrow(SandboxError);
    expect(() => s.configure({ revoked: "yes" })).toThrow(SandboxError);
    s.request({ endpoint: "quote" });
    s.configure({ revoked: true });
    const v = s.reset();
    expect(v.events).toHaveLength(0);
    expect(v.config.revoked).toBe(false);
    expect(v.spentTodayXlm).toBe("0");
  });
});

describe("dashboard sandbox HTTP API", () => {
  it("serves playground HTML and handles request/config/reset/errors", async () => {
    const srv = await startDashboardServer(0);
    try {
      const html = await (await fetch(srv.url + "/")).text();
      expect(html).toContain('id="playground"');
      expect(html).toContain("stellar.expert/explorer/testnet/contract/");
      const post = (p: string, b: unknown) => fetch(srv.url + p, { method: "POST", headers: { "content-type": "application/json" }, body: typeof b === "string" ? b : JSON.stringify(b) });
      const ok = await (await post("/api/sandbox/request", { endpoint: "quote" })).json();
      expect(ok.status).toBe("paid");
      await post("/api/sandbox/config", { revoked: true });
      expect((await (await post("/api/sandbox/request", { endpoint: "quote" })).json()).reason).toBe("revoked");
      const view = await (await fetch(srv.url + "/api/sandbox")).json();
      expect(view.events).toHaveLength(2);
      expect((await post("/api/sandbox/request", { endpoint: "x" })).status).toBe(400);
      expect((await post("/api/sandbox/config", "{bad")).status).toBe(400);
      expect((await fetch(srv.url + "/api/sandbox/reset")).status).toBe(405);
      expect((await (await post("/api/sandbox/reset", {})).json()).events).toHaveLength(0);
    } finally {
      await srv.close();
    }
  });
});
