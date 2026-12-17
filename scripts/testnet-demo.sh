#!/usr/bin/env bash
# Leash end-to-end demo on Stellar TESTNET (never mainnet).
# - creates (or reuses) throwaway testnet identities funded by friendbot; secret keys stay in the stellar CLI
#   config dir (STELLAR_CONFIG_HOME, default ~/.config/stellar), never in this repo
# - deploys a fresh Leash contract, owner approves it on the native XLM SAC, grants the agent a policy
# - agent pays inside the caps (real txs), then gets refused: over per-payment cap, unlisted payee,
#   over the payee's daily cap, and after revoke
# - writes contract id + tx hashes to deployments/testnet.json and a readable log to deployments/testnet-run.md
set -euo pipefail
cd "$(dirname "$0")/.."
STELLAR=${STELLAR:-stellar}
NET=testnet
[ "${STELLAR_NETWORK:-testnet}" = "testnet" ] || { echo "refusing: testnet only"; exit 1; }
WASM=target/wasm32v1-none/release/leash.wasm
[ -f "$WASM" ] || $STELLAR contract build
OUT=deployments/testnet.json
LOG=deployments/testnet-run.md
STEPS=$(mktemp)

ident() { # alias -> address, generating + funding a testnet key if missing
  $STELLAR keys address "$1" 2>/dev/null || { $STELLAR keys generate "$1" --network $NET --fund >/dev/null 2>&1; $STELLAR keys address "$1"; }
}
OWNER=$(ident leash-owner); AGENT=$(ident leash-agent)
API=$(ident leash-merchant-api); OTHER=$(ident leash-merchant-other)
XLM=$($STELLAR contract id asset --asset native --network $NET)

record() { # name status txhash detail
  printf '%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" >> "$STEPS"
  printf -- '- %-28s %-8s %s %s\n' "$1" "$2" "${3:+tx $3}" "$4"
}
run() { # name expect(ok|#code) source -- invoke args...
  local name=$1 expect=$2 src=$3; shift 4
  local out; set +e; out=$($STELLAR contract invoke --network $NET --source "$src" "$@" 2>&1); local rc=$?; set -e
  local tx; tx=$(printf '%s' "$out" | sed -n 's/.*Signing transaction: \([0-9a-f]\{64\}\).*/\1/p' | tail -1 || true)
  local val; val=$(printf '%s' "$out" | grep -v -E '^(ℹ️|🌎|✅|🔗|⚠️|📅)' | tail -1 || true)
  if [ $rc -eq 0 ]; then
    [ "$expect" = ok ] || { record "$name" UNEXPECTED "$tx" "expected refusal $expect, got ok $val"; exit 1; }
    record "$name" ok "$tx" "result=$val"
  else
    local code; code=$(printf '%s' "$out" | grep -o 'Error(Contract, #[0-9]*)' | head -1 | grep -o '#[0-9]*' || true)
    [ "$expect" = "$code" ] || { echo "$out"; record "$name" UNEXPECTED "" "expected $expect got ${code:-rc=$rc}"; exit 1; }
    record "$name" refused "" "Error(Contract, $code) (rejected in simulation, nothing sent)"
  fi
}

echo "Leash testnet demo $(date -u +%FT%TZ)"
DEPLOY_OUT=$($STELLAR contract deploy --wasm "$WASM" --source leash-owner --network $NET 2>&1)
LEASH=$(printf '%s' "$DEPLOY_OUT" | grep -E '^C[A-Z0-9]{55}$' | tail -1 || true)
DEPLOY_TX=$(printf '%s' "$DEPLOY_OUT" | sed -n 's/.*Signing transaction: \([0-9a-f]\{64\}\).*/\1/p' | tail -1 || true)
record deploy ok "$DEPLOY_TX" "contract=$LEASH"

XLM1=10000000   # 1 XLM in stroops
LEDGER=$(curl -s -X POST -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' https://soroban-testnet.stellar.org | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"]["sequence"])')
NOW=$(date +%s); EXPIRES=$((NOW + 7*86400))
GRANT=$(printf '{"token":"%s","daily_budget":"%s","expires_at":%s,"merchants":{"%s":{"per_payment":"%s","per_day":"%s"}},"revoked":false}' \
  "$XLM" $((6*XLM1)) $EXPIRES "$API" $((2*XLM1)) $((5*XLM1)))

run init                 ok  leash-owner -- --id "$LEASH" -- init --owner "$OWNER"
run owner-approve-10xlm  ok  leash-owner -- --id "$XLM" -- approve --from "$OWNER" --spender "$LEASH" --amount $((10*XLM1)) --live_until_ledger $((LEDGER + 100000))
run grant                ok  leash-owner -- --id "$LEASH" -- grant --agent "$AGENT" --grant "$GRANT"
run check-1xlm           ok  leash-agent -- --id "$LEASH" --send=no -- check --agent "$AGENT" --merchant "$API" --amount $XLM1
run pay-1xlm             ok  leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $XLM1
run pay-2xlm             ok  leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $((2*XLM1))
run pay-3xlm-over-cap    '#6' leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $((3*XLM1))
run pay-unlisted-payee   '#5' leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$OTHER" --amount $XLM1
run pay-2xlm-again       ok  leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $((2*XLM1))
run pay-1xlm-payee-day   '#7' leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $XLM1
run usage                ok  leash-agent -- --id "$LEASH" --send=no -- usage_of --agent "$AGENT"
run revoke               ok  leash-owner -- --id "$LEASH" -- revoke --agent "$AGENT"
run pay-after-revoke     '#3' leash-agent -- --id "$LEASH" -- pay --agent "$AGENT" --merchant "$API" --amount $XLM1

python3 - "$STEPS" "$OUT" "$LOG" "$LEASH" "$XLM" "$OWNER" "$AGENT" "$API" "$OTHER" <<'PY'
import sys, json, datetime
steps_f, out, log, leash, xlm, owner, agent, api, other = sys.argv[1:]
steps = [dict(zip(["step","status","tx","detail"], l.rstrip("\n").split("\t"))) for l in open(steps_f)]
d = {"network": "testnet", "run_utc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
     "contract_id": leash, "xlm_asset_contract": xlm,
     "accounts": {"owner": owner, "agent": agent, "merchant_allowed": api, "merchant_unlisted": other},
     "policy": {"daily_budget_xlm": 6, "per_payment_xlm": 2, "merchant_per_day_xlm": 5, "expires_in_days": 7},
     "steps": steps}
json.dump(d, open(out, "w"), indent=2); open(out, "a").write("\n")
ex = "https://stellar.expert/explorer/testnet"
with open(log, "w") as f:
    f.write(f"# Leash testnet run {d['run_utc']}\n\nContract: [{leash}]({ex}/contract/{leash})  \nToken: native XLM SAC `{xlm}`  \n")
    f.write(f"Owner `{owner}`, agent `{agent}`, allowed payee `{api}`, unlisted payee `{other}` (throwaway testnet accounts).\n\n")
    f.write("Policy: payee cap 2 XLM per payment and 5 XLM per day, daily budget 6 XLM, expires in 7 days.\n\n")
    f.write("| step | result | tx / detail |\n|---|---|---|\n")
    for s in steps:
        tx = f"[{s['tx'][:12]}...]({ex}/tx/{s['tx']}) " if s["tx"] else ""
        f.write(f"| {s['step']} | {s['status']} | {tx}{s['detail']} |\n")
PY
rm -f "$STEPS"
echo "wrote $OUT and $LOG"
