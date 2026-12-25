/** The navigation labels of the pages. */
export type PageKey =
  | "nav.dashboard"
  | "nav.transactions"
  | "nav.review"
  | "nav.import"
  | "nav.joint"
  | "nav.personal"
  | "nav.cash"
  | "nav.reports"
  | "nav.cashback"
  | "nav.statements"
  | "nav.rules"
  | "nav.categories"
  | "nav.settings";

/** A page the navigation and the palette can open. */
export interface PageLink {
  readonly href: string;
  readonly labelKey: PageKey;
  readonly testId: string;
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
export function visibleCommands(
  query: string,
  links: readonly PageLink[],
  label: (key: PageKey) => string,
): readonly PaletteItem[] {
  const pages: PaletteItem[] = links.filter((page) => matchCommand(label(page.labelKey), query)).map(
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
