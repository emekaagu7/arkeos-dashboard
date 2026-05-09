/**
 * Turn backend / enum-style strings into calmer on-screen copy for Ask Arkeos.
 * Keeps numbers, %, and common tickers readable; does not run on raw JSON keys.
 */
export function humanizeMachineText(input: string): string {
  if (input == null || input === "") return "";
  const s = String(input).trim();
  if (s === "-" || s === "n/a") return s;
  return s
    .replace(/_/g, " ")
    .replace(/\s*->\s*/g, " → ")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

export function humanizeTitleCase(input: string): string {
  const t = humanizeMachineText(input).toLowerCase();
  if (!t) return "";
  return t.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** API status tokens → short plain labels */
export function formatConnectionStatus(status: string | undefined): string {
  const u = String(status || "").toUpperCase();
  if (u === "OK") return "Live";
  if (u === "MISSING") return "Unavailable";
  if (u === "STALE") return "Stale";
  if (u === "ERROR" || u === "ERRORED") return "Error";
  if (!u) return "Unknown";
  return humanizeTitleCase(String(status));
}

export function formatFreshnessLine(status: string, ageMin?: number | null): string {
  const label = formatConnectionStatus(status);
  if (ageMin != null && Number.isFinite(ageMin)) return `${label} · ${ageMin.toFixed(1)} min ago`;
  return label;
}

/** Browser path → short section title (Home · Terminal · Fundamentals) */
export function formatPageRouteLabel(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (!parts.length) return "Home";
  return parts
    .map((part) =>
      part
        .replace(/-/g, " ")
        .replace(/_/g, " ")
        .split(" ")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ")
    )
    .join(" · ");
}
