# OrbitGuard — DoraHacks Submission Packet (Stellar Hacks: Full Orbit)

> **Status:** Ready to paste into DoraHacks BUIDL form once public repo + DoraHacks account + XLM payout address are authorized.
> **Last verified:** 2026-12-23 (Horizon Testnet HTTP 200 on deploy/pay/revoke txs; `cargo test` 10/10 PASS; `npm test` PASS; secret/PII scan CLEAN).

## BUIDL Name
**OrbitGuard — On-Chain Spending Policies for AI Agents on Stellar**

## One-Line Tagline
Give AI agents Soroban spending guardrails: payee allow-lists, per-payment & daily caps, auto-expiry, and an instant kill switch for x402 API payments.

## Problem
Autonomous AI agents are beginning to pay for APIs, data, and compute via HTTP 402 (x402 / MPP). Handing an agent a raw Stellar private key means a single prompt injection, retry loop, or hallucinated URL can drain the entire account.

## Solution
**OrbitGuard** is a Soroban smart contract + TypeScript policy mirror + x402 agent demo + interactive dashboard:
- **Scoped delegation:** Owner approves a token allowance and calls `grant(agent, policy)` with allowed payees, per-payment cap, per-payee daily cap, overall daily budget, and expiry timestamp.
- **Typed refusals (no wasted fees):** Every violation (`#2 no_grant`, `#3 revoked`, `#4 expired`, `#5 merchant_not_allowed`, `#6 over_per_payment_cap`, `#7 over_merchant_daily_cap`, `#8 over_daily_budget`, `#9 non_positive_amount`) fails deterministically in Soroban simulation and maps 1:1 in the TS policy mirror.
- **Instant kill switch:** `revoke(agent)` immediately blocks all further agent payments on-chain.
- **x402 end-to-end demo & Policy Playground:** Run `npm run demo` for a 7-step HTTP 402 trace (3 PAID, 4 typed REFUSED) or `npm run dashboard` (http://127.0.0.1:4020) to toggle caps/revoke/expiry live.

## Verified Stellar Testnet Deployment (re-verified 2026-12-23)
- **Contract ID:** `CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4`
- **Deploy tx (ledger 6294299):** `d3495994e938a9e31c63b3a0f2797c4b1cfd6bb8d9ed164e117066397651f12c`
- **Grant tx:** `266882ffcb2fabf864dd2c001712199e80526062b5010e5a4639e25fc3a0b6df`
- **Pay 1 XLM tx (ledger 6294303):** `176365d7777a665d3b4140569df4a6021cca7bbd1c2ce26eb150b252ba76df65`
- **Pay 2 XLM tx:** `ad1815e191a433daa5c43f1d3926e5a861943e165b45034d1da0f506ba2e8816`
- **Revoke tx (ledger 6294306):** `90124704a5b528bf86f2ba15c62f0fb22e86b542824847738ee2af2578be635f`

## Honest Disclosure (Real vs Mocked)
- **Real / on-chain:** Soroban Rust contract (`contracts/orbitguard`), 10 Rust unit tests, deployed and executed on Stellar Testnet with verifiable Horizon transaction hashes.
- **Local / mocked for zero-key judge quickstart:** `npm run demo` and `npm run dashboard` use a local HTTP 402 mock merchant server + exact TS mirror of the contract rules so judges can test all 7 cases in 30 seconds without needing funded keys; `--live-testnet` exercises the live contract.

## Judging Criteria Mapping
- **Working Product (30%):** Live testnet contract + 1-command local demo + interactive dashboard + 26 passing automated tests (10 Rust, 10 policy, 6 demo).
- **Innovation (25%):** Combines smart-account style scoped delegation with x402 agentic payments and deterministic typed refusals before fee spend.
- **Market Fit (25%):** Essential guardrail layer for any team deploying autonomous AI agents that pay for tools/APIs.
- **Code Quality (20%):** Clean Rust Soroban contract + strict TypeScript (`tsc --noEmit`), zero secrets in repo, MIT license, `AGENTS.md` and `DEMO_SCRIPT.md` included.

## Pre-Submission Checklist (for owner)
- [ ] Rewrite git author if needed & push to a new public GitHub repo under your GitHub account
- [ ] Register / sign in on DoraHacks and create BUIDL under Stellar Hacks: Full Orbit
- [ ] Paste this packet + public GitHub repo URL + XLM payout wallet address
- [ ] (Optional) Record 2-minute demo video following `DEMO_SCRIPT.md`
- [x] Final security & PII scan: CLEAN (2026-12-23)
