import { Connection, PublicKey } from "@solana/web3.js";
import { loadEnv } from "./config.js";
import { createLogger } from "./logger.js";
import { TokenDataService } from "./services/tokenData.js";
import { Trader } from "./services/trader.js";
import { SOL_MINT } from "./constants.js";

async function run() {
  const env = loadEnv();
  const logger = createLogger(env.logLevel);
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
    dryRun: true,
    logger
  });

  const mint = process.argv[2];
  const watchWallet = process.argv[3];

  if (!mint) {
    throw new Error("Usage: node src/smoke.js <tokenMint> [watchWallet]");
  }

  const snapshot = await tokenDataService.getTokenSnapshot(mint);
  logger.info("token snapshot", snapshot);
  logger.info("price feed health", tokenDataService.getHealth());

  try {
    const quoteResult = await trader.executeAction({
      side: "buy",
      inputMint: SOL_MINT,
      outputMint: mint,
      amount: 0.01,
      slippageBps: 100
    });
    logger.info("quote test (dry run)", quoteResult);
  } catch (error) {
    logger.error("quote test failed", error.message);
  }

  if (watchWallet) {
    const signatures = await connection.getSignaturesForAddress(new PublicKey(watchWallet), {
      limit: 3
    });
    logger.info("wallet signatures", signatures.map((v) => v.signature));
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
