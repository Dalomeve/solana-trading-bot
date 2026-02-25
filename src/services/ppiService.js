import axios from "axios";
import { SOL_MINT, USDC_MINT } from "../constants.js";
import { parseProxyUrl } from "../utils/proxy.js";

const USDT_MINT = "Es9vMFrzaCERmJfrF4H2S6h4rA8puGf9Wj6k6t1f6Y5";
const USDS_MINT = "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA";

function clip(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function toPercent(numerator, denominator) {
  if (!denominator) return 0;
  return (numerator / denominator) * 100;
}

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return 0;
  const p = 10 ** digits;
  return Math.round(value * p) / p;
}

function toUnixSeconds(ms) {
  return Math.floor(ms / 1000);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isStableMint(mint) {
  return mint === USDC_MINT || mint === USDT_MINT || mint === USDS_MINT;
}

function makeSummary(metrics) {
  return `PPL: ${metrics.ppl}x | Eligible Tokens(>=15k MC): ${metrics.unique_tokens} | Eligible Profit USD: ${metrics.eligible_profit_usd} | Total Buy Cost USD(all buys): ${metrics.total_buy_cost_usd}`;
}

function emptyMetrics(wallet, summary = null) {
  return {
    wallet,
    ppl: 0,
    eligible_profit_usd: 0,
    total_buy_cost_usd: 0,
    ppi_full: 0,
    ppi_positive: 0,
    unique_tokens: 0,
    tx_scanned: 0,
    helius_requests: 0,
    helius_request_budget: 35,
    scan_partial: false,
    scan_stop_reason: "none",
    unique_tokens_before_mc: 0,
    win_rate_5x: 0,
    negative_rate: 0,
    coverage_ratio: 0,
    summary:
      summary ??
      "PPL: 0x | Eligible Tokens(>=15k MC): 0 | Eligible Profit USD: 0 | Total Buy Cost USD(all buys): 0",
    top_tokens: []
  };
}

export class PpiService {
  constructor({
    birdeyeBase,
    birdeyeApiKey,
    heliusApiKey,
    outboundProxyUrl,
    tokenDataService,
    logger
  }) {
    this.birdeyeBase = birdeyeBase;
    this.birdeyeApiKey = birdeyeApiKey;
    this.heliusApiKey = heliusApiKey;
    this.outboundProxyUrl = outboundProxyUrl;
    this.proxy = parseProxyUrl(outboundProxyUrl);
    this.tokenDataService = tokenDataService;
    this.logger = logger;

    this.cache = new Map();
    this.tokenOverviewCache = new Map();
    this.priceHistoryCache = new Map();
    this.defaultMaxAgeMs = 24 * 60 * 60 * 1000;
  }

  headers() {
    const headers = { "x-chain": "solana" };
    if (this.birdeyeApiKey) {
      headers["x-api-key"] = this.birdeyeApiKey;
    }
    return headers;
  }

  async fetchHeliusTransactions(wallet, { limit = 10_000, days = 30, maxRequests = 35 } = {}) {
    if (!this.heliusApiKey) {
      throw new Error("Helius API key is missing for PPI computation.");
    }
    const nowSec = toUnixSeconds(Date.now());
    const sinceSec = nowSec - days * 24 * 60 * 60;
    const pageSize = Math.min(100, Math.max(1, Number(limit || 10_000)));
    const maxItems = Math.min(10_000, Math.max(pageSize, Number(limit || 10_000)));
    const requestBudget = Math.max(5, Number(maxRequests || 35));

    const out = [];
    let beforeSig = null;
    let requestCount = 0;
    const pageDelayMs = 350;
    const retryBaseMs = 1200;
    let stoppedReason = "completed";
    let lastRateHeaders = null;

    while (out.length < maxItems) {
      if (requestCount >= requestBudget) {
        stoppedReason = "request_budget_exhausted";
        break;
      }
      const params = new URLSearchParams({
        "api-key": this.heliusApiKey,
        limit: String(pageSize)
      });
      if (beforeSig) {
        params.set("before", beforeSig);
      }
      const url = `https://api.helius.xyz/v0/addresses/${wallet}/transactions?${params.toString()}`;

      let data;
      let success = false;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          requestCount += 1;
          const res = await axios.get(url, {
            timeout: 30_000,
            proxy: this.proxy ?? undefined
          });
          data = res.data;
          lastRateHeaders = {
            remaining:
              res.headers?.["x-ratelimit-remaining"] ??
              res.headers?.["x-ratelimit-remaining-second"] ??
              null,
            reset:
              res.headers?.["x-ratelimit-reset"] ??
              res.headers?.["x-ratelimit-reset-second"] ??
              null
          };
          success = true;
          break;
        } catch (error) {
          const status = Number(error?.response?.status ?? 0);
          if (status !== 429 || attempt === 3) {
            throw error;
          }
          await sleep(retryBaseMs * 2 ** attempt);
        }
      }

      if (!success) {
        stoppedReason = "request_failed";
        break;
      }

      const list = Array.isArray(data) ? data : [];
      if (!list.length) {
        stoppedReason = "no_more_records";
        break;
      }

      let reachedOlderThanRange = false;
      for (const tx of list) {
        const ts = Number(tx?.timestamp ?? 0);
        if (!Number.isFinite(ts) || ts < sinceSec) {
          reachedOlderThanRange = true;
          continue;
        }
        out.push(tx);
        if (out.length >= maxItems) break;
      }

      beforeSig = list[list.length - 1]?.signature ?? null;
      if (!beforeSig || list.length < pageSize || reachedOlderThanRange) {
        stoppedReason = reachedOlderThanRange ? "reached_time_boundary" : "no_more_records";
        break;
      }
      await sleep(pageDelayMs);
    }

    return {
      transactions: out,
      meta: {
        requestCount,
        maxRequests: requestBudget,
        stoppedReason,
        pageSize,
        requestedLimit: maxItems,
        partial:
          stoppedReason !== "completed" &&
          stoppedReason !== "no_more_records" &&
          stoppedReason !== "reached_time_boundary",
        rateLimit: lastRateHeaders
      }
    };
  }

  async getBirdeyeTokenOverview(mint) {
    if (this.tokenOverviewCache.has(mint)) {
      return this.tokenOverviewCache.get(mint);
    }
    const url = `${this.birdeyeBase}/defi/token_overview?address=${mint}`;
    const { data } = await axios.get(url, {
      headers: this.headers(),
      timeout: 20_000,
      proxy: this.proxy ?? undefined
    });
    const payload = data?.data ?? {};
    const out = {
      name: payload.name ?? null,
      symbol: payload.symbol ?? null,
      totalSupply: Number(payload.totalSupply ?? 0),
      price: Number(payload.price ?? 0)
    };
    this.tokenOverviewCache.set(mint, out);
    return out;
  }

  async getSupply(mint) {
    try {
      const ov = await this.getBirdeyeTokenOverview(mint);
      if (Number.isFinite(ov.totalSupply) && ov.totalSupply > 0) {
        return ov.totalSupply;
      }
    } catch {
      // fallback below
    }
    return this.tokenDataService.getMintSupplyUi(mint);
  }

  async getHistoryMaxPrice(mint, fromSec, toSec, type = "15m") {
    const key = `${mint}:${fromSec}:${toSec}:${type}`;
    if (this.priceHistoryCache.has(key)) {
      return this.priceHistoryCache.get(key);
    }
    const url = `${this.birdeyeBase}/defi/history_price?address=${mint}&address_type=token&type=${type}&time_from=${fromSec}&time_to=${toSec}`;
    const { data } = await axios.get(url, {
      headers: this.headers(),
      timeout: 25_000,
      proxy: this.proxy ?? undefined
    });
    const items = Array.isArray(data?.data?.items) ? data.data.items : [];
    const max = items.reduce((acc, row) => {
      const v = Number(row?.value ?? 0);
      if (!Number.isFinite(v)) return acc;
      return Math.max(acc, v);
    }, 0);
    this.priceHistoryCache.set(key, max);
    return max;
  }

  async getCurrentSolPriceUsd() {
    try {
      const ov = await this.getBirdeyeTokenOverview(SOL_MINT);
      if (Number.isFinite(Number(ov?.price)) && Number(ov.price) > 0) {
        return Number(ov.price);
      }
    } catch {
      // ignore
    }
    try {
      const snapshot = await this.tokenDataService.fromDexScreener(SOL_MINT, {
        timeoutMs: 10_000,
        retries: 0
      });
      return Number(snapshot?.priceUsd ?? 0);
    } catch {
      return 0;
    }
  }

  async getSolPriceLookup(fromSec, toSec) {
    const url = `${this.birdeyeBase}/defi/history_price?address=${SOL_MINT}&address_type=token&type=15m&time_from=${fromSec}&time_to=${toSec}`;
    const { data } = await axios.get(url, {
      headers: this.headers(),
      timeout: 30_000,
      proxy: this.proxy ?? undefined
    });
    const items = Array.isArray(data?.data?.items) ? data.data.items : [];
    const byMinute = new Map();
    for (const row of items) {
      const ts = Number(row?.unixTime ?? 0);
      const value = Number(row?.value ?? 0);
      if (!Number.isFinite(ts) || !Number.isFinite(value) || value <= 0) continue;
      byMinute.set(ts, value);
    }
    return (timestampSec) => {
      if (!timestampSec) return 0;
      const minute = timestampSec - (timestampSec % 60);
      if (byMinute.has(minute)) return byMinute.get(minute);
      for (let offset = 900; offset <= 6 * 3600; offset += 900) {
        if (byMinute.has(minute - offset)) return byMinute.get(minute - offset);
        if (byMinute.has(minute + offset)) return byMinute.get(minute + offset);
      }
      return 0;
    };
  }

  isBuyLike(tx) {
    const t = String(tx?.type ?? "").toLowerCase();
    return t === "swap" || t.includes("swap") || String(tx?.description ?? "").toLowerCase().includes("buy");
  }

  buildTokenCandidates(transactions, wallet, solPriceAt, fallbackSolUsd = 0) {
    const firstByMint = new Map();
    let totalBuyCostUsd = 0;

    for (const tx of transactions) {
      if (!this.isBuyLike(tx)) continue;
      const timestampSec = Number(tx?.timestamp ?? 0);
      if (!timestampSec) continue;

      const transfers = Array.isArray(tx?.tokenTransfers) ? tx.tokenTransfers : [];
      const tokenDelta = new Map();
      const costStable = new Map();

      for (const row of transfers) {
        const mint = String(row?.mint ?? "");
        const amount = Number(row?.tokenAmount ?? 0);
        if (!mint || !Number.isFinite(amount) || amount <= 0) continue;
        if (row?.toUserAccount === wallet) {
          tokenDelta.set(mint, (tokenDelta.get(mint) ?? 0) + amount);
        }
        if (row?.fromUserAccount === wallet) {
          tokenDelta.set(mint, (tokenDelta.get(mint) ?? 0) - amount);
          if (isStableMint(mint)) {
            costStable.set(mint, (costStable.get(mint) ?? 0) + amount);
          }
        }
      }

      const candidates = [...tokenDelta.entries()]
        .filter(([mint, delta]) => mint !== SOL_MINT && !isStableMint(mint) && delta > 0)
        .sort((a, b) => b[1] - a[1]);
      if (!candidates.length) continue;
      const [mint, tokenAmount] = candidates[0];
      if (!Number.isFinite(tokenAmount) || tokenAmount <= 0) continue;

      const stableSpent = [...costStable.values()].reduce((sum, v) => sum + Number(v ?? 0), 0);
      let spentUsd = stableSpent;
      if (spentUsd <= 0) {
        const nativeSpentLamports = (Array.isArray(tx?.nativeTransfers) ? tx.nativeTransfers : [])
          .filter((row) => row?.fromUserAccount === wallet)
          .reduce((sum, row) => sum + Number(row?.amount ?? 0), 0);
        const solSpent = nativeSpentLamports / 1_000_000_000;
        const solUsd = solPriceAt(timestampSec) || fallbackSolUsd;
        spentUsd = solSpent * solUsd;
      }
      if (!Number.isFinite(spentUsd) || spentUsd <= 0) continue;
      totalBuyCostUsd += spentUsd;

      const entryPrice = spentUsd / tokenAmount;
      if (!Number.isFinite(entryPrice) || entryPrice <= 0) continue;

      const existing = firstByMint.get(mint);
      if (!existing || timestampSec < existing.timestampSec) {
        firstByMint.set(mint, {
          mint,
          entryPrice,
          entryCostUsd: spentUsd,
          timestampSec,
          signature: tx?.signature ?? null
        });
      }
    }

    return {
      entries: [...firstByMint.values()],
      totalBuyCostUsd
    };
  }

  async computeWalletPpi(wallet, opts = {}) {
    const days = Number(opts.days ?? 14);
    const txLimit = Number(opts.txLimit ?? 10_000);
    const entryMcMin = Number(opts.entryMcMin ?? 15_000);
    const nowSec = toUnixSeconds(Date.now());
    const sinceSec = nowSec - days * 24 * 60 * 60;

    const txFetch = await this.fetchHeliusTransactions(wallet, {
      limit: txLimit,
      days,
      maxRequests: opts.maxRequests ?? 35
    });
    const txs = txFetch.transactions;
    const solPriceAt = await this.getSolPriceLookup(sinceSec, nowSec);
    const fallbackSolUsd = await this.getCurrentSolPriceUsd();
    const built = this.buildTokenCandidates(txs, wallet, solPriceAt, fallbackSolUsd);
    const entries = built.entries;
    const uniqueBeforeMc = entries.length;

    const perToken = [];
    for (const row of entries) {
      try {
        const overview = await this.getBirdeyeTokenOverview(row.mint).catch(() => null);
        const supply = await this.getSupply(row.mint);
        const entryMc = Number(supply) * Number(row.entryPrice);
        if (!Number.isFinite(entryMc) || entryMc < entryMcMin) continue;

        const peakPrice = await this.getHistoryMaxPrice(row.mint, row.timestampSec, nowSec);
        if (!Number.isFinite(peakPrice) || peakPrice <= 0) continue;

        const raw = peakPrice / row.entryPrice;
        const clipped = clip(raw, -100, 100);
        perToken.push({
          mint: row.mint,
          name: overview?.name ?? null,
          symbol: overview?.symbol ?? null,
          entry_price: round(row.entryPrice, 10),
          entry_cost_usd: round(Number(row.entryCostUsd ?? 0), 2),
          peak_price: round(peakPrice, 10),
          entry_mc: round(entryMc, 2),
          peak_multiple: round(clipped, 4),
          signature: row.signature
        });
      } catch (error) {
        this.logger.warn("ppi token compute failed", {
          wallet,
          mint: row.mint,
          message: error.message
        });
      }
    }

    const unique = perToken.length;
    if (!unique) {
      const empty = emptyMetrics(wallet);
      empty.total_buy_cost_usd = round(Number(built.totalBuyCostUsd ?? 0), 2);
      empty.tx_scanned = txs.length;
      empty.helius_requests = txFetch.meta.requestCount;
      empty.helius_request_budget = txFetch.meta.maxRequests;
      empty.scan_partial = txFetch.meta.partial;
      empty.scan_stop_reason = txFetch.meta.stoppedReason;
      empty.unique_tokens_before_mc = uniqueBeforeMc;
      return empty;
    }

    const allMultiples = perToken.map((v) => Number(v.peak_multiple));
    const positives = allMultiples.filter((v) => v > 1);
    const negatives = allMultiples.filter((v) => v <= 1);
    const fiveX = allMultiples.filter((v) => v >= 5);

    const ppiFull = allMultiples.reduce((a, b) => a + b, 0) / unique;
    const negativeRate = toPercent(negatives.length, unique);
    let ppiPositive = positives.length ? positives.reduce((a, b) => a + b, 0) / positives.length : 0;
    if (negativeRate > 50) {
      ppiPositive *= 1 - negativeRate / 100;
    }
    const totalNetProfit = positives.reduce((sum, v) => sum + Math.max(0, v - 1), 0);
    const coverageRatio = negatives.length ? totalNetProfit / negatives.length : 100;

    const eligibleProfitUsd = perToken.reduce((sum, row) => {
      const multiple = Number(row.peak_multiple ?? 0);
      const entryCostUsd = Number(row.entry_cost_usd ?? 0);
      if (!Number.isFinite(multiple) || !Number.isFinite(entryCostUsd) || entryCostUsd <= 0) {
        return sum;
      }
      return sum + Math.max(0, multiple - 1) * entryCostUsd;
    }, 0);
    const totalBuyCostUsd = Number(built.totalBuyCostUsd ?? 0);
    const ppl = totalBuyCostUsd > 0 ? eligibleProfitUsd / totalBuyCostUsd : 0;

    const out = {
      wallet,
      ppl: round(ppl, 4),
      eligible_profit_usd: round(eligibleProfitUsd, 2),
      total_buy_cost_usd: round(totalBuyCostUsd, 2),
      ppi_full: round(ppiFull, 2),
      ppi_positive: round(ppiPositive, 2),
      unique_tokens: unique,
      tx_scanned: txs.length,
      helius_requests: txFetch.meta.requestCount,
      helius_request_budget: txFetch.meta.maxRequests,
      scan_partial: txFetch.meta.partial,
      scan_stop_reason: txFetch.meta.stoppedReason,
      unique_tokens_before_mc: uniqueBeforeMc,
      win_rate_5x: round(toPercent(fiveX.length, unique), 1),
      negative_rate: round(negativeRate, 1),
      coverage_ratio: round(coverageRatio, 2),
      summary: "",
      top_tokens: perToken
        .slice()
        .sort((a, b) => b.peak_multiple - a.peak_multiple)
        .slice(0, 10)
    };
    out.summary = makeSummary(out);
    return out;
  }

  async getWalletPpi(wallet, { force = false, maxAgeMs = this.defaultMaxAgeMs, options } = {}) {
    const now = Date.now();
    const cached = this.cache.get(wallet);
    const isFresh = cached && now - cached.updatedAt < maxAgeMs;
    if (!force && isFresh) {
      return { ...(cached.data ?? emptyMetrics(wallet)), updated_at: cached.updatedAt, stale: false };
    }
    if (!force && cached?.inFlight) {
      return {
        ...(cached.data ?? emptyMetrics(wallet, "PPI computing...")),
        updated_at: cached.updatedAt,
        stale: true
      };
    }

    const run = this.computeWalletPpi(wallet, options)
      .then((data) => {
        this.cache.set(wallet, { data, updatedAt: Date.now(), inFlight: null });
        return data;
      })
      .catch((error) => {
        this.logger.warn("ppi compute failed", { wallet, message: error.message });
        const prev = this.cache.get(wallet);
        this.cache.set(wallet, {
          data: prev?.data ?? emptyMetrics(wallet, `PPI compute failed: ${error.message}`),
          updatedAt: prev?.updatedAt ?? Date.now(),
          inFlight: null
        });
        return this.cache.get(wallet).data;
      });

    this.cache.set(wallet, {
      data: cached?.data ?? null,
      updatedAt: cached?.updatedAt ?? 0,
      inFlight: run
    });

    if (!cached?.data || force) {
      const data = await run;
      return { ...data, updated_at: Date.now(), stale: false };
    }
    return { ...cached.data, updated_at: cached.updatedAt, stale: true };
  }

  async getRankedWallets(wallets, { force = false, options } = {}) {
    const list = Array.from(new Set((wallets ?? []).filter(Boolean)));
    const rows = [];
    for (const wallet of list) {
      const data = await this.getWalletPpi(wallet, { force, options });
      rows.push(data);
    }
    rows.sort((a, b) => {
      const primary = Number(b.ppl ?? 0) - Number(a.ppl ?? 0);
      if (primary !== 0) return primary;
      return Number(b.coverage_ratio ?? 0) - Number(a.coverage_ratio ?? 0);
    });
    return rows;
  }

  async refreshWallets(wallets, options) {
    const list = Array.from(new Set((wallets ?? []).filter(Boolean)));
    for (const wallet of list) {
      await this.getWalletPpi(wallet, { force: true, options });
    }
  }
}
