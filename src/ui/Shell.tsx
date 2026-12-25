import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { followLink } from "../app/actions.ts";
import { bindPaletteKeys } from "../app/keys.ts";
import { GROUPS, NAVIGATION, pageLabel, titleKey } from "../app/routes.tsx";
import type { Locale } from "../domain/format.ts";
import { nextTheme, type Theme } from "../domain/theme.ts";
import type { Failure } from "../api/outcome.ts";
import { CommandPalette } from "./CommandPalette.tsx";
import { ToastProvider } from "./kit/Toast.tsx";
import { Alert } from "./Remote.tsx";
import { useDocumentTitle } from "./useDocumentTitle.ts";

const SHELL_ERROR = "shell-error";

/** Signed-in frame: navigation, theme, language, and the palette. */
export function Shell({
  path,
  theme,
  palette,
  hidden = false,
  failure = null,
  onNavigate,
  onTheme,
  onLocale,
  onPalette,
  onSignOut,
  children,
}: {
  readonly path: string;
  readonly theme: Theme;
  readonly palette: boolean;
  /** Behind the sign-in form, which then owns the document title. */
  readonly hidden?: boolean;
  readonly failure?: Failure | null;
  readonly onNavigate: (path: string) => void;
  readonly onTheme: (theme: Theme) => void;
  readonly onLocale: (locale: Locale) => void;
  readonly onPalette: () => void;
  readonly onSignOut: () => void;
  readonly children?: ReactNode;
}) {
  const { t } = useTranslation();
  const upcoming = nextTheme(theme);
  useEffect(() => bindPaletteKeys(onPalette), [onPalette]);
  useDocumentTitle(hidden ? null : titleKey(path));
  const heading = useHeadingFocus(path);
  return (
    <div className="shell">
      <Navigation onNavigate={onNavigate} />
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
          <h1 data-testid="page-title" ref={heading} tabIndex={-1}>{t(pageLabel(path))}</h1>
          <Alert testId={SHELL_ERROR} failure={failure} />
          <ToastProvider>{children}</ToastProvider>
        </main>
        {palette ? <CommandPalette pages={NAVIGATION} onNavigate={onNavigate} onClose={onPalette} /> : null}
      </div>
    </div>
  );
}

/** The pages under one heading for each group. */
function Navigation({ onNavigate }: { readonly onNavigate: (path: string) => void }) {
  const { t } = useTranslation();
  return (
    <nav className="sidebar" data-testid="sidebar">
      {GROUPS.map((group) => (
        <Fragment key={group.id}>
          <h2 data-testid={`nav-group-${group.id}`}>{t(group.labelKey)}</h2>
          {NAVIGATION.filter((page) => page.group === group.id).map((page) => (
            <a key={page.href} href={page.href} data-testid={page.testId} onClick={followLink(onNavigate)}>
              {t(page.labelKey)}
            </a>
          ))}
        </Fragment>
      ))}
    </nav>
  );
}

/**
 * Focus the heading after a navigation (WEB-A11Y-005). A change of query is
 * the same page, so a filter keeps the focus it has.
 */
function useHeadingFocus(path: string) {
  const heading = useRef<HTMLHeadingElement>(null);
  const page = path.split("?")[0] ?? path;
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current !== page) {
      shown.current = page;
      heading.current?.focus();
    }
  }, [page]);
  return heading;
}
