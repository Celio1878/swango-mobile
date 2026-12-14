# Security Policy — SwanGo Mobile

## Reporting a Vulnerability

Please report security issues privately to `support@aldeon.app`. Do not open public issues with exploit details or financial data samples.

## Security Architecture

- **Local-First Isolation:** Personal balances, accounts, bills, and ledger entries are stored on-device in SQLite WAL (`swango.db`), with Supabase JWT sessions stored in chunked `expo-secure-store`.
- **Zero-Leak Enforcement:** All credentials are injected exclusively via `EXPO_PUBLIC_SWANGO_*` environment variables and audited with `gitleaks` on every CI run.
- **Privacy Controls:** Supports Biometric Vault Lock (`expo-local-authentication`), App-Switcher Privacy Shield (`expo-blur`), Privacy Veil (`R$ •••••` masking), and LGPD-masked read-only snapshots (`/swango/share/:token`).
- **Analysis-Only Boundary:** SwanGo Mobile never connects to brokerage or bank credentials to execute trades or payments.
