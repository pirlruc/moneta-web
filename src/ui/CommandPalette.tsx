import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import { reportValue } from "../app/actions.ts";
import { visibleCommands, type PageKey, type PageLink } from "../domain/commands.ts";
import { Button } from "./kit/Button.tsx";
import { Modal } from "./kit/Modal.tsx";

/** Jump to a page, or search transactions. The arrows choose, Enter opens, and Esc closes. */
export function CommandPalette({
  pages,
  onNavigate,
  onClose,
}: {
  readonly pages: readonly PageLink[];
  readonly onNavigate: (path: string) => void;
  readonly onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const items = visibleCommands(query, pages, (key: PageKey) => t(key));
  const chosen = items[at];
  const chosenId = chosen === undefined ? undefined : `${id}-${String(at)}`;
  useEffect(() => {
    if (chosenId !== undefined) {
      document.getElementById(chosenId)?.scrollIntoView({ block: "nearest" });
    }
  }, [chosenId]);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEP[event.key];
    if (step !== undefined && items.length > 0) {
      event.preventDefault();
      setAt((at + step + items.length) % items.length);
    }
    if (event.key === "Enter" && chosen !== undefined) {
      event.preventDefault();
      onNavigate(chosen.href);
    }
  };
  return (
    <Modal className="dialog palette" label={t("kit.palette.title")} testId={TEST.palette} first={field} light onClose={onClose}>
      <div className="palette-head">
        <input
          ref={field}
          data-testid="command-query"
          type="text"
          role="combobox"
          aria-label={t("command.placeholder")}
          aria-autocomplete="list"
          aria-expanded={items.length > 0}
          aria-controls={items.length > 0 ? id : undefined}
          aria-activedescendant={chosenId}
          autoComplete="off"
          placeholder={t("command.placeholder")}
          value={query}
          onChange={reportValue((value) => { setQuery(value); setAt(0); })}
          onKeyDown={onKeyDown}
        />
        <Button variant="quiet" testId={TEST.close} onClick={onClose}>{t("kit.close")}</Button>
      </div>
      {items.length === 0 ? null : (
        <ul id={id} role="listbox" aria-label={t("kit.palette.title")}>
          {items.map((item, index) => (
            <li
              key={item.id}
              id={`${id}-${String(index)}`}
              role="option"
              aria-selected={index === at}
              data-testid={item.testId}
              onPointerMove={() => { setAt(index); }}
              onClick={() => { onNavigate(item.href); }}
            >
              {t(item.labelKey)}
            </li>
          ))}
        </ul>
      )}
      <p role="status">{items.length === 0 ? t("kit.palette.none") : null}</p>
    </Modal>
  );
}

const TEST = { palette: "command-palette", close: "command-close" } as const;

const STEP: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
