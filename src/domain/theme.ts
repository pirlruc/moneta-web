/** What a person can choose. `system` follows the device, also when it changes. */
export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

/** Stored choice of light or dark. Absent means follow the system. */
export const THEME_KEY = "moneta.theme";

/** The stored choice. Anything else follows the system. */
export function readTheme(storage: Storage): Theme {
  const stored = storage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

/** Remember a choice. The system leaves nothing behind. */
export function writeTheme(storage: Storage, theme: Theme): void {
  if (theme === "system") {
    storage.removeItem(THEME_KEY);
    return;
  }
  storage.setItem(THEME_KEY, theme);
}

/** Apply the choice on the document. Without one, the style sheet asks the device. */
export function applyTheme(theme: Theme): void {
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
    return;
  }
  document.documentElement.dataset.theme = theme;
}
