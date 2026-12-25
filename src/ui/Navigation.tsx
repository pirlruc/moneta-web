import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { GROUPS, NAVIGATION, routeFor } from "../app/routes.tsx";
import { PendingCount } from "./kit/Badge.tsx";
import { Icon } from "./kit/Icon.tsx";
import { openLink } from "./kit/links.ts";
import type { IconName } from "./kit/look.ts";
import { Modal } from "./kit/Modal.tsx";
import { Button } from "./kit/Button.tsx";

type Page = (typeof NAVIGATION)[number];

/** The pages of the bar on a phone. The others are behind the menu. */
const BAR: readonly { readonly href: string; readonly icon: IconName }[] = [
  { href: "/dashboard", icon: "home" },
  { href: "/transactions", icon: "list" },
  { href: "/review", icon: "review" },
];
const REVIEW = "/review";
const TEST = { menu: "nav-menu", close: "nav-menu-close" };

interface NavigationProps {
  readonly path: string;
  /** How many lines wait for a decision. */
  readonly waiting: number;
  readonly onNavigate: (path: string) => void;
}

/** Every page at the left of a wide window. */
export function Sidebar({ path, waiting, onNavigate }: NavigationProps) {
  const { t } = useTranslation();
  return (
    <nav className="sidebar" data-testid="sidebar" aria-label={t("shell.pages")}>
      <p className="brand">{t("app.title")}</p>
      <PageGroups path={path} waiting={waiting} onNavigate={onNavigate} />
    </nav>
  );
}

/** The daily pages at the bottom of a phone, and a menu with all of them. */
export function BottomBar({ path, waiting, onNavigate }: NavigationProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav className="bar" data-testid="bottom-bar" aria-label={t("shell.main_pages")}>
        <ul>
          {BAR.map(({ href, icon }) => {
            const page = NAVIGATION.find((item) => item.href === href);
            return page === undefined ? null : (
              <li key={href}>
                <PageLink page={page} path={path} waiting={waiting} icon={icon} onNavigate={onNavigate} />
              </li>
            );
          })}
          <li>
            <button type="button" data-testid={TEST.menu} aria-haspopup="dialog" onClick={() => { setOpen(true); }}>
              <Icon name="menu" />
              {t("shell.menu")}
            </button>
          </li>
        </ul>
      </nav>
      {open ? (
        <Menu
          path={path}
          waiting={waiting}
          onClose={() => { setOpen(false); }}
          onNavigate={(next) => { setOpen(false); onNavigate(next); }}
        />
      ) : null}
    </>
  );
}

/** Every page over the whole screen of a phone. */
function Menu({ path, waiting, onNavigate, onClose }: NavigationProps & { readonly onClose: () => void }) {
  const { t } = useTranslation();
  const title = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <Modal className="dialog sheet" labelledBy={title} first={heading} onClose={onClose}>
      <div className="sheet-head">
        <h2 id={title} ref={heading} tabIndex={-1}>{t("shell.menu")}</h2>
        <Button testId={TEST.close} onClick={onClose}>{t("kit.close")}</Button>
      </div>
      <div className="sheet-body">
        <PageGroups path={path} waiting={waiting} onNavigate={onNavigate} />
      </div>
    </Modal>
  );
}

/** The pages under one heading for each group. */
function PageGroups({ path, waiting, onNavigate }: NavigationProps) {
  const { t } = useTranslation();
  const id = useId();
  return GROUPS.map((group) => (
    <div className="nav-group" key={group.id}>
      <h2 id={`${id}-${group.id}`} data-testid={`nav-group-${group.id}`}>{t(group.labelKey)}</h2>
      <ul aria-labelledby={`${id}-${group.id}`}>
        {NAVIGATION.filter((page) => page.group === group.id).map((page) => (
          <li key={page.href}>
            <PageLink page={page} path={path} waiting={waiting} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  ));
}

function PageLink({ page, path, waiting, icon, onNavigate }: NavigationProps & { readonly page: Page; readonly icon?: IconName }) {
  const { t } = useTranslation();
  return (
    <a
      href={page.href}
      data-testid={icon === undefined ? page.testId : `bar-${page.testId}`}
      aria-current={currentOf(page, path)}
      onClick={openLink(onNavigate)}
    >
      {icon === undefined ? null : <Icon name={icon} />}
      <span>{t(page.labelKey)}</span>
      {page.href === REVIEW && waiting > 0 ? <>{" "}<PendingCount count={waiting} /></> : null}
    </a>
  );
}

/** `page` for the page itself, and `true` for the section of a page inside it, such as one transaction. */
function currentOf(page: Page, path: string): "page" | "true" | undefined {
  if (routeFor(path)?.labelKey !== page.labelKey) {
    return undefined;
  }
  return path.split("?")[0] === page.href ? "page" : "true";
}
