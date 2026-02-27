import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import bs58 from "bs58";
import { Keypair } from "@solana/web3.js";

// Force local .env to win over stale shell env vars.
dotenv.config({ override: true });

function required(value, key) {
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function loadEnv() {
  const dryRun = (process.env.DRY_RUN ?? "true").toLowerCase() === "true";
  const rpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

  let wallet;
  const secretBase58 = process.env.BOT_WALLET_PRIVATE_KEY_BASE58;
  if (secretBase58) {
    const secret = bs58.decode(secretBase58.trim());
    wallet = Keypair.fromSecretKey(secret);
  } else if (dryRun) {
    wallet = Keypair.generate();
    console.warn(
      "[WARN] BOT_WALLET_PRIVATE_KEY_BASE58 is empty. Using temporary wallet because DRY_RUN=true."
    );
  } else {
    required(process.env.BOT_WALLET_PRIVATE_KEY_BASE58, "BOT_WALLET_PRIVATE_KEY_BASE58");
  }

  let heliusApiKey = process.env.HELIUS_API_KEY ?? "";
  if (!heliusApiKey && rpcUrl.includes("helius-rpc.com")) {
    try {
      const parsed = new URL(rpcUrl);
      heliusApiKey = parsed.searchParams.get("api-key") ?? "";
    } catch {
      heliusApiKey = "";
    }
  }

  return {
    rpcUrl,
    wallet,
    dryRun,
    logLevel: process.env.LOG_LEVEL ?? "info",
    rulesPath: process.env.RULES_PATH ?? "./config/rules.json",
    quoteApiBase: process.env.QUOTE_API_BASE ?? "https://quote-api.jup.ag/v6",
    jupiterApiBases: (process.env.JUPITER_API_BASES ??
      "https://lite-api.jup.ag/swap/v1,https://quote-api.jup.ag/v6,https://api.jup.ag/swap/v1")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean),
    jupiterApiKey: process.env.JUPITER_API_KEY ?? "",
    jupiterOnly: (process.env.JUPITER_ONLY ?? "true").toLowerCase() === "true",
    outboundProxyUrl: process.env.OUTBOUND_PROXY_URL ?? "",
    pumpPortalBase: process.env.PUMP_PORTAL_BASE ?? "https://pumpportal.fun",
    pumpPortalPriorityFeeSol: Number(process.env.PUMP_PORTAL_PRIORITY_FEE_SOL ?? 0.0005),
    minSolReserve: Number(process.env.MIN_SOL_RESERVE ?? 0.005),
    birdeyeBase: process.env.BIRDEYE_BASE ?? "https://public-api.birdeye.so",
    birdeyeApiKey: process.env.BIRDEYE_API_KEY ?? "",
    dexScreenerBase:
      process.env.DEX_SCREENER_BASE ?? "https://api.dexscreener.com/latest",
    geckoTerminalBase:
      process.env.GECKO_TERMINAL_BASE ?? "https://api.geckoterminal.com/api/v2",
    heliusApiKey,
    agentGateEnabled: process.env.AGENT_GATE_ENABLED ?? "false",
    agentMinConfidence: Number(process.env.AGENT_GATE_MIN_CONFIDENCE ?? 0.6),
    agentTimeoutMs: Number(process.env.AGENT_GATE_TIMEOUT_MS ?? 70_000),
    agentCacheMs: Number(process.env.AGENT_GATE_CACHE_MS ?? 30_000),
    agentFailOpen: process.env.AGENT_GATE_FAIL_OPEN ?? "false",
    agentPythonBin:
      process.env.AGENT_PYTHON_BIN ??
      (fs.existsSync(defaultAgentPythonBin) ? defaultAgentPythonBin : "python"),
    agentProjectDir:
      process.env.AGENT_PROJECT_DIR ??
      path.resolve(process.cwd(), ".."),
    uiEnabled: (process.env.UI_ENABLED ?? "true").toLowerCase() === "true",
    uiPort: Number(process.env.UI_PORT ?? 8787)
  };
}

export function loadRules(rulesPath) {
  const absolutePath = path.isAbsolute(rulesPath)
    ? rulesPath
    : path.resolve(process.cwd(), rulesPath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(
      `Rules file not found at ${absolutePath}. Copy config/rules.example.json to config/rules.json first.`
    );
  }

  const raw = fs.readFileSync(absolutePath, "utf8");
  const parsed = JSON.parse(raw);
  return {
    absolutePath,
    rules: parsed
  };
}
  const defaultAgentPythonBin =
    process.platform === "win32"
      ? path.resolve(process.cwd(), "..", ".venv311", "Scripts", "python.exe")
      : "python3.11";
