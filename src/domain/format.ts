/** Locale the household can choose. */
export type Locale = "pt-PT" | "en";

const NBSP = "\u00a0";

function grouped(major: string, locale: Locale): string {
  const groupFrom = locale === "pt-PT" ? 5 : 4;
  if (major.length < groupFrom) {
    return major;
  }
  const sep = locale === "pt-PT" ? NBSP : ",";
  const parts: string[] = [];
  let rest = major;
  while (rest.length > 3) {
    parts.unshift(rest.slice(-3));
    rest = rest.slice(0, -3);
  }
  parts.unshift(rest);
  return parts.join(sep);
}

function splitMinor(amountMinor: number): { major: string; cents: string } {
  const text = String(amountMinor);
  const cents = text.slice(-2).padStart(2, "0");
  const major = text.length > 2 ? text.slice(0, -2) : "0";
  return { major, cents };
}

/** Format an integer amount in minor units. No float carries the amount. */
export function formatMinor(amountMinor: number, locale: Locale): string {
  const negative = amountMinor < 0;
  const abs = negative ? -amountMinor : amountMinor;
  const { major, cents } = splitMinor(abs);
  const body = grouped(major, locale);
  const sign = negative ? "-" : "";
  if (locale === "pt-PT") {
    return `${sign}${body},${cents}${NBSP}€`;
  }
  return `${sign}€${body}.${cents}`;
}
