type Listener = () => void;

const listeners = new Set<Listener>();

import { joinPath, splitPath } from "../domain/privateQuery.ts";
import { redirect } from "../domain/redirects.ts";

/** Change the address. `method` says whether Back returns to the old one. */
function write(method: "pushState" | "replaceState", path: string): void {
  const next = splitPath(path);
  window.history[method](next.state, "", next.url);
}

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

/**
 * Path the shell shows. `/` is the login route. An old address, or typed text
 * in the query, is rewritten in place, so Back never returns to it.
 */
export function currentPath(): string {
  const { pathname, search } = window.location;
  const base = pathname === "/" || pathname.length === 0 ? "/login" : pathname;
  if (base === "/login") {
    return base;
  }
  const url = `${base}${search}`;
  const shown = redirect(joinPath(url, window.history.state));
  if (splitPath(shown).url !== url) {
    write("replaceState", shown);
  }
  return shown;
}

/** Follow a language-neutral route without reloading. */
export function go(path: string): void {
  write("pushState", redirect(path));
  notify();
}

/** Show `path` in place of the current entry, so Back skips the one it replaces. */
export function replace(path: string): void {
  write("replaceState", redirect(path));
  notify();
}

/**
 * The path to show after sign-in: the one already open, with its query. The
 * login route becomes the dashboard without a history entry, so Back does not
 * return to the form.
 */
export function arrive(): string {
  if (currentPath() === "/login") {
    window.history.replaceState(null, "", "/dashboard");
  }
  return currentPath();
}

/** Subscribe to `go`, Back, and Forward. Returns the unsubscribe. */
export function subscribePath(listener: Listener): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}
