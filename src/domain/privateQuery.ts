/**
 * Text a person typed can name someone, so it never goes in the address
 * (WEB-STATE-001): the address reaches server logs and shared links. It lives
 * in `history.state`, which survives a reload and Back. Screens still read one
 * path with a query; only the browser sees the two halves.
 */
const ALWAYS = ["q", "merchant"];
/** The trend series key is a typed name: a merchant, a beneficiary, a tag. */
const BY_PAGE: Readonly<Record<string, readonly string[]>> = { "/reports/trends": ["key"] };

export interface Address {
  /** What the address bar shows. */
  readonly url: string;
  /** What `history.state` holds, or null when there is nothing private. */
  readonly state: Readonly<Record<string, string>> | null;
}

function joined(bare: string, query: URLSearchParams): string {
  const text = query.toString();
  return text.length === 0 ? bare : `${bare}?${text}`;
}

function partsOf(path: string): { readonly bare: string; readonly query: URLSearchParams } {
  const mark = path.indexOf("?");
  if (mark < 0) {
    return { bare: path, query: new URLSearchParams() };
  }
  return { bare: path.slice(0, mark), query: new URLSearchParams(path.slice(mark)) };
}

/** Take the private parameters out of a path. */
export function splitPath(path: string): Address {
  const { bare, query } = partsOf(path);
  const hidden = [...ALWAYS, ...(BY_PAGE[bare] ?? [])].filter((name) => query.has(name));
  if (hidden.length === 0) {
    return { url: path, state: null };
  }
  const state: Record<string, string> = {};
  for (const name of hidden) {
    state[name] = query.get(name) ?? "";
    query.delete(name);
  }
  return { url: joined(bare, query), state };
}

/** Put what `history.state` holds back into the path. */
export function joinPath(url: string, state: unknown): string {
  if (typeof state !== "object" || state === null) {
    return url;
  }
  const { bare, query } = partsOf(url);
  for (const [name, value] of Object.entries(state)) {
    if (typeof value === "string") {
      query.set(name, value);
    }
  }
  return joined(bare, query);
}
