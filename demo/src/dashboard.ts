import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PolicySandbox, SandboxError } from "./sandbox.ts";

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
<title>OrbitGuard — AI Agent Spending Policies on Stellar</title>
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
  input[type=number] { display:block; width:100%; margin-top:6px; background:#0b0f17; color:var(--text); border:1px solid var(--border); border-radius:8px; padding:6px 8px; }
  .btns { display:flex; flex-wrap:wrap; gap:8px; }
  button { background:var(--acc); color:#04121f; border:0; border-radius:8px; padding:8px 12px; font-weight:700; cursor:pointer; }
  button.ghost { background:transparent; color:var(--muted); border:1px solid var(--border); }
  .trace { color:var(--muted); font-size:0.78rem; }
</style>
</head>
<body>
<main>
  <h1>OrbitGuard — Spending Policies for AI Agents</h1>
  <p class="sub">Stellar Testnet Soroban Contract: <a href="https://stellar.expert/explorer/testnet/contract/${escapeHtml(contractId)}" target="_blank" rel="noreferrer"><code>${escapeHtml(contractId)}</code></a></p>

  <div class="grid">
    <div class="card"><div class="label">Daily Budget</div><div class="val">${spent} / ${budget} XLM</div><div class="bar"><div></div></div></div>
    <div class="card"><div class="label">Per-Payment Cap</div><div class="val">${escapeHtml(String(policy.per_payment_xlm ?? "-"))} XLM</div></div>
    <div class="card"><div class="label">Per-Payee Daily Cap</div><div class="val">${escapeHtml(String(policy.merchant_per_day_xlm ?? "-"))} XLM</div></div>
    <div class="card"><div class="label">Grant Expiry</div><div class="val">${escapeHtml(String(policy.expires_in_days ?? "-"))} days</div></div>
  </div>


  <section class="card" id="playground">
    <h2 style="margin:0 0 6px;font-size:1.1rem;">Policy Playground (interactive, offline)</h2>
    <p class="sub" style="margin:0 0 12px;">Tighten or loosen the policy, then fire agent x402 requests. Decisions come from the same policy rules the Soroban contract enforces.</p>
    <div class="grid">
      <label class="card">Daily budget (XLM)<input id="cfg-daily" type="number" min="0" step="0.5" value="6"></label>
      <label class="card">Per-payment cap (XLM)<input id="cfg-per" type="number" min="0" step="0.5" value="2"></label>
      <label class="card">Payee daily cap (XLM)<input id="cfg-merchant" type="number" min="0" step="0.5" value="5"></label>
      <div class="card"><label><input id="cfg-revoked" type="checkbox"> Revoked</label><br><label><input id="cfg-expired" type="checkbox"> Expired</label></div>
    </div>
    <div class="btns">
      <button data-ep="quote">Agent: /api/quote (1 XLM)</button>
      <button data-ep="deep-research">Agent: /api/deep-research (2 XLM)</button>
      <button data-ep="bulk-export">Agent: /api/bulk-export (3 XLM)</button>
      <button data-ep="rogue-vendor">Agent: /api/rogue-vendor (unlisted)</button>
      <button id="reset" class="ghost">Reset</button>
    </div>
    <p id="pg-status" class="sub" style="margin:12px 0 6px;">Spent today: <b id="pg-spent">0</b> XLM, remaining <b id="pg-rem">6</b> XLM</p>
    <table>
      <thead><tr><th>#</th><th>Status</th><th>Endpoint</th><th>Cost</th><th>Remaining</th><th>Reason / HTTP trace</th></tr></thead>
      <tbody id="pg-rows"><tr><td colspan="6">Click an agent request above.</td></tr></tbody>
    </table>
  </section>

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
<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function post(url, body){ return fetch(url, {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify(body||{})}).then(function(r){ return r.json(); }); }
  function render(v){
    if (v.error) { $("pg-status").textContent = "Error: " + v.error; return; }
    $("pg-spent").textContent = v.spentTodayXlm; $("pg-rem").textContent = v.remainingTodayXlm;
    $("pg-rows").innerHTML = v.events.length ? v.events.map(function(e){
      var b = e.status === "paid" ? '<span class="badge ok">PAID</span>' : '<span class="badge no">REFUSED</span>';
      var why = e.status === "paid" ? "ok" : "<code>" + esc(e.reason) + "</code> — " + esc(e.explanation);
      return "<tr><td>" + e.n + "</td><td>" + b + "</td><td><code>" + esc(e.endpoint) + "</code></td><td>" + esc(e.amountXlm) + " XLM</td><td>" + esc(e.remainingTodayXlm) + " XLM</td><td>" + why + '<div class="trace">' + e.http.map(esc).join("<br>") + "</div></td></tr>";
    }).join("") : '<tr><td colspan="6">Click an agent request above.</td></tr>';
    $("cfg-daily").value = v.config.dailyBudgetXlm; $("cfg-per").value = v.config.perPaymentXlm; $("cfg-merchant").value = v.config.merchantPerDayXlm;
    $("cfg-revoked").checked = v.config.revoked; $("cfg-expired").checked = v.config.expired;
  }
  function cfg(){ return post("/api/sandbox/config", { dailyBudgetXlm: Number($("cfg-daily").value), perPaymentXlm: Number($("cfg-per").value), merchantPerDayXlm: Number($("cfg-merchant").value), revoked: $("cfg-revoked").checked, expired: $("cfg-expired").checked }).then(render); }
  ["cfg-daily","cfg-per","cfg-merchant","cfg-revoked","cfg-expired"].forEach(function(id){ $(id).addEventListener("change", cfg); });
  document.querySelectorAll("button[data-ep]").forEach(function(btn){ btn.addEventListener("click", function(){ post("/api/sandbox/request", { endpoint: btn.getAttribute("data-ep") }).then(function(){ return fetch("/api/sandbox").then(function(r){ return r.json(); }); }).then(render); }); });
  $("reset").addEventListener("click", function(){ post("/api/sandbox/reset").then(render); });
  fetch("/api/sandbox").then(function(r){ return r.json(); }).then(render);
})();
<\/script>
</body>
</html>`;
}

export async function startDashboardServer(port = Number(process.env.PORT ?? 4020), rootDir = repoRoot) {
  const sandbox = new PolicySandbox();
  const json = (res: http.ServerResponse, code: number, body: unknown) => {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(body, null, 2));
  };
  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0];
    if (urlPath === "/api/sandbox" && req.method === "GET") return json(res, 200, sandbox.view());
    if (urlPath?.startsWith("/api/sandbox/")) {
      if (req.method !== "POST") return json(res, 405, { error: "use POST" });
      let raw = "";
      req.on("data", (c) => { raw += c; if (raw.length > 10_000) req.destroy(); });
      req.on("end", () => {
        try {
          const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
          if (typeof body !== "object" || body === null || Array.isArray(body)) throw new SandboxError("body must be a JSON object");
          if (urlPath === "/api/sandbox/request") return json(res, 200, sandbox.request(body));
          if (urlPath === "/api/sandbox/config") return json(res, 200, sandbox.configure(body));
          if (urlPath === "/api/sandbox/reset") return json(res, 200, sandbox.reset());
          return json(res, 404, { error: "unknown sandbox route" });
        } catch (e) {
          const msg = e instanceof SandboxError ? e.message : e instanceof SyntaxError ? "invalid JSON" : "internal error";
          return json(res, e instanceof SandboxError || e instanceof SyntaxError ? 400 : 500, { error: msg });
        }
      });
      return;
    }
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
  console.log(`OrbitGuard dashboard listening on ${srv.url}`);
}
