# Solana Trading Bot (Rule-Based + Local UI)

A script-first Solana trading bot with a lightweight local dashboard.

## Important Risk Notice
- This project can broadcast real on-chain transactions.
- You are fully responsible for wallet security, RPC trust, slippage, and losses.
- Start with `DRY_RUN=true` and a low-value wallet.

## Features
- Rule-based execution (no autonomous AI strategy)
- Smart wallet monitoring
- Multi-source token data fallback:
  - Birdeye
  - DexScreener
  - GeckoTerminal
  - Jupiter quote fallback
  - RPC fallback
- Trade route fallback:
  - Jupiter first
  - PumpPortal fallback for buy path
- Local UI for status/events/trades/rule editing

## Project Structure
- `src/`: bot runtime, services, engine, API server
- `ui/`: browser UI assets
- `config/rules.example.json`: example strategy rules
- `scripts/check-secrets.mjs`: open-source secret leak scan

## Quick Start

### 1) Install
```bash
cd D:\desktop-assistant-app\solana-trading-bot
npm install
```

### 2) Configure env
Copy `.env.example` to `.env` and fill values.

Required:
- `SOLANA_RPC_URL`
- `BOT_WALLET_PRIVATE_KEY_BASE58`

Strongly recommended for first run:
- `DRY_RUN=true`

Optional:
- `JUPITER_API_KEY`
- `BIRDEYE_API_KEY`
- `OUTBOUND_PROXY_URL`
- `UI_PORT`

### 3) Configure rules
Copy `config/rules.example.json` to `config/rules.json` and edit:
- `monitoring.wallets`
- `copyStrategy`
- `priceRules`
- `walletRules`

### 4) Smoke test
```bash
npm run smoke -- <TOKEN_MINT> [SMART_WALLET]
```

### 5) Start
```bash
npm start
```

Default UI: `http://localhost:8787`

## Go Live Checklist
1. Keep `DRY_RUN=true` until smoke/self checks pass.
2. Limit your monitored wallets and enabled rules.
3. Fund bot wallet with only risk budget.
4. Set `DRY_RUN=false` only when ready.

## Open-Source Safety Rules
Sensitive local files are intentionally excluded from git:
- `.env`
- `config/rules.json`
- `logs/`

Use template files instead:
- `.env.example`
- `config/rules.example.json`

## Publish Safety (Local + CI)

### Local scan before push
```bash
npm run secrets:check
```

### Install git pre-push hook (recommended)
```bash
npm run hooks:install
```
After installation, every `git push` runs `npm run secrets:check`.

### Combined release check
```bash
npm run release:check
```

### GitHub Actions CI
This repo includes `.github/workflows/secret-check.yml`.
It runs `node scripts/check-secrets.mjs` on:
- Pull requests
- Push to `main`

## License
No license file is included yet. Add one (for example MIT) before broad redistribution.
