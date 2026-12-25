/**
 * One key of a page. The same table drives the handler and the list of keys,
 * so the list cannot be wrong.
 */
export interface Shortcut<Command extends string> {
  readonly command: Command;
  /** The character, such as `Enter`, `d`, or `?`. */
  readonly key?: string;
  /** The place on the keyboard, such as `Digit1`, for a key whose character changes with Shift. */
  readonly code?: string;
  readonly shift?: boolean;
}

/** What a key event has to have. */
export interface KeyPress {
  readonly key: string;
  readonly code: string;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly repeat: boolean;
  readonly target: EventTarget | null;
}

/** The command of a key, or null. A held key, a browser shortcut, and a key for a control do nothing. */
export function commandFor<Command extends string>(table: readonly Shortcut<Command>[], press: KeyPress): Command | null {
  if (press.repeat || press.altKey || press.ctrlKey || press.metaKey || isControl(press.target)) {
    return null;
  }
  return table.find((item) => matches(item, press))?.command ?? null;
}

function matches(item: Shortcut<string>, press: KeyPress): boolean {
  if (item.code !== undefined) {
    return item.code === press.code && (item.shift ?? false) === press.shiftKey;
  }
  return item.key?.toLowerCase() === press.key.toLowerCase();
}

/** True inside an element that uses the key itself. */
function isControl(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("a, button, input, select, textarea, summary, [contenteditable]") !== null;
}

/** How a key is written on the page. */
export function keyCaps(item: Shortcut<string>): readonly string[] {
  const name = (item.code ?? item.key ?? "").replace(/^(Digit|Key)/u, "");
  const cap = ARROWS[name] ?? (name.length === 1 ? name.toUpperCase() : name);
  return item.shift === true ? ["Shift", cap] : [cap];
}

const ARROWS: Readonly<Record<string, string>> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓" };

/** The choice of the person about keys of one character (WCAG 2.1.4). Absent means on. */
const SHORTCUTS_KEY = "moneta.shortcuts";

/** Whether the keys of one character act. */
export function shortcutsOn(storage: Storage): boolean {
  return storage.getItem(SHORTCUTS_KEY) !== "off";
}

/** Remember the choice. */
export function writeShortcuts(storage: Storage, on: boolean): void {
  storage.setItem(SHORTCUTS_KEY, on ? "on" : "off");
}
