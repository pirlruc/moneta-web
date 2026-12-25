import { slotOf, type Series } from "./chartOptions.ts";
import type { Dashboard } from "./dashboard.ts";
import type { Locale } from "./format.ts";
import { labelText } from "./txnRead.ts";

/**
 * The categories of the dashboard in the order of the catalog, each with its
 * colour. The report does not say which categories of the catalog are expenses,
 * so only one that it holds takes a slot.
 */
export function dashSeries(dashboard: Dashboard, catalog: readonly string[], locale: Locale): readonly Series[] {
  const labels = new Map(dashboard.categories.map((row) => [row.code, labelText(row.label, locale)]));
  const used = new Set([...labels.keys(), ...dashboard.months.flatMap((month) => month.categories.map((item) => item.code))]);
  const rest = [...used].filter((code) => !catalog.includes(code)).sort();
  const order = [...catalog.filter((code) => used.has(code)), ...rest];
  return order.map((code) => ({ code, label: labels.get(code) ?? code, slot: slotOf(order, code) }));
}
