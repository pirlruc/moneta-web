/** Colour scheme the shell can pin. */
export type Theme = "light" | "dark";

/** Stored theme. Absent means follow the system. */
export const THEME_KEY = "moneta.theme";

/** Stored choice, otherwise the system preference. */
export function readTheme(storage: Storage, prefersDark: boolean): Theme {
  const stored = storage.getItem(THEME_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return prefersDark ? "dark" : "light";
}

/** Remember a theme the person chose. */
export function writeTheme(storage: Storage, theme: Theme): void {
  storage.setItem(THEME_KEY, theme);
}

/** The other scheme, for the toggle. */
export function nextTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

/** Apply the scheme on the document. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
