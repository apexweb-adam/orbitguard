#!/usr/bin/env bash
# Read-only activity feed for an OrbitGuard contract on testnet: grants, payments, revocations from contract events,
# plus the refusals recorded by the last demo run (refusals are rejected in simulation, so they emit no event).
# No keys needed. Usage: scripts/feed.sh [CONTRACT_ID] [START_LEDGER]  (default: contract + deploy ledger from deployments/testnet.json;
# testnet RPC keeps about 7 days of events)
set -euo pipefail
cd "$(dirname "$0")/.."
STELLAR=${STELLAR:-stellar}
J=deployments/testnet.json
C=${1:-$(python3 -c "import json;print(json.load(open('$J'))['contract_id'])")}
RPC=https://soroban-testnet.stellar.org
DEPLOY_TX=$(python3 -c "import json;print([s['tx'] for s in json.load(open('$J'))['steps'] if s['step']=='deploy'][0])" 2>/dev/null || true)
START=${2:-$(curl -s -X POST -H 'Content-Type: application/json' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"getTransaction\",\"params\":{\"hash\":\"$DEPLOY_TX\"}}" $RPC | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"]["ledger"])')}
$STELLAR events --network testnet --id "$C" --start-ledger "$START" --output json 2>/dev/null | python3 scripts/feed.py "$C"
