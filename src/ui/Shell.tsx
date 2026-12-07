import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { followLink } from "../app/actions.ts";
import { bindPaletteKeys } from "../app/keys.ts";
import { PAGES, type PageKey } from "../domain/commands.ts";
import type { Locale } from "../domain/format.ts";
import { nextTheme, type Theme } from "../domain/theme.ts";
import { CommandPalette } from "./CommandPalette.tsx";

function pageKey(path: string): PageKey | "page.unknown" {
  const found = PAGES.find((page) => page.href === path);
  if (found === undefined) {
    return "page.unknown";
  }
  return found.labelKey;
}

/** Signed-in frame: navigation, theme, language, and the palette. */
export function Shell({
  path,
  theme,
  palette,
  onNavigate,
  onTheme,
  onLocale,
  onPalette,
  onSignOut,
}: {
  readonly path: string;
  readonly theme: Theme;
  readonly palette: boolean;
  readonly onNavigate: (path: string) => void;
  readonly onTheme: (theme: Theme) => void;
  readonly onLocale: (locale: Locale) => void;
  readonly onPalette: () => void;
  readonly onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const upcoming = nextTheme(theme);
  useEffect(() => bindPaletteKeys(onPalette), [onPalette]);
  return (
    <div className="shell">
      <nav className="sidebar" data-testid="sidebar">
        {PAGES.map((page) => (
          <a
            key={page.href}
            href={page.href}
            data-testid={page.testId}
            onClick={followLink(onNavigate)}
          >
            {t(page.labelKey)}
          </a>
        ))}
      </nav>
      <div className="workspace">
        <header className="topbar">
          <button data-testid="command-open" type="button" onClick={onPalette}>
            {t("command.placeholder")}
          </button>
          <button data-testid="locale-pt-PT" type="button" onClick={() => { onLocale("pt-PT"); }}>
            {t("locale.pt")}
          </button>
          <button data-testid="locale-en" type="button" onClick={() => { onLocale("en"); }}>
            {t("locale.en")}
          </button>
          <button
            data-testid="theme-toggle"
            type="button"
            onClick={() => { onTheme(upcoming); }}
          >
            {t(upcoming === "dark" ? "theme.dark" : "theme.light")}
          </button>
          <button data-testid="sign-out" type="button" onClick={onSignOut}>
            {t("shell.sign_out")}
          </button>
        </header>
        <main>
          <h1 data-testid="page-title">{t(pageKey(path))}</h1>
        </main>
        {palette ? <CommandPalette onNavigate={onNavigate} /> : null}
      </div>
    </div>
  );
}
