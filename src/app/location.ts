type Listener = () => void;

const listeners = new Set<Listener>();

/** Path the shell shows. `/` is the login route. */
export function currentPath(): string {
  const path = window.location.pathname;
  if (path === "/" || path.length === 0) {
    return "/login";
  }
  return path;
}

/** Follow a language-neutral route without reloading. */
export function go(path: string): void {
  window.history.pushState(null, "", path);
  for (const listener of listeners) {
    listener();
  }
}

/** Subscribe to `go`. Returns the unsubscribe. */
export function subscribePath(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
