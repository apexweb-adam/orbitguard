import { describe, expect, it } from "vitest";
import { CONTRACT_ERROR_REASONS, check, emptyUsage, explain, reasonFromContractError, type Policy } from "../src/policy.ts";

const M = "GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ";
const now = 1_797_000_000;
const base: Policy = { agent: "A", dailyBudget: 100n, expiresAt: now + 100, merchants: [{ merchant: M, perPayment: 10n, perDay: 40n }], revoked: false };

describe("contract error mapping + edge cases", () => {
  it("maps every testnet refusal code to the typed reason", () => {
    expect(reasonFromContractError("HostError: Error(Contract, #6)")).toBe("over_per_payment_cap");
    expect(reasonFromContractError("Error(Contract, #5)")).toBe("merchant_not_allowed");
    expect(reasonFromContractError("Error(Contract, #7)")).toBe("over_merchant_daily_cap");
    expect(reasonFromContractError("Error(Contract, #3)")).toBe("revoked");
    expect(reasonFromContractError("Error(Contract, #4)")).toBe("expired");
    expect(reasonFromContractError("Error(Contract, #1)")).toBeNull();
    expect(reasonFromContractError("network timeout")).toBeNull();
  });
  it("every mapped reason has a human explanation", () => {
    for (const r of Object.values(CONTRACT_ERROR_REASONS)) {
      expect(explain({ allowed: false, reason: r, remainingToday: 0n }).length).toBeGreaterThan(5);
    }
  });
  it("expiry boundary matches the contract (now >= expiresAt is expired)", () => {
    expect(check(base, emptyUsage(now), { merchant: M, amount: 1n, at: now + 99 }).allowed).toBe(true);
    expect(check(base, emptyUsage(now), { merchant: M, amount: 1n, at: now + 100 }).reason).toBe("expired");
  });
  it("exact per-payment cap is allowed, negative is refused, revoked wins over expired", () => {
    expect(check(base, emptyUsage(now), { merchant: M, amount: 10n, at: now }).allowed).toBe(true);
    expect(check(base, emptyUsage(now), { merchant: M, amount: -1n, at: now }).reason).toBe("non_positive_amount");
    expect(check({ ...base, revoked: true }, emptyUsage(now), { merchant: M, amount: 1n, at: now + 500 }).reason).toBe("revoked");
  });
});
