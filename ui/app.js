const el = {
  statusCards: document.getElementById("statusCards"),
  balanceCurveMeta: document.getElementById("balanceCurveMeta"),
  tokenBalanceChart: document.getElementById("tokenBalanceChart"),
  balanceDateInput: document.getElementById("balanceDateInput"),
  balanceUnitSelect: document.getElementById("balanceUnitSelect"),
  balanceChart: document.getElementById("balanceChart"),
  balanceChartWrap: document.querySelector(".balance-chart-wrap"),
  balanceChartGrid: document.getElementById("balanceChartGrid"),
  balanceChartYAxis: document.getElementById("balanceChartYAxis"),
  balanceChartXAxis: document.getElementById("balanceChartXAxis"),
  balanceChartArea: document.getElementById("balanceChartArea"),
  balanceChartLine: document.getElementById("balanceChartLine"),
  balanceChartDots: document.getElementById("balanceChartDots"),
  balanceChartCursor: document.getElementById("balanceChartCursor"),
  balanceChartTooltip: document.getElementById("balanceChartTooltip"),
  balanceChartEmpty: document.getElementById("balanceChartEmpty"),
  balanceRangeDayBtn: document.getElementById("balanceRangeDayBtn"),
  balanceRangeWeekBtn: document.getElementById("balanceRangeWeekBtn"),
  tradeRows: document.getElementById("tradeRows"),
  eventRows: document.getElementById("eventRows"),
  watchRows: document.getElementById("watchRows"),
  positionRows: document.getElementById("positionRows"),
  holdingRows: document.getElementById("holdingRows"),
  solHolding: document.getElementById("solHolding"),
  tradeCounter: document.getElementById("tradeCounter"),
  eventCounter: document.getElementById("eventCounter"),
  watchCounter: document.getElementById("watchCounter"),
  positionCounter: document.getElementById("positionCounter"),
  holdingCounter: document.getElementById("holdingCounter"),
  copyWalletRows: document.getElementById("copyWalletRows"),
  copyWalletCounter: document.getElementById("copyWalletCounter"),
  priceFeedHealth: document.getElementById("priceFeedHealth"),
  tokenLookup: document.getElementById("tokenLookup"),
  rulesEditor: document.getElementById("rulesEditor"),
  saveBtn: document.getElementById("saveBtn"),
  copyWalletInput: document.getElementById("copyWalletInput"),
  addCopyWalletBtn: document.getElementById("addCopyWalletBtn"),
  langSelect: document.getElementById("langSelect"),
  tokenMintInput: document.getElementById("tokenMintInput"),
  queryTokenBtn: document.getElementById("queryTokenBtn"),
  diagnoseTokenBtn: document.getElementById("diagnoseTokenBtn"),
  agentChatLog: document.getElementById("agentChatLog"),
  agentChatInput: document.getElementById("agentChatInput"),
  agentChatSendBtn: document.getElementById("agentChatSendBtn"),
  saveStrategyBtn: document.getElementById("saveStrategyBtn"),
  overrideRows: document.getElementById("overrideRows"),
  cfgFixedBuySol: document.getElementById("cfgFixedBuySol"),
  cfgMinMarketCapUsd: document.getElementById("cfgMinMarketCapUsd"),
  cfgSlippageBps: document.getElementById("cfgSlippageBps"),
  cfgForceExitMarketCapUsd: document.getElementById("cfgForceExitMarketCapUsd"),
  cfgTakeProfit0Pct: document.getElementById("cfgTakeProfit0Pct"),
  cfgTakeProfit1Pct: document.getElementById("cfgTakeProfit1Pct"),
  cfgTakeProfit2Pct: document.getElementById("cfgTakeProfit2Pct"),
  cfgTrailingDrawdownPct: document.getElementById("cfgTrailingDrawdownPct"),
  cfgLowMcObserveMs: document.getElementById("cfgLowMcObserveMs"),
  cfgLowMcTriggerMarketCapUsd: document.getElementById("cfgLowMcTriggerMarketCapUsd"),
  cfgManualSelfTpMidTakeProfitPct: document.getElementById("cfgManualSelfTpMidTakeProfitPct"),
  cfgManualSelfTpHighTakeProfit1Pct: document.getElementById("cfgManualSelfTpHighTakeProfit1Pct"),
  cfgManualSelfTpHighTakeProfit2Pct: document.getElementById("cfgManualSelfTpHighTakeProfit2Pct")
};

const I18N = {
  zh: {
    app_title: "Solana 交易控制台",
    app_subtitle: "实时跟单监控与交易执行",
    token_input_ph: "输入代币 Mint 地址",
    query_btn: "查询",
    diagnose_btn: "诊断",
    copy_wallets_title: "跟单钱包",
    copy_wallet_input_ph: "输入要跟单的钱包地址",
    add_wallet_btn: "添加钱包",
    holdings_title: "链上持仓",
    recent_trades_title: "最近交易",
    recent_signals_title: "最近信号",
    watchlist_title: "观察列表",
    open_positions_title: "策略持仓",
    price_feed_title: "行情源健康",
    token_lookup_title: "代币查询",
    rules_editor_title: "规则编辑",
    save_rules_btn: "保存规则",
    col_wallet: "钱包",
    col_ppi: "正收益PPI",
    col_cov: "覆盖倍数",
    col_neg_rate: "负率",
    col_samples: "样本数",
    col_action: "操作",
    col_mint: "Mint",
    col_amount: "数量",
    col_decimals: "精度",
    col_token_name: "代币",
    col_price: "价格",
    col_value: "价值",
    col_time: "时间",
    col_type: "类型",
    col_result: "结果",
    col_sol: "SOL",
    col_token: "代币",
    col_target_mcap: "目标市值",
    col_added: "加入时间",
    col_reason: "原因",
    col_entry_mcap: "建仓市值",
    col_sold: "已卖出",
    col_trailing: "动态止盈",
    remove_btn: "删除",
    sell_half_btn: "卖出50%",
    sell_all_btn: "全卖",
    kv_last_source: "最近来源",
    kv_last_success: "最近成功",
    kv_last_error_source: "最近报错来源",
    kv_last_error: "最近报错",
    kv_wallet: "钱包",
    kv_sol_balance: "SOL余额",
    kv_total_value: "持仓估值",
    kv_status: "状态",
    kv_no_query: "尚未查询",
    kv_mint: "Mint",
    kv_price_usd: "美元价格",
    kv_mcap_usd: "市值(USD)",
    kv_source: "来源",
    kv_liquidity_usd: "流动性(USD)",
    kv_volume24h_usd: "24小时交易额(USD)",
    msg_save_ok: "已保存",
    msg_save_fail: "保存失败",
    msg_need_wallet: "请先输入钱包地址。",
    msg_add_wallet_fail: "添加钱包失败",
    msg_remove_wallet_fail: "删除钱包失败",
    msg_need_token: "请先输入代币 Mint。",
    msg_query_fail: "代币查询失败",
    msg_diagnose_fail: "诊断失败",
    msg_sell_confirm: "确认卖出该持仓吗？",
    msg_sell_fail: "卖出失败",
    msg_sell_success: "卖出已提交"
    ,
    msg_copy_mint_ok: "地址已复制",
    msg_copy_mint_fail: "复制失败，请手动复制"
  },
  en: {
    app_title: "Solana Trader Desk",
    app_subtitle: "Live copy strategy monitor and execution control",
    token_input_ph: "Token mint address",
    query_btn: "Query",
    diagnose_btn: "Diagnose",
    copy_wallets_title: "Copy Wallets",
    copy_wallet_input_ph: "Smart wallet address to follow",
    add_wallet_btn: "Add Wallet",
    holdings_title: "On-chain Holdings",
    recent_trades_title: "Recent Trades",
    recent_signals_title: "Recent Signals",
    watchlist_title: "Watchlist",
    open_positions_title: "Open Positions",
    balance_curve_title: "Wallet Balance Curve",
    price_feed_title: "Price Feed Health",
    token_lookup_title: "Token Lookup",
    rules_editor_title: "Rules Editor",
    save_rules_btn: "Save Rules",
    col_wallet: "Wallet",
    col_ppi: "PPI+",
    col_cov: "Coverage",
    col_neg_rate: "Neg%",
    col_samples: "Samples",
    col_action: "Action",
    col_mint: "Mint",
    col_amount: "Amount",
    col_decimals: "Decimals",
    col_token_name: "Token",
    col_price: "Price",
    col_value: "Value",
    col_time: "Time",
    col_type: "Type",
    col_result: "Result",
    col_sol: "SOL",
    col_token: "Token",
    col_target_mcap: "Target MCap",
    col_added: "Added",
    col_reason: "Reason",
    col_entry_mcap: "Entry MCap",
    col_sold: "Sold",
    col_trailing: "Trailing",
    remove_btn: "Remove",
    sell_half_btn: "Sell 50%",
    sell_all_btn: "Sell 100%",
    kv_last_source: "Last Source",
    kv_last_success: "Last Success",
    kv_last_error_source: "Last Error Source",
    kv_last_error: "Last Error",
    kv_wallet: "Wallet",
    kv_sol_balance: "SOL Balance",
    kv_total_value: "Holding Value",
    kv_range: "Range",
    kv_current_balance: "Current Balance",
    kv_balance_change: "Change",
    kv_status: "Status",
    kv_no_query: "No query yet",
    kv_mint: "Mint",
    kv_price_usd: "Price USD",
    kv_mcap_usd: "Market Cap USD",
    kv_source: "Source",
    kv_liquidity_usd: "Liquidity USD",
    kv_volume24h_usd: "24h Vol USD",
    msg_save_ok: "Saved",
    msg_save_fail: "Save failed",
    msg_need_wallet: "Input wallet address first.",
    msg_add_wallet_fail: "Add wallet failed",
    msg_remove_wallet_fail: "Remove wallet failed",
    msg_need_token: "Input token mint first.",
    msg_query_fail: "Token query failed",
    msg_diagnose_fail: "Diagnose failed",
    msg_sell_confirm: "Confirm selling this holding?",
    msg_sell_fail: "Sell failed",
    msg_sell_success: "Sell submitted",
    msg_copy_mint_ok: "Address copied",
    msg_copy_mint_fail: "Copy failed, please copy manually"
  }
};

let currentLang = localStorage.getItem("ui_lang") || "zh";
if (!I18N[currentLang]) currentLang = "zh";
let selectedBalanceRange = "day";
let selectedBalanceUnit = localStorage.getItem("balance_unit") || "usd";
const nowLocal = new Date();
const selectedDateDefault = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, "0")}-${String(
  nowLocal.getDate()
).padStart(2, "0")}`;
let selectedBalanceDate = selectedDateDefault;
let latestRules = null;
let balanceChartState = null;
let balanceZoomStart = 0;
let balanceZoomEnd = 1;
let isBalancePanning = false;
let balancePanStartX = 0;
let balancePanStartZoom = [0, 1];
let balanceHistoryCache = null;
let balanceBucketMinLoaded = null;
let chatBusy = false;
const TOKEN_LINE_COLORS = ["#5a7da8", "#6a9f89", "#7f8b96", "#4f6f8a", "#7a8b64", "#7c7d9c", "#8f938c"];

function t(key) {
  return I18N[currentLang]?.[key] ?? I18N.en[key] ?? key;
}

function applyI18n() {
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    const key = node.getAttribute("data-i18n");
    node.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    const key = node.getAttribute("data-i18n-placeholder");
    node.setAttribute("placeholder", t(key));
  });
  if (el.langSelect) {
    el.langSelect.value = currentLang;
  }
}

function fmtDate(ts) {
  if (!ts) return "-";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString();
}

function fmtNum(v, digits = 4) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function short(v, n = 8) {
  if (!v) return "-";
  const s = String(v);
  if (s.length <= n * 2 + 2) return s;
  return `${s.slice(0, n)}...${s.slice(-n)}`;
}

function card(key, value, cls = "") {
  return `<div class="card"><div class="k">${key}</div><div class="v ${cls}">${value}</div></div>`;
}

function kvItem(k, v) {
  return `<div class="item"><div class="key">${k}</div><div>${v}</div></div>`;
}

async function fetchJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
  return res.json();
}

async function fetchJsonWithTimeout(url, timeoutMs = 25000, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchJson(url, { ...(init || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function renderStatus(s) {
  el.statusCards.innerHTML = [
    card("Wallet", short(s.wallet, 10)),
    card("Mode", s.dryRun ? "DRY RUN" : "LIVE", s.dryRun ? "down" : "up"),
    card("Monitor Wallets", fmtNum(s.monitorWalletCount, 0)),
    card("Poll Interval", `${fmtNum(s.pollIntervalMs, 0)} ms`),
    card("Events", fmtNum(s.eventCount, 0)),
    card("Trades", fmtNum(s.tradeCount, 0)),
    card("Started", fmtDate(s.startedAt))
  ].join("");

  const pf = s.priceFeed || {};
  el.priceFeedHealth.innerHTML = [
    kvItem(t("kv_last_source"), pf.lastSource || "-"),
    kvItem(t("kv_last_success"), fmtDate(pf.lastSuccessAt)),
    kvItem(t("kv_last_error_source"), pf.lastError?.source || "-"),
    kvItem(t("kv_last_error"), pf.lastError?.message || "-")
  ].join("");
}

function renderTrades(trades) {
  el.tradeCounter.textContent = String(trades.length);
  el.tradeRows.innerHTML = trades
    .slice()
    .reverse()
    .map((t) => {
      const ok = String(t.type || "").includes("error") ? "down" : "up";
      const mint = t.mint || t.result?.outputMint || t.result?.inputMint || "-";
      const result = t.error ? short(t.error, 20) : short(t.result?.signature || t.result?.provider || "ok", 16);
      return `<tr>
        <td>${fmtDate(t.timestamp)}</td>
        <td class="${ok}">${t.type || "-"}</td>
        <td>${short(mint, 7)}</td>
        <td>${result}</td>
      </tr>`;
    })
    .join("");
}

function renderEvents(events) {
  el.eventCounter.textContent = String(events.length);
  el.eventRows.innerHTML = events
    .slice()
    .reverse()
    .map((e) => {
      const mint = e.tokenDiffs?.[0]?.mint || "-";
      return `<tr>
        <td>${fmtDate(e.timestamp)}</td>
        <td>${short(e.wallet, 7)}</td>
        <td class="${Number(e.solSpentSol || 0) > 0 ? "down" : ""}">${fmtNum(e.solSpentSol, 6)}</td>
        <td>${short(mint, 7)}</td>
      </tr>`;
    })
    .join("");
}

function renderRuntime(rt) {
  const watch = rt.watchlist || [];
  const positions = rt.positions || [];
  el.watchCounter.textContent = String(watch.length);
  el.positionCounter.textContent = String(positions.length);

  el.watchRows.innerHTML = watch
    .map(
      (w) => `<tr>
      <td>${short(w.mint, 7)}</td>
      <td>${fmtNum(w.targetMarketCapUsd, 2)}</td>
      <td>${fmtDate(w.addedAt)}</td>
      <td>${short(w.reason, 18)}</td>
    </tr>`
    )
    .join("");

  el.positionRows.innerHTML = positions
    .map(
      (p) => `<tr>
      <td>${short(p.mint, 7)}</td>
      <td>${fmtNum(p.entryMarketCapUsd, 2)}</td>
      <td>${fmtNum((p.soldFraction || 0) * 100, 0)}%</td>
      <td class="${p.trailingActive ? "up" : ""}">${p.trailingActive ? "ON" : "OFF"}</td>
    </tr>`
    )
    .join("");
}

function renderCopyWallets(wallets) {
  const list = (wallets || []).filter((row) => Boolean((row && row.wallet) || typeof row === "string"));
  el.copyWalletCounter.textContent = String(list.length);
  el.copyWalletRows.innerHTML = list
    .map(
      (row) => {
        const wallet = row.wallet || row;
        const ppi = Number(row.ppi_positive ?? 0);
        const cov = Number(row.coverage_ratio ?? 0);
        const neg = Number(row.negative_rate ?? 0);
        const samples = Number(row.unique_tokens ?? 0);
        const scanned = Number(row.tx_scanned ?? 0);
        const beforeMc = Number(row.unique_tokens_before_mc ?? samples);
        const reqUsed = Number(row.helius_requests ?? 0);
        const reqBudget = Number(row.helius_request_budget ?? 0);
        const partial = Boolean(row.scan_partial);
        const stopReason = row.scan_stop_reason || "-";
        const summary = `${row.summary || ""} | 扫描tx: ${scanned} | 去重前MC筛选: ${beforeMc} | Helius请求: ${reqUsed}/${reqBudget} | partial: ${partial} | stop: ${stopReason}`;
        const text = String(row.summary || "").toLowerCase();
        const isComputing = Boolean(row.stale) || text.includes("computing");
        const isError = text.includes("failed") || text.includes("429");
        const status = isComputing ? "computing" : isError ? "error" : "ok";
        const ppiText = isComputing ? "..." : `${fmtNum(ppi, 2)}x`;
        const covText = isComputing ? "..." : `${fmtNum(cov, 2)}x`;
        const negText = isComputing ? "..." : `${fmtNum(neg, 1)}%`;
        const sampleText = isComputing ? "..." : `${fmtNum(samples, 0)}${partial ? "*" : ""}`;
        return `<tr title="${summary.replace(/"/g, "&quot;")}">
      <td>${short(wallet, 10)}</td>
      <td class="${!isComputing && ppi >= 10 ? "up" : ""}">${ppiText}</td>
      <td class="${!isComputing && (cov >= 5 ? "up" : cov < 2 ? "down" : "")}">${covText}</td>
      <td class="${!isComputing && neg > 60 ? "down" : ""}">${negText}</td>
      <td>${sampleText}</td>
      <td class="${status === "ok" ? "up" : status === "error" ? "down" : ""}">${status}</td>
      <td><button class="ghost remove-wallet-btn" data-wallet="${wallet}">${t("remove_btn")}</button></td>
    </tr>`
      }
    )
    .join("");
}

function renderHoldings(payload) {
  const h = payload?.holdings || {};
  const tokens = h.tokens || [];
  const totalValueUsd = tokens.reduce((sum, t) => sum + Number(t.valueUsd || 0), 0);
  el.holdingCounter.textContent = String(tokens.length);
  el.solHolding.innerHTML = [
    kvItem(t("kv_wallet"), short(h.owner, 10)),
    kvItem(t("kv_sol_balance"), fmtNum(h.sol?.uiAmount, 6)),
    kvItem("USD", `$${fmtNum(totalValueUsd, 2)}`),
    kvItem(t("kv_total_value"), `$${fmtNum(totalValueUsd, 2)}`)
  ].join("");
  el.holdingRows.innerHTML = tokens
    .map(
      (t) => `<tr>
      <td>
        <button class="ghost mint-copy-btn" data-mint="${t.mint}" title="${t.mint}">
          ${t.name || t.symbol || short(t.mint, 8)}
        </button>
        <div class="muted mono">${t.symbol || "-"}</div>
      </td>
      <td>${fmtNum(t.amountUi, 6)}</td>
      <td>$${fmtNum(t.priceUsd, 8)}</td>
      <td>$${fmtNum(t.valueUsd, 2)}</td>
      <td>
        <button class="ghost sell-btn" data-mint="${t.mint}" data-pct="50">${I18N[currentLang].sell_half_btn}</button>
        <button class="sell-btn" data-mint="${t.mint}" data-pct="100">${I18N[currentLang].sell_all_btn}</button>
      </td>
    </tr>`
    )
    .join("");
}

function renderTokenLookup(data) {
  if (!data) {
    el.tokenLookup.innerHTML = kvItem(t("kv_status"), t("kv_no_query"));
    return;
  }
  if (data.checks) {
    const rows = data.checks
      .map((c) => kvItem(`${c.source}`, c.ok ? "ok" : `fail: ${short(c.error, 20)}`))
      .join("");
    el.tokenLookup.innerHTML = rows;
    return;
  }
  const s = data.snapshot || data;
  el.tokenLookup.innerHTML = [
    kvItem(t("kv_mint"), short(s.mint, 12)),
    kvItem(t("kv_price_usd"), fmtNum(s.priceUsd, 8)),
    kvItem(t("kv_mcap_usd"), fmtNum(s.marketCapUsd, 2)),
    kvItem(t("kv_source"), s.source || "-"),
    kvItem(t("kv_liquidity_usd"), fmtNum(s.liquidityUsd, 2)),
    kvItem(t("kv_volume24h_usd"), fmtNum(s.volume24h, 2))
  ].join("");
}

function addChatItem(role, text) {
  if (!el.agentChatLog) return;
  const item = document.createElement("div");
  item.className = `chat-item ${role}`;
  const safe = String(text ?? "").trim() || "-";
  item.innerHTML = `<div class="role">${role === "user" ? "You" : "Agent"}</div><div>${safe.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>`;
  el.agentChatLog.appendChild(item);
  while (el.agentChatLog.children.length > 40) {
    el.agentChatLog.removeChild(el.agentChatLog.firstChild);
  }
  el.agentChatLog.scrollTop = el.agentChatLog.scrollHeight;
}

async function sendAgentChat() {
  if (chatBusy) return;
  const message = String(el.agentChatInput?.value || "").trim();
  if (!message) return;

  chatBusy = true;
  addChatItem("user", message);
  if (el.agentChatInput) el.agentChatInput.value = "";
  if (el.agentChatSendBtn) {
    el.agentChatSendBtn.disabled = true;
    el.agentChatSendBtn.textContent = "Thinking...";
  }

  try {
    const mint = String(el.tokenMintInput?.value || "").trim();
    const out = await fetchJsonWithTimeout("/api/agent/chat", 80_000, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, mint })
    });
    addChatItem("assistant", out.reply || "No reply.");
  } catch (error) {
    addChatItem("assistant", `Request failed: ${error.message}`);
  } finally {
    chatBusy = false;
    if (el.agentChatSendBtn) {
      el.agentChatSendBtn.disabled = false;
      el.agentChatSendBtn.textContent = "Send";
    }
  }
}

function numInput(node, fallback) {
  const n = Number(node?.value);
  return Number.isFinite(n) ? n : fallback;
}

function renderStrategySettings(rules) {
  latestRules = rules;
  const cfg = rules?.copyStrategy || {};
  if (el.cfgFixedBuySol) el.cfgFixedBuySol.value = String(cfg.fixedBuySol ?? 0.01);
  if (el.cfgMinMarketCapUsd) el.cfgMinMarketCapUsd.value = String(cfg.minMarketCapUsd ?? 15000);
  if (el.cfgSlippageBps) el.cfgSlippageBps.value = String(cfg.slippageBps ?? 500);
  if (el.cfgForceExitMarketCapUsd) el.cfgForceExitMarketCapUsd.value = String(cfg.forceExitMarketCapUsd ?? 7000);
  if (el.cfgTakeProfit0Pct) el.cfgTakeProfit0Pct.value = String(cfg.takeProfit0Pct ?? 500);
  if (el.cfgTakeProfit1Pct) el.cfgTakeProfit1Pct.value = String(cfg.takeProfit1Pct ?? 1000);
  if (el.cfgTakeProfit2Pct) el.cfgTakeProfit2Pct.value = String(cfg.takeProfit2Pct ?? 1500);
  if (el.cfgTrailingDrawdownPct) el.cfgTrailingDrawdownPct.value = String(cfg.trailingDrawdownPct ?? 30);
  if (el.cfgLowMcObserveMs) el.cfgLowMcObserveMs.value = String(cfg.lowMcObserveMs ?? 3600000);
  if (el.cfgLowMcTriggerMarketCapUsd) {
    el.cfgLowMcTriggerMarketCapUsd.value = String(cfg.lowMcTriggerMarketCapUsd ?? 20000);
  }
  if (el.cfgManualSelfTpMidTakeProfitPct) {
    el.cfgManualSelfTpMidTakeProfitPct.value = String(cfg.manualSelfTpMidTakeProfitPct ?? 300);
  }
  if (el.cfgManualSelfTpHighTakeProfit1Pct) {
    el.cfgManualSelfTpHighTakeProfit1Pct.value = String(cfg.manualSelfTpHighTakeProfit1Pct ?? 200);
  }
  if (el.cfgManualSelfTpHighTakeProfit2Pct) {
    el.cfgManualSelfTpHighTakeProfit2Pct.value = String(cfg.manualSelfTpHighTakeProfit2Pct ?? 300);
  }

  if (!el.overrideRows) return;
  const wallets = Array.from(
    new Set([...(cfg.wallets || []), ...(rules?.monitoring?.wallets || [])].filter(Boolean))
  );
  const overrides = cfg.walletOverrides || {};
  el.overrideRows.innerHTML = wallets
    .map((wallet) => {
      const row = overrides[wallet] || {};
      const buySol = Number.isFinite(Number(row.fixedBuySol)) ? Number(row.fixedBuySol) : Number(cfg.fixedBuySol ?? 0.01);
      const manageExits = row.disablePositionManagement === true ? false : true;
      return `<tr>
        <td class="mono">${short(wallet, 10)}</td>
        <td><input class="ov-buy" data-wallet="${wallet}" type="number" step="0.001" min="0" value="${buySol}" /></td>
        <td><input class="ov-manage" data-wallet="${wallet}" type="checkbox" ${manageExits ? "checked" : ""} /></td>
      </tr>`;
    })
    .join("");
}

function buildRulesFromSettings() {
  const base = JSON.parse(JSON.stringify(latestRules || {}));
  base.copyStrategy = base.copyStrategy || {};
  const cfg = base.copyStrategy;
  cfg.fixedBuySol = numInput(el.cfgFixedBuySol, cfg.fixedBuySol ?? 0.01);
  cfg.minMarketCapUsd = numInput(el.cfgMinMarketCapUsd, cfg.minMarketCapUsd ?? 15000);
  cfg.slippageBps = numInput(el.cfgSlippageBps, cfg.slippageBps ?? 500);
  cfg.forceExitMarketCapUsd = numInput(el.cfgForceExitMarketCapUsd, cfg.forceExitMarketCapUsd ?? 7000);
  cfg.takeProfit0Pct = numInput(el.cfgTakeProfit0Pct, cfg.takeProfit0Pct ?? 500);
  cfg.takeProfit1Pct = numInput(el.cfgTakeProfit1Pct, cfg.takeProfit1Pct ?? 1000);
  cfg.takeProfit2Pct = numInput(el.cfgTakeProfit2Pct, cfg.takeProfit2Pct ?? 1500);
  cfg.trailingDrawdownPct = numInput(el.cfgTrailingDrawdownPct, cfg.trailingDrawdownPct ?? 30);
  cfg.lowMcObserveMs = numInput(el.cfgLowMcObserveMs, cfg.lowMcObserveMs ?? 3600000);
  cfg.lowMcTriggerMarketCapUsd = numInput(
    el.cfgLowMcTriggerMarketCapUsd,
    cfg.lowMcTriggerMarketCapUsd ?? 20000
  );
  cfg.manualSelfTpMidTakeProfitPct = numInput(
    el.cfgManualSelfTpMidTakeProfitPct,
    cfg.manualSelfTpMidTakeProfitPct ?? 300
  );
  cfg.manualSelfTpHighTakeProfit1Pct = numInput(
    el.cfgManualSelfTpHighTakeProfit1Pct,
    cfg.manualSelfTpHighTakeProfit1Pct ?? 200
  );
  cfg.manualSelfTpHighTakeProfit2Pct = numInput(
    el.cfgManualSelfTpHighTakeProfit2Pct,
    cfg.manualSelfTpHighTakeProfit2Pct ?? 300
  );
  const nextOverrides = {};
  document.querySelectorAll(".ov-buy").forEach((node) => {
    const wallet = node.getAttribute("data-wallet");
    if (!wallet) return;
    const buyNode = node;
    const manageNode = document.querySelector(`.ov-manage[data-wallet="${wallet}"]`);
    const fixedBuySol = Number(buyNode.value);
    const manageExits = Boolean(manageNode?.checked);
    const prev = (cfg.walletOverrides && cfg.walletOverrides[wallet]) || {};
    nextOverrides[wallet] = {
      ...prev,
      fixedBuySol: Number.isFinite(fixedBuySol) ? fixedBuySol : Number(cfg.fixedBuySol ?? 0.01),
      disablePositionManagement: !manageExits
    };
  });
  cfg.walletOverrides = nextOverrides;
  return base;
}

function renderBalanceRangeButtons() {
  if (!el.balanceRangeDayBtn || !el.balanceRangeWeekBtn) return;
  el.balanceRangeDayBtn.classList.toggle("active", selectedBalanceRange === "day");
  el.balanceRangeWeekBtn.classList.toggle("active", selectedBalanceRange === "week");
}

function formatChartTime(ts) {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "-";
  const options =
    selectedBalanceRange === "week"
      ? { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }
      : { hour: "2-digit", minute: "2-digit" };
  return d.toLocaleString(undefined, options);
}

function setChartHover(index) {
  if (!balanceChartState || !Number.isFinite(index)) return;
  const point = balanceChartState.projected[index];
  if (!point) return;

  Array.from(el.balanceChartDots?.children || []).forEach((node, i) => {
    node.classList.toggle("active", i === index);
  });

  if (el.balanceChartCursor) {
    el.balanceChartCursor.setAttribute("x1", point.x.toFixed(2));
    el.balanceChartCursor.setAttribute("x2", point.x.toFixed(2));
    el.balanceChartCursor.setAttribute("y1", String(balanceChartState.layout.padT));
    el.balanceChartCursor.setAttribute("y2", String(balanceChartState.layout.height - balanceChartState.layout.padB));
    el.balanceChartCursor.style.opacity = "1";
  }

  const first = balanceChartState.projected[0];
  const delta = point.close - (first?.close ?? point.close);
  const deltaCls = delta >= 0 ? "up" : "down";
  if (el.balanceChartTooltip) {
    el.balanceChartTooltip.hidden = false;
    el.balanceChartTooltip.innerHTML = [
      `<div><span class="label">Time</span> <span class="value">${formatChartTime(point.ts)}</span></div>`,
      `<div><span class="label">Open</span> <span class="value">$${fmtNum(point.open, 2)}</span></div>`,
      `<div><span class="label">High</span> <span class="value">$${fmtNum(point.high, 2)}</span></div>`,
      `<div><span class="label">Low</span> <span class="value">$${fmtNum(point.low, 2)}</span></div>`,
      `<div><span class="label">Close</span> <span class="value">$${fmtNum(point.close, 2)}</span></div>`,
      `<div><span class="label">Change</span> <span class="value ${deltaCls}">${delta >= 0 ? "+" : ""}$${fmtNum(delta, 2)}</span></div>`
    ].join("");

    const wrapRect = el.balanceChartWrap?.getBoundingClientRect();
    const svgRect = el.balanceChart?.getBoundingClientRect();
    if (wrapRect && svgRect) {
      const pxX = ((point.x / balanceChartState.layout.width) * svgRect.width) + (svgRect.left - wrapRect.left);
      const yMid = (Number(point.yOpen) + Number(point.yClose)) / 2;
      const pxY = ((yMid / balanceChartState.layout.height) * svgRect.height) + (svgRect.top - wrapRect.top);
      const nextLeft = Math.max(8, Math.min(pxX + 12, wrapRect.width - 188));
      const nextTop = Math.max(8, Math.min(pxY - 54, wrapRect.height - 78));
      el.balanceChartTooltip.style.left = `${nextLeft}px`;
      el.balanceChartTooltip.style.top = `${nextTop}px`;
    }
  }
}

function clearChartHover() {
  if (el.balanceChartTooltip) el.balanceChartTooltip.hidden = true;
  if (el.balanceChartCursor) el.balanceChartCursor.style.opacity = "0";
  Array.from(el.balanceChartDots?.children || []).forEach((node) => {
    node.classList.remove("active");
  });
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function getBalanceBucketMin() {
  const span = Math.max(0.001, balanceZoomEnd - balanceZoomStart);
  if (span <= 0.18) return 1;
  if (span <= 0.45) return 5;
  return 15;
}

function renderBalanceChart(payload) {
  const fullCandles = (payload?.candles || [])
    .map((c) => ({
      ts: Number(c?.ts),
      open: Number(c?.open),
      high: Number(c?.high),
      low: Number(c?.low),
      close: Number(c?.close)
    }))
    .filter(
      (c) =>
        Number.isFinite(c.ts) &&
        Number.isFinite(c.open) &&
        Number.isFinite(c.high) &&
        Number.isFinite(c.low) &&
        Number.isFinite(c.close)
    )
    .sort((a, b) => a.ts - b.ts);

  const total = fullCandles.length;
  const fromIndex = clamp(Math.floor(total * balanceZoomStart), 0, Math.max(0, total - 2));
  const toIndex = clamp(Math.ceil(total * balanceZoomEnd), Math.min(total, fromIndex + 2), total);
  const candles = fullCandles.slice(fromIndex, toIndex);

  if (el.balanceCurveMeta) {
    const currentValue = Number(payload?.currentValue ?? 0);
    const changeValue = Number(payload?.changeValue ?? 0);
    el.balanceCurveMeta.innerHTML = [
      kvItem(t("kv_range"), selectedBalanceRange === "week" ? "7D" : "1D"),
      kvItem(t("kv_current_balance"), `$${fmtNum(currentValue, 2)}`),
      kvItem(
        t("kv_balance_change"),
        `${changeValue >= 0 ? "+" : ""}$${fmtNum(changeValue, 2)}`
      ),
      kvItem("SOL", fmtNum(payload?.currentSol, 6))
    ].join("");
  }

  if (
    !el.balanceChart ||
    !el.balanceChartGrid ||
    !el.balanceChartYAxis ||
    !el.balanceChartXAxis ||
    !el.balanceChartLine ||
    !el.balanceChartArea ||
    !el.balanceChartDots ||
    !el.balanceChartEmpty
  ) {
    return;
  }

  if (candles.length < 2) {
    el.balanceChartGrid.innerHTML = "";
    el.balanceChartYAxis.innerHTML = "";
    el.balanceChartXAxis.innerHTML = "";
    el.balanceChartLine.setAttribute("d", "");
    el.balanceChartArea.setAttribute("d", "");
    el.balanceChartDots.innerHTML = "";
    el.balanceChartEmpty.style.display = "flex";
    clearChartHover();
    balanceChartState = null;
    return;
  }

  const values = candles.flatMap((c) => [c.low, c.high]);
  const minRaw = Math.min(...values);
  const maxRaw = Math.max(...values);
  const range = maxRaw - minRaw;
  const margin = range > 0 ? range * 0.1 : Math.max(minRaw * 0.02, 0.0005);
  const min = minRaw - margin;
  const max = maxRaw + margin;
  const span = Math.max(max - min, 1e-9);

  const width = 1000;
  const height = 260;
  const padL = 66;
  const padR = 18;
  const padT = 16;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const xMin = candles[0].ts;
  const xMax = candles[candles.length - 1].ts;
  const xSpan = Math.max(xMax - xMin, 1);

  const projected = candles.map((c) => {
    const x = padL + ((c.ts - xMin) / xSpan) * innerW;
    const yOpen = padT + innerH - ((c.open - min) / span) * innerH;
    const yClose = padT + innerH - ((c.close - min) / span) * innerH;
    const yHigh = padT + innerH - ((c.high - min) / span) * innerH;
    const yLow = padT + innerH - ((c.low - min) / span) * innerH;
    return { ...c, x, yOpen, yClose, yHigh, yLow };
  });

  const yTickCount = 5;
  const yLines = [];
  const yLabels = [];
  for (let i = 0; i < yTickCount; i += 1) {
    const ratio = i / (yTickCount - 1);
    const y = padT + ratio * innerH;
    const value = max - ratio * span;
    yLines.push(`<line x1="${padL}" y1="${y.toFixed(2)}" x2="${(width - padR).toFixed(2)}" y2="${y.toFixed(2)}"></line>`);
    yLabels.push(
      `<text x="${(padL - 8).toFixed(2)}" y="${(y + 4).toFixed(2)}" text-anchor="end">${fmtNum(value, 4)}</text>`
    );
  }

  const xTickCount = selectedBalanceRange === "week" ? 8 : 6;
  const xTicks = [];
  for (let i = 0; i < xTickCount; i += 1) {
    const ratio = i / (xTickCount - 1);
    const x = padL + ratio * innerW;
    const ts = xMin + ratio * xSpan;
    xTicks.push(
      `<text x="${x.toFixed(2)}" y="${(height - 10).toFixed(2)}" text-anchor="middle">${formatChartTime(ts)}</text>`
    );
  }

  el.balanceChartGrid.innerHTML = yLines.join("");
  el.balanceChartYAxis.innerHTML = yLabels.join("");
  el.balanceChartXAxis.innerHTML = xTicks.join("");
  el.balanceChartLine.setAttribute("d", "");
  el.balanceChartArea.setAttribute("d", "");
  const candleWidth = Math.max(3, Math.min(12, innerW / Math.max(projected.length, 1) * 0.55));
  el.balanceChartDots.innerHTML = projected
    .map((p) => {
      const isUp = p.close >= p.open;
      const top = Math.min(p.yOpen, p.yClose);
      const bodyH = Math.max(Math.abs(p.yClose - p.yOpen), 1.2);
      const cls = isUp ? "up" : "down";
      return `
        <g class="candle ${cls}">
          <line class="candle-wick" x1="${p.x.toFixed(2)}" y1="${p.yHigh.toFixed(2)}" x2="${p.x.toFixed(2)}" y2="${p.yLow.toFixed(2)}"></line>
          <rect class="candle-body" x="${(p.x - candleWidth / 2).toFixed(2)}" y="${top.toFixed(2)}" width="${candleWidth.toFixed(2)}" height="${bodyH.toFixed(2)}" rx="1.2"></rect>
        </g>
      `;
    })
    .join("");

  el.balanceChartEmpty.style.display = "none";
  balanceChartState = {
    fullCandles,
    projected,
    layout: { width, height, padT, padB }
  };
  setChartHover(projected.length - 1);
}

function renderTokenBalanceChart(payload) {
  const series = payload?.series || [];
  const chart = el.tokenBalanceChart;
  if (!chart || typeof window.Plotly === "undefined") return;

  if (el.balanceCurveMeta) {
    const tokenCount = Number(payload?.tokenCount ?? series.length);
    const fromLabel = fmtDate(payload?.fromTs);
    const toLabel = fmtDate(payload?.toTs);
    el.balanceCurveMeta.innerHTML = [
      kvItem(t("kv_range"), `${selectedBalanceDate} 00:00-23:59`),
      kvItem(t("kv_current_balance"), selectedBalanceUnit === "usd" ? "USD" : "Native"),
      kvItem("Tokens", String(tokenCount)),
      kvItem("Window", `${fromLabel} - ${toLabel}`)
    ].join("");
  }

  if (!series.length) {
    window.Plotly.react(chart, [], {
      paper_bgcolor: "#f6f8fb",
      plot_bgcolor: "#f6f8fb",
      margin: { l: 56, r: 20, t: 28, b: 40 }
    }, { displayModeBar: false, responsive: true });
    if (el.balanceChartEmpty) el.balanceChartEmpty.style.display = "flex";
    return;
  }

  const traces = series.map((s, idx) => ({
    type: "scatter",
    mode: "lines",
    name: s.symbol || s.token || `Token-${idx + 1}`,
    x: (s.points || []).map((p) => new Date(Number(p.ts))),
    y: (s.points || []).map((p) => Number(selectedBalanceUnit === "native" ? p.native : p.usd)),
    line: {
      width: 2,
      color: TOKEN_LINE_COLORS[idx % TOKEN_LINE_COLORS.length]
    },
    hovertemplate:
      selectedBalanceUnit === "native"
        ? "%{fullData.name}<br>%{x|%H:%M}<br>Balance: %{y:.6f}<extra></extra>"
        : "%{fullData.name}<br>%{x|%H:%M}<br>Balance: $%{y:.2f}<extra></extra>"
  }));

  const layout = {
    paper_bgcolor: "#f6f8fb",
    plot_bgcolor: "#f6f8fb",
    margin: { l: 56, r: 20, t: 16, b: 42 },
    dragmode: "zoom",
    hovermode: "x",
    showlegend: true,
    legend: {
      orientation: "h",
      y: 1.15,
      x: 0,
      bgcolor: "rgba(0,0,0,0)"
    },
    xaxis: {
      type: "date",
      range: [new Date(payload.fromTs), new Date(payload.toTs)],
      showgrid: false,
      zeroline: false,
      tickformat: "%H:%M",
      dtick: 6 * 60 * 60 * 1000
    },
    yaxis: {
      showgrid: false,
      zeroline: false,
      tickprefix: selectedBalanceUnit === "usd" ? "$" : "",
      ticksuffix: selectedBalanceUnit === "native" ? "" : ""
    }
  };

  window.Plotly.react(chart, traces, layout, {
    responsive: true,
    scrollZoom: true,
    displaylogo: false
  });
  if (el.balanceChartEmpty) el.balanceChartEmpty.style.display = "none";
}

async function loadAll() {
  const [status, trades, events, rules, runtime, holdings, wallets, tokenBalance] = await Promise.all([
    fetchJson("/api/status"),
    fetchJson("/api/trades"),
    fetchJson("/api/events"),
    fetchJson("/api/rules"),
    fetchJson("/api/runtime"),
    fetchJson("/api/holdings"),
    fetchJson("/api/ppi/wallets"),
    fetchJson(`/api/balance/tokens?date=${encodeURIComponent(selectedBalanceDate)}`)
  ]);
  renderStatus(status);
  renderTrades(trades);
  renderEvents(events);
  renderRuntime(runtime);
  renderHoldings(holdings);
  renderCopyWallets(wallets.wallets || []);
  renderTokenBalanceChart(tokenBalance);
  renderStrategySettings(rules);

  if (document.activeElement !== el.rulesEditor) {
    el.rulesEditor.value = JSON.stringify(rules, null, 2);
  }
}

el.saveBtn.addEventListener("click", async () => {
  try {
    const payload = JSON.parse(el.rulesEditor.value);
    await fetchJson("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    el.saveBtn.textContent = t("msg_save_ok");
    setTimeout(() => (el.saveBtn.textContent = t("save_rules_btn")), 1200);
  } catch (error) {
    alert(`${t("msg_save_fail")}: ${error.message}`);
  }
});

el.addCopyWalletBtn.addEventListener("click", async () => {
  const wallet = el.copyWalletInput.value.trim();
  if (!wallet) return alert(t("msg_need_wallet"));
  el.addCopyWalletBtn.disabled = true;
  el.addCopyWalletBtn.textContent = "...";
  try {
    await fetchJson("/api/monitor/wallets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet })
    });
    el.copyWalletInput.value = "";
    await loadAll();
  } catch (error) {
    alert(`${t("msg_add_wallet_fail")}: ${error.message}`);
  } finally {
    el.addCopyWalletBtn.disabled = false;
    el.addCopyWalletBtn.textContent = t("add_wallet_btn");
  }
});

document.addEventListener("click", async (event) => {
  const btn = event.target.closest(".remove-wallet-btn");
  if (!btn) return;
  const wallet = btn.dataset.wallet;
  if (!wallet) return;
  btn.disabled = true;
  btn.textContent = "Removing...";
  try {
    await fetchJson(`/api/monitor/wallets/${encodeURIComponent(wallet)}`, {
      method: "DELETE"
    });
    await loadAll();
  } catch (error) {
    alert(`${t("msg_remove_wallet_fail")}: ${error.message}`);
    btn.disabled = false;
    btn.textContent = t("remove_btn");
  }
});

document.addEventListener("click", async (event) => {
  const mintBtn = event.target.closest(".mint-copy-btn");
  if (mintBtn) {
    const mint = mintBtn.dataset.mint;
    if (!mint) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(mint);
      } else {
        throw new Error("Clipboard API unavailable");
      }
      mintBtn.textContent = t("msg_copy_mint_ok");
      setTimeout(() => loadAll().catch(console.error), 700);
    } catch (_error) {
      alert(`${t("msg_copy_mint_fail")}: ${mint}`);
    }
    return;
  }
});

document.addEventListener("click", async (event) => {
  const btn = event.target.closest(".sell-btn");
  if (!btn) return;
  const mint = btn.dataset.mint;
  const pct = Number(btn.dataset.pct ?? 100);
  if (!mint) return;
  if (!confirm(t("msg_sell_confirm"))) return;
  btn.disabled = true;
  try {
    await fetchJson("/api/trade/sell", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mint, percent: pct })
    });
    alert(t("msg_sell_success"));
    await loadAll();
  } catch (error) {
    alert(`${t("msg_sell_fail")}: ${error.message}`);
    btn.disabled = false;
  }
});

el.queryTokenBtn.addEventListener("click", async () => {
  const mint = el.tokenMintInput.value.trim();
  if (!mint) return alert(t("msg_need_token"));
  el.queryTokenBtn.disabled = true;
  el.queryTokenBtn.textContent = "Loading...";
  try {
    const data = await fetchJsonWithTimeout(`/api/token/${mint}`, 25000);
    renderTokenLookup(data);
    await loadAll();
  } catch (error) {
    renderTokenLookup({ snapshot: { source: "error", priceUsd: null, marketCapUsd: null, mint, liquidityUsd: null, volume24h: null } });
    alert(`${t("msg_query_fail")}: ${error.message}`);
  } finally {
    el.queryTokenBtn.disabled = false;
    el.queryTokenBtn.textContent = t("query_btn");
  }
});

el.diagnoseTokenBtn.addEventListener("click", async () => {
  const mint = el.tokenMintInput.value.trim();
  if (!mint) return alert(t("msg_need_token"));
  el.diagnoseTokenBtn.disabled = true;
  el.diagnoseTokenBtn.textContent = "Running...";
  try {
    const data = await fetchJsonWithTimeout(`/api/token/${mint}/diagnose`, 35000);
    renderTokenLookup(data);
  } catch (error) {
    alert(`${t("msg_diagnose_fail")}: ${error.message}`);
  } finally {
    el.diagnoseTokenBtn.disabled = false;
    el.diagnoseTokenBtn.textContent = t("diagnose_btn");
  }
});

el.langSelect?.addEventListener("change", () => {
  currentLang = el.langSelect.value === "en" ? "en" : "zh";
  localStorage.setItem("ui_lang", currentLang);
  applyI18n();
  loadAll().catch(console.error);
});

el.saveStrategyBtn?.addEventListener("click", async () => {
  try {
    const payload = buildRulesFromSettings();
    await fetchJson("/api/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    latestRules = payload;
    el.rulesEditor.value = JSON.stringify(payload, null, 2);
    el.saveStrategyBtn.textContent = "Saved";
    setTimeout(() => {
      el.saveStrategyBtn.textContent = "Save Strategy";
    }, 1200);
    await loadAll();
  } catch (error) {
    alert(`Save strategy failed: ${error.message}`);
  }
});

el.balanceRangeDayBtn?.addEventListener("click", () => {
  selectedBalanceRange = "day";
  balanceZoomStart = 0;
  balanceZoomEnd = 1;
  renderBalanceRangeButtons();
  loadAll().catch(console.error);
});

el.balanceRangeWeekBtn?.addEventListener("click", () => {
  selectedBalanceRange = "week";
  balanceZoomStart = 0;
  balanceZoomEnd = 1;
  renderBalanceRangeButtons();
  loadAll().catch(console.error);
});

el.balanceChart?.addEventListener("wheel", (event) => {
  event.preventDefault();
  const rect = el.balanceChart.getBoundingClientRect();
  const ratio = clamp((event.clientX - rect.left) / Math.max(rect.width, 1), 0, 1);
  const span = Math.max(0.001, balanceZoomEnd - balanceZoomStart);
  const nextSpan = clamp(span * (event.deltaY > 0 ? 1.2 : 0.82), 0.03, 1);
  const anchor = balanceZoomStart + span * ratio;
  let nextStart = anchor - nextSpan * ratio;
  let nextEnd = nextStart + nextSpan;
  if (nextStart < 0) {
    nextEnd -= nextStart;
    nextStart = 0;
  }
  if (nextEnd > 1) {
    const diff = nextEnd - 1;
    nextStart -= diff;
    nextEnd = 1;
  }
  balanceZoomStart = clamp(nextStart, 0, 0.97);
  balanceZoomEnd = clamp(nextEnd, 0.03, 1);
  const targetBucket = getBalanceBucketMin();
  if (balanceBucketMinLoaded == null || targetBucket < balanceBucketMinLoaded) {
    loadAll().catch(console.error);
  } else if (balanceHistoryCache) {
    renderBalanceChart(balanceHistoryCache);
  }
}, { passive: false });

el.balanceChart?.addEventListener("mousedown", (event) => {
  if ((balanceZoomEnd - balanceZoomStart) >= 0.999) return;
  isBalancePanning = true;
  balancePanStartX = event.clientX;
  balancePanStartZoom = [balanceZoomStart, balanceZoomEnd];
});

window.addEventListener("mouseup", () => {
  if (!isBalancePanning) return;
  isBalancePanning = false;
});

window.addEventListener("mousemove", (event) => {
  if (!isBalancePanning || !el.balanceChart) return;
  const rect = el.balanceChart.getBoundingClientRect();
  const dxRatio = (event.clientX - balancePanStartX) / Math.max(rect.width, 1);
  const span = balancePanStartZoom[1] - balancePanStartZoom[0];
  let nextStart = balancePanStartZoom[0] - dxRatio * span;
  nextStart = clamp(nextStart, 0, 1 - span);
  balanceZoomStart = nextStart;
  balanceZoomEnd = nextStart + span;
  if (balanceHistoryCache) renderBalanceChart(balanceHistoryCache);
});

el.balanceChart?.addEventListener("mousemove", (event) => {
  if (!balanceChartState?.projected?.length) return;
  const rect = el.balanceChart.getBoundingClientRect();
  const ratioX = (event.clientX - rect.left) / Math.max(rect.width, 1);
  const x = ratioX * balanceChartState.layout.width;
  let bestIndex = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  balanceChartState.projected.forEach((point, idx) => {
    const dist = Math.abs(point.x - x);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = idx;
    }
  });
  setChartHover(bestIndex);
});

el.balanceChart?.addEventListener("mouseleave", () => {
  clearChartHover();
  if (balanceChartState?.projected?.length) {
    setChartHover(balanceChartState.projected.length - 1);
  }
});

el.balanceChart?.addEventListener("dblclick", () => {
  balanceZoomStart = 0;
  balanceZoomEnd = 1;
  loadAll().catch(console.error);
});

if (el.balanceUnitSelect) {
  el.balanceUnitSelect.value = selectedBalanceUnit === "native" ? "native" : "usd";
  el.balanceUnitSelect.addEventListener("change", () => {
    selectedBalanceUnit = el.balanceUnitSelect.value === "native" ? "native" : "usd";
    localStorage.setItem("balance_unit", selectedBalanceUnit);
    loadAll().catch(console.error);
  });
}

if (el.balanceDateInput) {
  el.balanceDateInput.value = selectedBalanceDate;
  el.balanceDateInput.addEventListener("change", () => {
    if (!el.balanceDateInput.value) return;
    selectedBalanceDate = el.balanceDateInput.value;
    loadAll().catch(console.error);
  });
}

el.agentChatSendBtn?.addEventListener("click", () => {
  sendAgentChat().catch(console.error);
});

el.agentChatInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    sendAgentChat().catch(console.error);
  }
});

applyI18n();
addChatItem(
  "assistant",
  "Ready. Ask: help / status / analyze <mint>. I can return token snapshot, holdings summary, and current agent decision."
);
loadAll().catch(console.error);
setInterval(() => loadAll().catch(console.error), 10 * 60 * 1000);
