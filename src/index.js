import { Connection } from "@solana/web3.js";
import fs from "fs";
import path from "path";
import { loadEnv, loadRules } from "./config.js";
import { createLogger } from "./logger.js";
import { TokenDataService } from "./services/tokenData.js";
import { Trader } from "./services/trader.js";
import { WalletMonitor } from "./services/walletMonitor.js";
import { RulesEngine } from "./engine/rulesEngine.js";
import { startUiServer } from "./ui/server.js";
import { PpiService } from "./services/ppiService.js";
import { SelfCheckService } from "./services/selfCheck.js";
import { AgentGateService, loadAgentGateConfigFromEnv } from "./services/agentGate.js";
import { SOL_MINT } from "./constants.js";

async function main() {
  const env = loadEnv();
  const logger = createLogger(env.logLevel);
  const { rules, absolutePath } = loadRules(env.rulesPath);

  if (!rules?.bot?.enabled) {
    throw new Error("Bot is disabled in rules config (bot.enabled=false).");
  }

  const connection = new Connection(env.rpcUrl, "confirmed");
  const balanceHistoryPath = path.resolve(process.cwd(), "logs", "balance-history.json");
  const loadBalanceHistory = () => {
    try {
      if (!fs.existsSync(balanceHistoryPath)) return [];
      const text = fs.readFileSync(balanceHistoryPath, "utf8");
      const arr = JSON.parse(text);
      if (!Array.isArray(arr)) return [];
      return arr
        .map((p) => ({
          ts: Number(p?.ts),
          lamports: Number(p?.lamports),
          sol: Number(p?.sol),
          totalUsd: Number(p?.totalUsd),
          totalSol: Number(p?.totalSol),
          solUsd: Number(p?.solUsd),
          tokens: Array.isArray(p?.tokens)
            ? p.tokens
              .map((t) => ({
                mint: String(t?.mint ?? ""),
                symbol: String(t?.symbol ?? ""),
                name: String(t?.name ?? ""),
                amountUi: Number(t?.amountUi),
                priceUsd: Number(t?.priceUsd),
                valueUsd: Number(t?.valueUsd)
              }))
              .filter((t) => t.mint && Number.isFinite(t.amountUi))
            : []
        }))
        .filter(
          (p) =>
            Number.isFinite(p.ts) &&
            (Number.isFinite(p.totalUsd) || Number.isFinite(p.sol) || Number.isFinite(p.totalSol))
        )
        .sort((a, b) => a.ts - b.ts);
    } catch (_error) {
      return [];
    }
  };
  const persistBalanceHistory = () => {
    try {
      fs.mkdirSync(path.dirname(balanceHistoryPath), { recursive: true });
      fs.writeFileSync(balanceHistoryPath, `${JSON.stringify(state.balanceHistory)}\n`, "utf8");
    } catch (error) {
      logger.warn("balance history persist failed", error.message);
    }
  };
  const state = {
    startedAt: new Date().toISOString(),
    dryRun: env.dryRun,
    wallet: env.wallet.publicKey.toBase58(),
    monitorWalletCount: (rules?.monitoring?.wallets ?? []).length,
    pollIntervalMs: rules?.bot?.pollIntervalMs ?? 15_000,
    events: [],
    trades: [],
    priceFeed: {
      lastSource: null,
      lastSuccessAt: null,
      lastError: null
    },
    balanceHistory: loadBalanceHistory(),
    agentGate: null
  };
  const tokenDataService = new TokenDataService({
    connection,
    birdeyeBase: env.birdeyeBase,
    birdeyeApiKey: env.birdeyeApiKey,
    dexScreenerBase: env.dexScreenerBase,
    geckoTerminalBase: env.geckoTerminalBase,
    quoteApiBase: env.quoteApiBase,
    outboundProxyUrl: env.outboundProxyUrl,
    logger
  });
  const trader = new Trader({
    connection,
    wallet: env.wallet,
    quoteApiBase: env.quoteApiBase,
    jupiterApiBases: env.jupiterApiBases,
    jupiterApiKey: env.jupiterApiKey,
    jupiterOnly: env.jupiterOnly,
    outboundProxyUrl: env.outboundProxyUrl,
    pumpPortalBase: env.pumpPortalBase,
    pumpPortalPriorityFeeSol: env.pumpPortalPriorityFeeSol,
    minSolReserve: env.minSolReserve,
    dryRun: env.dryRun,
    logger
  });
  const ppiService = new PpiService({
    birdeyeBase: env.birdeyeBase,
    birdeyeApiKey: env.birdeyeApiKey,
    heliusApiKey: env.heliusApiKey,
    outboundProxyUrl: env.outboundProxyUrl,
    tokenDataService,
    logger
  });
  const selfCheckService = new SelfCheckService({
    env,
    connection,
    tokenDataService,
    trader,
    walletMonitor: null,
    ppiService,
    logger
  });
  const agentGate = new AgentGateService({
    ...loadAgentGateConfigFromEnv(env),
    logger
  });
  state.agentGate = agentGate.getStatus();
  const engine = new RulesEngine({
    rules,
    tokenDataService,
    trader,
    logger,
    agentGate: ({ mint, context }) => agentGate.evaluateMint(mint, context),
    onEvent: (event) => {
      state.events.push(event);
      if (state.events.length > 300) state.events.shift();
      state.priceFeed = tokenDataService.getHealth();
      state.agentGate = agentGate.getStatus();
    },
    onTrade: (trade) => {
      state.trades.push(trade);
      if (state.trades.length > 200) state.trades.shift();
      state.agentGate = agentGate.getStatus();
    }
  });

  logger.info("bot started", {
    wallet: env.wallet.publicKey.toBase58(),
    dryRun: env.dryRun,
    rulesPath: absolutePath
  });
  logger.info("agent gate config", {
    enabled: agentGate.getStatus().enabled,
    minConfidence: agentGate.getStatus().minConfidence,
    timeoutMs: agentGate.getStatus().timeoutMs,
    cacheMs: agentGate.getStatus().cacheMs,
    failOpen: agentGate.getStatus().failOpen
  });
  let samplingBalance = false;

  async function sampleWalletBalance() {
    if (samplingBalance) return;
    samplingBalance = true;
    try {
      const lamports = await connection.getBalance(env.wallet.publicKey, "confirmed");
      const sol = lamports / 1_000_000_000;
      const holdings = await trader.getWalletHoldings();
      const solPriceSnap = await tokenDataService.getTokenSnapshot(SOL_MINT, { preferFast: true });
      const solUsd = Number(solPriceSnap?.priceUsd ?? 0);
      let totalUsd = Number.isFinite(solUsd) && solUsd > 0 ? sol * solUsd : 0;
      let pricedTokenCount = 0;
      const tokenSnapshots = [];
      for (const token of holdings.tokens ?? []) {
        const amountUi = Number(token?.amountUi ?? 0);
        if (!Number.isFinite(amountUi) || amountUi <= 0) continue;
        const snap = await tokenDataService.getTokenSnapshot(token.mint, { preferFast: true });
        const priceUsd = Number(snap?.priceUsd ?? 0);
        const valueUsd = Number.isFinite(priceUsd) && priceUsd > 0 ? amountUi * priceUsd : null;
        tokenSnapshots.push({
          mint: token.mint,
          symbol: token.symbol || token.name || token.mint.slice(0, 6),
          name: token.name || token.symbol || token.mint.slice(0, 6),
          amountUi,
          priceUsd: Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : null,
          valueUsd
        });
        if (Number.isFinite(priceUsd) && priceUsd > 0) {
          totalUsd += valueUsd;
          pricedTokenCount += 1;
        }
      }
      tokenSnapshots.push({
        mint: SOL_MINT,
        symbol: "SOL",
        name: "SOL",
        amountUi: sol,
        priceUsd: Number.isFinite(solUsd) && solUsd > 0 ? solUsd : null,
        valueUsd: Number.isFinite(solUsd) && solUsd > 0 ? sol * solUsd : null
      });

      const prev = state.balanceHistory[state.balanceHistory.length - 1];
      const safeTotalUsd = Number.isFinite(totalUsd) && totalUsd > 0 ? totalUsd : Number(prev?.totalUsd ?? 0);
      state.balanceHistory.push({
        ts: Date.now(),
        lamports,
        sol,
        totalSol: sol,
        totalUsd: safeTotalUsd,
        solUsd: Number.isFinite(solUsd) ? solUsd : null,
        pricedTokenCount,
        tokens: tokenSnapshots
      });
      const keepMs = 8 * 24 * 60 * 60 * 1000;
      const cutoff = Date.now() - keepMs;
      while (state.balanceHistory.length && state.balanceHistory[0].ts < cutoff) {
        state.balanceHistory.shift();
      }
      persistBalanceHistory();
    } catch (error) {
      logger.warn("wallet balance sampling failed", error.message);
    } finally {
      samplingBalance = false;
    }
  }

  await sampleWalletBalance();

  const monitorWallets = rules?.monitoring?.wallets ?? [];
  const monitor = new WalletMonitor({
    connection,
    wallets: monitorWallets,
    pollIntervalMs: rules?.monitoring?.walletPollIntervalMs ?? 10_000,
    logger,
    onEvent: (event) => {
      logger.info("wallet event", {
        wallet: event.wallet,
        signature: event.signature,
        solSpentSol: event.solSpentSol,
        tokenDiffs: event.tokenDiffs
      });
      state.events.push(event);
      if (state.events.length > 300) state.events.shift();
      engine.evaluateWalletEvent(event).catch((error) => {
        logger.error("wallet rule evaluation failed", error.message);
      });
    }
  });

  await monitor.start();
  logger.info("wallet monitor enabled", { wallets: monitorWallets.length });
  selfCheckService.walletMonitor = monitor;
  if (monitorWallets.length) {
    ppiService.refreshWallets(monitorWallets, { days: 30, txLimit: 10_000 }).catch((error) => {
      logger.warn("initial ppi refresh failed", error.message);
    });
  }
  selfCheckService
    .run()
    .then((report) => {
      logger.info("selfcheck completed", {
        overall: report.overall,
        durationMs: report.durationMs
      });
    })
    .catch((error) => {
      logger.warn("initial selfcheck failed", error.message);
    });

  const pollMs = rules?.bot?.pollIntervalMs ?? 15_000;
  let rentSweepTick = 0;
  setInterval(() => {
    engine.evaluatePriceRules().catch((error) => {
      logger.error("price rules evaluation failed", error.message);
    });
    engine.evaluateWatchlistAndPositions().catch((error) => {
      logger.error("strategy evaluation failed", error.message);
    });
    rentSweepTick += 1;
    // Sweep every 6 loops to avoid excessive tx spam.
    if (rentSweepTick % 6 === 0) {
      trader
        .reclaimAllEmptyTokenAccounts()
        .then((res) => {
          if (res.closed > 0) {
            logger.info("rent reclaimed from empty token accounts", res);
            state.trades.push({
              type: "rent_reclaim",
              result: res,
              timestamp: Date.now()
            });
            if (state.trades.length > 200) state.trades.shift();
          }
        })
        .catch((error) => {
          logger.warn("rent reclaim sweep failed", error.message);
        });
    }
    state.priceFeed = tokenDataService.getHealth();
    state.agentGate = agentGate.getStatus();
  }, pollMs);

  setInterval(() => {
    sampleWalletBalance().catch((error) => {
      logger.warn("wallet balance sampler failed", error.message);
    });
  }, 60_000);

  setInterval(() => {
    ppiService.refreshWallets(monitor.listWallets(), { days: 30, txLimit: 10_000 }).catch((error) => {
      logger.warn("daily ppi refresh failed", error.message);
    });
  }, 24 * 60 * 60 * 1000);

  setInterval(() => {
    selfCheckService
      .run()
      .then((report) => {
        logger.info("daily selfcheck completed", {
          overall: report.overall,
          durationMs: report.durationMs
        });
      })
      .catch((error) => {
        logger.warn("daily selfcheck failed", error.message);
      });
  }, 24 * 60 * 60 * 1000);

  if (env.uiEnabled) {
    startUiServer({
      port: env.uiPort,
      state,
      getRules: () => engine.getRules(),
      getRuntimeState: () => engine.getRuntimeState(),
      setRules: (nextRules) => engine.setRules(nextRules),
      rulesFilePath: absolutePath,
      tokenDataService,
      trader,
      walletMonitor: monitor,
      ppiService,
      selfCheckService,
      logger,
      agentGateService: agentGate
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
