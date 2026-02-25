import fs from "fs";
import path from "path";
import { LAMPORTS_PER_SOL, SOL_MINT, USDC_MINT } from "../constants.js";

function nowIso() {
  return new Date().toISOString();
}

function toErr(error) {
  const status = Number(error?.response?.status ?? 0);
  const body = error?.response?.data;
  const detail =
    typeof body === "string"
      ? body
      : body?.message || body?.error || body?.msg || error?.message || "unknown error";
  return status > 0 ? `${status} ${detail}` : String(detail);
}

function classify(detail) {
  const text = String(detail || "").toLowerCase();
  if (text.includes("compute units usage limit exceeded")) return "birdeye_quota_exceeded";
  if (text.includes("unauthorized")) return "auth_error";
  if (text.includes("timeout") || text.includes("etimedout")) return "network_timeout";
  if (text.includes("could not connect") || text.includes("fetch failed")) return "network_unreachable";
  return "unknown";
}

export class SelfCheckService {
  constructor({ env, connection, tokenDataService, trader, walletMonitor, ppiService, logger }) {
    this.env = env;
    this.connection = connection;
    this.tokenDataService = tokenDataService;
    this.trader = trader;
    this.walletMonitor = walletMonitor;
    this.ppiService = ppiService;
    this.logger = logger;
    this.latest = null;
  }

  async run() {
    const startedAt = Date.now();
    const checks = [];
    const wallet = this.trader.wallet.publicKey.toBase58();

    try {
      const latest = await this.connection.getLatestBlockhash("confirmed");
      checks.push({
        name: "rpc",
        level: "ok",
        detail: `slot-hash ok ${String(latest?.blockhash || "").slice(0, 12)}...`
      });
    } catch (error) {
      checks.push({ name: "rpc", level: "error", detail: toErr(error), code: classify(error) });
    }

    let solBalance = 0;
    try {
      const lamports = await this.connection.getBalance(this.trader.wallet.publicKey, "confirmed");
      solBalance = lamports / LAMPORTS_PER_SOL;
      const reserve = Number(this.env.minSolReserve ?? 0.005);
      checks.push({
        name: "wallet_balance",
        level: solBalance >= reserve ? "ok" : "warn",
        detail: `SOL=${solBalance.toFixed(6)}, reserve=${reserve.toFixed(6)}`
      });
    } catch (error) {
      checks.push({
        name: "wallet_balance",
        level: "error",
        detail: toErr(error),
        code: classify(error)
      });
    }

    try {
      const snap = await this.tokenDataService.fromDexScreener(SOL_MINT, { timeoutMs: 8000, retries: 0 });
      checks.push({
        name: "dexscreener",
        level: Number(snap?.priceUsd) > 0 ? "ok" : "warn",
        detail: `priceUsd=${Number(snap?.priceUsd ?? 0)}`
      });
    } catch (error) {
      checks.push({ name: "dexscreener", level: "warn", detail: toErr(error), code: classify(error) });
    }

    try {
      const snap = await this.tokenDataService.fromBirdeye(USDC_MINT, { timeoutMs: 8000, retries: 0 });
      checks.push({
        name: "birdeye",
        level: Number(snap?.priceUsd) > 0 ? "ok" : "warn",
        detail: `priceUsd=${Number(snap?.priceUsd ?? 0)}`
      });
    } catch (error) {
      const detail = toErr(error);
      const code = classify(detail);
      checks.push({
        name: "birdeye",
        level: code === "birdeye_quota_exceeded" ? "warn" : "error",
        detail,
        code
      });
    }

    try {
      const quote = await this.tokenDataService.fromJupiterQuote(SOL_MINT, {
        timeoutMs: 10000,
        retries: 0
      });
      checks.push({
        name: "jupiter_quote",
        level: Number(quote?.priceUsd ?? 0) > 0 ? "ok" : "warn",
        detail: `priceUsd=${Number(quote?.priceUsd ?? 0)}`
      });
    } catch (error) {
      checks.push({
        name: "jupiter_quote",
        level: "warn",
        detail: toErr(error),
        code: classify(error)
      });
    }

    const monitored = this.walletMonitor ? this.walletMonitor.listWallets() : [];
    checks.push({
      name: "wallet_monitor",
      level: monitored.length > 0 ? "ok" : "warn",
      detail: `wallets=${monitored.length}`
    });

    if (monitored.length > 0 && this.ppiService) {
      try {
        const one = await this.ppiService.getWalletPpi(monitored[0], {
          force: true,
          options: { days: 7, txLimit: 500, entryMcMin: 15_000 }
        });
        const stale = Boolean(one?.stale);
        const failed = String(one?.summary ?? "")
          .toLowerCase()
          .includes("failed");
        checks.push({
          name: "ppi",
          level: stale || failed ? "warn" : "ok",
          detail: stale || failed
            ? String(one?.summary || "stale")
            : `wallet=${monitored[0]} samples=${Number(one?.unique_tokens ?? 0)}`
        });
      } catch (error) {
        checks.push({
          name: "ppi",
          level: "warn",
          detail: toErr(error),
          code: classify(error)
        });
      }
    }

    const errors = checks.filter((c) => c.level === "error").length;
    const warns = checks.filter((c) => c.level === "warn").length;
    const overall = errors > 0 ? "error" : warns > 0 ? "warn" : "ok";
    const report = {
      ranAt: nowIso(),
      durationMs: Date.now() - startedAt,
      overall,
      wallet,
      dryRun: this.env.dryRun,
      solBalance,
      checks
    };
    this.latest = report;
    this.persist(report);
    return report;
  }

  persist(report) {
    try {
      const logsDir = path.resolve(process.cwd(), "logs");
      fs.mkdirSync(logsDir, { recursive: true });
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      const dailyPath = path.join(logsDir, `selfcheck-${y}${m}${day}.json`);
      const latestPath = path.join(logsDir, "selfcheck-latest.json");
      fs.writeFileSync(dailyPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
      fs.writeFileSync(latestPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    } catch (error) {
      this.logger?.warn("selfcheck persist failed", error.message);
    }
  }

  getLatest() {
    return this.latest;
  }
}
