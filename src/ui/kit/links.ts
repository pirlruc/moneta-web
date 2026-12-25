import type { MouseEvent } from "react";

import { followLink } from "../../app/actions.ts";

/** Follow a link inside the client. Ctrl, Shift, or the middle button still opens a new tab. */
export function openLink(onNavigate: (path: string) => void) {
  return (event: MouseEvent) => {
    if (isPlain(event)) {
      followLink(onNavigate)(event);
    }
  };
}

/** A click with the main button and without a key. */
export function isPlain(event: MouseEvent): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
