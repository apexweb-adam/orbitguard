# Leash - spending policies for AI agents on Stellar

Status: **deployed on Stellar TESTNET (2026-12-17), testnet-only, not submitted** (Stellar Hacks: Full Orbit, work started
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
- `demo/` - zero-runtime-dependency Node 24 + TypeScript **x402 paywalled mock API server**, **Leash-guarded agent CLI** (`npm run demo`, optional `--live-testnet` mode via `stellar contract invoke`), and **web dashboard** (`npm run dashboard` on `http://127.0.0.1:4020`, `GET /api/state`). 2 integration tests.

## Live on testnet
Contract: [`CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4`](https://stellar.expert/explorer/testnet/contract/CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4) (deployed 2026-12-17T08:13:07Z, token: native XLM SAC
`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`). All accounts are throwaway testnet accounts funded by friendbot.

Policy in the demo: one allowed payee, max 2 XLM per payment and 5 XLM per day to it, 6 XLM daily budget, expires in 7 days.

| step | result | tx / reason |
|---|---|---|
| deploy | ok | [`d3495994e938a9e3...`](https://stellar.expert/explorer/testnet/tx/d3495994e938a9e31c63b3a0f2797c4b1cfd6bb8d9ed164e117066397651f12c) |
| init | ok | [`aafa2ea32c52e541...`](https://stellar.expert/explorer/testnet/tx/aafa2ea32c52e5412d0607a8fb004665ebad7f19502967e1de56e57e97eac24b) |
| owner-approve-10xlm | ok | [`7ebac04f30f2fbb5...`](https://stellar.expert/explorer/testnet/tx/7ebac04f30f2fbb5da1bbfb4248cc51a2b1aa3092d399466a88f70dd54bbe290) |
| grant | ok | [`266882ffcb2fabf8...`](https://stellar.expert/explorer/testnet/tx/266882ffcb2fabf864dd2c001712199e80526062b5010e5a4639e25fc3a0b6df) |
| pay-1xlm | ok | [`176365d7777a665d...`](https://stellar.expert/explorer/testnet/tx/176365d7777a665d3b4140569df4a6021cca7bbd1c2ce26eb150b252ba76df65) |
| pay-2xlm | ok | [`ad1815e191a433da...`](https://stellar.expert/explorer/testnet/tx/ad1815e191a433daa5c43f1d3926e5a861943e165b45034d1da0f506ba2e8816) |
| pay-3xlm-over-cap | refused | Error(Contract, #6) (rejected in simulation, nothing sent) |
| pay-unlisted-payee | refused | Error(Contract, #5) (rejected in simulation, nothing sent) |
| pay-2xlm-again | ok | [`2ca58e9ffa43e03e...`](https://stellar.expert/explorer/testnet/tx/2ca58e9ffa43e03eed0bb2e59a7f31736d63636529130c721a028cb203901dc5) |
| pay-1xlm-payee-day | refused | Error(Contract, #7) (rejected in simulation, nothing sent) |
| revoke | ok | [`90124704a5b528bf...`](https://stellar.expert/explorer/testnet/tx/90124704a5b528bf86f2ba15c62f0fb22e86b542824847738ee2af2578be635f) |
| pay-after-revoke | refused | Error(Contract, #3) (rejected in simulation, nothing sent) |

Refusals are rejected during simulation, so they never reach the ledger (no fee, no tx hash). After the run the allowed
payee had received exactly 5 XLM. Full run log: [`deployments/testnet-run.md`](deployments/testnet-run.md),
machine-readable: [`deployments/testnet.json`](deployments/testnet.json).

## One-command demo
```bash
stellar contract build            # once
scripts/testnet-demo.sh           # fresh deploy + grant + 3 payments + 4 refusals + revoke, real testnet txs (~40 s)
scripts/feed.sh                   # read-only activity feed from contract events (no keys needed)
```
`testnet-demo.sh` creates four testnet identities with `stellar keys generate --fund` if they do not exist yet. Their
secret keys live only in the stellar CLI config dir (`STELLAR_CONFIG_HOME`, default `~/.config/stellar`), never in this
repo. The script refuses to run if `STELLAR_NETWORK` is set to anything other than `testnet`.

## Build and test
```bash
cargo +stable test                                          # contract tests (needs Rust stable)
stellar contract build                                      # needs stellar-cli 30+; wasm (~8.5 kB) in target/wasm32v1-none/release/leash.wasm
cd policy && npm install && npm test && npx tsc --noEmit
```

## Planned (in order)
1. ~~Testnet deploy script~~ done 2026-12-17 (`scripts/testnet-demo.sh`, `scripts/feed.sh`).
2. ~~Agent demo CLI~~ done 2026-12-18 (`cd demo && npm run demo`, supports `--live-testnet`; trace saved to `deployments/x402-demo.json`).
3. ~~Tiny dashboard~~ done 2026-12-18 (`cd demo && npm run dashboard` -> `http://127.0.0.1:4020` + `/api/state`).
4. Stretch: move the policy into a smart account (`__check_auth` with a delegated agent signer) so the agent signs
   ordinary transfers and the account itself enforces the leash.

No secrets in the repo: everything sensitive is read from environment variables at runtime. Testnet only.
License: MIT.
