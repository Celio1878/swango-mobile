export function formatBrl(value: number, masked = false): string {
  if (masked) return "R$ •••••";
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const parts = abs.toFixed(2).split(".");
  const intWithSep = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${sign}R$ ${intWithSep},${parts[1]}`;
}

export function formatPct(value: number, decimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function formatShortDate(iso: string, lang: "en" | "pt" = "pt"): string {
  if (!iso || iso.length < 10) return iso;
  const [y, m, d] = iso.slice(0, 10).split("-");
  return lang === "pt" ? `${d}/${m}/${y}` : `${y}-${m}-${d}`;
}
