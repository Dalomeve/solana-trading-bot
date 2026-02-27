# Solana Trading Bot (Rule-Based Script + Local UI)

This project is a script-first Solana trading bot with a lightweight local UI.

## Features
- Wallet integration with private key (`BOT_WALLET_PRIVATE_KEY_BASE58`)
- Real-time token data with multi-source fallback:
  - Birdeye (recommended when API key is available)
  - DexScreener
  - GeckoTerminal
  - Jupiter quote fallback
  - RPC fallback (on-chain mint existence/supply/decimals when price APIs fail)
- Smart wallet monitoring (you provide wallet addresses)
- Rule-based trading execution (no autonomous strategy)
- Trade execution fallback: Jupiter first, PumpPortal fallback for buy path
- `DRY_RUN` switch:
  - `true`: fetch real-time quote/data, do not broadcast tx
  - `false`: sign and broadcast real transactions on Solana
- Local UI for status/events/trades and rule editing

## 1) Install
```bash
cd D:\desktop-assistant-app\solana-trading-bot
npm install
```

## 2) Environment
Copy `.env.example` to `.env` and fill values:

- `SOLANA_RPC_URL` (required)
- `BOT_WALLET_PRIVATE_KEY_BASE58` (required)
- `DRY_RUN=true` for safe testing first

Optional:
- `QUOTE_API_BASE`
- `JUPITER_API_BASES`
- `JUPITER_API_KEY`
- `PUMP_PORTAL_BASE`
- `PUMP_PORTAL_PRIORITY_FEE_SOL`
- `BIRDEYE_BASE`
- `BIRDEYE_API_KEY`
- `DEX_SCREENER_BASE`
- `GECKO_TERMINAL_BASE`
- `UI_ENABLED`
- `UI_PORT`
- `AGENT_GATE_ENABLED` (`true` to enable buy gating by local python agent)
- `AGENT_GATE_MIN_CONFIDENCE` (default `0.6`)
- `AGENT_GATE_TIMEOUT_MS` (default `70000`)
- `AGENT_GATE_CACHE_MS` (default `30000`)
- `AGENT_GATE_FAIL_OPEN` (`false` recommended for safety)
- `AGENT_PYTHON_BIN` (recommended `..\\.venv311\\Scripts\\python.exe`)
- `AGENT_PROJECT_DIR` (default `..`, should contain `agent/`)

## 3) Rules
Edit `config/rules.json`:

- `monitoring.wallets`: smart wallets to monitor
- `copyStrategy`: fixed-size copy trading + watchlist + TP/trailing
- `priceRules`: trigger by token price conditions
- `walletRules`: trigger by wallet token increase/decrease

## 4) Smoke Test (Real-time data + quote path)
```bash
npm run smoke -- <TOKEN_MINT> [SMART_WALLET]
```

Example:
```bash
npm run smoke -- EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
```

## 5) Start Bot
```bash
npm start
```

Default UI:
```text
http://localhost:8787
```

In UI Token Query:
- `Query`: fast token snapshot (fails fast with clear error)
- `Diagnose`: per-source diagnostic for Birdeye/DexScreener/GeckoTerminal/Jupiter/RPC

## 6) Agent Gate (How decision affects bot)
When `AGENT_GATE_ENABLED=true`, every buy path is checked before order execution:
- copy buy
- watchlist breakout/reentry buy
- buy-side price rule action

Allow rule (current):
- `side == long` and `confidence >= AGENT_GATE_MIN_CONFIDENCE`
- Otherwise buy is blocked and logged as `agent_gate_block`

## 7) Where to monitor runtime
- UI: `http://localhost:8787`
- API status:
  - `GET /api/status` (includes `agentGate` summary)
  - `GET /api/agent/status` (detailed agent gate status)
  - `GET /api/events`
  - `GET /api/trades`

## Go Live
When you are ready to trade on-chain:
1. Set `DRY_RUN=false` in `.env`
2. Keep `priceRules` / `walletRules` enabled only for intended strategies
3. Start bot again with `npm start`
