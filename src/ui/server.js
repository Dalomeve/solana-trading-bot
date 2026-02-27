import fs from "fs";
import path from "path";
import express from "express";
import { SOL_MINT } from "../constants.js";

const BASE58_MINT_RE = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;
const HELP_KEYWORDS = [
  "help",
  "command",
  "commands",
  "usage",
  "\u6307\u4ee4",
  "\u547d\u4ee4",
  "\u5e2e\u52a9",
  "\u600e\u4e48\u7528",
  "\u5982\u4f55\u7528"
];
const STATUS_KEYWORDS = [
  "status",
  "health",
  "healthy",
  "state",
  "\u72b6\u6001",
  "\u8fd0\u884c\u72b6\u6001",
  "\u8fd0\u884c\u60c5\u51b5",
  "\u5728\u7ebf"
];
const ANALYZE_KEYWORDS = [
  "analyze",
  "analysis",
  "scan",
  "\u5206\u6790",
  "\u7814\u7a76",
  "\u67e5\u770b"
];

function includesAny(text, keywords) {
  return keywords.some((k) => text.includes(k));
}

function pickMintFromText(text) {
  const s = String(text || "").trim();
  const m = s.match(BASE58_MINT_RE);
  return m ? m[0] : "";
}

function classifyIntent(text) {
  const raw = String(text || "").trim();
  const lower = raw.toLowerCase();
  const hasMint = Boolean(pickMintFromText(raw));
  return {
    isHelp: includesAny(lower, HELP_KEYWORDS),
    isStatus: includesAny(lower, STATUS_KEYWORDS),
    isAnalyze: hasMint || includesAny(lower, ANALYZE_KEYWORDS),
    hasMint
  };
}

function summarizeHoldings(holdingsPayload) {
  const holdings = holdingsPayload?.tokens || [];
  const totalUsd = holdings.reduce((sum, row) => sum + Number(row?.valueUsd || 0), 0);
  const solAmount = Number(holdingsPayload?.sol?.uiAmount ?? 0);
  const top = holdings
    .map((row) => ({
      symbol: row?.symbol || row?.name || String(row?.mint || "").slice(0, 6),
      valueUsd: Number(row?.valueUsd || 0)
    }))
    .filter((row) => Number.isFinite(row.valueUsd) && row.valueUsd > 0)
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, 3);
  return {
    tokenCount: holdings.length,
    solAmount,
    totalUsd,
    top
  };
}

function buildHelpReply() {
  return [
    "Commands:",
    "1) help",
    "2) status",
    "3) analyze <mint>",
    "4) any sentence containing a mint address",
    "5) free chat (no mint): ask strategy / explain market context",
    "",
    "Analyze output includes token snapshot, holdings summary, and agent decision (if available)."
  ].join("\n");
}

export function startUiServer({
  port,
  state,
  getRules,
  getRuntimeState,
  setRules,
  rulesFilePath,
  tokenDataService,
  trader,
  walletMonitor,
  ppiService,
  selfCheckService,
  logger,
  agentGateService
}) {
  const app = express();
  const uiDir = path.resolve(process.cwd(), "ui");
  const chatHistory = [];
  const chatHistoryLimit = Math.max(6, Number(process.env.AGENT_CHAT_HISTORY_LIMIT || 12));

  app.use(express.json({ limit: "2mb" }));
  app.use(express.static(uiDir));

  const pushChat = (role, content, meta = {}) => {
    const text = String(content || "").trim();
    if (!text) return;
    chatHistory.push({
      role: String(role || "user"),
      content: text.slice(0, 2000),
      ts: new Date().toISOString(),
      intent: meta.intent || null,
      mint: meta.mint || null
    });
    while (chatHistory.length > chatHistoryLimit) chatHistory.shift();
  };

  const recentChatContext = (maxItems = 8) =>
    chatHistory.slice(-Math.max(1, maxItems)).map((row) => ({
      role: row.role,
      content: row.content,
      ts: row.ts,
      intent: row.intent,
      mint: row.mint
    }));

  app.get("/api/status", (_req, res) => {
    res.json({
      startedAt: state.startedAt,
      dryRun: state.dryRun,
      wallet: state.wallet,
      monitorWalletCount: state.monitorWalletCount,
      pollIntervalMs: state.pollIntervalMs,
      eventCount: state.events.length,
      tradeCount: state.trades.length,
      priceFeed: state.priceFeed,
      agentGate: agentGateService ? agentGateService.getStatus() : state.agentGate
    });
  });

  app.get("/api/agent/status", (_req, res) => {
    res.json({
      ok: true,
      agentGate: agentGateService ? agentGateService.getStatus() : state.agentGate
    });
  });

  app.post("/api/agent/chat", async (req, res) => {
    try {
      const message = String(req.body?.message ?? "").trim();
      const explicitMint = String(req.body?.mint ?? "").trim();
      if (!message) {
        res.status(400).json({ ok: false, error: "message is required" });
        return;
      }

      const intent = classifyIntent(message);
      const mint = pickMintFromText(message) || explicitMint;

      if (intent.isHelp) {
        const reply = buildHelpReply();
        pushChat("user", message, { intent: "help", mint: null });
        pushChat("assistant", reply, { intent: "help", mint: null });
        res.json({
          ok: true,
          intent: "help",
          reply
        });
        return;
      }

      if (intent.isStatus && !mint) {
        const agentStatus = agentGateService ? agentGateService.getStatus() : state.agentGate;
        const reply = [
          `Mode: ${state.dryRun ? "DRY RUN" : "LIVE"}`,
          `Wallet: ${state.wallet}`,
          `Events: ${state.events.length}, Trades: ${state.trades.length}`,
          `AgentGate: ${agentStatus?.enabled ? "enabled" : "disabled"}, runs=${agentStatus?.runs ?? 0}, blocks=${agentStatus?.blocks ?? 0}`
        ].join("\n");
        pushChat("user", message, { intent: "status", mint: null });
        pushChat("assistant", reply, { intent: "status", mint: null });
        res.json({
          ok: true,
          intent: "status",
          reply,
          data: {
            dryRun: state.dryRun,
            wallet: state.wallet,
            eventCount: state.events.length,
            tradeCount: state.trades.length,
            agentGate: agentStatus
          }
        });
        return;
      }

      if (!mint && intent.isAnalyze) {
        const reply = "Please provide a token mint. Example: analyze So11111111111111111111111111111111111111112";
        pushChat("user", message, { intent: "analyze_need_mint", mint: null });
        pushChat("assistant", reply, { intent: "analyze_need_mint", mint: null });
        res.json({
          ok: true,
          intent: "analyze_need_mint",
          reply
        });
        return;
      }

      if (!mint) {
        if (agentGateService && typeof agentGateService.chat === "function") {
          pushChat("user", message, { intent: "chat", mint: null });
          const chat = await agentGateService.chat(message, "", {
            context: {
              history: recentChatContext(8),
              runtime: {
                dryRun: state.dryRun,
                wallet: state.wallet,
                eventCount: state.events.length,
                tradeCount: state.trades.length,
                agentGate: agentGateService.getStatus()
              }
            }
          });
          if (chat?.ok && chat?.reply) {
            const reply = String(chat.reply);
            pushChat("assistant", reply, { intent: "chat", mint: null });
            res.json({
              ok: true,
              intent: "chat",
              reply,
              data: { chat }
            });
            return;
          }
          const reply = String(chat?.reply || "Agent chat is unavailable right now.");
          pushChat("assistant", reply, { intent: "chat_fallback", mint: null });
          res.json({
            ok: true,
            intent: "chat_fallback",
            reply,
            data: { chat }
          });
          return;
        }
        res.json({
          ok: true,
          intent: "fallback",
          reply: [
            "I can currently do:",
            "- status",
            "- analyze <mint>",
            "- help"
          ].join("\n")
        });
        return;
      }
      pushChat("user", message, { intent: "analyze", mint });
      let snapshot = null;
      let snapshotErr = null;
      try {
        snapshot = await tokenDataService.getTokenSnapshot(mint, { preferFast: true });
      } catch (error) {
        snapshotErr = String(error?.message ?? error);
      }

      let holdings = null;
      let holdingsErr = null;
      try {
        holdings = await trader.getWalletHoldings();
      } catch (error) {
        holdingsErr = String(error?.message ?? error);
        // Fallback: at least expose on-chain SOL balance when token holdings fetch fails.
        try {
          const lamports = await trader.connection.getBalance(trader.wallet.publicKey, "confirmed");
          holdings = {
            owner: trader.wallet.publicKey.toBase58(),
            sol: {
              lamports,
              uiAmount: lamports / 1_000_000_000
            },
            tokens: []
          };
          holdingsErr = `${holdingsErr}; fallback to SOL-only snapshot`;
        } catch (fallbackError) {
          holdingsErr = `${holdingsErr}; fallback failed: ${String(fallbackError?.message ?? fallbackError)}`;
        }
      }

      let gate = null;
      let gateErr = null;
      try {
        if (agentGateService) {
          if (agentGateService.enabled) {
            gate = await agentGateService.evaluateMint(mint, {
              source: "ui_chat",
              question: message.slice(0, 240)
            });
          } else if (typeof agentGateService._runAgent === "function") {
            const raw = await agentGateService._runAgent(mint);
            gate = {
              allow: false,
              reason: "analysis-only mode (gate disabled)",
              decision: raw?.decision
                ? {
                  ...raw.decision,
                  decision_engine: raw?.decision_engine ?? null,
                  decision_note: raw?.decision_note ?? null,
                  orchestrator: raw?.orchestrator ?? null
                }
                : null
            };
          }
        }
      } catch (error) {
        gateErr = String(error?.message ?? error);
      }

      const holdSummary = summarizeHoldings(holdings);
      const side = String(gate?.decision?.side || "unknown");
      const confidence = Number(gate?.decision?.confidence ?? 0);
      const signal = gate
        ? `${side} (confidence=${Number.isFinite(confidence) ? confidence.toFixed(3) : "0.000"})`
        : "unavailable";
      const price = Number(snapshot?.priceUsd ?? 0);
      const mcap = Number(snapshot?.marketCapUsd ?? 0);
      const liq = Number(snapshot?.liquidityUsd ?? 0);

      const lines = [
        `Mint: ${mint}`,
        snapshot
          ? `Token: price=$${Number.isFinite(price) ? price.toFixed(8) : "-"}, mcap=$${Number.isFinite(mcap) ? mcap.toFixed(2) : "-"}, liquidity=$${Number.isFinite(liq) ? liq.toFixed(2) : "-"}`
          : `Token snapshot unavailable: ${snapshotErr || "unknown error"}`,
        `Portfolio: SPL tokens=${holdSummary.tokenCount}, SOL=${Number.isFinite(holdSummary.solAmount) ? holdSummary.solAmount.toFixed(6) : "0.000000"}, estUSD=$${Number.isFinite(holdSummary.totalUsd) ? holdSummary.totalUsd.toFixed(2) : "0.00"}`,
        `Agent signal: ${signal}`
      ];

      if (holdSummary.top.length) {
        lines.push(
          `Top holdings: ${holdSummary.top
            .map((row) => `${row.symbol}($${row.valueUsd.toFixed(2)})`)
            .join(", ")}`
        );
      }
      if (gate?.decision?.thesis?.length) {
        lines.push(`Thesis: ${gate.decision.thesis.slice(0, 3).join(" | ")}`);
      }
      if (gate?.decision?.sources?.length) {
        lines.push(`Sources: ${gate.decision.sources.slice(0, 3).join(" | ")}`);
      }
      if (gate?.reason) lines.push(`Agent reason: ${gate.reason}`);
      if (holdingsErr) lines.push(`Holdings warning: ${holdingsErr}`);
      if (gateErr) lines.push(`Agent warning: ${gateErr}`);

      const reply = lines.join("\n");
      pushChat("assistant", reply, { intent: "analyze", mint });
      res.json({
        ok: true,
        intent: "analyze",
        reply,
        data: {
          mint,
          snapshot,
          holdings: holdSummary,
          gate,
          errors: {
            snapshot: snapshotErr,
            holdings: holdingsErr,
            gate: gateErr
          }
        }
      });
    } catch (error) {
      res.status(500).json({ ok: false, error: String(error?.message ?? error) });
    }
  });

  app.get("/api/events", (_req, res) => {
    res.json(state.events.slice(-100));
  });

  app.get("/api/trades", (_req, res) => {
    res.json(state.trades.slice(-100));
  });

  app.get("/api/rules", (_req, res) => {
    res.json(getRules());
  });

  app.get("/api/runtime", (_req, res) => {
    res.json(getRuntimeState ? getRuntimeState() : { watchlist: [], positions: [] });
  });

  app.get("/api/holdings", async (_req, res) => {
    try {
      const holdings = await trader.getWalletHoldings();
      holdings.tokens = await Promise.all(
        holdings.tokens.map(async (token) => {
          try {
            const snap = await tokenDataService.getTokenSnapshot(token.mint, { preferFast: true });
            const priceUsd = Number(snap?.priceUsd ?? 0);
            return {
              ...token,
              priceUsd: Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : null,
              valueUsd:
                Number.isFinite(priceUsd) && priceUsd > 0
                  ? Number(token.amountUi) * priceUsd
                  : null,
              priceSource: snap?.source ?? null
            };
          } catch (_error) {
            return {
              ...token,
              priceUsd: null,
              valueUsd: null,
              priceSource: null
            };
          }
        })
      );
      res.json({ ok: true, holdings });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get("/api/balance/history", (req, res) => {
    const range = String(req.query.range ?? "day").toLowerCase();
    const rangeMs = range === "week" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const reqBucketMin = Number(req.query.bucketMin ?? 15);
    const bucketMin = [1, 5, 15, 60].includes(reqBucketMin) ? reqBucketMin : 15;
    const bucketMs = bucketMin * 60 * 1000;
    const now = Date.now();
    const fromTs = now - rangeMs;
    const startBucket = Math.floor(fromTs / bucketMs) * bucketMs;
    const endBucket = Math.floor(now / bucketMs) * bucketMs;
    const raw = (state.balanceHistory ?? [])
      .map((p) => ({
        ts: Number(p?.ts),
        value: Number(p?.totalUsd ?? p?.sol ?? p?.totalSol),
        totalUsd: Number(p?.totalUsd),
        sol: Number(p?.sol ?? p?.totalSol),
        lamports: Number(p?.lamports ?? Math.round(Number(p?.sol ?? 0) * 1_000_000_000))
      }))
      .filter((p) => Number.isFinite(p.ts) && Number.isFinite(p.value))
      .sort((a, b) => a.ts - b.ts);

    const bucketPoints = new Map();
    for (const point of raw) {
      if (point.ts < startBucket || point.ts > now) continue;
      const bucketTs = Math.floor(point.ts / bucketMs) * bucketMs;
      if (!bucketPoints.has(bucketTs)) bucketPoints.set(bucketTs, []);
      bucketPoints.get(bucketTs).push(point);
    }

    const seed =
      [...raw].reverse().find((p) => p.ts <= startBucket) ??
      raw.find((p) => p.ts >= startBucket) ??
      null;
    const points = [];
    const candles = [];
    let prev = seed;
    for (let ts = startBucket; ts <= endBucket; ts += bucketMs) {
      const bucket = bucketPoints.get(ts) ?? [];
      const point = bucket[bucket.length - 1] ?? prev;
      if (!point && !bucket.length) continue;
      const open = bucket[0]?.value ?? prev?.value ?? point?.value ?? null;
      const close = bucket[bucket.length - 1]?.value ?? point?.value ?? null;
      const highs = bucket.map((v) => v.value);
      const high = highs.length ? Math.max(...highs, open ?? -Infinity, close ?? -Infinity) : close;
      const low = highs.length ? Math.min(...highs, open ?? Infinity, close ?? Infinity) : close;
      if (Number.isFinite(open) && Number.isFinite(close) && Number.isFinite(high) && Number.isFinite(low)) {
        candles.push({
          ts,
          open,
          high,
          low,
          close,
          samples: bucket.length
        });
      }
      points.push({
        ts,
        value: point.value,
        totalUsd: point.totalUsd,
        sol: point.sol,
        lamports: point.lamports
      });
      prev = point;
    }

    const first = points[0] ?? null;
    const last = points[points.length - 1] ?? null;
    res.json({
      ok: true,
      range,
      fromTs,
      toTs: now,
      bucketMin,
      bucketMs,
      metric: "total_usd",
      candles,
      points,
      currentValue: Number(last?.value ?? 0),
      changeValue: Number(last?.value ?? 0) - Number(first?.value ?? 0),
      currentSol: Number(last?.sol ?? 0),
      changeSol: Number(last?.sol ?? 0) - Number(first?.sol ?? 0)
    });
  });

  app.get("/api/balance/tokens", (req, res) => {
    const dateText = String(req.query.date ?? "").trim();
    const unit = String(req.query.unit ?? "usd").toLowerCase() === "native" ? "native" : "usd";
    const dateBase = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? new Date(`${dateText}T00:00:00`) : new Date();
    const fromTs = new Date(
      dateBase.getFullYear(),
      dateBase.getMonth(),
      dateBase.getDate(),
      0,
      0,
      0,
      0
    ).getTime();
    const toTs = fromTs + (24 * 60 * 60 * 1000) - 1;
    const history = (state.balanceHistory ?? [])
      .filter((row) => Number(row?.ts) >= fromTs && Number(row?.ts) <= toTs)
      .map((row) => ({
        ts: Number(row.ts),
        tokens: Array.isArray(row.tokens) ? row.tokens : []
      }))
      .sort((a, b) => a.ts - b.ts);

    const byToken = new Map();
    for (const row of history) {
      for (const token of row.tokens) {
        const mint = String(token?.mint ?? "").trim();
        if (!mint) continue;
        if (!byToken.has(mint)) {
          byToken.set(mint, {
            token: mint,
            symbol: String(token?.symbol || token?.name || mint.slice(0, 6)),
            name: String(token?.name || token?.symbol || mint.slice(0, 6)),
            points: []
          });
        }
        byToken.get(mint).points.push({
          ts: row.ts,
          usd: Number(token?.valueUsd ?? 0),
          native: Number(token?.amountUi ?? 0)
        });
      }
    }

    let series = Array.from(byToken.values())
      .filter((s) => s.points.length > 0)
      .sort((a, b) => {
        const av = Number(a.points[a.points.length - 1]?.usd ?? 0);
        const bv = Number(b.points[b.points.length - 1]?.usd ?? 0);
        return bv - av;
      })
      .slice(0, 7);

    if (!series.length) {
      const mk = (base, ampA, ampB, name) => {
        const points = [];
        const step = 15 * 60 * 1000;
        for (let ts = fromTs; ts <= toTs; ts += step) {
          const i = (ts - fromTs) / step;
          const v = base + Math.sin(i / 2.7) * ampA + Math.cos(i / 4.3) * ampB;
          points.push({
            ts,
            usd: Number(v.toFixed(4)),
            native: Number(v.toFixed(4))
          });
        }
        return { token: name, symbol: name, name, points };
      };
      series = [mk(1.5, 0.3, 0.08, "BTC"), mk(10, 1.5, 0.5, "ETH"), mk(500, 6, 3, "USDT")];
    }

    res.json({
      ok: true,
      date: new Date(fromTs).toISOString().slice(0, 10),
      unit,
      fromTs,
      toTs,
      tokenCount: series.length,
      series
    });
  });

  app.get("/api/monitor/wallets", (_req, res) => {
    const wallets = walletMonitor ? walletMonitor.listWallets() : [];
    res.json({ ok: true, wallets });
  });

  app.get("/api/ppi/wallets", async (req, res) => {
    try {
      const wallets = walletMonitor ? walletMonitor.listWallets() : [];
      const days = Number(req.query.days ?? 30);
      const txLimit = Number(req.query.txLimit ?? 10_000);
      const force =
        String(req.query.force ?? "false").toLowerCase() === "true" ||
        String(req.query.refresh ?? "false").toLowerCase() === "true";
      const ranked = ppiService
        ? await ppiService.getRankedWallets(wallets, {
          force,
          options: { days, txLimit, entryMcMin: 15_000 }
        })
        : [];
      res.json({ ok: true, wallets: ranked, updatedAt: Date.now() });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get("/api/selfcheck", async (req, res) => {
    try {
      const force = String(req.query.force ?? "false").toLowerCase() === "true";
      if (force || !selfCheckService?.getLatest()) {
        const report = await selfCheckService.run();
        res.json({ ok: true, report });
        return;
      }
      res.json({ ok: true, report: selfCheckService.getLatest() });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post("/api/monitor/wallets", async (req, res) => {
    try {
      const wallet = String(req.body?.wallet ?? "").trim();
      if (!wallet) {
        res.status(400).json({ ok: false, error: "wallet is required" });
        return;
      }
      if (!walletMonitor) {
        res.status(400).json({ ok: false, error: "wallet monitor is not enabled" });
        return;
      }
      const out = await walletMonitor.addWallet(wallet);
      const rules = getRules();
      const monitoring = rules.monitoring ?? {};
      const wallets = Array.from(new Set([...(monitoring.wallets ?? []), wallet]));
      monitoring.wallets = wallets;
      rules.monitoring = monitoring;
      const copyStrategy = rules.copyStrategy ?? {};
      const copyWallets = Array.from(new Set([...(copyStrategy.wallets ?? []), ...(copyStrategy.wallet ? [copyStrategy.wallet] : []), wallet]));
      copyStrategy.wallets = copyWallets;
      rules.copyStrategy = copyStrategy;
      setRules(rules);
      fs.writeFileSync(rulesFilePath, `${JSON.stringify(rules, null, 2)}\n`, "utf8");
      state.monitorWalletCount = wallets.length;
      if (ppiService) {
        ppiService.getWalletPpi(wallet, {
          force: true,
          options: { days: 30, txLimit: 10_000, entryMcMin: 15_000 }
        }).catch((error) => {
          logger.warn("ppi refresh after wallet add failed", { wallet, message: error.message });
        });
      }
      res.json({ ok: true, ...out, wallets });
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  app.delete("/api/monitor/wallets/:wallet", (req, res) => {
    try {
      const wallet = String(req.params.wallet ?? "").trim();
      if (!wallet) {
        res.status(400).json({ ok: false, error: "wallet is required" });
        return;
      }
      if (!walletMonitor) {
        res.status(400).json({ ok: false, error: "wallet monitor is not enabled" });
        return;
      }
      const out = walletMonitor.removeWallet(wallet);
      const rules = getRules();
      const monitoring = rules.monitoring ?? {};
      const wallets = (monitoring.wallets ?? []).filter((v) => v !== wallet);
      monitoring.wallets = wallets;
      rules.monitoring = monitoring;
      const copyStrategy = rules.copyStrategy ?? {};
      if (Array.isArray(copyStrategy.wallets)) {
        copyStrategy.wallets = copyStrategy.wallets.filter((v) => v !== wallet);
      }
      if (copyStrategy.wallet === wallet) {
        copyStrategy.wallet = copyStrategy.wallets?.[0] ?? "";
      }
      rules.copyStrategy = copyStrategy;
      setRules(rules);
      fs.writeFileSync(rulesFilePath, `${JSON.stringify(rules, null, 2)}\n`, "utf8");
      state.monitorWalletCount = wallets.length;
      res.json({ ok: true, ...out, wallets });
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  app.post("/api/trade/sell", async (req, res) => {
    try {
      const mint = String(req.body?.mint ?? "").trim();
      const percent = Number(req.body?.percent ?? 100);
      const requestedSlippageBps = Number(req.body?.slippageBps ?? 0);
      const rules = getRules();
      const defaultSlippageBps = Number(rules?.copyStrategy?.slippageBps ?? 500);
      const slippageBps =
        Number.isFinite(requestedSlippageBps) && requestedSlippageBps > 0
          ? requestedSlippageBps
          : defaultSlippageBps;

      if (!mint) {
        res.status(400).json({ ok: false, error: "mint is required" });
        return;
      }
      if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
        res.status(400).json({ ok: false, error: "percent must be between 0 and 100" });
        return;
      }

      const balanceUi = await trader.getTokenBalanceUi(mint);
      if (!Number.isFinite(balanceUi) || balanceUi <= 0) {
        res.status(400).json({ ok: false, error: "No token balance available to sell." });
        return;
      }

      const sellAmountUi = balanceUi * (percent / 100);
      const minLamportsForSellSetup = 2_039_280 + 150_000;
      let walletLamports = await trader.connection.getBalance(trader.wallet.publicKey, "confirmed");
      let reclaim = { closed: 0, signatures: [] };
      if (walletLamports < minLamportsForSellSetup) {
        reclaim = await trader.reclaimAllEmptyTokenAccounts();
        walletLamports = await trader.connection.getBalance(trader.wallet.publicKey, "confirmed");
      }
      if (walletLamports < minLamportsForSellSetup) {
        res.status(400).json({
          ok: false,
          error: `Insufficient SOL for sell setup. Need >= ${(minLamportsForSellSetup / 1_000_000_000).toFixed(6)} SOL, current ${(walletLamports / 1_000_000_000).toFixed(6)} SOL.`,
          hint: "Deposit a bit more SOL or free rent by closing empty token accounts."
        });
        return;
      }
      const result = await trader.executeAction({
        side: "sell",
        inputMint: mint,
        outputMint: SOL_MINT,
        amount: sellAmountUi,
        slippageBps
      });
      const close = await trader.closeEmptyTokenAccountsForMint(mint);
      const payload = {
        type: "manual_sell",
        mint,
        percent,
        soldUiAmount: sellAmountUi,
        reclaim,
        result,
        close,
        timestamp: Date.now()
      };
      state.trades.push(payload);
      if (state.trades.length > 200) state.trades.shift();
      res.json({ ok: true, ...payload });
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  app.get("/api/token/:mint", async (req, res) => {
    try {
      const snapshot = await tokenDataService.getTokenSnapshot(req.params.mint, {
        preferFast: true
      });
      if (!snapshot) {
        res.status(404).json({ ok: false, error: "No snapshot available for mint." });
        return;
      }
      state.priceFeed = tokenDataService.getHealth();
      res.json({ ok: true, snapshot });
    } catch (error) {
      res.status(500).json({ ok: false, error: error.message });
    }
  });

  app.get("/api/token/:mint/diagnose", async (req, res) => {
    const mint = req.params.mint;
    const checks = [];
    const probes = [
      {
        name: "birdeye",
        fn: () => tokenDataService.fromBirdeye(mint, { timeoutMs: 6000, retries: 0 })
      },
      {
        name: "dexscreener",
        fn: () => tokenDataService.fromDexScreener(mint, { timeoutMs: 6000, retries: 0 })
      },
      {
        name: "geckoterminal",
        fn: () => tokenDataService.fromGeckoTerminal(mint, { timeoutMs: 6000, retries: 0 })
      },
      {
        name: "jupiter_quote",
        fn: () => tokenDataService.fromJupiterQuote(mint, { timeoutMs: 6000, retries: 0 })
      },
      { name: "rpc_fallback", fn: () => tokenDataService.fromRpcFallback(mint) }
    ];
    for (const probe of probes) {
      try {
        const data = await probe.fn();
        checks.push({ source: probe.name, ok: true, data });
      } catch (error) {
        checks.push({ source: probe.name, ok: false, error: error.message });
      }
    }
    res.json({ ok: true, mint, checks });
  });

  app.post("/api/rules", (req, res) => {
    try {
      setRules(req.body);
      if (walletMonitor) {
        const desired = Array.from(
          new Set((req.body?.monitoring?.wallets ?? []).map((v) => String(v).trim()).filter(Boolean))
        );
        const current = walletMonitor.listWallets();
        for (const wallet of current) {
          if (!desired.includes(wallet)) walletMonitor.removeWallet(wallet);
        }
        for (const wallet of desired) {
          walletMonitor.addWallet(wallet).catch((error) => {
            logger.warn("failed to sync monitor wallet from rules", {
              wallet,
              message: error.message
            });
          });
        }
        state.monitorWalletCount = desired.length;
      }
      fs.writeFileSync(rulesFilePath, `${JSON.stringify(req.body, null, 2)}\n`, "utf8");
      res.json({ ok: true });
    } catch (error) {
      res.status(400).json({ ok: false, error: error.message });
    }
  });

  const server = app.listen(port, () => {
    logger.info(`UI server started at http://localhost:${port}`);
  });

  return server;
}


