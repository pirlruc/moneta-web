import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { commandFor, keyCaps, shortcutsOn, type Shortcut } from "../../domain/shortcuts.ts";
import { Button } from "./Button.tsx";
import { Dialog } from "./Dialog.tsx";
import { HELP_KEY } from "./look.ts";

/**
 * A button that lists the keys of the page. `?` opens the list too. Give it the
 * table that drives the keys, and the text of each command.
 */
export function Shortcuts<Command extends string>({
  table,
  label,
  testId,
}: {
  readonly table: readonly Shortcut<Command>[];
  readonly label: (command: Command) => string;
  readonly testId?: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (shortcutsOn(localStorage) && commandFor([HELP_KEY], event) !== null) {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return (
    <>
      <Button variant="quiet" testId={testId} onClick={() => { setOpen(true); }}>
        {t("kit.keys.open")}<kbd aria-hidden="true">{HELP_KEY.key}</kbd>
      </Button>
      {open ? (
        <Dialog title={t("kit.keys.title")} cancel={t("kit.close")} onClose={() => { setOpen(false); }}>
          <dl className="keys">
            {[...table.map((item) => ({ item, text: label(item.command) })), { item: HELP_KEY, text: t("kit.keys.help") }].map(({ item, text }) => (
              <div key={item.command}>
                <dt>{keyCaps(item).map((cap) => <kbd key={cap}>{cap}</kbd>)}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      ) : null}
    </>
  );
}
