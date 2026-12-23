# OrbitGuard - 2-minute demo video script

**0:00-0:15 Problem.** "AI agents now pay for APIs themselves over x402. Handing an agent a raw Stellar key means unlimited
spend. OrbitGuard puts guardrails on the agent: an on-chain Soroban policy it cannot escape."

**0:15-0:35 Contract.** Show `contracts/orbitguard/src/lib.rs` briefly: `grant`, `pay`, `check`, `revoke`, typed `OrbitGuardError`.
Run `cargo test` -> 10 passed. "Allow-list, per-payment cap, per-payee daily cap, daily budget, expiry, revoke."

**0:35-1:00 Live on testnet.** Open the README contract link on stellar.expert. Click two `pay` txs (1 and 2 XLM) and the
`revoke` tx. "Refusals fail in simulation, so a rogue agent never even burns a fee."

**1:00-1:20 x402 agent.** Run `npm run demo`: the agent hits real HTTP 402 endpoints; 3 PAID, then
`over_per_payment_cap`, `merchant_not_allowed`, `over_merchant_daily_cap`, `revoked`.

**1:20-1:50 Playground.** `npm run dashboard`, open http://127.0.0.1:4020. Click quote, deep-research (PAID), bulk-export
(REFUSED over_per_payment_cap). Raise per-payment cap to 3 -> bulk-export PAID. Click rogue-vendor (merchant_not_allowed).
Tick **Revoked** -> everything REFUSED revoked. Tick **Expired** -> expired. Reset.

**1:50-2:00 Close.** "OrbitGuard: spending policies for AI agents, enforced by Soroban. Testnet live, open source, MIT."
