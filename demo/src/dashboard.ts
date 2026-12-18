import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

export interface DashboardState {
  testnet: Record<string, unknown> | null;
  x402Demo: Record<string, unknown> | null;
}

export function loadDashboardState(rootDir = repoRoot): DashboardState {
  const readJson = (rel: string): Record<string, unknown> | null => {
    const full = path.join(rootDir, rel);
    if (!fs.existsSync(full)) return null;
    return JSON.parse(fs.readFileSync(full, "utf8")) as Record<string, unknown>;
  };
  return {
    testnet: readJson("deployments/testnet.json"),
    x402Demo: readJson("deployments/x402-demo.json"),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderDashboardHtml(state: DashboardState): string {
  const tn = (state.testnet ?? {}) as any;
  const x4 = (state.x402Demo ?? {}) as any;
  const contractId = String(tn.contract_id ?? "not-deployed");
  const policy = tn.policy ?? {};
  const steps: any[] = Array.isArray(tn.steps) ? tn.steps : [];
  const x4Events: any[] = Array.isArray(x4.events) ? x4.events : [];
  const spent = Number(x4.spent_today_xlm ?? 5);
  const budget = Number(policy.daily_budget_xlm ?? 6);
  const pct = Math.min(100, Math.round((spent / Math.max(budget, 1)) * 100));

  const x4Rows = x4Events
    .map((e) => {
      const badge = e.status === "paid" ? '<span class="badge ok">PAID</span>' : '<span class="badge no">REFUSED</span>';
      const detail = e.txHash ? `<code>${escapeHtml(String(e.txHash))}</code>` : `${escapeHtml(String(e.reason))} — ${escapeHtml(String(e.explanation))}`;
      return `<tr><td>${badge}</td><td><code>${escapeHtml(String(e.resource))}</code></td><td>${escapeHtml(String(e.amountXlm))} XLM</td><td>${escapeHtml(String(e.remainingTodayXlm))} XLM</td><td>${detail}</td></tr>`;
    })
    .join("");

  const tnRows = steps
    .map((s) => {
      const badge = s.status === "ok" ? '<span class="badge ok">OK</span>' : '<span class="badge no">REFUSED</span>';
      const txLink = s.tx
        ? `<a href="https://stellar.expert/explorer/testnet/tx/${escapeHtml(String(s.tx))}" target="_blank" rel="noreferrer"><code>${escapeHtml(String(s.tx).slice(0, 16))}...</code></a>`
        : escapeHtml(String(s.detail ?? ""));
      return `<tr><td>${badge}</td><td><code>${escapeHtml(String(s.step))}</code></td><td>${txLink}</td></tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Leash — AI Agent Spending Policies on Stellar</title>
<style>
  :root { color-scheme: dark; --bg:#0b0f17; --card:#121926; --border:#233046; --text:#e6edf7; --muted:#93a4bd; --ok:#22c55e; --no:#ef4444; --acc:#38bdf8; }
  body { margin:0; font-family: system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); line-height:1.45; }
  main { max-width:980px; margin:0 auto; padding:28px 18px 60px; }
  h1 { margin:0 0 6px; font-size:1.7rem; }
  .sub { color:var(--muted); margin:0 0 22px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; margin-bottom:20px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:14px 16px; }
  .label { font-size:0.78rem; color:var(--muted); text-transform:uppercase; letter-spacing:0.05em; }
  .val { font-size:1.35rem; font-weight:700; margin-top:4px; }
  .bar { height:10px; background:#1e293b; border-radius:999px; overflow:hidden; margin-top:10px; }
  .bar > div { height:100%; background:linear-gradient(90deg, var(--acc), var(--ok)); width:${pct}%; }
  table { width:100%; border-collapse:collapse; font-size:0.9rem; }
  th, td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--border); vertical-align:top; }
  th { color:var(--muted); font-weight:600; font-size:0.78rem; text-transform:uppercase; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.74rem; font-weight:700; }
  .badge.ok { background:rgba(34,197,94,0.16); color:var(--ok); }
  .badge.no { background:rgba(239,68,68,0.16); color:var(--no); }
  a { color:var(--acc); text-decoration:none; }
  a:hover { text-decoration:underline; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:0.84rem; }
  section { margin-top:22px; }
</style>
</head>
<body>
<main>
  <h1>Leash — Spending Policies for AI Agents</h1>
  <p class="sub">Stellar Testnet Soroban Contract: <a href="https://stellar.expert/explorer/testnet/contract/${escapeHtml(contractId)}" target="_blank" rel="noreferrer"><code>${escapeHtml(contractId)}</code></a></p>

  <div class="grid">
    <div class="card"><div class="label">Daily Budget</div><div class="val">${spent} / ${budget} XLM</div><div class="bar"><div></div></div></div>
    <div class="card"><div class="label">Per-Payment Cap</div><div class="val">${escapeHtml(String(policy.per_payment_xlm ?? "-"))} XLM</div></div>
    <div class="card"><div class="label">Per-Payee Daily Cap</div><div class="val">${escapeHtml(String(policy.merchant_per_day_xlm ?? "-"))} XLM</div></div>
    <div class="card"><div class="label">Grant Expiry</div><div class="val">${escapeHtml(String(policy.expires_in_days ?? "-"))} days</div></div>
  </div>

  <section class="card">
    <h2 style="margin:0 0 10px;font-size:1.1rem;">x402 Agent Activity Feed</h2>
    <table>
      <thead><tr><th>Status</th><th>Endpoint</th><th>Cost</th><th>Remaining</th><th>Tx / Typed Refusal</th></tr></thead>
      <tbody>${x4Rows || '<tr><td colspan="5">Run <code>npm run demo</code> to populate x402 events.</td></tr>'}</tbody>
    </table>
  </section>

  <section class="card">
    <h2 style="margin:0 0 10px;font-size:1.1rem;">On-Chain Testnet Verification Log</h2>
    <table>
      <thead><tr><th>Status</th><th>Step</th><th>Transaction / Simulation Result</th></tr></thead>
      <tbody>${tnRows || '<tr><td colspan="3">No testnet deployment found.</td></tr>'}</tbody>
    </table>
  </section>
</main>
</body>
</html>`;
}

export async function startDashboardServer(port = Number(process.env.PORT ?? 4020), rootDir = repoRoot) {
  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0];
    const state = loadDashboardState(rootDir);
    if (urlPath === "/api/state") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(state, null, 2));
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(renderDashboardHtml(state));
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("unexpected dashboard address");
  return {
    url: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const srv = await startDashboardServer();
  console.log(`Leash dashboard listening on ${srv.url}`);
}
