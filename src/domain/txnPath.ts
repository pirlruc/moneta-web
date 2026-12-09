/** Path without a query string. */
export function barePath(path: string): string {
  const mark = path.indexOf("?");
  if (mark < 0) {
    return path;
  }
  return path.slice(0, mark);
}

/** The registered-line list, including one open drawer. */
export function isTxnPath(path: string): boolean {
  const bare = barePath(path);
  return bare === "/transactions" || bare.startsWith("/transactions/");
}

/** The open line, or null on the list. */
export function txnId(path: string): string | null {
  const bare = barePath(path);
  const prefix = "/transactions/";
  if (!bare.startsWith(prefix)) {
    return null;
  }
  const id = bare.slice(prefix.length);
  if (id.length === 0 || id.includes("/")) {
    return null;
  }
  return id;
}

/** The text filter carried in the query. */
export function txnQuery(path: string): string {
  const mark = path.indexOf("?");
  if (mark < 0) {
    return "";
  }
  return new URLSearchParams(path.slice(mark)).get("q") ?? "";
}

/** The registered-line list, without a query. */
export function listPath(): string {
  return "/transactions";
}

/** The list href for a text filter. */
export function txnHref(query: string): string {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return listPath();
  }
  return `/transactions?q=${encodeURIComponent(trimmed)}`;
}
