import type { MouseEvent } from "react";

/**
 * Follow a link inside the client. It is the only way a link here navigates:
 * Ctrl, Cmd, Shift, Alt, or another button stays with the browser, which opens
 * a tab or a window.
 */
export function openLink(onNavigate: (path: string) => void) {
  return (event: MouseEvent) => {
    const href = event.currentTarget.getAttribute("href");
    if (isPlain(event) && href !== null) {
      event.preventDefault();
      onNavigate(href);
    }
  };
}

/** A click with the main button and without a key. */
export function isPlain(event: MouseEvent): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}
