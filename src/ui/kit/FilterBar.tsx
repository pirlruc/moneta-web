import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "./Button.tsx";
import { Dialog } from "./Dialog.tsx";
import { Field } from "./Field.tsx";
import { Icon } from "./Icon.tsx";
import type { Chip } from "./look.ts";
import { useMedia, WIDE } from "./useMedia.ts";

/** Draws the fields for the filters as they are, and reports the next ones. */
type Fields<Filters> = (filters: Filters, set: (next: Filters) => void) => ReactNode;

/**
 * The filters of a list. On a wide page a change counts at once. On a phone one
 * button opens the fields in a dialog, and nothing changes before "Aplicar".
 */
export function FilterBar<Filters>({
  value,
  empty,
  chips,
  fields,
  more,
  testId,
  onChange,
}: {
  readonly value: Filters;
  /** The filters when nothing is chosen. */
  readonly empty: Filters;
  readonly chips: readonly Chip<Filters>[];
  readonly fields: Fields<Filters>;
  /** Fields that few people need. A button shows them. */
  readonly more?: Fields<Filters> | undefined;
  readonly testId?: string | undefined;
  readonly onChange: (next: Filters) => void;
}) {
  const { t } = useTranslation();
  const wide = useMedia(WIDE);
  const bar = useRef<HTMLElement>(null);
  const change = (next: Filters) => {
    onChange(next);
    // The button that was pressed is gone, so the focus needs a place.
    bar.current?.focus();
  };
  return (
    <section ref={bar} className="filters" aria-label={t("kit.filter.title")} tabIndex={-1} data-testid={testId}>
      {wide
        ? <OpenFields value={value} fields={fields} more={more} onChange={onChange} />
        : <FoldedFields value={value} fields={fields} more={more} count={chips.length} onChange={onChange} />}
      {chips.length === 0 ? null : (
        <ul className="chips">
          {chips.map((chip) => (
            <li key={chip.id}>
              <button type="button" className="chip" aria-label={t("kit.filter.remove", { label: chip.label })} onClick={() => { change(chip.without); }}>
                {chip.label}<Icon name="remove" />
              </button>
            </li>
          ))}
          <li><Button variant="quiet" onClick={() => { change(empty); }}>{t("kit.filter.clear")}</Button></li>
        </ul>
      )}
    </section>
  );
}

function OpenFields<Filters>({ value, fields, more, onChange }: {
  readonly value: Filters;
  readonly fields: Fields<Filters>;
  readonly more: Fields<Filters> | undefined;
  readonly onChange: (next: Filters) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <div className="filter-fields">
        {fields(value, onChange)}
        {more === undefined ? null : (
          <Button variant="quiet" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { setOpen(!open); }}>{t("kit.filter.more")}</Button>
        )}
      </div>
      {open ? <div id={id} className="filter-fields">{more?.(value, onChange)}</div> : null}
    </>
  );
}

function FoldedFields<Filters>({ value, fields, more, count, onChange }: {
  readonly value: Filters;
  readonly fields: Fields<Filters>;
  readonly more: Fields<Filters> | undefined;
  readonly count: number;
  readonly onChange: (next: Filters) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Filters | null>(null);
  const close = () => { setDraft(null); };
  return (
    <>
      <Button onClick={() => { setDraft(value); }}>{count === 0 ? t("kit.filter.title") : t("kit.filter.open", { count })}</Button>
      {draft === null ? null : (
        <Dialog
          title={t("kit.filter.title")}
          onClose={close}
          onSubmit={() => { onChange(draft); close(); }}
          actions={<Button type="submit" variant="primary">{t("kit.filter.apply")}</Button>}
        >
          {fields(draft, setDraft)}
          {more?.(draft, setDraft)}
        </Dialog>
      )}
    </>
  );
}

/** How long a search waits for the next letter. */
const PAUSE_MS = 300;

/** A search text that is reported once the person stops writing, presses Enter, or leaves the field. */
export function SearchField({ label, value, testId, onSearch }: {
  readonly label: string;
  readonly value: string;
  readonly testId?: string | undefined;
  readonly onSearch: (text: string) => void;
}) {
  const [text, setText] = useState(value);
  const told = useRef(value);
  const report = useRef(onSearch);
  useLayoutEffect(() => {
    report.current = onSearch;
  }, [onSearch]);
  useEffect(() => {
    if (value !== told.current) {
      told.current = value;
      setText(value);
    }
  }, [value]);
  const tell = (next: string) => {
    if (next !== told.current) {
      told.current = next;
      report.current(next);
    }
  };
  useEffect(() => {
    const pause = setTimeout(() => { tell(text); }, PAUSE_MS);
    return () => {
      clearTimeout(pause);
    };
  }, [text]);
  return (
    <Field label={label}>
      {(control) => (
        <input
          {...control}
          type="search"
          autoComplete="off"
          data-testid={testId}
          value={text}
          onChange={(event) => { setText(event.currentTarget.value); }}
          onBlur={() => { tell(text); }}
          onKeyDown={(event) => { if (event.key === "Enter") { tell(text); } }}
        />
      )}
    </Field>
  );
}
