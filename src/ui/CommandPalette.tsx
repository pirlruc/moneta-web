import { useState } from "react";
import { useTranslation } from "react-i18next";

import { reportValue } from "../app/actions.ts";
import { visibleCommands, type PageKey, type PageLink } from "../domain/commands.ts";

/** Jump to a page, or search transactions, from the top bar. */
export function CommandPalette({
  pages,
  onNavigate,
}: {
  readonly pages: readonly PageLink[];
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const items = visibleCommands(query, pages, (key: PageKey) => t(key));
  return (
    <dialog className="palette" data-testid="command-palette" open>
      <input
        data-testid="command-query"
        value={query}
        onChange={reportValue(setQuery)}
        aria-label={t("command.placeholder")}
      />
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button
              data-testid={item.testId}
              type="button"
              onClick={() => { onNavigate(item.href); }}
            >
              {t(item.labelKey)}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
