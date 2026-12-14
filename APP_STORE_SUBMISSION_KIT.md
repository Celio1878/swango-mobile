# App Store Connect Submission Kit — SwanGo Mobile (v1.0.0)

- **App Name:** SwanGo Finance
- **ASC App ID:** `6843360178`
- **Bundle ID:** `com.aldeon.swango`
- **SKU:** `swango`
- **Apple Team ID:** `FB4PSXG7V7`
- **Expo EAS Project:** `@aldeon-org/swango` (`ffe1c3a0-db1c-4d73-9d67-d5b407345662`)
- **License & Monetization:** **100% Free, Apache-2.0 Open-Source, Zero-Cloud, Zero Accounts, Zero In-App Purchases.**

## URLs Required by App Review (Guideline 2.3.2 & 5.1.1)
- **Privacy Policy:** https://aldeon.app/swango/privacy
- **Terms of Use:** https://aldeon.app/swango/terms
- **Support URL:** https://aldeon.app/swango/support

## App Privacy Declarations (`NSPrivacyCollectedDataTypes: []`)
- **Data Not Collected:** SwanGo does not require accounts, login, cloud sync, analytics, or advertising SDKs. All personal financial data stays strictly in local SQLite WAL on the user's device.
- **No IAP / No Subscriptions:** All features — including all 4 on-device Apache-2.0 GGUF text tiers, SmolVLM2 Vision OCR, 1,000-path Monte Carlo What-If simulator, multi-pass local research dossiers, full correlation matrices, and `.xlsx`/`.pdf` parsers — are unlocked for free.

## Zero-Mock & Local AI App Review Instructions
- SwanGo boots cleanly at **R$ 0,00** with zero synthetic demo data and **zero login screen**.
- Reviewers can immediately test Pulse, the 5-chart **Insights Data Lab** (Cashflow Sankey, 35-Day Spend Heatmap, 1,000-Path Monte Carlo P10/P50/P90 Fan Chart, MoM Variance Waterfall + MAD Outliers, Financial Health & Net Worth), **Self-Learning Auto-Categorizer** in Quick-Log, **Local AI CFO Copilot** (`0 MB` instant deterministic mode or optional on-device `llama.rn` GGUF tiers `Qwen2.5-0.5B` / `1.5B` / `Qwen3-1.7B` / `4B` + air-gapped `.gguf` sideloading), **What-If NL-to-Graph Simulation**, **Offline Receipt & Brokerage Note Vision OCR** (`SmolVLM2-500M`), pure on-device `.xlsx`/`.pdf` statement parsing, direct public market quotes (BCB SGS / Binance / Yahoo Finance), "Can I Buy?", Accounts/Credit Card Cycles, Category Envelopes, DARF 6015, stateless `#v1=` QR verification, and Learn Academy completely offline.
- Strictly text, documents, and graphs only: no speech/TTS engine and `RECORD_AUDIO` is explicitly blocked. No camera permission is requested unless the user opens QR Scanner or Receipt OCR.
