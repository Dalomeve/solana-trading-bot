import axios from "axios";
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { LAMPORTS_PER_SOL, SOL_MINT } from "../constants.js";
import { httpGetWithRetry } from "../utils/http.js";
import { parseProxyUrl } from "../utils/proxy.js";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createCloseAccountInstruction
} from "@solana/spl-token";

const METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s"
);

function readBorshString(buffer, offset) {
  if (offset + 4 > buffer.length) {
    throw new Error("Invalid metadata string length.");
  }
  const len = buffer.readUInt32LE(offset);
  const start = offset + 4;
  const end = start + len;
  if (end > buffer.length) {
    throw new Error("Invalid metadata string bounds.");
  }
  const value = buffer.slice(start, end).toString("utf8").replace(/\0/g, "").trim();
  return { value, nextOffset: end };
}

function amountToAtomic(amount, inputMint, decimals = 9) {
  if (inputMint === SOL_MINT || decimals === 9) {
    return Math.floor(Number(amount) * LAMPORTS_PER_SOL);
  }
  return Math.floor(Number(amount) * 10 ** decimals);
}

function isInsufficientLamportsError(error) {
  const msg = String(error?.message ?? "");
  return msg.includes("insufficient lamports") || msg.includes("custom program error: 0x1");
}

export class Trader {
  constructor({
    connection,
    wallet,
    quoteApiBase,
    jupiterApiBases,
    jupiterApiKey,
    jupiterOnly,
    outboundProxyUrl,
    pumpPortalBase,
    pumpPortalPriorityFeeSol,
    minSolReserve,
    dryRun,
    logger
  }) {
    this.connection = connection;
    this.wallet = wallet;
    this.quoteApiBase = quoteApiBase;
    this.jupiterApiBases =
      jupiterApiBases && jupiterApiBases.length ? jupiterApiBases : [quoteApiBase];
    this.jupiterApiKey = jupiterApiKey;
    this.jupiterOnly = Boolean(jupiterOnly);
    this.outboundProxyUrl = outboundProxyUrl;
    this.proxy = parseProxyUrl(outboundProxyUrl);
    this.pumpPortalBase = pumpPortalBase;
    this.pumpPortalPriorityFeeSol = pumpPortalPriorityFeeSol;
    this.minSolReserve = Number(minSolReserve ?? 0.0002);
    this.dryRun = dryRun;
    this.logger = logger;
    this.decimalsCache = new Map();
  }

  async getMintDecimals(mint) {
    if (mint === SOL_MINT) return 9;
    if (this.decimalsCache.has(mint)) return this.decimalsCache.get(mint);
    const info = await this.connection.getParsedAccountInfo(new PublicKey(mint), "confirmed");
    const decimals = info?.value?.data?.parsed?.info?.decimals;
    if (typeof decimals !== "number") {
      throw new Error(`Unable to resolve decimals for mint ${mint}`);
    }
    this.decimalsCache.set(mint, decimals);
    return decimals;
  }

  async getTokenBalanceUi(mint) {
    const owner = this.wallet.publicKey;
    const sources = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID];
    let total = 0;
    for (const programId of sources) {
      const res = await this.connection.getParsedTokenAccountsByOwner(owner, { programId });
      for (const row of res.value) {
        const info = row.account.data.parsed?.info;
        if (info?.mint !== mint) continue;
        total += Number(info?.tokenAmount?.uiAmount ?? 0);
      }
    }
    return total;
  }

  async hasTokenPosition(mint) {
    const bal = await this.getTokenBalanceUi(mint);
    return bal > 0;
  }

  async getTokenMetadata(mint) {
    try {
      const mintKey = new PublicKey(mint);
      const [pda] = PublicKey.findProgramAddressSync(
        [Buffer.from("metadata"), METADATA_PROGRAM_ID.toBuffer(), mintKey.toBuffer()],
        METADATA_PROGRAM_ID
      );
      const info = await this.connection.getAccountInfo(pda, "confirmed");
      const data = info?.data;
      if (!data || data.length < 70) {
        return null;
      }
      let offset = 1 + 32 + 32;
      const name = readBorshString(data, offset);
      offset = name.nextOffset;
      const symbol = readBorshString(data, offset);
      offset = symbol.nextOffset;
      const uri = readBorshString(data, offset);
      return {
        name: name.value || null,
        symbol: symbol.value || null,
        uri: uri.value || null
      };
    } catch (_error) {
      return null;
    }
  }

  async getWalletHoldings() {
    const owner = this.wallet.publicKey;
    const solLamports = await this.connection.getBalance(owner, "confirmed");
    const tokens = [];
    const sources = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID];
    for (const programId of sources) {
      const res = await this.connection.getParsedTokenAccountsByOwner(owner, { programId });
      for (const row of res.value) {
        const info = row.account.data.parsed?.info;
        if (!info) continue;
        const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
        if (uiAmount <= 0) continue;
        const metadata = await this.getTokenMetadata(info.mint);
        tokens.push({
          mint: info.mint,
          amountUi: uiAmount,
          decimals: Number(info?.tokenAmount?.decimals ?? 0),
          name: metadata?.name ?? null,
          symbol: metadata?.symbol ?? null,
          uri: metadata?.uri ?? null,
          tokenAccount: row.pubkey.toBase58(),
          programId: programId.toBase58()
        });
      }
    }
    tokens.sort((a, b) => b.amountUi - a.amountUi);
    return {
      owner: owner.toBase58(),
      sol: {
        lamports: solLamports,
        uiAmount: solLamports / LAMPORTS_PER_SOL
      },
      tokens
    };
  }

  async getQuote({ inputMint, outputMint, amountAtomic, slippageBps }) {
    const params = new URLSearchParams({
      inputMint,
      outputMint,
      amount: String(amountAtomic),
      slippageBps: String(slippageBps)
    });
    let lastError;
    for (const base of this.jupiterApiBases) {
      const url = `${base}/quote?${params.toString()}`;
      try {
        const headers = this.jupiterApiKey ? { "x-api-key": this.jupiterApiKey } : undefined;
        return await httpGetWithRetry(url, {
          timeoutMs: 20_000,
          retries: 1,
          logger: this.logger,
          headers,
          proxyUrl: this.outboundProxyUrl
        });
      } catch (error) {
        lastError = error;
        this.logger.warn("jupiter quote endpoint failed", { base, message: error.message });
      }
    }
    throw lastError ?? new Error("All Jupiter quote endpoints failed.");
  }

  async buildSwapTx(quoteResponse, quoteEndpointBase = this.quoteApiBase) {
    const url = `${quoteEndpointBase}/swap`;
    const payload = {
      quoteResponse,
      userPublicKey: this.wallet.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true
    };
    const headers = this.jupiterApiKey ? { "x-api-key": this.jupiterApiKey } : undefined;
    const { data } = await axios.post(url, payload, {
      timeout: 20_000,
      headers,
      proxy: this.proxy ?? undefined
    });
    return data;
  }

  async executeViaJupiter(action) {
    const decimals = await this.getMintDecimals(action.inputMint);
    const amountAtomic = amountToAtomic(action.amount, action.inputMint, decimals);
    let quote;
    let quoteBaseUsed = this.quoteApiBase;
    {
      const params = new URLSearchParams({
        inputMint: action.inputMint,
        outputMint: action.outputMint,
        amount: String(amountAtomic),
        slippageBps: String(action.slippageBps ?? 100)
      });
      let lastError;
      for (const base of this.jupiterApiBases) {
        const url = `${base}/quote?${params.toString()}`;
        try {
          const headers = this.jupiterApiKey ? { "x-api-key": this.jupiterApiKey } : undefined;
          quote = await httpGetWithRetry(url, {
            timeoutMs: 20_000,
            retries: 1,
            logger: this.logger,
            headers,
            proxyUrl: this.outboundProxyUrl
          });
          quoteBaseUsed = base;
          break;
        } catch (error) {
          lastError = error;
          this.logger.warn("jupiter quote endpoint failed", { base, message: error.message });
        }
      }
      if (!quote) {
        throw lastError ?? new Error("All Jupiter quote endpoints failed.");
      }
    }

    if (!quote?.outAmount) {
      throw new Error("No route available from Jupiter quote.");
    }

    this.logger.info("quote received", {
      inputMint: action.inputMint,
      outputMint: action.outputMint,
      inAmount: quote.inAmount,
      outAmount: quote.outAmount,
      priceImpactPct: quote.priceImpactPct
    });

    if (this.dryRun) {
      return {
        simulated: true,
        quote
      };
    }

    const swap = await this.buildSwapTx(quote, quoteBaseUsed);
    if (!swap?.swapTransaction) {
      throw new Error("Swap transaction not returned by Jupiter.");
    }

    const txBuf = Buffer.from(swap.swapTransaction, "base64");
    const tx = VersionedTransaction.deserialize(txBuf);
    tx.sign([this.wallet]);
    const raw = tx.serialize();
    const sig = await this.connection.sendRawTransaction(raw, {
      maxRetries: 3,
      skipPreflight: false
    });
    const confirmation = await this.connection.confirmTransaction(sig, "confirmed");

    return {
      simulated: false,
      signature: sig,
      confirmation,
      provider: "jupiter"
    };
  }

  async buildPumpPortalTx(action) {
    if (action.side !== "buy") {
      throw new Error("PumpPortal fallback currently supports buy action only.");
    }
    if (action.inputMint !== SOL_MINT) {
      throw new Error("PumpPortal fallback requires SOL as input mint.");
    }

    const payload = {
      publicKey: this.wallet.publicKey.toBase58(),
      action: "buy",
      mint: action.outputMint,
      denominatedInSol: "true",
      amount: Number(action.amount),
      slippage: Number(action.slippageBps ?? 100) / 100,
      priorityFee: Number(this.pumpPortalPriorityFeeSol ?? 0.0005),
      pool: "auto"
    };

    const { data } = await axios.post(`${this.pumpPortalBase}/api/trade-local`, payload, {
      timeout: 20_000,
      responseType: "arraybuffer",
      proxy: this.proxy ?? undefined
    });
    const txBuffer = Buffer.from(data);
    return VersionedTransaction.deserialize(txBuffer);
  }

  async executeViaPumpPortal(action) {
    if (action.side !== "buy") {
      throw new Error("PumpPortal fallback is disabled for non-buy actions.");
    }
    const balanceLamports = await this.connection.getBalance(this.wallet.publicKey, "confirmed");
    const balanceSol = balanceLamports / LAMPORTS_PER_SOL;
    const maxSpendableSol =
      balanceSol - this.minSolReserve - Number(this.pumpPortalPriorityFeeSol ?? 0.0005) - 0.0002;
    if (!Number.isFinite(maxSpendableSol) || maxSpendableSol <= 0) {
      throw new Error(
        `Insufficient SOL after reserve. balance=${balanceSol.toFixed(6)} reserve=${this.minSolReserve}`
      );
    }
    let adjustedAmount = Math.min(Number(action.amount), maxSpendableSol);
    if (adjustedAmount <= 0) {
      throw new Error("Adjusted buy amount is <= 0 after reserve check.");
    }
    if (adjustedAmount < Number(action.amount)) {
      this.logger.warn("copy amount reduced due to balance reserve", {
        requested: action.amount,
        adjusted: adjustedAmount,
        balanceSol,
        minSolReserve: this.minSolReserve
      });
    }
    let lastError;
    for (let i = 0; i < 6; i += 1) {
      try {
        const tx = await this.buildPumpPortalTx({ ...action, amount: adjustedAmount });
        tx.sign([this.wallet]);

        if (this.dryRun) {
          return {
            simulated: true,
            provider: "pumpportal",
            requestedAmountSol: action.amount,
            finalAmountSol: adjustedAmount,
            note: "Unsigned broadcast skipped in DRY_RUN mode."
          };
        }

        const sig = await this.connection.sendRawTransaction(tx.serialize(), {
          maxRetries: 3,
          skipPreflight: false
        });
        const confirmation = await this.connection.confirmTransaction(sig, "confirmed");
        return {
          simulated: false,
          signature: sig,
          confirmation,
          provider: "pumpportal",
          requestedAmountSol: action.amount,
          finalAmountSol: adjustedAmount
        };
      } catch (error) {
        lastError = error;
        if (!isInsufficientLamportsError(error)) {
          throw error;
        }
        const nextAmount = Number((adjustedAmount * 0.9).toFixed(9));
        this.logger.warn("pumpportal insufficient lamports, reducing amount and retrying", {
          attempt: i + 1,
          currentAmount: adjustedAmount,
          nextAmount
        });
        if (nextAmount < 0.0001) {
          break;
        }
        adjustedAmount = nextAmount;
      }
    }
    throw lastError ?? new Error("PumpPortal execution failed after retries.");
  }

  async executeAction(action) {
    try {
      return await this.executeViaJupiter(action);
    } catch (jupError) {
      if (this.jupiterOnly) {
        throw new Error(`Jupiter failed and fallback disabled: ${jupError.message}`);
      }
      this.logger.warn("jupiter execution failed, fallback to pumpportal", jupError.message);
      return this.executeViaPumpPortal(action);
    }
  }

  async closeEmptyTokenAccountsForMint(mint) {
    const owner = this.wallet.publicKey;
    const sources = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID];
    const ixs = [];
    for (const programId of sources) {
      const res = await this.connection.getParsedTokenAccountsByOwner(owner, { programId });
      for (const row of res.value) {
        const info = row.account.data.parsed?.info;
        if (!info || info.mint !== mint) continue;
        const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
        if (uiAmount !== 0) continue;
        ixs.push(
          createCloseAccountInstruction(row.pubkey, owner, owner, [], programId)
        );
      }
    }
    if (!ixs.length) return { closed: 0 };
    if (this.dryRun) {
      return { closed: ixs.length, simulated: true };
    }
    const tx = new Transaction();
    tx.add(...ixs);
    tx.feePayer = owner;
    tx.recentBlockhash = (await this.connection.getLatestBlockhash("confirmed")).blockhash;
    tx.sign(this.wallet);
    const sig = await this.connection.sendRawTransaction(tx.serialize(), {
      skipPreflight: false,
      maxRetries: 3
    });
    await this.connection.confirmTransaction(sig, "confirmed");
    return { closed: ixs.length, signature: sig };
  }

  async reclaimAllEmptyTokenAccounts({ batchSize = 6 } = {}) {
    const owner = this.wallet.publicKey;
    const sources = [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID];
    const closable = [];

    for (const programId of sources) {
      const res = await this.connection.getParsedTokenAccountsByOwner(owner, { programId });
      for (const row of res.value) {
        const info = row.account.data.parsed?.info;
        if (!info) continue;
        const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
        if (uiAmount !== 0) continue;
        closable.push({ pubkey: row.pubkey, programId, mint: info.mint });
      }
    }

    if (!closable.length) {
      return { closed: 0, signatures: [] };
    }
    if (this.dryRun) {
      return { closed: closable.length, signatures: [], simulated: true };
    }

    const signatures = [];
    for (let i = 0; i < closable.length; i += batchSize) {
      const batch = closable.slice(i, i + batchSize);
      const tx = new Transaction();
      for (const item of batch) {
        tx.add(createCloseAccountInstruction(item.pubkey, owner, owner, [], item.programId));
      }
      tx.feePayer = owner;
      tx.recentBlockhash = (await this.connection.getLatestBlockhash("confirmed")).blockhash;
      tx.sign(this.wallet);
      const sig = await this.connection.sendRawTransaction(tx.serialize(), {
        skipPreflight: false,
        maxRetries: 3
      });
      await this.connection.confirmTransaction(sig, "confirmed");
      signatures.push(sig);
    }
    return { closed: closable.length, signatures };
  }
}
