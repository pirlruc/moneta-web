import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import type { Locale } from "../domain/format.ts";
import { THEMES, type Theme } from "../domain/theme.ts";
import { Button, ButtonLink } from "./kit/Button.tsx";
import { Icon } from "./kit/Icon.tsx";
import { ToggleGroup } from "./kit/Tabs.tsx";
import { useLocale } from "./kit/useLocale.ts";

const TEST = { open: "user-menu", locale: "locale", theme: "theme", profile: "user-profile", signOut: "sign-out" };
const PROFILE = "/settings/profile";
const THEME_TEXT = { system: "theme.system", light: "theme.light", dark: "theme.dark" } as const;

/**
 * What belongs to the person and not to a page: language, theme, profile, and
 * the way out. Esc, a click beside it, and leaving it with Tab close it.
 */
export function UserMenu({
  name,
  theme,
  onNavigate,
  onTheme,
  onLocale,
  onSignOut,
}: {
  readonly name: string;
  readonly theme: Theme;
  readonly onNavigate: (path: string) => void;
  readonly onTheme: (theme: Theme) => void;
  readonly onLocale: (locale: Locale) => void;
  readonly onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useId();
  const [open, setOpen] = useState(false);
  useClickBeside(box, open, setOpen);
  const onKeyDown = (event: KeyboardEvent) => {
    if (open && event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }
  };
  const onBlur = (event: FocusEvent) => {
    if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
    }
  };
  const leaveThen = (run: () => void) => {
    setOpen(false);
    trigger.current?.focus();
    run();
  };
  return (
    <div className="user" ref={box} onKeyDown={onKeyDown} onBlur={onBlur}>
      <button
        ref={trigger}
        type="button"
        className="btn user-open"
        data-testid={TEST.open}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        onClick={() => { setOpen(!open); }}
      >
        <span className="sr-only">{t("shell.account")}</span>{" "}
        <span className="user-short" aria-hidden="true">{initials(name)}</span>
        <span className="user-name">{name}</span>
        <Icon name="down" />
      </button>
      {open ? (
        <div className="user-panel" id={panel}>
          <p aria-hidden="true">{t("login.language")}</p>
          <LocaleChoice testId={TEST.locale} onLocale={onLocale} />
          <p aria-hidden="true">{t("theme.title")}</p>
          <ToggleGroup
            label={t("theme.title")}
            testId={TEST.theme}
            items={THEMES.map((id) => ({ id, label: t(THEME_TEXT[id]) }))}
            value={theme}
            onChange={onTheme}
          />
          <div className="user-foot">
            <ButtonLink href={PROFILE} testId={TEST.profile} onNavigate={(path) => { leaveThen(() => { onNavigate(path); }); }}>
              {t("nav.settings")}
            </ButtonLink>
            <Button testId={TEST.signOut} onClick={() => { leaveThen(onSignOut); }}>{t("shell.sign_out")}</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The first letters of the first and the last name, for a narrow window. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/u);
  const ends = words.length > 1 ? [words[0], words.at(-1)] : words;
  return ends.map((word) => /^./u.exec(word ?? "")?.[0] ?? "").join("").toUpperCase();
}

/** The two languages. The pressed one is on screen. */
export function LocaleChoice({ testId, onLocale }: { readonly testId: string; readonly onLocale: (locale: Locale) => void }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const items = [{ id: "pt-PT", label: t("locale.pt") }, { id: "en", label: t("locale.en") }] as const;
  return <ToggleGroup label={t("login.language")} testId={testId} items={items} value={locale} onChange={onLocale} />;
}

function useClickBeside(box: RefObject<HTMLElement | null>, open: boolean, setOpen: (open: boolean) => void): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointer = (event: Event) => {
      if (event.target instanceof Node && box.current?.contains(event.target) !== true) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [box, open, setOpen]);
}
