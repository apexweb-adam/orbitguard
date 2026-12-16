# Leash - spending policies for AI agents on Stellar

Status: **local scaffold, testnet-only, not deployed, not submitted** (Stellar Hacks: Full Orbit, work started
2026-12-16, after the Dec 14 17:00 Budapest start).

Agents are starting to pay for APIs on their own (x402 / MPP). Nobody should hand an agent an unrestricted key.
Leash lets an owner give an agent a *leash*: an allow-list of payees, a per-payment cap and a per-day cap for each,
an overall daily budget and an expiry, all enforced by a Soroban contract. The agent can pay inside the rules and
nothing else; every refusal comes back as a typed reason that a dashboard can show.

## What is here
- `contracts/leash` - Soroban contract (soroban-sdk 30). The owner `approve`s the contract on a SEP-41 token
  (e.g. testnet XLM SAC or USDC), `grant`s an agent a policy, and the agent calls `pay(agent, merchant, amount)`;
  the contract checks the policy and moves funds with `transfer_from`. Also `check` (dry run), `revoke`,
  `usage_of`, `grant_of`, events `Paid` / `Granted` / `RevokedEvt`. 6 unit tests.
- `policy/` - the same rules in TypeScript (same reasons, same UTC-day windows) so an agent can pre-check a payment
  and explain a refusal before signing. 6 vitest tests.

## Run
```bash
cargo +stable test                                          # contract tests (needs Rust stable)
stellar contract build                                      # needs stellar-cli 30+; wasm (~8.5 kB) in target/wasm32v1-none/release/leash.wasm
cd policy && npm install && npm test && npx tsc --noEmit
```

## Planned (in order)
1. Testnet deploy script (stellar CLI): owner + agent keys generated locally and funded by friendbot, keys only
   in env vars (`.env`, git-ignored; see `.env.example`), contract id + tx hashes written to `deployments/testnet.json`.
2. Agent demo CLI: an agent that calls a paid (x402-style) mock API, pays through Leash, and gets refused live when
   it tries an unlisted payee, a too-large payment or blows its daily budget - one command, real testnet tx hashes.
3. Tiny dashboard: grants, today's usage per payee, and a feed of payments and refusals from contract events.
4. Stretch: move the policy into a smart account (`__check_auth` with a delegated agent signer) so the agent signs
   ordinary transfers and the account itself enforces the leash.

No secrets in the repo: everything sensitive is read from environment variables at runtime. Testnet only.
License: MIT.
