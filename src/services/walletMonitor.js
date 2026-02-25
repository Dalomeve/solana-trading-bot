import { PublicKey } from "@solana/web3.js";
import { LAMPORTS_PER_SOL } from "../constants.js";

function getTokenDiff(tx, owner) {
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

  const diffs = [];
  for (const [mint, val] of byMint.entries()) {
    const delta = val.post - val.pre;
    if (delta !== 0) {
      diffs.push({ mint, delta });
    }
  }
  return diffs;
}

export class WalletMonitor {
  constructor({ connection, wallets, pollIntervalMs, logger, onEvent }) {
    this.connection = connection;
    this.wallets = Array.from(new Set((wallets ?? []).map((v) => String(v).trim()).filter(Boolean)));
    this.pollIntervalMs = pollIntervalMs;
    this.logger = logger;
    this.onEvent = onEvent;
    this.lastSeen = new Map();
    this.timer = null;
  }

  async bootstrap() {
    for (const wallet of this.wallets) {
      const key = new PublicKey(wallet);
      const signatures = await this.connection.getSignaturesForAddress(key, {
        limit: 1
      });
      if (signatures[0]?.signature) {
        this.lastSeen.set(wallet, signatures[0].signature);
      }
    }
  }

  async pollOnce() {
    for (const wallet of this.wallets) {
      try {
        const key = new PublicKey(wallet);
        const stopSig = this.lastSeen.get(wallet);
        const fresh = [];
        let before = undefined;
        let reachedStop = false;
        const pageLimit = 50;
        const maxScan = 500;

        while (fresh.length < maxScan) {
          const sigs = await this.connection.getSignaturesForAddress(key, {
            limit: pageLimit,
            before
          });
          if (!sigs.length) break;
          for (const row of sigs) {
            if (row.signature === stopSig) {
              reachedStop = true;
              break;
            }
            fresh.push(row.signature);
            if (fresh.length >= maxScan) break;
          }
          if (reachedStop || fresh.length >= maxScan) break;
          before = sigs[sigs.length - 1]?.signature;
          if (!before) break;
        }

        const latest = await this.connection.getSignaturesForAddress(key, { limit: 1 });
        if (latest[0]?.signature) {
          this.lastSeen.set(wallet, latest[0].signature);
        }

        if (fresh.length >= maxScan) {
          this.logger.warn("wallet monitor reached signature scan cap, some old tx may be skipped", {
            wallet,
            maxScan
          });
        }

        if (!fresh.length) continue;

        for (const sig of fresh.reverse()) {
          const tx = await this.connection.getParsedTransaction(sig, {
            maxSupportedTransactionVersion: 0
          });
          const accountKeys = tx?.transaction?.message?.accountKeys ?? [];
          const walletIndex = accountKeys.findIndex((k) => {
            const key = k?.pubkey?.toBase58 ? k.pubkey.toBase58() : String(k?.pubkey ?? k);
            return key === wallet;
          });
          let solDeltaLamports = 0;
          if (walletIndex >= 0) {
            const pre = Number(tx?.meta?.preBalances?.[walletIndex] ?? 0);
            const post = Number(tx?.meta?.postBalances?.[walletIndex] ?? 0);
            solDeltaLamports = post - pre;
          }
          const solSpentLamports = Math.max(0, -solDeltaLamports);
          const tokenDiffs = getTokenDiff(tx, wallet);
          const event = {
            type: "wallet_activity",
            wallet,
            signature: sig,
            slot: tx?.slot ?? null,
            solDeltaLamports,
            solSpentLamports,
            solSpentSol: solSpentLamports / LAMPORTS_PER_SOL,
            tokenDiffs,
            timestamp: Date.now()
          };
          this.onEvent(event);
        }
      } catch (error) {
        this.logger.warn(`wallet poll failed for ${wallet}`, error.message);
      }
    }
  }

  async start() {
    await this.bootstrap();
    this.timer = setInterval(() => {
      this.pollOnce().catch((error) => {
        this.logger.error("wallet monitor poll fatal error", error.message);
      });
    }, this.pollIntervalMs);
  }

  listWallets() {
    return [...this.wallets];
  }

  async addWallet(wallet) {
    const normalized = String(wallet ?? "").trim();
    if (!normalized) {
      throw new Error("Wallet address is required.");
    }
    // Validate base58 address.
    new PublicKey(normalized);
    if (this.wallets.includes(normalized)) {
      return { added: false, wallet: normalized };
    }
    this.wallets.push(normalized);
    try {
      const key = new PublicKey(normalized);
      const signatures = await this.connection.getSignaturesForAddress(key, { limit: 1 });
      if (signatures[0]?.signature) {
        this.lastSeen.set(normalized, signatures[0].signature);
      }
    } catch (error) {
      this.logger.warn("wallet add bootstrap failed", { wallet: normalized, message: error.message });
    }
    return { added: true, wallet: normalized };
  }

  removeWallet(wallet) {
    const normalized = String(wallet ?? "").trim();
    if (!normalized) {
      throw new Error("Wallet address is required.");
    }
    const before = this.wallets.length;
    this.wallets = this.wallets.filter((v) => v !== normalized);
    this.lastSeen.delete(normalized);
    return { removed: this.wallets.length !== before, wallet: normalized };
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
