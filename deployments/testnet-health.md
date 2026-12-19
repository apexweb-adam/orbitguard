# Testnet health check - 2026-12-19 09:2x Budapest (UTC+1)

Read-only simulations (`stellar contract invoke --send no`, stellar-cli 30.1.0, network testnet) against
contract `CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4`. No transactions were sent, no fees spent.

| call | result |
|---|---|
| `owner` | `GBZABTSDQZEDJ6BMXQEB6ITE7WCSYWNSQ3GIXKKNLICPAMKR2S7YABEB` (matches deployments/testnet.json) |
| `grant_of(agent)` | daily_budget 6 XLM, per_payment 2 XLM, per_day 5 XLM for the allowed payee, expires_at 1798099952, **revoked: true** (the demo's final revoke step persisted) |
| `usage_of(agent)` | spent_today 0 (new UTC day window, rollover works on chain) |
| `check(agent, payee, 1 XLM)` | `Error(Contract, #3)` = `revoked` (typed refusal, mapped by `reasonFromContractError` in policy/) |

Verdict: contract live and healthy, state consistent with the recorded demo run.
