# Google Play Console Submission Kit — SwanGo Mobile (v1.0.0)

- **Application ID / Package:** `com.aldeon.swango`
- **Track:** Internal / Closed Testing -> Production
- **Target SDK:** API 36 (Expo SDK 58 Default · 16 KB ELF Page-Size Compliant · `arm64-v8a` release)
- **License & Monetization:** **100% Free, Apache-2.0 Open-Source, Zero-Cloud, Zero Accounts, Zero IAP.**
- **Play Assets Generated:**
  - `store-assets/google-play/app-icon-512.png` (512x512 RGBA PNG)
  - `store-assets/google-play/feature-graphic.png` (1024x500 RGB PNG)

## Data Safety & Privacy Declarations
- **No Data Collected / No Data Shared:** SwanGo requires no account, login, or cloud backend. All cashflow records, portfolios, DARF ledgers, and on-device GGUF AI inferences execute strictly locally in SQLite WAL and `llama.rn`.
- **Direct Public Feeds:** Read-only public market quotes (BCB SGS, Binance/Coinbase spot, Yahoo Finance public chart API) use HTTPS/TLS 1.3 directly from device with zero user PII transmitted.
- **Permissions Used:**
  - `CAMERA` (optional runtime): PIX EMV QR codes, 47-digit boletos, stateless `#v1=` SwanGo share QRs, and offline receipt/note OCR.
  - `POST_NOTIFICATIONS` (optional runtime): Local bill/card/DARF deadline reminders.
  - `USE_BIOMETRIC` (optional user-enabled): Local vault lock.
  - `RECORD_AUDIO` is **blocked** in `app.config.ts`.
- **Local Data Erasure:** Instant one-tap `Hub -> Settings -> Reset Local Vault`.
