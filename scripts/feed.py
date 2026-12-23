"""Format OrbitGuard contract events (JSON lines from `stellar events --output json`) as a readable feed."""
import json, sys

REASONS = {1: "already initialized", 2: "no grant", 3: "grant revoked", 4: "grant expired",
           5: "payee not on the allow-list", 6: "over the per-payment cap", 7: "over the payee daily cap",
           8: "over the daily budget", 9: "amount must be > 0"}

def xlm(s): return f"{int(s) / 1e7:g} XLM"
def short(a): return a[:4] + ".." + a[-4:]

def main(contract):
    print("OrbitGuard activity feed (testnet)")
    for line in sys.stdin:
        if not line.strip(): continue
        e = json.loads(line); p = e["params"]; t = e["ledger_closed_at"]; n = e["event_name"]
        if n == "Granted": print(f"{t}  GRANT   agent {short(p['agent'])}  budget {xlm(p['daily_budget'])}/day")
        elif n == "Paid": print(f"{t}  PAID    {xlm(p['amount'])} -> {short(p['merchant'])}  ({xlm(p['remaining_today'])} left today)")
        elif n == "RevokedEvt": print(f"{t}  REVOKE  agent {short(p['agent'])}")
    try:
        d = json.load(open("deployments/testnet.json"))
    except FileNotFoundError:
        return
    if d.get("contract_id") == contract:
        print("Refused in the last demo run (rejected in simulation, nothing sent):")
        for s in d["steps"]:
            if s["status"] == "refused":
                code = int(s["detail"].split("#")[1].split(")")[0])
                print(f"  {s['step']:<22} #{code} {REASONS.get(code, '?')}")

if __name__ == "__main__":
    main(sys.argv[1])
