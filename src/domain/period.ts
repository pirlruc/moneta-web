import { shiftMonth } from "./dashboard.ts";
import type { Locale } from "./format.ts";

const YEAR = /^\d{4}$/;
const MONTH = /^(\d{4})-(\d{2})$/;

/** True for `YYYY`, false for `YYYY-MM`. */
export function isYear(value: string): boolean {
  return YEAR.test(value);
}

/** Move a year by years, or a month by months. */
export function movePeriod(value: string, delta: number): string {
  return isYear(value) ? String(Number(value) + delta).padStart(4, "0") : shiftMonth(value, delta);
}

/** The years a person can choose, the last one first. The year on screen is always one of them. */
export function yearChoices(value: string, earliest: string, latest: string): readonly string[] {
  const shown = Number(value.slice(0, 4));
  const first = Math.min(shown, Number(earliest.slice(0, 4)));
  const last = Math.max(shown, Number(latest.slice(0, 4)));
  return Array.from({ length: last - first + 1 }, (_, index) => String(last - index).padStart(4, "0"));
}

/** The months of a year that are not after `latest`. The month on screen is always one of them. */
export function monthChoices(value: string, latest: string): readonly string[] {
  const year = value.slice(0, 4);
  return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`)
    .filter((month) => month <= latest || month === value);
}

/** The same month in another year, but not after `latest`. */
export function inYear(value: string, year: string, latest: string): string {
  if (isYear(value)) {
    return year;
  }
  const moved = `${year}${value.slice(4)}`;
  return moved > latest && year === latest.slice(0, 4) ? latest : moved;
}

/** The name of a month alone, long for a menu and short for an axis. Another stamp stays as it is. */
export function monthName(stamp: string, locale: Locale, month: "long" | "short"): string {
  const match = MONTH.exec(stamp);
  if (match === null) {
    return stamp;
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat(locale, { month, timeZone: "UTC" }).format(date).replace(/\.$/, "");
}
