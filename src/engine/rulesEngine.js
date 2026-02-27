function compare(operator, left, right) {
  if (operator === "lte") return left <= right;
  if (operator === "gte") return left >= right;
  if (operator === "lt") return left < right;
  if (operator === "gt") return left > right;
  if (operator === "eq") return left === right;
  throw new Error(`Unsupported operator: ${operator}`);
}

function inBand(value, center, pct) {
  const lower = center * (1 - pct);
  const upper = center * (1 + pct);
  return value >= lower && value <= upper;
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTokenDiffForOwner(tx, owner) {
  const pre = tx?.meta?.preTokenBalances ?? [];
  const post = tx?.meta?.postTokenBalances ?? [];
  const byMint = new Map();
  for (const row of pre) {
    if (row.owner !== owner) continue;
    byMint.set(row.mint, {
      pre: Number(row.uiTokenAmount?.uiAmount ?? 0),
      post: 0
    });
  }
  for (const row of post) {
    if (row.owner !== owner) continue;
    const existing = byMint.get(row.mint) ?? { pre: 0, post: 0 };
    existing.post = Number(row.uiTokenAmount?.uiAmount ?? 0);
    byMint.set(row.mint, existing);
  }
  const out = [];
  for (const [mint, val] of byMint.entries()) {
    const delta = val.post - val.pre;
    if (delta !== 0) out.push({ mint, delta });
  }
  return out;
}

export class RulesEngine {
  constructor({ rules, tokenDataService, trader, logger, onEvent, onTrade, agentGate }) {
    this.rules = rules;
    this.tokenDataService = tokenDataService;
    this.trader = trader;
    this.logger = logger;
    this.onEvent = onEvent;
    this.onTrade = onTrade;
    this.agentGate = agentGate;
    this.lastTriggered = new Map();
    this.cooldownMs = 60_000;
    this.watchlist = new Map();
    this.positions = new Map();
    this.inflightCopyBuys = new Set();
    this.knownBotTradeSignatures = new Map();
    this.manualWalletLastSeenSig = null;
    this.manualWalletBootstrapDone = false;
  }

  setRules(nextRules) {
    if (typeof nextRules !== "object" || nextRules === null) {
      throw new Error("Rules payload must be a JSON object.");
    }
    this.rules = nextRules;
  }

  getRules() {
    return this.rules;
  }

  getRuntimeState() {
    return {
      watchlist: Array.from(this.watchlist.values()).sort((a, b) => b.addedAt - a.addedAt),
      positions: Array.from(this.positions.values())
    };
  }

  async checkAgentGateForBuy(mint, context = {}) {
    if (typeof this.agentGate !== "function") {
      return { allow: true, reason: "agent gate disabled", decision: null };
    }
    try {
      const out = await this.agentGate({ mint, context });
      const allow = out?.allow !== false;
      const decision = out?.decision ?? null;
      const reason = String(out?.reason ?? (allow ? "allowed" : "blocked"));
      this.onEvent?.({
        type: "agent_gate_result",
        mint,
        allow,
        reason,
        side: decision?.side ?? null,
        confidence: Number(decision?.confidence ?? 0),
        context,
        timestamp: Date.now()
      });
      if (!allow) {
        this.onTrade?.({
          type: "agent_gate_block",
          mint,
          reason,
          side: decision?.side ?? null,
          confidence: Number(decision?.confidence ?? 0),
          context,
          timestamp: Date.now()
        });
      }
      return { allow, reason, decision };
    } catch (error) {
      const message = String(error?.message ?? error);
      this.onTrade?.({
        type: "agent_gate_error",
        mint,
        error: message,
        context,
        timestamp: Date.now()
      });
      return { allow: false, reason: `agent gate error: ${message}`, decision: null };
    }
  }

  canTrigger(ruleName) {
    const last = this.lastTriggered.get(ruleName) ?? 0;
    return Date.now() - last > this.cooldownMs;
  }

  markTrigger(ruleName) {
    this.lastTriggered.set(ruleName, Date.now());
  }

  getCopyCfg() {
    return this.rules?.copyStrategy ?? null;
  }

  getWalletOverride(wallet) {
    const cfg = this.getCopyCfg();
    const map = cfg?.walletOverrides;
    if (!map || typeof map !== "object") return null;
    const row = map[wallet];
    if (!row || typeof row !== "object") return null;
    return row;
  }

  resolveCopyExecutionConfig(wallet) {
    const cfg = this.getCopyCfg();
    const override = this.getWalletOverride(wallet);
    const fixedBuySol = num(override?.fixedBuySol, num(cfg?.fixedBuySol, 0.01));
    const manageExits = !(override?.disablePositionManagement === true);
    const slippageBps = num(override?.slippageBps, num(cfg?.slippageBps, 500));
    const retryMaxAttempts = Math.max(1, Math.floor(num(override?.retryMaxAttempts, num(cfg?.retryMaxAttempts, 1))));
    const retryWindowMs = Math.max(1_000, Math.floor(num(override?.retryWindowMs, num(cfg?.retryWindowMs, 60_000))));
    const retryDelayMs = Math.max(500, Math.floor(num(override?.retryDelayMs, num(cfg?.retryDelayMs, 10_000))));
    return {
      fixedBuySol,
      manageExits,
      slippageBps,
      retryMaxAttempts,
      retryWindowMs,
      retryDelayMs,
      override
    };
  }

  isCopySourceWallet(wallet) {
    const cfg = this.getCopyCfg();
    if (!cfg?.enabled) return false;
    if (Array.isArray(cfg.wallets) && cfg.wallets.length > 0) {
      return cfg.wallets.includes(wallet);
    }
    return cfg.wallet === wallet;
  }

  async ensurePositionSnapshot(mint) {
    if (this.positions.has(mint)) return this.positions.get(mint);
    const bal = await this.trader.getTokenBalanceUi(mint);
    if (bal <= 0) return null;
    const snap = await this.tokenDataService.getTokenSnapshot(mint);
    const pos = {
      mint,
      entryMarketCapUsd: Number(snap?.marketCapUsd ?? snap?.fdv ?? 0),
      soldFraction: 0,
      trailingActive: false,
      peakMarketCapUsd: Number(snap?.marketCapUsd ?? snap?.fdv ?? 0),
      maxTpReached: false,
      tp500Done: false,
      tp1000Done: false,
      tp1500Done: false
    };
    this.positions.set(mint, pos);
    return pos;
  }

  async buyFixedAmount(mint, solAmount, slippageBps, context = {}) {
    const gate = await this.checkAgentGateForBuy(mint, context);
    if (!gate.allow) {
      throw new Error(`agent gate blocked buy: ${gate.reason}`);
    }
    const action = {
      side: "buy",
      inputMint: "So11111111111111111111111111111111111111112",
      outputMint: mint,
      amount: solAmount,
      slippageBps
    };
    const result = await this.trader.executeAction(action);
    this.rememberBotTradeSignature(result);
    return result;
  }

  async sellTokenAmount(mint, tokenUiAmount, slippageBps) {
    const action = {
      side: "sell",
      inputMint: mint,
      outputMint: "So11111111111111111111111111111111111111112",
      amount: tokenUiAmount,
      slippageBps
    };
    const result = await this.trader.executeAction(action);
    this.rememberBotTradeSignature(result);
    return result;
  }

  rememberBotTradeSignature(result) {
    const sig = String(result?.signature ?? "").trim();
    if (!sig) return;
    this.knownBotTradeSignatures.set(sig, Date.now());
  }

  pruneKnownBotTradeSignatures() {
    const cutoff = Date.now() - 6 * 60 * 60 * 1000;
    for (const [sig, ts] of this.knownBotTradeSignatures.entries()) {
      if (ts < cutoff) this.knownBotTradeSignatures.delete(sig);
    }
  }

  getManualTpProfile(cfg, manualBuySol) {
    const enabled = Boolean(cfg?.manualSelfTpEnabled ?? true);
    if (!enabled) return null;
    const highBuy = num(cfg?.manualSelfTpHighBuySol, 0.2);
    const midBuy = num(cfg?.manualSelfTpMidBuySol, 0.05);
    if (manualBuySol > highBuy) {
      return {
        mode: "high",
        tp1Pct: num(cfg?.manualSelfTpHighTakeProfit1Pct, 200),
        tp1TargetSoldFraction: num(cfg?.manualSelfTpHighSell1Fraction, 0.25),
        tp2Pct: num(cfg?.manualSelfTpHighTakeProfit2Pct, 300),
        tp2TargetSoldFraction:
          num(cfg?.manualSelfTpHighSell1Fraction, 0.25) +
          num(cfg?.manualSelfTpHighSell2Fraction, 0.25)
      };
    }
    if (manualBuySol > midBuy) {
      return {
        mode: "mid",
        tp1Pct: num(cfg?.manualSelfTpMidTakeProfitPct, 300),
        tp1TargetSoldFraction: num(cfg?.manualSelfTpMidSellFraction, 1)
      };
    }
    return null;
  }

  async bootstrapManualWalletTracker() {
    if (this.manualWalletBootstrapDone) return;
    const key = this.trader.wallet.publicKey;
    const signatures = await this.trader.connection.getSignaturesForAddress(key, { limit: 1 });
    this.manualWalletLastSeenSig = signatures?.[0]?.signature ?? null;
    this.manualWalletBootstrapDone = true;
  }

  async pollManualWalletBuys() {
    const cfg = this.getCopyCfg();
    if (!cfg?.enabled) return;
    await this.bootstrapManualWalletTracker();
    this.pruneKnownBotTradeSignatures();

    const wallet = this.trader.wallet.publicKey.toBase58();
    const key = this.trader.wallet.publicKey;
    const sigs = await this.trader.connection.getSignaturesForAddress(key, { limit: 20 });
    if (!sigs.length) return;

    const stopSig = this.manualWalletLastSeenSig;
    const fresh = [];
    for (const row of sigs) {
      if (row.signature === stopSig) break;
      fresh.push(row.signature);
    }
    if (sigs[0]?.signature) {
      this.manualWalletLastSeenSig = sigs[0].signature;
    }
    for (const sig of fresh.reverse()) {
      if (this.knownBotTradeSignatures.has(sig)) continue;
      const tx = await this.trader.connection.getParsedTransaction(sig, {
        maxSupportedTransactionVersion: 0
      });
      const accountKeys = tx?.transaction?.message?.accountKeys ?? [];
      const walletIndex = accountKeys.findIndex((k) => {
        const keyStr = k?.pubkey?.toBase58 ? k.pubkey.toBase58() : String(k?.pubkey ?? k);
        return keyStr === wallet;
      });
      let solSpentSol = 0;
      if (walletIndex >= 0) {
        const pre = Number(tx?.meta?.preBalances?.[walletIndex] ?? 0);
        const post = Number(tx?.meta?.postBalances?.[walletIndex] ?? 0);
        const delta = post - pre;
        solSpentSol = Math.max(0, -delta) / 1_000_000_000;
      }
      if (solSpentSol <= 0) continue;

      const profile = this.getManualTpProfile(cfg, solSpentSol);
      if (!profile) continue;
      const tokenDiffs = getTokenDiffForOwner(tx, wallet);
      const bought = tokenDiffs.filter((v) => Number(v.delta) > 0);
      for (const inc of bought) {
        const mint = inc.mint;
        if (!mint || this.positions.has(mint)) continue;
        const hasPosition = await this.trader.hasTokenPosition(mint);
        if (!hasPosition) continue;
        const snap = await this.tokenDataService.getTokenSnapshot(mint, { preferFast: true });
        const entryMarketCapUsd = Number(snap?.marketCapUsd ?? snap?.fdv ?? 0);
        if (!Number.isFinite(entryMarketCapUsd) || entryMarketCapUsd <= 0) continue;
        this.positions.set(mint, {
          mint,
          entryMarketCapUsd,
          soldFraction: 0,
          trailingActive: false,
          peakMarketCapUsd: entryMarketCapUsd,
          source: "manual",
          manualBuySol: solSpentSol,
          manualTp: profile
        });
        this.onTrade?.({
          type: "manual_position_tracked",
          mint,
          signature: sig,
          manualBuySol: solSpentSol,
          manualTpMode: profile.mode,
          timestamp: Date.now()
        });
      }
    }
  }

  async handleCopyWalletBuy(event, mint) {
    const cfg = this.getCopyCfg();
    if (!cfg?.enabled) return;
    if (!this.isCopySourceWallet(event.wallet)) return;
    if (!mint) return;
    const execCfg = this.resolveCopyExecutionConfig(event.wallet);

    if (this.inflightCopyBuys.has(mint)) {
      this.logger.info("skip copy buy because mint buy is already in flight", { mint });
      return;
    }
    this.inflightCopyBuys.add(mint);
    try {
      if (this.positions.has(mint)) {
        this.logger.info("skip buy because token already tracked in strategy positions", { mint });
        return;
      }

      const hasPosition = await this.trader.hasTokenPosition(mint);
      if (hasPosition) {
        this.logger.info("skip buy because token already in wallet", { mint });
        return;
      }

      const snap = await this.tokenDataService.getTokenSnapshot(mint);
      const marketCap = Number(snap?.marketCapUsd ?? snap?.fdv ?? 0);
      if (!Number.isFinite(marketCap) || marketCap <= 0) {
        this.logger.warn("skip buy because market cap unavailable", { mint });
        return;
      }
      if (marketCap < cfg.minMarketCapUsd) {
        const observeMs = Math.max(1_000, num(cfg.lowMcObserveMs, 60 * 60 * 1000));
        const triggerMc = Math.max(num(cfg.minMarketCapUsd, 15_000), num(cfg.lowMcTriggerMarketCapUsd, 20_000));
        this.watchlist.set(mint, {
          mint,
          kind: "low_mc_breakout",
          targetMarketCapUsd: marketCap,
          triggerMarketCapUsd: triggerMc,
          buySol: execCfg.fixedBuySol,
          slippageBps: execCfg.slippageBps,
          manageExits: execCfg.manageExits,
          sourceWallet: event.wallet,
          addedAt: Date.now(),
          expiresAt: Date.now() + observeMs,
          reason: `source buy below min mcap (${marketCap} < ${cfg.minMarketCapUsd}), observe breakout`
        });
        this.logger.info("skip immediate buy, added to low-mc observe watchlist", {
          mint,
          marketCap,
          triggerMc,
          observeMs
        });
        return;
      }

      try {
        const result = await this.buyFixedAmountWithRetry(mint, execCfg, event.wallet);
        this.positions.set(mint, {
          mint,
          entryMarketCapUsd: marketCap,
          soldFraction: 0,
          trailingActive: false,
          peakMarketCapUsd: marketCap,
          maxTpReached: false,
          tp500Done: false,
          tp1000Done: false,
          tp1500Done: false,
          manageExits: execCfg.manageExits,
          sourceWallet: event.wallet,
          buySol: execCfg.fixedBuySol
        });
        this.watchlist.delete(mint);
        this.onTrade?.({
          type: "copy_buy",
          mint,
          marketCapUsd: marketCap,
          manageExits: execCfg.manageExits,
          sourceWallet: event.wallet,
          slippageBps: execCfg.slippageBps,
          result,
          timestamp: Date.now()
        });
      } catch (error) {
        this.watchlist.set(mint, {
          mint,
          kind: "reentry_band",
          targetMarketCapUsd: marketCap,
          buySol: execCfg.fixedBuySol,
          slippageBps: execCfg.slippageBps,
          manageExits: execCfg.manageExits,
          sourceWallet: event.wallet,
          addedAt: Date.now(),
          reason: error.message
        });
        throw error;
      }
    } finally {
      this.inflightCopyBuys.delete(mint);
    }
  }

  async buyFixedAmountWithRetry(mint, execCfg, sourceWallet) {
    const attempts = Math.max(1, Number(execCfg.retryMaxAttempts ?? 1));
    const retryWindowMs = Math.max(1_000, Number(execCfg.retryWindowMs ?? 60_000));
    const retryDelayMs = Math.max(500, Number(execCfg.retryDelayMs ?? 10_000));
    const started = Date.now();
    let lastError = null;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const result = await this.buyFixedAmount(mint, execCfg.fixedBuySol, execCfg.slippageBps, {
          source: "copy_wallet",
          sourceWallet
        });
        if (attempt > 1) {
          this.onTrade?.({
            type: "copy_buy_retry_success",
            mint,
            sourceWallet,
            attempt,
            maxAttempts: attempts,
            slippageBps: execCfg.slippageBps,
            timestamp: Date.now()
          });
        }
        return result;
      } catch (error) {
        lastError = error;
        const elapsed = Date.now() - started;
        const nextElapsed = elapsed + retryDelayMs;
        const canRetry = attempt < attempts && nextElapsed <= retryWindowMs;
        this.onTrade?.({
          type: "copy_buy_retry_error",
          mint,
          sourceWallet,
          attempt,
          maxAttempts: attempts,
          slippageBps: execCfg.slippageBps,
          error: error.message,
          timestamp: Date.now()
        });
        if (String(error?.message ?? "").includes("agent gate blocked buy")) {
          break;
        }
        if (!canRetry) break;
        await sleep(retryDelayMs);
      }
    }
    throw lastError ?? new Error("copy buy retry failed");
  }

  async evaluateWatchlistAndPositions() {
    const cfg = this.getCopyCfg();
    if (!cfg?.enabled) return;
    const takeProfitEnabled = cfg.takeProfitEnabled !== false;
    try {
      await this.pollManualWalletBuys();
    } catch (error) {
      this.logger.warn("manual wallet buy polling failed", error.message);
    }

    for (const [mint, w] of Array.from(this.watchlist.entries())) {
      try {
        const snap = await this.tokenDataService.getTokenSnapshot(mint);
        const marketCap = Number(snap?.marketCapUsd ?? snap?.fdv ?? 0);
        if (!Number.isFinite(marketCap) || marketCap <= 0) continue;

        const hasPosition = await this.trader.hasTokenPosition(mint);
        const watchKind = String(w?.kind ?? "reentry_band");

        if (watchKind === "low_mc_breakout") {
          if (Date.now() > Number(w.expiresAt ?? 0)) {
            this.watchlist.delete(mint);
            this.onEvent?.({
              type: "watchlist_expired",
              kind: "low_mc_breakout",
              mint,
              timestamp: Date.now()
            });
            continue;
          }
          if (hasPosition) {
            await this.ensurePositionSnapshot(mint);
            this.watchlist.delete(mint);
            continue;
          }
          const triggerMc = Number(w.triggerMarketCapUsd ?? num(cfg.lowMcTriggerMarketCapUsd, 20_000));
          if (marketCap >= triggerMc) {
            const buySol = num(w.buySol, cfg.fixedBuySol);
            const slippageBps = num(w.slippageBps, cfg.slippageBps);
            const manageExits = w.manageExits !== false;
            const result = await this.buyFixedAmount(mint, buySol, slippageBps, {
              source: "watchlist_breakout",
              sourceWallet: w.sourceWallet ?? null
            });
            this.positions.set(mint, {
              mint,
              entryMarketCapUsd: marketCap,
              soldFraction: 0,
              trailingActive: false,
              peakMarketCapUsd: marketCap,
              maxTpReached: false,
              tp500Done: false,
              tp1000Done: false,
              tp1500Done: false,
              manageExits,
              sourceWallet: w.sourceWallet ?? null,
              buySol
            });
            this.watchlist.delete(mint);
            this.onTrade?.({
              type: "watchlist_breakout_buy",
              mint,
              marketCapUsd: marketCap,
              triggerMarketCapUsd: triggerMc,
              manageExits,
              sourceWallet: w.sourceWallet ?? null,
              result,
              timestamp: Date.now()
            });
          }
          continue;
        }

        if (marketCap <= cfg.forceExitMarketCapUsd) {
          if (hasPosition) {
            const bal = await this.trader.getTokenBalanceUi(mint);
            if (bal > 0) {
              const result = await this.sellTokenAmount(mint, bal, cfg.slippageBps);
              const close = await this.trader.closeEmptyTokenAccountsForMint(mint);
              this.onTrade?.({
                type: "watchlist_force_exit",
                mint,
                marketCapUsd: marketCap,
                result,
                close,
                timestamp: Date.now()
              });
            }
          }
          this.watchlist.delete(mint);
          this.positions.delete(mint);
          continue;
        }

        if (!hasPosition && inBand(marketCap, w.targetMarketCapUsd, cfg.watchReentryBandPct)) {
          const buySol = num(w.buySol, cfg.fixedBuySol);
          const slippageBps = num(w.slippageBps, cfg.slippageBps);
          const manageExits = w.manageExits !== false;
          const result = await this.buyFixedAmount(mint, buySol, slippageBps, {
            source: "watchlist_reentry",
            sourceWallet: w.sourceWallet ?? null
          });
          this.positions.set(mint, {
            mint,
            entryMarketCapUsd: w.targetMarketCapUsd,
            soldFraction: 0,
            trailingActive: false,
            peakMarketCapUsd: marketCap,
            maxTpReached: false,
            tp500Done: false,
            tp1000Done: false,
            tp1500Done: false,
            manageExits,
            sourceWallet: w.sourceWallet ?? null,
            buySol
          });
          this.watchlist.delete(mint);
          this.onTrade?.({
            type: "watchlist_reentry_buy",
            mint,
            marketCapUsd: marketCap,
            targetMarketCapUsd: w.targetMarketCapUsd,
            manageExits,
            sourceWallet: w.sourceWallet ?? null,
            result,
            timestamp: Date.now()
          });
        }
      } catch (error) {
        this.logger.error("watchlist evaluation failed", { mint, message: error.message });
      }
    }

    for (const [mint, pos] of Array.from(this.positions.entries())) {
      try {
        const hasPosition = await this.trader.hasTokenPosition(mint);
        if (!hasPosition) {
          this.positions.delete(mint);
          continue;
        }
        const snap = await this.tokenDataService.getTokenSnapshot(mint);
        const marketCap = Number(snap?.marketCapUsd ?? snap?.fdv ?? 0);
        if (!Number.isFinite(marketCap) || marketCap <= 0 || pos.entryMarketCapUsd <= 0) continue;
        if (pos.manageExits === false) {
          continue;
        }
        if (takeProfitEnabled && pos.source === "manual" && pos.manualTp) {
          const ratio = marketCap / pos.entryMarketCapUsd;
          const remainingFraction = Math.max(0.000001, 1 - Number(pos.soldFraction ?? 0));
          const sellForTargetFraction = async (targetSoldFraction, tradeType) => {
            const target = Math.max(0, Math.min(1, Number(targetSoldFraction)));
            const currentSold = Math.max(0, Math.min(1, Number(pos.soldFraction ?? 0)));
            if (target <= currentSold) return false;
            const need = target - currentSold;
            const bal = await this.trader.getTokenBalanceUi(mint);
            const toSell = bal * (need / Math.max(0.000001, 1 - currentSold));
            if (toSell <= 0) return false;
            const result = await this.sellTokenAmount(mint, toSell, cfg.slippageBps);
            pos.soldFraction = target;
            this.onTrade?.({
              type: tradeType,
              mint,
              ratio,
              manualBuySol: pos.manualBuySol,
              result,
              timestamp: Date.now()
            });
            return true;
          };

          if (
            pos.manualTp.mode === "mid" &&
            ratio >= 1 + Number(pos.manualTp.tp1Pct ?? 300) / 100 &&
            Number(pos.soldFraction ?? 0) < Number(pos.manualTp.tp1TargetSoldFraction ?? 1)
          ) {
            await sellForTargetFraction(
              Number(pos.manualTp.tp1TargetSoldFraction ?? 1),
              "manual_take_profit_300_full"
            );
            if (Number(pos.soldFraction ?? 0) >= 0.999) {
              const close = await this.trader.closeEmptyTokenAccountsForMint(mint);
              this.onTrade?.({
                type: "manual_take_profit_close",
                mint,
                close,
                timestamp: Date.now()
              });
              this.positions.delete(mint);
            }
            continue;
          }

          if (pos.manualTp.mode === "high") {
            if (
              ratio >= 1 + Number(pos.manualTp.tp1Pct ?? 200) / 100 &&
              Number(pos.soldFraction ?? 0) < Number(pos.manualTp.tp1TargetSoldFraction ?? 0.25)
            ) {
              await sellForTargetFraction(
                Number(pos.manualTp.tp1TargetSoldFraction ?? 0.25),
                "manual_take_profit_200_sell25"
              );
            }
            if (
              ratio >= 1 + Number(pos.manualTp.tp2Pct ?? 300) / 100 &&
              Number(pos.soldFraction ?? 0) < Number(pos.manualTp.tp2TargetSoldFraction ?? 0.5)
            ) {
              await sellForTargetFraction(
                Number(pos.manualTp.tp2TargetSoldFraction ?? 0.5),
                "manual_take_profit_300_sell25"
              );
            }
            continue;
          }
          if (remainingFraction > 0) continue;
        }

        if (marketCap <= cfg.forceExitMarketCapUsd) {
          const bal = await this.trader.getTokenBalanceUi(mint);
          if (bal > 0) {
            const result = await this.sellTokenAmount(mint, bal, cfg.slippageBps);
            const close = await this.trader.closeEmptyTokenAccountsForMint(mint);
            this.onTrade?.({
              type: "position_force_exit",
              mint,
              marketCapUsd: marketCap,
              result,
              close,
              timestamp: Date.now()
            });
          }
          this.positions.delete(mint);
          this.watchlist.delete(mint);
          continue;
        }

        const ratio = marketCap / pos.entryMarketCapUsd;
        if (!takeProfitEnabled) {
          continue;
        }
        const tp0Ratio = 1 + num(cfg.takeProfit0Pct, 500) / 100;
        const tp1Ratio = 1 + num(cfg.takeProfit1Pct, 1000) / 100;
        const tp2Ratio = 1 + num(cfg.takeProfit2Pct, 1500) / 100;

        if (!pos.tp1500Done && ratio >= tp2Ratio) {
          const bal = await this.trader.getTokenBalanceUi(mint);
          const toSell = bal * 0.5;
          if (toSell > 0) {
            const result = await this.sellTokenAmount(mint, toSell, cfg.slippageBps);
            pos.soldFraction = Math.min(1, Number(pos.soldFraction ?? 0) + 0.5);
            pos.trailingActive = true;
            pos.maxTpReached = true;
            pos.tp1500Done = true;
            pos.peakMarketCapUsd = marketCap;
            this.onTrade?.({
              type: "take_profit_1500",
              mint,
              ratio,
              result,
              timestamp: Date.now()
            });
          }
        }

        // User rule: lower TP levels are only allowed after highest TP is triggered.
        if (pos.maxTpReached && !pos.tp1000Done && ratio >= tp1Ratio) {
          const bal = await this.trader.getTokenBalanceUi(mint);
          const toSell = bal * 0.5;
          if (toSell > 0) {
            const result = await this.sellTokenAmount(mint, toSell, cfg.slippageBps);
            pos.soldFraction = Math.min(1, Number(pos.soldFraction ?? 0) + 0.25);
            pos.tp1000Done = true;
            this.onTrade?.({
              type: "take_profit_1000",
              mint,
              ratio,
              result,
              timestamp: Date.now()
            });
          }
        }

        if (pos.maxTpReached && !pos.tp500Done && ratio >= tp0Ratio) {
          const bal = await this.trader.getTokenBalanceUi(mint);
          const toSell = bal;
          if (toSell > 0) {
            const result = await this.sellTokenAmount(mint, toSell, cfg.slippageBps);
            pos.soldFraction = 1;
            pos.tp500Done = true;
            this.onTrade?.({
              type: "take_profit_500",
              mint,
              ratio,
              result,
              timestamp: Date.now()
            });
            const close = await this.trader.closeEmptyTokenAccountsForMint(mint);
            this.onTrade?.({
              type: "take_profit_full_exit",
              mint,
              close,
              timestamp: Date.now()
            });
            this.positions.delete(mint);
            continue;
          }
        }

        if (pos.trailingActive) {
          pos.peakMarketCapUsd = Math.max(pos.peakMarketCapUsd, marketCap);
          const dd = cfg.trailingDrawdownPct / 100;
          const trigger = pos.peakMarketCapUsd * (1 - dd);
          if (marketCap <= trigger) {
            const bal = await this.trader.getTokenBalanceUi(mint);
            if (bal > 0) {
              const result = await this.sellTokenAmount(mint, bal, cfg.slippageBps);
              const close = await this.trader.closeEmptyTokenAccountsForMint(mint);
              this.onTrade?.({
                type: "trailing_take_profit_exit",
                mint,
                marketCapUsd: marketCap,
                peakMarketCapUsd: pos.peakMarketCapUsd,
                result,
                close,
                timestamp: Date.now()
              });
            }
            this.positions.delete(mint);
          }
        }
      } catch (error) {
        this.logger.error("position evaluation failed", { mint, message: error.message });
      }
    }
  }

  async evaluatePriceRules() {
    for (const rule of this.rules.priceRules ?? []) {
      try {
        if (!rule.enabled) continue;
        if (!this.canTrigger(rule.name)) continue;

        const snapshot = await this.tokenDataService.getTokenSnapshot(rule.mint);
        if (!snapshot) {
          this.logger.warn(`no price snapshot for mint ${rule.mint}`);
          continue;
        }
        this.onEvent?.({
          type: "price_snapshot",
          rule: rule.name,
          snapshot,
          timestamp: Date.now()
        });

        const match = compare(
          rule.condition.operator,
          Number(snapshot.priceUsd),
          Number(rule.condition.priceUsd)
        );
        if (!match) continue;

        if (String(rule?.action?.side ?? "").toLowerCase() === "buy") {
          const inputMint = String(rule.action?.inputMint ?? "");
          const outputMint = String(rule.action?.outputMint ?? "");
          const mint = outputMint || inputMint;
          if (mint) {
            const gate = await this.checkAgentGateForBuy(mint, {
              source: "price_rule",
              ruleName: rule.name
            });
            if (!gate.allow) continue;
          }
        }
        const result = await this.trader.executeAction(rule.action);
        this.markTrigger(rule.name);
        this.onTrade?.({
          type: "price_rule_trade",
          ruleName: rule.name,
          result,
          timestamp: Date.now()
        });
      } catch (error) {
        this.onTrade?.({
          type: "price_rule_trade_error",
          ruleName: rule.name,
          error: error.message,
          timestamp: Date.now()
        });
      }
    }
  }

  async evaluateWalletEvent(event) {
    if (event.type !== "wallet_activity") return;
    if (this.isCopySourceWallet(event.wallet)) {
      const inc = event.tokenDiffs.find((v) => v.delta > 0);
      if (inc) {
        try {
          await this.handleCopyWalletBuy(event, inc.mint);
        } catch (error) {
          this.onTrade?.({
            type: "copy_buy_error",
            wallet: event.wallet,
            signature: event.signature,
            mint: inc.mint,
            error: error.message,
            timestamp: Date.now()
          });
        }
      }
    }
  }
}
