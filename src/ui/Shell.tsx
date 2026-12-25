import { useEffect, useRef, type MouseEvent, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import type { Failure } from "../api/outcome.ts";
import { bindPaletteKeys } from "../app/keys.ts";
import { NAVIGATION, pageLabel, titleKey } from "../app/routes.tsx";
import type { Locale } from "../domain/format.ts";
import type { Theme } from "../domain/theme.ts";
import { CommandPalette } from "./CommandPalette.tsx";
import { Icon } from "./kit/Icon.tsx";
import { ToastProvider } from "./kit/Toast.tsx";
import { BottomBar, Sidebar } from "./Navigation.tsx";
import { Alert } from "./Remote.tsx";
import { UserMenu } from "./UserMenu.tsx";
import { useDocumentTitle } from "./useDocumentTitle.ts";

const SHELL_ERROR = "shell-error";
const CONTENT = "content";
const PALETTE_KEYS = "Control+K Meta+K";
const PALETTE_CAPS = "Ctrl K";

/** Signed-in frame: navigation, search, what belongs to the person, and the page. */
export function Shell({
  path,
  name,
  theme,
  palette,
  waiting = 0,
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
  /** Who is signed in. */
  readonly name: string;
  readonly theme: Theme;
  readonly palette: boolean;
  /** How many lines wait for a decision. */
  readonly waiting?: number;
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
  useEffect(() => bindPaletteKeys(onPalette), [onPalette]);
  useDocumentTitle(hidden ? null : titleKey(path));
  const heading = useHeadingFocus(path);
  return (
    <div className="shell">
      <a className="skip" href={`#${CONTENT}`} data-testid="skip" onClick={skipTo(heading)}>{t("shell.skip")}</a>
      <Sidebar path={path} waiting={waiting} onNavigate={onNavigate} />
      <div className="workspace">
        <header className="topbar">
          <p className="brand">{t("app.title")}</p>
          <button className="btn search-open" data-testid="command-open" type="button" aria-keyshortcuts={PALETTE_KEYS} onClick={onPalette}>
            <Icon name="search" />
            {t("command.placeholder")}
            <kbd aria-hidden="true">{PALETTE_CAPS}</kbd>
          </button>
          <UserMenu name={name} theme={theme} onNavigate={onNavigate} onTheme={onTheme} onLocale={onLocale} onSignOut={onSignOut} />
        </header>
        <main id={CONTENT}>
          <h1 data-testid="page-title" ref={heading} tabIndex={-1}>{t(pageLabel(path))}</h1>
          <Alert testId={SHELL_ERROR} failure={failure} />
          <ToastProvider>{children}</ToastProvider>
        </main>
        {palette ? <CommandPalette pages={NAVIGATION} onNavigate={onNavigate} onClose={onPalette} /> : null}
      </div>
      <BottomBar path={path} waiting={waiting} onNavigate={onNavigate} />
    </div>
  );
}

/** Focus the heading. The address does not change, so Back does not need one more step. */
function skipTo(heading: RefObject<HTMLElement | null>) {
  return (event: MouseEvent) => {
    event.preventDefault();
    heading.current?.focus();
  };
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
