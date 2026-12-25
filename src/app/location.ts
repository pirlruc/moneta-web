type Listener = () => void;

const listeners = new Set<Listener>();

/** Path the shell shows. `/` is the login route. */
export function currentPath(): string {
  const path = window.location.pathname;
  const base = path === "/" || path.length === 0 ? "/login" : path;
  if (base === "/login" || window.location.search.length === 0) {
    return base;
  }
  return `${base}${window.location.search}`;
}

/** Follow a language-neutral route without reloading. */
export function go(path: string): void {
  window.history.pushState(null, "", path);
  for (const listener of listeners) {
    listener();
  }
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
