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

export type MoneyParse = { readonly ok: true; readonly minor: number } | { readonly ok: false };

const EURO = "€";
const MINUS = "-";
const UNICODE_MINUS = "\u2212";
const PT_GROUPS = [" ", "\u00a0", "\u202f"];

function takeLeadingSign(text: string): { negative: boolean; rest: string } {
  if (text.startsWith(MINUS) || text.startsWith(UNICODE_MINUS)) {
    return { negative: true, rest: text.slice(1) };
  }
  return { negative: false, rest: text };
}

function stripEuro(text: string): string {
  let rest = text.trim();
  if (rest.startsWith(EURO)) {
    rest = rest.slice(1).trim();
  }
  if (rest.endsWith(EURO)) {
    rest = rest.slice(0, -1).trim();
  }
  return rest;
}

function prepare(raw: string): { negative: boolean; body: string } | null {
  const first = takeLeadingSign(raw.trim());
  const second = takeLeadingSign(stripEuro(first.rest));
  if (first.negative && second.negative) {
    return null;
  }
  const body = second.rest.trim();
  if (body.includes(EURO) || body.includes(MINUS) || body.includes(UNICODE_MINUS)) {
    return null;
  }
  return { negative: first.negative || second.negative, body };
}

function matchFrac(body: string, sep: string): { major: string; cents: string } | null {
  const at = body.lastIndexOf(sep);
  if (at < 0) {
    return null;
  }
  const frac = body.slice(at + 1);
  if (!/^\d{1,2}$/.test(frac)) {
    return null;
  }
  return { major: body.slice(0, at), cents: frac.padEnd(2, "0") };
}

function splitDecimal(
  body: string,
  locale: Locale,
): { major: string; cents: string; explicit: boolean } | null {
  const own = locale === "pt-PT" ? "," : ".";
  const other = locale === "pt-PT" ? "." : ",";
  const ownHit = matchFrac(body, own);
  if (ownHit !== null) {
    return { ...ownHit, explicit: true };
  }
  if (body.includes(own)) {
    return null;
  }
  const otherHit = matchFrac(body, other);
  if (otherHit !== null) {
    return { ...otherHit, explicit: true };
  }
  return { major: body, cents: "00", explicit: false };
}

function validMagnitude(digits: string): boolean {
  return digits === "0" || /^[1-9]\d*$/.test(digits);
}

function plainDigits(major: string): string | null {
  if (!/^\d+$/.test(major)) {
    return null;
  }
  return validMagnitude(major) ? major : null;
}

function groupedDigits(parts: readonly string[]): string | null {
  const head = parts[0];
  if (head === undefined || !/^\d{1,3}$/.test(head)) {
    return null;
  }
  for (const part of parts.slice(1)) {
    if (!/^\d{3}$/.test(part)) {
      return null;
    }
  }
  const digits = parts.join("");
  return validMagnitude(digits) ? digits : null;
}

function separator(present: readonly string[]): string | null {
  const [first, second] = present;
  if (first === undefined || second !== undefined) {
    return null;
  }
  return first;
}

function ungroup(major: string, locale: Locale, explicit: boolean): string | null {
  if (major === "") {
    return explicit ? "0" : null;
  }
  const groups = locale === "pt-PT" ? PT_GROUPS : [","];
  const sep = separator(groups.filter((item) => major.includes(item)));
  if (sep === null) {
    return plainDigits(major);
  }
  return groupedDigits(major.split(sep));
}

function joinMinor(majorDigits: string, cents: string, negative: boolean): number | null {
  const combined = `${majorDigits}${cents}`.replace(/^0+/, "") || "0";
  const value = Number(combined);
  if (!Number.isSafeInteger(value)) {
    return null;
  }
  return negative ? -value : value;
}

/** Parse a typed amount. A bad field is `ok: false`, not an exception. */
export function parseMinor(raw: string, locale: Locale): MoneyParse {
  const prepared = prepare(raw);
  if (prepared === null) {
    return { ok: false };
  }
  const parts = splitDecimal(prepared.body, locale);
  if (parts === null) {
    return { ok: false };
  }
  const digits = ungroup(parts.major, locale, parts.explicit);
  if (digits === null) {
    return { ok: false };
  }
  const minor = joinMinor(digits, parts.cents, prepared.negative);
  if (minor === null) {
    return { ok: false };
  }
  return { ok: true, minor };
}

/** Savings over income. `10000` basis points is 100%. */
export function formatRate(basisPoints: number, locale: Locale): string {
  const negative = basisPoints < 0;
  const abs = Math.abs(basisPoints);
  const major = String(Math.trunc(abs / 100));
  const frac = String(abs % 100).padStart(2, "0");
  const body = `${major}${locale === "pt-PT" ? "," : "."}${frac}`;
  const signed = negative ? `${MINUS}${body}` : body;
  return locale === "pt-PT" ? `${signed}${NBSP}%` : `${signed}%`;
}

/** A `YYYY-MM` stamp as a month name in the active locale. */
export function formatMonth(stamp: string, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})$/.exec(stamp);
  if (match === null) {
    return stamp;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return stamp;
  }
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

/**
 * Format an integer amount in minor units. No float carries the amount. With
 * `signed`, money in has a plus. Zero has no sign.
 */
export function formatMinor(amountMinor: number, locale: Locale, { signed = false } = {}): string {
  const negative = amountMinor < 0;
  const abs = negative ? -amountMinor : amountMinor;
  const { major, cents } = splitMinor(abs);
  const body = grouped(major, locale);
  const plus = signed && amountMinor > 0 ? "+" : "";
  const sign = negative ? MINUS : plus;
  if (locale === "pt-PT") {
    return `${sign}${body},${cents}${NBSP}€`;
  }
  return `${sign}€${body}.${cents}`;
}

/** Whole euros, for the steps of an axis. */
export function formatEuros(amountMinor: number, locale: Locale): string {
  return formatMinor(amountMinor, locale).replace(/[.,]\d{2}(?=\D*$)/, "");
}
