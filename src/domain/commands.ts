/** Language-neutral routes the palette can open. */
export const PAGES = [
  { href: "/dashboard", labelKey: "nav.dashboard", testId: "nav-dashboard" },
  { href: "/transactions", labelKey: "nav.transactions", testId: "nav-transactions" },
  { href: "/import", labelKey: "nav.import", testId: "nav-import" },
  { href: "/review", labelKey: "nav.review", testId: "nav-review" },
  { href: "/joint", labelKey: "nav.joint", testId: "nav-joint" },
  { href: "/members", labelKey: "nav.personal", testId: "nav-personal" },
  { href: "/reports", labelKey: "nav.reports", testId: "nav-reports" },
  { href: "/cashback", labelKey: "nav.cashback", testId: "nav-cashback" },
  { href: "/cash", labelKey: "nav.cash", testId: "nav-cash" },
  { href: "/rules", labelKey: "nav.rules", testId: "nav-rules" },
  { href: "/taxonomy", labelKey: "nav.categories", testId: "nav-categories" },
  { href: "/settings", labelKey: "nav.settings", testId: "nav-settings" },
] as const;

export type PageKey = (typeof PAGES)[number]["labelKey"];

/** The nav label for a path, including a nested import route. */
export function pageLabel(path: string): PageKey | "page.unknown" {
  const bare = path.split("?")[0] ?? path;
  const exact = PAGES.find((page) => page.href === bare);
  if (exact !== undefined) {
    return exact.labelKey;
  }
  const nested = PAGES.find((page) => bare.startsWith(`${page.href}/`));
  if (nested !== undefined) {
    return nested.labelKey;
  }
  return "page.unknown";
}

const NESTED_TITLES = [
  { pattern: /^\/import\/history$/u, key: "import.history" },
  { pattern: /^\/transactions\/[^/]+$/u, key: "title.transaction" },
  { pattern: /^\/members\/[^/]+$/u, key: "title.member" },
  { pattern: /^\/rules\/new$/u, key: "rule.new" },
  { pattern: /^\/rules\/suggestions$/u, key: "bench.suggestions" },
  { pattern: /^\/rules\/diagnostics$/u, key: "bench.diagnostics" },
  { pattern: /^\/rules\/merchants$/u, key: "bench.merchants" },
  { pattern: /^\/rules\/exchange$/u, key: "bench.exchange" },
  { pattern: /^\/rules\/runs\/[^/]+$/u, key: "title.run" },
  { pattern: /^\/rules\/[^/]+\/history$/u, key: "bench.history" },
  { pattern: /^\/rules\/[^/]+$/u, key: "title.rule" },
] as const;

export type TitleKey = (typeof NESTED_TITLES)[number]["key"] | PageKey | "page.unknown";

/** The document title of a route. A nested route has its own. */
export function titleKey(path: string): TitleKey {
  const bare = path.split("?")[0] ?? path;
  return NESTED_TITLES.find((item) => item.pattern.test(bare))?.key ?? pageLabel(path);
}

export interface PaletteItem {
  readonly id: string;
  readonly href: string;
  readonly labelKey: PageKey | "command.find";
  readonly testId: string;
}

/** True when the label contains the query. An empty query matches. */
export function matchCommand(label: string, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return true;
  }
  return label.toLowerCase().includes(needle);
}

/** Search href for a non-empty query. */
export function transactionSearchHref(query: string): string | null {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return `/transactions?q=${encodeURIComponent(trimmed)}`;
}

/** Pages whose translated label matches, plus find-transactions when there is a query. */
export function visibleCommands(query: string, label: (key: PageKey) => string): readonly PaletteItem[] {
  const pages: PaletteItem[] = PAGES.filter((page) => matchCommand(label(page.labelKey), query)).map(
    (page) => ({ id: page.href, href: page.href, labelKey: page.labelKey, testId: `command-${page.testId}` }),
  );
  const search = transactionSearchHref(query);
  if (search === null) {
    return pages;
  }
  return [...pages, { id: "find", href: search, labelKey: "command.find", testId: "command-find" }];
}

/** Ctrl/Cmd+K opens the palette. */
export function isPaletteShortcut(event: {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
}): boolean {
  if (event.altKey || event.key.toLowerCase() !== "k") {
    return false;
  }
  return event.metaKey || event.ctrlKey;
}
