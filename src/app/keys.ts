import { isPaletteShortcut } from "../domain/commands.ts";

/** Ctrl/Cmd+K toggles the palette while the shell is open. */
export function bindPaletteKeys(onToggle: () => void): () => void {
  function onKey(event: KeyboardEvent) {
    if (!isPaletteShortcut(event)) {
      return;
    }
    event.preventDefault();
    onToggle();
  }
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("keydown", onKey);
  };
}
