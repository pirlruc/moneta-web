import { useCallback, useSyncExternalStore } from "react";

/** Wide enough for a table. Under it, a list of lines takes its place. */
export const WIDE = "(min-width: 640px)";

/** True while the media query matches. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback((changed: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", changed);
    return () => {
      list.removeEventListener("change", changed);
    };
  }, [query]);
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
