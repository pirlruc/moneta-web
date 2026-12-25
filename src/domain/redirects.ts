/** Addresses that moved. A nested address moves with its parent. */
const MOVED: readonly (readonly [string, string])[] = [
  ["/reports/cards", "/statements"],
  ["/settings/export", "/settings/inputs"],
];

/** Addresses that are only a way in to their first tab. */
const ENTRIES: Readonly<Record<string, string>> = {
  "/reports": "/reports/annual",
  "/settings": "/settings/profile",
};

const RENAMED = "/taxonomy";

function moved(bare: string): string {
  if (bare === RENAMED || bare.startsWith(`${RENAMED}/`)) {
    return `/categories${bare.slice(RENAMED.length)}`;
  }
  const found = MOVED.find(([from]) => from === bare);
  return found?.[1] ?? ENTRIES[bare] ?? bare;
}

/** The current address of `path`. The query stays. Anything else is returned as it is. */
export function redirect(path: string): string {
  const mark = path.indexOf("?");
  if (mark < 0) {
    return moved(path);
  }
  return `${moved(path.slice(0, mark))}${path.slice(mark)}`;
}
