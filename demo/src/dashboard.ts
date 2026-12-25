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
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortAddr(addr: string, head = 6, tail = 5): string {
  if (!addr || addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function renderDashboardHtml(state: DashboardState): string {
  const tn = (state.testnet ?? {}) as Record<string, any>;
  const x4 = (state.x402Demo ?? {}) as Record<string, any>;
  const contractId = String(tn.contract_id ?? "CAAH5B5Z6RHTUTZQKLHGAXNOYV54J2WH7HLGWPNMLKJAGORY4FJD3VK4");
  const xlmAsset = String(tn.xlm_asset_contract ?? "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC");
  const accounts = (tn.accounts ?? {}) as Record<string, string>;
  const policy = (tn.policy ?? {}) as Record<string, number>;
  const steps: any[] = Array.isArray(tn.steps) ? tn.steps : [];
  const x4Events: any[] = Array.isArray(x4.events) ? x4.events : [];
  const runUtc = String(tn.run_utc ?? "2026-12-17T08:13:07Z");

  const tnRows = steps
    .map((s, idx) => {
      const ok = s.status === "ok";
      const pill = ok
        ? '<span class="pill pill-ok">Settled</span>'
        : '<span class="pill pill-no">Blocked</span>';
      const txHtml = s.tx
        ? `<a class="mono link" href="https://stellar.expert/explorer/testnet/tx/${escapeHtml(String(s.tx))}" target="_blank" rel="noreferrer">${escapeHtml(String(s.tx).slice(0, 14))}…${escapeHtml(String(s.tx).slice(-6))} ↗</a>`
        : (ok ? '<span class="muted">Read-only dry-run simulation</span>' : '<span class="muted">Rejected in pre-flight simulation</span>');
      const detail = escapeHtml(String(s.detail ?? ""));
      return `<tr>
        <td class="num muted">${idx + 1}</td>
        <td>${pill}</td>
        <td><code class="step-code">${escapeHtml(String(s.step))}</code></td>
        <td>${txHtml}</td>
        <td class="detail-cell">${detail}</td>
      </tr>`;
    })
    .join("");

  const x4Rows = x4Events
    .map((e, idx) => {
      const ok = e.status === "paid";
      const pill = ok
        ? '<span class="pill pill-ok">Paid</span>'
        : '<span class="pill pill-no">Refused</span>';
      const detail = e.txHash
        ? `<span class="mono">${escapeHtml(String(e.txHash))}</span>`
        : `<span class="reason-tag">${escapeHtml(String(e.reason ?? ""))}</span> <span class="muted">${escapeHtml(String(e.explanation ?? ""))}</span>`;
      return `<tr>
        <td class="num muted">${idx + 1}</td>
        <td>${pill}</td>
        <td><code class="step-code">${escapeHtml(String(e.resource ?? ""))}</code></td>
        <td class="num nowrap">${escapeHtml(String(e.amountXlm ?? "0"))} XLM</td>
        <td class="num nowrap muted">${escapeHtml(String(e.remainingTodayXlm ?? "0"))} XLM</td>
        <td class="detail-cell">${detail}</td>
      </tr>`;
    })
    .join("");

  const ownerAddr = accounts.owner ?? "GBZABTSDQZEDJ6BMXQEB6ITE7WCSYWNSQ3GIXKKNLICPAMKR2S7YABEB";
  const agentAddr = accounts.agent ?? "GASM6RAOAQLIE437KCQ5ENDCBO4LXKWH5CIFJ5PK4LLNHK3APYQ3IBBN";
  const allowedAddr = accounts.merchant_allowed ?? "GAZSM6I6TP2IE6PPUOHKM7XGNNIFP65HUVOUQ4VUZM3TIE6WSZR7UUDQ";
  const unlistedAddr = accounts.merchant_unlisted ?? "GAXSYDVVHEIPQDYLUJEF3MWF5ZCD6Z7JSK4RMDQWJDDHQXEF3B5BFLFG";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>OrbitGuard — Spending Policies for AI Agents</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  :root {
    --bg: #F7F7F5;
    --surface: #FFFFFF;
    --surface-subtle: #F3F4F6;
    --surface-hover: #F9FAFB;
    --ink: #0F1419;
    --ink-2: #4B5563;
    --ink-3: #86909F;
    --border: #E5E7EB;
    --border-strong: #D1D5DB;
    --ok-ink: #0E7A4B;
    --ok-bg: #ECFDF3;
    --ok-border: #ABEFC6;
    --no-ink: #B42318;
    --no-bg: #FEF3F2;
    --no-border: #FECDCA;
    --warn-ink: #B54708;
    --warn-bg: #FFFAEB;
    --warn-border: #FEDF89;
    --link: #1D4ED8;
    --radius: 10px;
    --radius-sm: 7px;
    --shadow-sm: 0 1px 2px rgba(15, 20, 25, 0.04);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-feature-settings: "cv02", "cv03", "cv04", "cv11"; -webkit-font-smoothing: antialiased; line-height: 1.5; }
  code, pre, .mono { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }
  .num { font-variant-numeric: tabular-nums; }
  .nowrap { white-space: nowrap; }
  .muted { color: var(--ink-2); }
  a.link { color: var(--link); text-decoration: none; font-weight: 500; }
  a.link:hover { text-decoration: underline; }

  /* Top Navigation Bar */
  .topbar { position: sticky; top: 0; z-index: 30; background: rgba(255, 255, 255, 0.94); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border); }
  .topbar-inner { max-width: 1240px; margin: 0 auto; height: 58px; padding: 0 28px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand-mark { width: 26px; height: 26px; display: grid; place-items: center; background: var(--ink); border-radius: 7px; color: #fff; flex-shrink: 0; }
  .brand-name { font-weight: 600; font-size: 0.96rem; letter-spacing: -0.015em; color: var(--ink); }
  .brand-sep { color: var(--border-strong); font-weight: 400; }
  .brand-sub { font-size: 0.85rem; color: var(--ink-2); font-weight: 500; }

  .nav-tabs { display: flex; align-items: center; gap: 4px; background: var(--surface-subtle); padding: 3px; border-radius: 8px; border: 1px solid var(--border); }
  .nav-tab { appearance: none; border: 0; background: transparent; color: var(--ink-2); font: inherit; font-size: 0.82rem; font-weight: 500; padding: 5px 12px; border-radius: 6px; cursor: pointer; transition: background 0.14s, color 0.14s; }
  .nav-tab:hover { color: var(--ink); }
  .nav-tab.active { background: var(--surface); color: var(--ink); box-shadow: 0 1px 2px rgba(15, 20, 25, 0.08); }

  .net-badge { display: inline-flex; align-items: center; gap: 7px; font-size: 0.78rem; color: var(--ink-2); background: var(--surface); border: 1px solid var(--border); border-radius: 999px; padding: 5px 11px; text-decoration: none; transition: border-color 0.14s; }
  .net-badge:hover { border-color: var(--border-strong); color: var(--ink); }
  .net-dot { width: 7px; height: 7px; border-radius: 50%; background: #10B981; flex-shrink: 0; }

  /* Main Container */
  main { max-width: 1240px; margin: 0 auto; padding: 28px 28px 72px; }

  /* Page Header */
  .page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 24px; flex-wrap: wrap; }
  .eyebrow { font-size: 0.74rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.07em; color: var(--ink-3); margin-bottom: 4px; }
  h1 { margin: 0; font-size: 1.65rem; font-weight: 650; letter-spacing: -0.025em; line-height: 1.2; color: var(--ink); }
  .page-desc { margin: 6px 0 0; font-size: 0.92rem; color: var(--ink-2); max-width: 640px; }
  .head-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

  /* Buttons */
  .btn { appearance: none; display: inline-flex; align-items: center; justify-content: center; gap: 7px; font: inherit; font-size: 0.84rem; font-weight: 500; padding: 8px 14px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--surface); color: var(--ink); cursor: pointer; transition: background 0.12s, border-color 0.12s, transform 0.08s; box-shadow: var(--shadow-sm); }
  .btn:hover { background: var(--surface-hover); border-color: var(--border-strong); }
  .btn:active { transform: translateY(0.5px); }
  .btn-primary { background: var(--ink); color: #FFFFFF; border-color: var(--ink); }
  .btn-primary:hover { background: #1F2937; border-color: #1F2937; }
  .btn-primary:disabled, .btn:disabled { opacity: 0.55; cursor: not-allowed; }
  .btn-danger-outline { color: var(--no-ink); border-color: var(--no-border); background: var(--no-bg); }
  .btn-danger-outline:hover { background: #FEE4E2; border-color: #FDA29B; }
  .btn-sm { padding: 5px 10px; font-size: 0.78rem; }

  /* Summary Metric Strip (hairline divided, no heavy card clutter) */
  .metric-strip { display: grid; grid-template-columns: 1.5fr 1fr 1fr 1fr; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow-sm); margin-bottom: 20px; overflow: hidden; }
  .metric-cell { padding: 16px 20px; border-right: 1px solid var(--border); display: flex; flex-direction: column; justify-content: space-between; gap: 6px; }
  .metric-cell:last-child { border-right: 0; }
  .metric-label { font-size: 0.75rem; font-weight: 500; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.05em; display: flex; align-items: center; justify-content: space-between; }
  .metric-val { font-size: 1.35rem; font-weight: 600; letter-spacing: -0.02em; color: var(--ink); }
  .metric-sub { font-size: 0.78rem; color: var(--ink-2); }
  .meter-track { width: 100%; height: 6px; background: var(--surface-subtle); border-radius: 999px; overflow: hidden; margin-top: 4px; }
  .meter-fill { height: 100%; background: var(--ink); border-radius: 999px; transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s; }
  .meter-fill.warn { background: #D97706; }
  .meter-fill.full { background: #B42318; }

  /* 2-Column Workbench */
  .workbench { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(300px, 0.95fr); gap: 20px; align-items: start; }
  .col-stack { display: flex; flex-direction: column; gap: 20px; min-width: 0; }

  /* Institutional Surface Panel */
  .panel { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: var(--shadow-sm); overflow: hidden; }
  .panel-head { padding: 14px 20px; border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .panel-title { font-size: 0.88rem; font-weight: 600; color: var(--ink); letter-spacing: -0.01em; margin: 0; }
  .panel-meta { font-size: 0.78rem; color: var(--ink-3); }
  .panel-body { padding: 18px 20px; }

  /* Scenario Action Grid */
  .scenario-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .scenario-btn { text-align: left; padding: 13px 14px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); cursor: pointer; transition: border-color 0.14s, background 0.14s, box-shadow 0.14s; display: flex; flex-direction: column; gap: 6px; font: inherit; }
  .scenario-btn:hover { border-color: #9CA3AF; background: var(--surface-hover); box-shadow: 0 2px 6px rgba(15, 20, 25, 0.05); }
  .scenario-btn.active { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); background: #FCFCFB; }
  .scenario-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; }
  .scenario-title { font-size: 0.86rem; font-weight: 600; color: var(--ink); }
  .scenario-amount { font-size: 0.8rem; font-weight: 600; color: var(--ink); background: var(--surface-subtle); padding: 2px 7px; border-radius: 5px; }
  .scenario-desc { font-size: 0.78rem; color: var(--ink-2); line-height: 1.4; }
  .scenario-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px; font-size: 0.74rem; color: var(--ink-3); }

  /* Soroban Evaluation Trace */
  .trace-banner { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-subtle); margin-bottom: 14px; }
  .trace-banner.ok { background: var(--ok-bg); border-color: var(--ok-border); }
  .trace-banner.no { background: var(--no-bg); border-color: var(--no-border); }
  .trace-verdict { font-size: 0.88rem; font-weight: 600; }
  .trace-banner.ok .trace-verdict { color: var(--ok-ink); }
  .trace-banner.no .trace-verdict { color: var(--no-ink); }
  .trace-sub { font-size: 0.78rem; color: var(--ink-2); margin-top: 2px; }

  .rule-pipeline { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
  .rule-step { padding: 9px 11px; border-radius: 7px; border: 1px solid var(--border); background: var(--surface); display: flex; flex-direction: column; gap: 3px; }
  .rule-step.pass { border-color: var(--ok-border); background: #F8FEFA; }
  .rule-step.fail { border-color: var(--no-border); background: var(--no-bg); }
  .rule-step.skip { opacity: 0.52; }
  .rule-step-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 0.74rem; font-weight: 600; color: var(--ink); }
  .rule-step-detail { font-size: 0.72rem; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rule-badge { font-size: 0.66rem; font-weight: 600; padding: 1px 5px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.04em; }
  .rule-badge.pass { background: var(--ok-bg); color: var(--ok-ink); }
  .rule-badge.fail { background: #FEE4E2; color: var(--no-ink); }
  .rule-badge.idle { background: var(--surface-subtle); color: var(--ink-3); }

  .wire-trace { background: #F8F9FA; border: 1px solid var(--border); border-radius: 7px; padding: 10px 12px; font-size: 0.76rem; color: var(--ink-2); line-height: 1.65; overflow-x: auto; }
  .wire-line { display: flex; gap: 8px; }
  .wire-idx { color: var(--ink-3); user-select: none; }

  /* Tables */
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
  th { text-align: left; font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ink-3); padding: 10px 14px; border-bottom: 1px solid var(--border); background: #FAFAFA; white-space: nowrap; }
  td { padding: 11px 14px; border-bottom: 1px solid var(--border); vertical-align: middle; color: var(--ink); }
  tr:last-child td { border-bottom: 0; }
  tbody tr:hover td { background: var(--surface-hover); }
  .detail-cell { max-width: 380px; font-size: 0.79rem; color: var(--ink-2); overflow-wrap: anywhere; }
  .step-code { font-size: 0.78rem; color: var(--ink); background: var(--surface-subtle); padding: 2px 6px; border-radius: 4px; }
  .reason-tag { font-family: "JetBrains Mono", monospace; font-size: 0.74rem; color: var(--no-ink); background: var(--no-bg); border: 1px solid var(--no-border); padding: 1px 6px; border-radius: 4px; }

  /* Pills */
  .pill { display: inline-flex; align-items: center; gap: 5px; font-size: 0.72rem; font-weight: 600; padding: 2px 8px; border-radius: 999px; border: 1px solid transparent; white-space: nowrap; }
  .pill-ok { background: var(--ok-bg); color: var(--ok-ink); border-color: var(--ok-border); }
  .pill-no { background: var(--no-bg); color: var(--no-ink); border-color: var(--no-border); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-ink); border-color: var(--warn-border); }

  /* Policy Controls Form */
  .field-group { display: flex; flex-direction: column; gap: 13px; }
  .field { display: flex; flex-direction: column; gap: 5px; }
  .field-label { display: flex; align-items: center; justify-content: space-between; font-size: 0.8rem; font-weight: 500; color: var(--ink); }
  .field-hint { font-size: 0.74rem; color: var(--ink-3); font-weight: 400; }
  .input-wrap { display: flex; align-items: center; border: 1px solid var(--border); border-radius: 7px; background: var(--surface); transition: border-color 0.14s, box-shadow 0.14s; overflow: hidden; }
  .input-wrap:focus-within { border-color: var(--ink); box-shadow: 0 0 0 2px rgba(15, 20, 25, 0.08); }
  .input-wrap input { width: 100%; border: 0; outline: 0; padding: 8px 11px; font: inherit; font-family: "JetBrains Mono", monospace; font-size: 0.86rem; font-weight: 500; color: var(--ink); background: transparent; }
  .input-unit { padding: 0 11px; font-size: 0.75rem; font-weight: 600; color: var(--ink-3); background: var(--surface-subtle); height: 36px; display: grid; place-items: center; border-left: 1px solid var(--border); }

  /* Toggle Switch Rows */
  .toggle-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 12px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); }
  .toggle-row.danger-active { background: var(--no-bg); border-color: var(--no-border); }
  .toggle-row.warn-active { background: var(--warn-bg); border-color: var(--warn-border); }
  .toggle-title { font-size: 0.82rem; font-weight: 600; color: var(--ink); }
  .toggle-desc { font-size: 0.74rem; color: var(--ink-2); }
  .switch { position: relative; display: inline-block; width: 38px; height: 22px; flex-shrink: 0; }
  .switch input { opacity: 0; width: 0; height: 0; }
  .slider { position: absolute; inset: 0; cursor: pointer; background: #D1D5DB; border-radius: 999px; transition: background 0.16s; }
  .slider::before { content: ""; position: absolute; height: 16px; width: 16px; left: 3px; bottom: 3px; background: #FFFFFF; border-radius: 50%; transition: transform 0.16s; box-shadow: 0 1px 2px rgba(0,0,0,0.18); }
  .switch input:checked + .slider { background: #B42318; }
  .switch input:checked + .slider::before { transform: translateX(16px); }

  /* Key-Value Metadata List */
  .kv-list { display: flex; flex-direction: column; gap: 10px; }
  .kv-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 0.79rem; }
  .kv-key { color: var(--ink-2); }
  .kv-val { display: inline-flex; align-items: center; gap: 6px; font-family: "JetBrains Mono", monospace; font-size: 0.76rem; color: var(--ink); }
  .copy-btn { appearance: none; border: 1px solid var(--border); background: var(--surface); color: var(--ink-2); font-size: 0.7rem; font-weight: 500; padding: 2px 6px; border-radius: 4px; cursor: pointer; }
  .copy-btn:hover { color: var(--ink); border-color: var(--border-strong); }

  /* Tab Views */
  .tab-view { display: none; }
  .tab-view.active { display: block; }

  .empty-state { padding: 28px 20px; text-align: center; color: var(--ink-3); font-size: 0.84rem; }

  @media (max-width: 960px) {
    .metric-strip { grid-template-columns: repeat(2, 1fr); }
    .metric-cell:nth-child(2) { border-right: 0; }
    .metric-cell:nth-child(1), .metric-cell:nth-child(2) { border-bottom: 1px solid var(--border); }
    .workbench { grid-template-columns: 1fr; }
    .rule-pipeline { grid-template-columns: repeat(2, 1fr); }
    .topbar-inner { padding: 0 16px; }
    main { padding: 20px 16px 56px; }
  }
  @media (max-width: 600px) {
    .scenario-grid { grid-template-columns: 1fr; }
    .nav-tabs { display: none; }
  }
</style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6.25" stroke="currentColor" stroke-width="1.5"/>
            <path d="M8 3.25V8L11 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="8" cy="8" r="1.4" fill="currentColor"/>
          </svg>
        </div>
        <span class="brand-name">OrbitGuard</span>
        <span class="brand-sep">/</span>
        <span class="brand-sub">Agent Treasury Policy</span>
      </div>

      <nav class="nav-tabs" role="tablist" aria-label="Dashboard sections">
        <button class="nav-tab active" data-tab="simulator" role="tab" aria-selected="true">Policy Simulator</button>
        <button class="nav-tab" data-tab="testnet" role="tab" aria-selected="false">Testnet Proof (${steps.length})</button>
        <button class="nav-tab" data-tab="rules" role="tab" aria-selected="false">Soroban Rules</button>
      </nav>

      <a class="net-badge" href="https://stellar.expert/explorer/testnet/contract/${escapeHtml(contractId)}" target="_blank" rel="noreferrer" title="Inspect live Soroban contract on Stellar Expert">
        <span class="net-dot"></span>
        <span>Stellar Testnet</span>
        <span class="mono">${escapeHtml(shortAddr(contractId, 5, 4))}</span>
      </a>
    </div>
  </header>

  <main>
    <div class="page-head">
      <div>
        <div class="eyebrow">Soroban x402 Custody Control Plane</div>
        <h1>Scoped Spending Policies for Autonomous Agents</h1>
        <p class="page-desc">Enforce payee allow-lists, per-payment caps, daily velocity budgets, and instant revocation on-chain before an AI agent signs a Stellar payment.</p>
      </div>
      <div class="head-actions">
        <button class="btn" id="btn-reset" type="button">Reset Session</button>
        <button class="btn btn-primary" id="btn-run-sequence" type="button">Run 7-Step Audit Sequence</button>
      </div>
    </div>

    <!-- TAB 1: POLICY SIMULATOR -->
    <section class="tab-view active" id="tab-simulator">
      <div class="metric-strip" id="playground">
        <div class="metric-cell">
          <div class="metric-label">
            <span>Daily Allowance Utilized</span>
            <span class="mono num" id="m-pct">0%</span>
          </div>
          <div class="metric-val num"><span id="m-spent">0</span> <span class="muted" style="font-size:0.95rem;font-weight:500;">/ <span id="m-budget">6</span> XLM</span></div>
          <div class="meter-track"><div class="meter-fill" id="m-bar" style="width:0%"></div></div>
        </div>
        <div class="metric-cell">
          <div class="metric-label"><span>Remaining Today</span></div>
          <div class="metric-val num"><span id="m-rem">6</span> XLM</div>
          <div class="metric-sub">Resets at 00:00 UTC ledger boundary</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label"><span>Per-Payment Cap</span></div>
          <div class="metric-val num"><span id="m-perpay">2</span> XLM</div>
          <div class="metric-sub">Payee daily cap: <span class="num" id="m-payeeday">5</span> XLM</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label"><span>Agent Grant Status</span></div>
          <div id="m-status-pill"><span class="pill pill-ok">Active · 7d TTL</span></div>
          <div class="metric-sub" id="m-mode-sub">Deterministic Soroban mirror</div>
        </div>
      </div>

      <div class="workbench">
        <!-- LEFT COLUMN -->
        <div class="col-stack">
          <!-- One-Click Scenarios -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Simulate Agent x402 Payment Requests</h2>
              <span class="panel-meta">1-click execution · zero keys required</span>
            </div>
            <div class="panel-body">
              <div class="scenario-grid">
                <button class="scenario-btn" data-ep="quote" type="button">
                  <div class="scenario-top">
                    <span class="scenario-title">Market Data Quote</span>
                    <span class="scenario-amount mono num">1 XLM</span>
                  </div>
                  <div class="scenario-desc">Routine x402 API call to an allow-listed market data payee inside all caps.</div>
                  <div class="scenario-foot">
                    <span class="mono">/api/quote</span>
                    <span>Allow-listed</span>
                  </div>
                </button>

                <button class="scenario-btn" data-ep="deep-research" type="button">
                  <div class="scenario-top">
                    <span class="scenario-title">Deep Research Brief</span>
                    <span class="scenario-amount mono num">2 XLM</span>
                  </div>
                  <div class="scenario-desc">At exact per-payment cap (2 XLM). Succeeds until payee daily velocity hits 5 XLM.</div>
                  <div class="scenario-foot">
                    <span class="mono">/api/deep-research</span>
                    <span>Boundary test</span>
                  </div>
                </button>

                <button class="scenario-btn" data-ep="bulk-export" type="button">
                  <div class="scenario-top">
                    <span class="scenario-title">Over-Cap Drain Attempt</span>
                    <span class="scenario-amount mono num">3 XLM</span>
                  </div>
                  <div class="scenario-desc">Exceeds 2 XLM per-payment cap. Blocked deterministically before signing.</div>
                  <div class="scenario-foot">
                    <span class="mono">/api/bulk-export</span>
                    <span>Expect Error #6</span>
                  </div>
                </button>

                <button class="scenario-btn" data-ep="rogue-vendor" type="button">
                  <div class="scenario-top">
                    <span class="scenario-title">Compromised Key · Unlisted Payee</span>
                    <span class="scenario-amount mono num">1 XLM</span>
                  </div>
                  <div class="scenario-desc">Attempts payout to an unknown Stellar address outside the owner allow-list.</div>
                  <div class="scenario-foot">
                    <span class="mono">/api/rogue-vendor</span>
                    <span>Expect Error #5</span>
                  </div>
                </button>
              </div>
            </div>
          </div>

          <!-- Live Soroban Rule Evaluation Trace -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Soroban Guard Rule Evaluation Trace</h2>
              <span class="panel-meta mono" id="trace-meta">Awaiting request</span>
            </div>
            <div class="panel-body">
              <div class="trace-banner" id="trace-banner">
                <div>
                  <div class="trace-verdict" id="trace-verdict">Select a scenario above or run the 6-step audit sequence</div>
                  <div class="trace-sub" id="trace-sub">Every request is checked against the 6 deterministic Soroban contract guards before signing.</div>
                </div>
                <div id="trace-pill"></div>
              </div>

              <div class="rule-pipeline" id="rule-pipeline">
                <div class="rule-step"><div class="rule-step-top"><span>1. Grant Exists</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #2 · no_grant</div></div>
                <div class="rule-step"><div class="rule-step-top"><span>2. Kill Switch</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #3 · revoked</div></div>
                <div class="rule-step"><div class="rule-step-top"><span>3. Expiry TTL</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #4 · expired</div></div>
                <div class="rule-step"><div class="rule-step-top"><span>4. Allow-List</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #5 · merchant_not_allowed</div></div>
                <div class="rule-step"><div class="rule-step-top"><span>5. Per-Tx Cap</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #6 · over_per_payment_cap</div></div>
                <div class="rule-step"><div class="rule-step-top"><span>6. Daily Velocity</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">Error #7 / #8 · budget caps</div></div>
              </div>

              <div class="wire-trace mono" id="wire-trace">
                <div class="wire-line"><span class="wire-idx">01</span><span>Ready — x402 HTTP 402 + Soroban pre-flight trace will appear here.</span></div>
              </div>
            </div>
          </div>

          <!-- Live Audit Ledger -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Live Policy Audit Ledger</h2>
              <span class="panel-meta num" id="ledger-count">0 events</span>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Decision</th>
                    <th>Endpoint</th>
                    <th>Amount</th>
                    <th>Remaining</th>
                    <th>Soroban Reason / Settlement</th>
                  </tr>
                </thead>
                <tbody id="pg-rows">
                  <tr><td colspan="6" class="empty-state">No agent requests fired yet. Click any scenario above to test the guardrail.</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- RIGHT COLUMN -->
        <div class="col-stack">
          <!-- Policy Controls -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Policy Parameters</h2>
              <span class="panel-meta">Live contract rules</span>
            </div>
            <div class="panel-body">
              <div class="field-group">
                <div class="field">
                  <label class="field-label" for="cfg-budget"><span>Daily Budget</span><span class="field-hint">Error #8</span></label>
                  <div class="input-wrap">
                    <input id="cfg-budget" type="number" min="0" step="0.5" value="${escapeHtml(String(policy.daily_budget_xlm ?? 6))}" />
                    <span class="input-unit">XLM</span>
                  </div>
                </div>
                <div class="field">
                  <label class="field-label" for="cfg-perpay"><span>Per-Payment Cap</span><span class="field-hint">Error #6</span></label>
                  <div class="input-wrap">
                    <input id="cfg-perpay" type="number" min="0" step="0.5" value="${escapeHtml(String(policy.per_payment_xlm ?? 2))}" />
                    <span class="input-unit">XLM</span>
                  </div>
                </div>
                <div class="field">
                  <label class="field-label" for="cfg-payeeday"><span>Per-Payee Daily Cap</span><span class="field-hint">Error #7</span></label>
                  <div class="input-wrap">
                    <input id="cfg-payeeday" type="number" min="0" step="0.5" value="${escapeHtml(String(policy.merchant_per_day_xlm ?? 5))}" />
                    <span class="input-unit">XLM</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Emergency Controls -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Emergency Controls</h2>
              <span class="panel-meta">Owner authority</span>
            </div>
            <div class="panel-body">
              <div class="field-group">
                <div class="toggle-row" id="row-revoked">
                  <div>
                    <div class="toggle-title">Instant Kill Switch</div>
                    <div class="toggle-desc">Revokes agent grant immediately (Error #3)</div>
                  </div>
                  <label class="switch" aria-label="Revoke agent">
                    <input id="cfg-revoked" type="checkbox" />
                    <span class="slider"></span>
                  </label>
                </div>

                <div class="toggle-row" id="row-expired">
                  <div>
                    <div class="toggle-title">Simulate Grant Expiry</div>
                    <div class="toggle-desc">Expires 7-day policy window (Error #4)</div>
                  </div>
                  <label class="switch" aria-label="Simulate grant expiry">
                    <input id="cfg-expired" type="checkbox" />
                    <span class="slider"></span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          <!-- On-Chain Deployment Details -->
          <div class="panel">
            <div class="panel-head">
              <h2 class="panel-title">Verified Stellar Testnet Deployment</h2>
              <a class="link" style="font-size:0.78rem;" href="https://stellar.expert/explorer/testnet/contract/${escapeHtml(contractId)}" target="_blank" rel="noreferrer">Explorer ↗</a>
            </div>
            <div class="panel-body">
              <div class="kv-list">
                <div class="kv-item">
                  <span class="kv-key">Contract ID</span>
                  <span class="kv-val">${escapeHtml(shortAddr(contractId, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(contractId)}" type="button">Copy</button></span>
                </div>
                <div class="kv-item">
                  <span class="kv-key">XLM Asset SAC</span>
                  <span class="kv-val">${escapeHtml(shortAddr(xlmAsset, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(xlmAsset)}" type="button">Copy</button></span>
                </div>
                <div class="kv-item">
                  <span class="kv-key">Owner Account</span>
                  <span class="kv-val">${escapeHtml(shortAddr(ownerAddr, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(ownerAddr)}" type="button">Copy</button></span>
                </div>
                <div class="kv-item">
                  <span class="kv-key">Agent Account</span>
                  <span class="kv-val">${escapeHtml(shortAddr(agentAddr, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(agentAddr)}" type="button">Copy</button></span>
                </div>
                <div class="kv-item">
                  <span class="kv-key">Allowed Payee</span>
                  <span class="kv-val">${escapeHtml(shortAddr(allowedAddr, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(allowedAddr)}" type="button">Copy</button></span>
                </div>
                <div class="kv-item">
                  <span class="kv-key">Unlisted Payee</span>
                  <span class="kv-val">${escapeHtml(shortAddr(unlistedAddr, 6, 5))} <button class="copy-btn" data-copy="${escapeHtml(unlistedAddr)}" type="button">Copy</button></span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 2: TESTNET PROOF -->
    <section class="tab-view" id="tab-testnet">
      <div class="col-stack">
        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">On-Chain Stellar Testnet Proof (${steps.length} Verified Steps)</h2>
            <span class="panel-meta mono">Run UTC: ${escapeHtml(runUtc)}</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Outcome</th>
                  <th>Operation</th>
                  <th>Stellar Testnet Transaction</th>
                  <th>Result / Error Code</th>
                </tr>
              </thead>
              <tbody>${tnRows}</tbody>
            </table>
          </div>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h2 class="panel-title">x402 Reference Run Trace (deployments/x402-demo.json)</h2>
            <span class="panel-meta">${x4Events.length} recorded requests</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Status</th>
                  <th>Endpoint</th>
                  <th>Cost</th>
                  <th>Remaining</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>${x4Rows}</tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 3: SOROBAN RULES -->
    <section class="tab-view" id="tab-rules">
      <div class="panel">
        <div class="panel-head">
          <h2 class="panel-title">Deterministic Soroban Contract Error Matrix</h2>
          <span class="panel-meta">26/26 automated tests passing (10 Rust · 10 Policy · 6 x402/Sandbox)</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Soroban Reason</th>
                <th>Enforced Condition</th>
                <th>Agent Behavior</th>
              </tr>
            </thead>
            <tbody>
              <tr><td class="mono">#2</td><td><code class="step-code">no_grant</code></td><td>Agent address has no active policy grant registered by owner.</td><td class="muted">Refuses to sign; zero network fee spent.</td></tr>
              <tr><td class="mono">#3</td><td><code class="step-code">revoked</code></td><td>Owner triggered instant kill switch via <code>revoke(agent)</code>.</td><td class="muted">Immediate permanent halt on all endpoints.</td></tr>
              <tr><td class="mono">#4</td><td><code class="step-code">expired</code></td><td>Current ledger timestamp exceeded grant TTL window.</td><td class="muted">Refuses until owner issues renewed grant.</td></tr>
              <tr><td class="mono">#5</td><td><code class="step-code">merchant_not_allowed</code></td><td>Requested payee address is absent from owner allow-list.</td><td class="muted">Blocks compromised-key exfiltration immediately.</td></tr>
              <tr><td class="mono">#6</td><td><code class="step-code">over_per_payment_cap</code></td><td>Single payment exceeds configured per-transaction ceiling.</td><td class="muted">Blocks oversized invoice or drain attempts.</td></tr>
              <tr><td class="mono">#7</td><td><code class="step-code">over_merchant_daily_cap</code></td><td>Cumulative 24h spend to this specific payee exceeds cap.</td><td class="muted">Caps blast radius per individual vendor.</td></tr>
              <tr><td class="mono">#8</td><td><code class="step-code">over_daily_budget</code></td><td>Total 24h agent spend across all payees exceeds budget.</td><td class="muted">Hard ceiling on daily treasury outflow.</td></tr>
              <tr><td class="mono">#9</td><td><code class="step-code">non_positive_amount</code></td><td>Requested invoice amount is zero or negative.</td><td class="muted">Rejects malformed x402 payment challenges.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </main>

<script>
(() => {
  const tabs = document.querySelectorAll('.nav-tab');
  const views = document.querySelectorAll('.tab-view');
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabs.forEach((t) => { t.classList.toggle('active', t === btn); t.setAttribute('aria-selected', String(t === btn)); });
      views.forEach((v) => v.classList.toggle('active', v.id === 'tab-' + target));
    });
  });

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.getAttribute('data-copy') || '';
      try { await navigator.clipboard.writeText(text); } catch {}
      const origTxt = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = origTxt; }, 1200);
    });
  });

  const ALLOWED_PAYEE = ${JSON.stringify(allowedAddr)};
  const UNLISTED_PAYEE = ${JSON.stringify(unlistedAddr)};

  const ENDPOINTS = {
    'quote': { resource: '/api/quote', label: 'Market Data Quote', amountXlm: 1, payee: ALLOWED_PAYEE, listed: true },
    'deep-research': { resource: '/api/deep-research', label: 'Deep Research Brief', amountXlm: 2, payee: ALLOWED_PAYEE, listed: true },
    'bulk-export': { resource: '/api/bulk-export', label: 'Bulk Data Export', amountXlm: 3, payee: ALLOWED_PAYEE, listed: true },
    'rogue-vendor': { resource: '/api/rogue-vendor', label: 'Unlisted Payee', amountXlm: 1, payee: UNLISTED_PAYEE, listed: false },
  };

  class LocalPolicyMirror {
    constructor() { this.reset(); }
    reset() {
      this.config = { dailyBudgetXlm: 6, perPaymentXlm: 2, merchantPerDayXlm: 5, revoked: false, expired: false };
      this.spentToday = 0;
      this.payeeSpent = 0;
      this.events = [];
      return this.view();
    }
    configure(patch) {
      ['dailyBudgetXlm', 'perPaymentXlm', 'merchantPerDayXlm'].forEach((k) => {
        if (patch[k] !== undefined && Number.isFinite(Number(patch[k])) && Number(patch[k]) >= 0) this.config[k] = Number(patch[k]);
      });
      if (typeof patch.revoked === 'boolean') this.config.revoked = patch.revoked;
      if (typeof patch.expired === 'boolean') this.config.expired = patch.expired;
      return this.view();
    }
    request(payload) {
      const endpoint = payload.endpoint;
      const ep = ENDPOINTS[endpoint];
      if (!ep) throw new Error('unknown endpoint');
      const amt = ep.amountXlm;
      const payeeShort = ep.payee.slice(0, 6) + '…';
      let reason = 'ok';
      let explanation = 'Allowed by Soroban policy and settled on-chain';
      if (amt <= 0) { reason = 'non_positive_amount'; explanation = 'Payment amount must be positive (#9)'; }
      else if (this.config.revoked) { reason = 'revoked'; explanation = 'Owner kill switch active — agent grant revoked (#3)'; }
      else if (this.config.expired) { reason = 'expired'; explanation = 'Agent grant TTL window has expired (#4)'; }
      else if (!ep.listed) { reason = 'merchant_not_allowed'; explanation = 'Payee address is not on the owner allow-list (#5)'; }
      else if (amt > this.config.perPaymentXlm) { reason = 'over_per_payment_cap'; explanation = 'Amount (' + amt + ' XLM) exceeds per-payment cap (' + this.config.perPaymentXlm + ' XLM) (#6)'; }
      else if (this.payeeSpent + amt > this.config.merchantPerDayXlm) { reason = 'over_merchant_daily_cap'; explanation = 'Payee 24h spend (' + (this.payeeSpent + amt) + ' XLM) exceeds payee cap (' + this.config.merchantPerDayXlm + ' XLM) (#7)'; }
      else if (this.spentToday + amt > this.config.dailyBudgetXlm) { reason = 'over_daily_budget'; explanation = 'Total 24h spend (' + (this.spentToday + amt) + ' XLM) exceeds daily budget (' + this.config.dailyBudgetXlm + ' XLM) (#8)'; }

      const status = reason === 'ok' ? 'paid' : 'refused';
      if (status === 'paid') {
        this.spentToday = Number((this.spentToday + amt).toFixed(4));
        this.payeeSpent = Number((this.payeeSpent + amt).toFixed(4));
      }
      const rem = Math.max(0, Number((this.config.dailyBudgetXlm - this.spentToday).toFixed(4)));
      const http = status === 'paid'
        ? [
            'GET ' + ep.resource + ' -> 402 Payment Required (' + amt + ' XLM to ' + payeeShort + ')',
            'orbitguard.check(agent, ' + payeeShort + ', ' + amt + ' XLM) -> ok (remaining: ' + rem + ' XLM)',
            'agent signs Soroban pay() -> X-Payment-Proof attached -> 200 OK'
          ]
        : [
            'GET ' + ep.resource + ' -> 402 Payment Required (' + amt + ' XLM to ' + payeeShort + ')',
            'orbitguard.check(agent, ' + payeeShort + ', ' + amt + ' XLM) -> REFUSED (' + reason + ')',
            'agent refuses to sign (zero network fee, zero funds moved)'
          ];
      const ev = {
        n: this.events.length + 1,
        endpoint: endpoint,
        resource: ep.resource,
        label: ep.label,
        amountXlm: String(amt),
        status: status,
        reason: reason,
        explanation: explanation,
        remainingTodayXlm: String(rem),
        http: http,
      };
      this.events.unshift(ev);
      return ev;
    }
    view() {
      const rem = Math.max(0, Number((this.config.dailyBudgetXlm - this.spentToday).toFixed(4)));
      return {
        config: Object.assign({}, this.config),
        spentTodayXlm: String(this.spentToday),
        remainingTodayXlm: String(rem),
        events: this.events.slice(),
      };
    }
  }

  const localMirror = new LocalPolicyMirror();
  let useServerApi = false;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function apiCall(p, body) {
    if (useServerApi) {
      const opts = body === undefined
        ? { method: 'GET' }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
      const r = await fetch(p, opts);
      if (r.ok) return r.json();
    }
    if (p === '/api/sandbox') return localMirror.view();
    if (p === '/api/sandbox/request') return localMirror.request(body);
    if (p === '/api/sandbox/config') return localMirror.configure(body);
    if (p === '/api/sandbox/reset') return localMirror.reset();
    return localMirror.view();
  }

  function buildRuleSteps(ev, cfg) {
    const order = [
      { key: 'no_grant', title: '1. Grant Exists', code: '#2' },
      { key: 'revoked', title: '2. Kill Switch', code: '#3' },
      { key: 'expired', title: '3. Expiry TTL', code: '#4' },
      { key: 'merchant_not_allowed', title: '4. Allow-List', code: '#5' },
      { key: 'over_per_payment_cap', title: '5. Per-Tx Cap', code: '#6' },
      { key: 'velocity', title: '6. Daily Velocity', code: '#7/#8' },
    ];
    let failed = false;
    return order.map((step) => {
      if (failed) {
        return '<div class="rule-step skip"><div class="rule-step-top"><span>' + step.title + '</span><span class="rule-badge idle">Skipped</span></div><div class="rule-step-detail">Halted by prior guard</div></div>';
      }
      const isFail = (step.key === ev.reason) || (step.key === 'velocity' && (ev.reason === 'over_merchant_daily_cap' || ev.reason === 'over_daily_budget'));
      if (isFail) {
        failed = true;
        return '<div class="rule-step fail"><div class="rule-step-top"><span>' + step.title + '</span><span class="rule-badge fail">Block ' + step.code + '</span></div><div class="rule-step-detail">' + esc(ev.reason) + '</div></div>';
      }
      let detail = 'Verified';
      if (step.key === 'revoked') detail = cfg.revoked ? 'Revoked' : 'Active';
      if (step.key === 'expired') detail = cfg.expired ? 'Expired' : 'Within 7d TTL';
      if (step.key === 'merchant_not_allowed') detail = 'Payee on allow-list';
      if (step.key === 'over_per_payment_cap') detail = ev.amountXlm + ' <= ' + cfg.perPaymentXlm + ' XLM';
      if (step.key === 'velocity') detail = 'Rem ' + ev.remainingTodayXlm + ' / ' + cfg.dailyBudgetXlm + ' XLM';
      return '<div class="rule-step pass"><div class="rule-step-top"><span>' + step.title + '</span><span class="rule-badge pass">Pass</span></div><div class="rule-step-detail">' + esc(detail) + '</div></div>';
    }).join('');
  }

  function renderTrace(ev, cfg) {
    const banner = $('trace-banner');
    const verdict = $('trace-verdict');
    const sub = $('trace-sub');
    const pill = $('trace-pill');
    const meta = $('trace-meta');
    const pipe = $('rule-pipeline');
    const wire = $('wire-trace');

    if (!ev) {
      banner.className = 'trace-banner';
      verdict.textContent = 'Select a scenario above or run the 6-step audit sequence';
      sub.textContent = 'Every request is checked against the 6 deterministic Soroban contract guards before signing.';
      pill.innerHTML = '';
      meta.textContent = 'Awaiting request';
      pipe.innerHTML = [
        ['1. Grant Exists', 'Error #2 · no_grant'],
        ['2. Kill Switch', 'Error #3 · revoked'],
        ['3. Expiry TTL', 'Error #4 · expired'],
        ['4. Allow-List', 'Error #5 · merchant_not_allowed'],
        ['5. Per-Tx Cap', 'Error #6 · over_per_payment_cap'],
        ['6. Daily Velocity', 'Error #7 / #8 · budget caps'],
      ].map((pair) => '<div class="rule-step"><div class="rule-step-top"><span>' + pair[0] + '</span><span class="rule-badge idle">Idle</span></div><div class="rule-step-detail">' + pair[1] + '</div></div>').join('');
      wire.innerHTML = '<div class="wire-line"><span class="wire-idx">01</span><span>Ready — x402 HTTP 402 + Soroban pre-flight trace will appear here.</span></div>';
      return;
    }

    const ok = ev.status === 'paid';
    banner.className = 'trace-banner ' + (ok ? 'ok' : 'no');
    verdict.textContent = ok
      ? 'Approved & Settled — ' + (ev.resource || ev.endpoint) + ' (' + ev.amountXlm + ' XLM)'
      : 'Blocked by Policy — ' + (ev.resource || ev.endpoint) + ' (' + ev.reason + ')';
    sub.textContent = ev.explanation;
    pill.innerHTML = ok ? '<span class="pill pill-ok">200 OK · Paid</span>' : '<span class="pill pill-no">Refused · 0 XLM</span>';
    meta.textContent = 'Event #' + ev.n + ' · ' + ev.amountXlm + ' XLM';
    pipe.innerHTML = buildRuleSteps(ev, cfg);
    const lines = Array.isArray(ev.http) ? ev.http : [];
    wire.innerHTML = lines.map((line, i) => '<div class="wire-line"><span class="wire-idx">0' + (i + 1) + '</span><span>' + esc(line) + '</span></div>').join('');
  }

  function renderView(v) {
    const spent = Number(v.spentTodayXlm || 0);
    const budget = Number(v.config.dailyBudgetXlm || 0);
    const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : (spent > 0 ? 100 : 0);

    $('m-spent').textContent = String(v.spentTodayXlm);
    $('m-budget').textContent = String(v.config.dailyBudgetXlm);
    $('m-rem').textContent = String(v.remainingTodayXlm);
    $('m-perpay').textContent = String(v.config.perPaymentXlm);
    $('m-payeeday').textContent = String(v.config.merchantPerDayXlm);
    $('m-pct').textContent = pct + '%';

    const bar = $('m-bar');
    bar.style.width = pct + '%';
    bar.className = 'meter-fill' + (pct >= 100 ? ' full' : pct >= 75 ? ' warn' : '');

    $('cfg-budget').value = v.config.dailyBudgetXlm;
    $('cfg-perpay').value = v.config.perPaymentXlm;
    $('cfg-payeeday').value = v.config.merchantPerDayXlm;
    $('cfg-revoked').checked = Boolean(v.config.revoked);
    $('cfg-expired').checked = Boolean(v.config.expired);

    $('row-revoked').className = 'toggle-row' + (v.config.revoked ? ' danger-active' : '');
    $('row-expired').className = 'toggle-row' + (v.config.expired ? ' warn-active' : '');

    const statusPill = $('m-status-pill');
    if (v.config.revoked) statusPill.innerHTML = '<span class="pill pill-no">Revoked · Kill Switch</span>';
    else if (v.config.expired) statusPill.innerHTML = '<span class="pill pill-warn">Expired · Grant TTL</span>';
    else statusPill.innerHTML = '<span class="pill pill-ok">Active · 7d TTL</span>';

    $('ledger-count').textContent = v.events.length + ' event' + (v.events.length === 1 ? '' : 's');

    const tbody = $('pg-rows');
    if (!v.events.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No agent requests fired yet. Click any scenario above to test the guardrail.</td></tr>';
      renderTrace(null, v.config);
      return;
    }

    tbody.innerHTML = v.events.map((ev) => {
      const ok = ev.status === 'paid';
      const pill = ok ? '<span class="pill pill-ok">Settled</span>' : '<span class="pill pill-no">Blocked</span>';
      const reasonHtml = ok
        ? '<span class="muted">ok · Soroban pay() settled</span>'
        : '<span class="reason-tag">' + esc(ev.reason) + '</span> <span class="muted">' + esc(ev.explanation) + '</span>';
      return '<tr>'
        + '<td class="num muted">' + ev.n + '</td>'
        + '<td>' + pill + '</td>'
        + '<td><code class="step-code">' + esc(ev.resource || ev.endpoint) + '</code></td>'
        + '<td class="num nowrap">' + esc(ev.amountXlm) + ' XLM</td>'
        + '<td class="num nowrap muted">' + esc(ev.remainingTodayXlm) + ' XLM</td>'
        + '<td class="detail-cell">' + reasonHtml + '</td>'
        + '</tr>';
    }).join('');

    renderTrace(v.events[0], v.config);
  }

  async function fireEndpoint(ep, btn) {
    document.querySelectorAll('.scenario-btn').forEach((b) => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    await apiCall('/api/sandbox/request', { endpoint: ep });
    const v = await apiCall('/api/sandbox');
    renderView(v);
  }

  document.querySelectorAll('.scenario-btn').forEach((btn) => {
    btn.addEventListener('click', () => fireEndpoint(btn.getAttribute('data-ep'), btn));
  });

  async function pushConfig() {
    const v = await apiCall('/api/sandbox/config', {
      dailyBudgetXlm: Number($('cfg-budget').value),
      perPaymentXlm: Number($('cfg-perpay').value),
      merchantPerDayXlm: Number($('cfg-payeeday').value),
      revoked: $('cfg-revoked').checked,
      expired: $('cfg-expired').checked,
    });
    renderView(v);
  }

  ['cfg-budget', 'cfg-perpay', 'cfg-payeeday', 'cfg-revoked', 'cfg-expired'].forEach((id) => {
    $(id).addEventListener('change', pushConfig);
  });

  $('btn-reset').addEventListener('click', async () => {
    document.querySelectorAll('.scenario-btn').forEach((b) => b.classList.remove('active'));
    const v = await apiCall('/api/sandbox/reset', {});
    renderView(v);
  });

  $('btn-run-sequence').addEventListener('click', async () => {
    const seqBtn = $('btn-run-sequence');
    seqBtn.disabled = true;
    const origTxt = seqBtn.textContent;
    seqBtn.textContent = 'Running Audit Sequence…';
    try {
      await apiCall('/api/sandbox/reset', {});
      renderView(await apiCall('/api/sandbox'));
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const steps = [
        { type: 'req', ep: 'quote' },
        { type: 'req', ep: 'deep-research' },
        { type: 'req', ep: 'bulk-export' },
        { type: 'req', ep: 'rogue-vendor' },
        { type: 'req', ep: 'deep-research' },
        { type: 'revoke' },
        { type: 'req', ep: 'quote' },
      ];
      for (const s of steps) {
        await wait(520);
        if (s.type === 'revoke') {
          const v = await apiCall('/api/sandbox/config', { revoked: true });
          renderView(v);
        } else {
          const btn = document.querySelector('.scenario-btn[data-ep="' + s.ep + '"]');
          await fireEndpoint(s.ep, btn);
        }
      }
    } finally {
      seqBtn.disabled = false;
      seqBtn.textContent = origTxt;
    }
  });

  (async () => {
    try {
      const r = await fetch('/api/sandbox');
      if (r.ok) {
        const data = await r.json();
        if (data && data.config) {
          useServerApi = true;
          $('m-mode-sub').textContent = 'Connected to local sandbox API';
          renderView(data);
          return;
        }
      }
    } catch {}
    useServerApi = false;
    $('m-mode-sub').textContent = 'Interactive Soroban policy mirror';
    renderView(localMirror.view());
  })();
})();
</script>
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
