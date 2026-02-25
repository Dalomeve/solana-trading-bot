import { Connection } from "@solana/web3.js";
import { loadEnv, loadRules } from "./config.js";
import { createLogger } from "./logger.js";
import { TokenDataService } from "./services/tokenData.js";
import { Trader } from "./services/trader.js";
import { WalletMonitor } from "./services/walletMonitor.js";
import { PpiService } from "./services/ppiService.js";
import { SelfCheckService } from "./services/selfCheck.js";

async function main() {
  const env = loadEnv();
  const logger = createLogger(env.logLevel);
  const { rules } = loadRules(env.rulesPath);
  const connection = new Connection(env.rpcUrl, "confirmed");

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
  const monitor = new WalletMonitor({
    connection,
    wallets: rules?.monitoring?.wallets ?? [],
    pollIntervalMs: 60_000,
    logger,
    onEvent: () => {}
  });

  const checker = new SelfCheckService({
    env,
    connection,
    tokenDataService,
    trader,
    walletMonitor: monitor,
    ppiService,
    logger
  });

  const report = await checker.run();
  console.log(JSON.stringify(report, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

