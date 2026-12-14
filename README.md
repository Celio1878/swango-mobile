# SwanGo Mobile (`com.aldeon.swango`)

100% Free, Apache-2.0 Open-Source, Zero-Cloud native iOS & Android client for **SwanGo** (`aldeon.app/swango`) — Personal Finance Control, On-Device Local AI (`llama.rn`), Direct B3/Crypto/US Market Feeds, Universal "Can I Buy?", Monthly DARF 6015, and Stateless `#v1=` Verifiable Financial Sharing.

## Architecture Highlights (v1.0.0 Local-First Release)

- **100% Zero-Cloud, Login-Free & Free:** Zero Supabase, zero Firebase, zero RevenueCat, zero paid AI APIs, and zero speech/TTS models (strictly text, documents & graphs).
- **Kinetic Telemetry Cockpit (Expo SDK 58 / React Native 0.88.1 / Skia):**
  - GPU-accelerated Skia 3-Ring Financial Pulse Orb, haptic 12-month Runway Scrubber, Cashflow Sankey, 35-Day Spend Heatmap, 1,000-Path Monte Carlo P10/P50/P90 Fan Chart, Budget Envelope Burn Rings, and 6-Asset Normalized Comparator.
- **On-Device Local AI (`llama.rn` + GBNF Strict JSON):**
  - 4 Apache-2.0 GGUF text tiers (`Qwen2.5-0.5B`, `Qwen2.5-1.5B`, `Qwen3-1.7B-Q8`, `Qwen3-4B`) + `SmolVLM2-500M` Vision OCR (`mmproj`) + RAM-aware recommendations + air-gapped `.gguf` sideloading with streaming SHA-256 verification.
  - Multi-pass local research dossiers, NL-to-Deterministic Monte Carlo What-If Copilot, Local BM25+3-gram Financial RAG (`[PRIVACY_VEILED]`-safe), and Deterministic Numeric & CVM Res. 20 Critic.
- **Direct Public Feeds & On-Device Document Parsers:**
  - Direct native HTTPS market fetcher (BCB SGS SELIC/CDI/IPCA/PTAX, Binance/Coinbase spot, Yahoo Finance `.SA`/US) cached in local SQLite WAL.
  - Pure on-device `.xlsx` (OOXML ZIP/XML via `fflate`), digital `.pdf` SINACOR, `.ofx`, `.csv`, and `.swango.json` parsers + offline `#v1=` QR verification.

## Quickstart

```bash
bun install
bun run typecheck
bun test
EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --clean
bun run android
```
