import axios from "axios";
import { PublicKey } from "@solana/web3.js";
import { USDC_MINT } from "../constants.js";
import { httpGetWithRetry } from "../utils/http.js";
import { parseProxyUrl } from "../utils/proxy.js";

export class TokenDataService {
  constructor({
    connection,
    birdeyeBase,
    birdeyeApiKey,
    dexScreenerBase,
    geckoTerminalBase,
    quoteApiBase,
    outboundProxyUrl,
    logger
  }) {
    this.connection = connection;
    this.birdeyeBase = birdeyeBase;
    this.birdeyeApiKey = birdeyeApiKey;
    this.dexScreenerBase = dexScreenerBase;
    this.geckoTerminalBase = geckoTerminalBase;
    this.quoteApiBase = quoteApiBase;
    this.outboundProxyUrl = outboundProxyUrl;
    this.proxy = parseProxyUrl(outboundProxyUrl);
    this.logger = logger;
    this.decimalsCache = new Map();
    this.supplyCache = new Map();
    this.health = {
      lastSource: null,
      lastSuccessAt: null,
      lastError: null
    };
  }

  getHealth() {
    return this.health;
  }

  setSuccess(source) {
    this.health.lastSource = source;
    this.health.lastSuccessAt = new Date().toISOString();
    this.health.lastError = null;
  }

  setError(source, error) {
    this.health.lastError = {
      source,
      message: error.message,
      at: new Date().toISOString()
    };
  }

  async getMintDecimals(mint) {
    if (this.decimalsCache.has(mint)) {
      return this.decimalsCache.get(mint);
    }
    const info = await this.connection.getParsedAccountInfo(new PublicKey(mint), "confirmed");
    const decimals = info?.value?.data?.parsed?.info?.decimals;
    if (typeof decimals !== "number") {
      throw new Error(`Could not resolve decimals for mint: ${mint}`);
    }
    this.decimalsCache.set(mint, decimals);
    return decimals;
  }

  async getMintSupplyUi(mint) {
    if (this.supplyCache.has(mint)) {
      return this.supplyCache.get(mint);
    }
    const info = await this.connection.getParsedAccountInfo(new PublicKey(mint), "confirmed");
    const parsed = info?.value?.data?.parsed?.info;
    if (!parsed) {
      throw new Error(`Could not resolve supply for mint: ${mint}`);
    }
    const decimals = Number(parsed.decimals ?? 0);
    const supplyRaw = Number(parsed.supply ?? 0);
    const supplyUi = decimals > 0 ? supplyRaw / 10 ** decimals : supplyRaw;
    this.supplyCache.set(mint, supplyUi);
    return supplyUi;
  }

  async attachMarketCap(snapshot) {
    const explicit = Number(snapshot.marketCapUsd ?? snapshot.fdv ?? 0);
    if (Number.isFinite(explicit) && explicit > 0) {
      return { ...snapshot, marketCapUsd: explicit };
    }
    if (Number(snapshot.priceUsd) > 0) {
      try {
        const supplyUi = await this.getMintSupplyUi(snapshot.mint);
        return {
          ...snapshot,
          marketCapUsd: Number((Number(snapshot.priceUsd) * supplyUi).toFixed(2))
        };
      } catch {
        return { ...snapshot, marketCapUsd: null };
      }
    }
    return { ...snapshot, marketCapUsd: null };
  }

  async fromDexScreener(mint, opts = {}) {
    const url = `${this.dexScreenerBase}/dex/tokens/${mint}`;
    const data = await httpGetWithRetry(url, {
      timeoutMs: opts.timeoutMs ?? 15_000,
      retries: opts.retries ?? 1,
      logger: this.logger,
      proxyUrl: this.outboundProxyUrl
    });
    const pairs = data?.pairs ?? [];
    if (!pairs.length) {
      throw new Error("DexScreener returned no pairs");
    }

    const sorted = pairs.sort(
      (a, b) => Number(b?.liquidity?.usd ?? 0) - Number(a?.liquidity?.usd ?? 0)
    );
    const best = sorted[0];

    return this.attachMarketCap({
      mint,
      dexId: best.dexId,
      pairAddress: best.pairAddress,
      priceUsd: Number(best.priceUsd ?? 0),
      priceChange24h: Number(best.priceChange?.h24 ?? 0),
      liquidityUsd: Number(best.liquidity?.usd ?? 0),
      volume24h: Number(best.volume?.h24 ?? 0),
      fdv: Number(best.fdv ?? 0),
      source: "dexscreener",
      timestamp: Date.now()
    });
  }

  async fromBirdeye(mint, opts = {}) {
    const url = `${this.birdeyeBase}/defi/price?address=${mint}`;
    const headers = { "x-chain": "solana" };
    if (this.birdeyeApiKey) {
      headers["x-api-key"] = this.birdeyeApiKey;
    }
    const retries = opts.retries ?? 1;
    let data;
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        data = await axios
          .get(url, {
            timeout: opts.timeoutMs ?? 12_000,
            headers,
            proxy: this.proxy ?? undefined
          })
          .then((r) => r.data);
        break;
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          this.logger?.warn("birdeye request failed, retrying", {
            message: error.message
          });
        }
      }
    }
    if (!data && lastError) {
      throw lastError;
    }

    if (!data?.data?.value) {
      throw new Error("Birdeye returned no price");
    }

    return this.attachMarketCap({
      mint,
      dexId: "birdeye",
      pairAddress: null,
      priceUsd: Number(data.data.value),
      priceChange24h: null,
      liquidityUsd: null,
      volume24h: null,
      fdv: null,
      source: "birdeye",
      timestamp: Date.now()
    });
  }

  async fromGeckoTerminal(mint, opts = {}) {
    const url = `${this.geckoTerminalBase}/networks/solana/tokens/${mint}`;
    const data = await httpGetWithRetry(url, {
      timeoutMs: opts.timeoutMs ?? 12_000,
      retries: opts.retries ?? 1,
      logger: this.logger,
      proxyUrl: this.outboundProxyUrl
    });
    const attrs = data?.data?.attributes;
    if (!attrs) {
      throw new Error("GeckoTerminal returned no token data");
    }

    return this.attachMarketCap({
      mint,
      dexId: "geckoterminal",
      pairAddress: null,
      priceUsd: Number(attrs.price_usd ?? 0),
      priceChange24h: Number(attrs.price_24h_delta_in_percent ?? 0),
      liquidityUsd: Number(attrs.total_reserve_in_usd ?? 0),
      volume24h: Number(attrs.volume_usd?.h24 ?? 0),
      fdv: Number(attrs.fdv_usd ?? 0),
      marketCapUsd: Number(attrs.market_cap_usd ?? 0),
      source: "geckoterminal",
      timestamp: Date.now()
    });
  }

  async fromJupiterQuote(mint, opts = {}) {
    const decimals = await this.getMintDecimals(mint);
    const amount = 10 ** Math.min(decimals, 8);
    const params = new URLSearchParams({
      inputMint: mint,
      outputMint: USDC_MINT,
      amount: String(amount),
      slippageBps: "100"
    });
    const url = `${this.quoteApiBase}/quote?${params.toString()}`;
    const data = await httpGetWithRetry(url, {
      timeoutMs: opts.timeoutMs ?? 12_000,
      retries: opts.retries ?? 1,
      logger: this.logger,
      proxyUrl: this.outboundProxyUrl
    });

    if (!data?.outAmount) {
      throw new Error("Jupiter quote returned no route");
    }

    const inUi = amount / 10 ** decimals;
    const outUi = Number(data.outAmount) / 1_000_000;
    const price = inUi > 0 ? outUi / inUi : 0;

    return this.attachMarketCap({
      mint,
      dexId: "jupiter",
      pairAddress: null,
      priceUsd: Number(price.toFixed(8)),
      priceChange24h: 0,
      liquidityUsd: 0,
      volume24h: 0,
      fdv: 0,
      source: "jupiter_quote",
      timestamp: Date.now()
    });
  }

  async fromRpcFallback(mint) {
    const mintInfo = await this.connection.getParsedAccountInfo(new PublicKey(mint), "confirmed");
    const parsed = mintInfo?.value?.data?.parsed?.info;
    if (!parsed) {
      throw new Error("RPC mint account not found");
    }
    const decimals = Number(parsed.decimals ?? 0);
    const supplyRaw = Number(parsed.supply ?? 0);
    const supplyUi = decimals > 0 ? supplyRaw / 10 ** decimals : supplyRaw;

    return {
      mint,
      dexId: "rpc",
      pairAddress: null,
      priceUsd: null,
      priceChange24h: null,
      liquidityUsd: null,
      volume24h: null,
      fdv: null,
      decimals,
      supplyUi,
      source: "rpc_fallback",
      timestamp: Date.now()
    };
  }

  async getTokenSnapshot(mint, options = {}) {
    const preferFast = options.preferFast ?? false;
    const timeoutMs = preferFast ? 6_000 : 12_000;
    const retries = preferFast ? 0 : 1;
    const providers = [
      {
        name: "birdeye",
        fn: () => this.fromBirdeye(mint, { timeoutMs, retries })
      },
      {
        name: "dexscreener",
        fn: () => this.fromDexScreener(mint, { timeoutMs, retries })
      },
      {
        name: "geckoterminal",
        fn: () => this.fromGeckoTerminal(mint, { timeoutMs, retries })
      },
      {
        name: "jupiter_quote",
        fn: () => this.fromJupiterQuote(mint, { timeoutMs, retries })
      },
      {
        name: "rpc_fallback",
        fn: () => this.fromRpcFallback(mint)
      }
    ];

    let lastError;
    for (const provider of providers) {
      try {
        const snapshot = await provider.fn();
        this.setSuccess(provider.name);
        return snapshot;
      } catch (error) {
        lastError = error;
        this.setError(provider.name, error);
        this.logger.warn(`price source failed: ${provider.name}`, error.message);
      }
    }

    this.logger.error("all price sources failed", lastError?.message);
    return null;
  }
}
