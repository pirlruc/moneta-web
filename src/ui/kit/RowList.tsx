import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import type { Failure } from "../../api/outcome.ts";
import { groupRows, type RowGroup } from "../../domain/rowModel.ts";
import { Alert } from "../Remote.tsx";
import { Button } from "./Button.tsx";
import { openLink } from "./links.ts";
import type { RowFace } from "./look.ts";

/** Lines of data on a phone. Each line is one link, or a block without one. */
export function RowList<Row>({ label, rows, rowId, face, rowHref, onNavigate, groupBy, focusRow, testId }: {
  readonly label: string;
  readonly rows: readonly Row[];
  readonly rowId: (row: Row) => string;
  readonly face: (row: Row) => RowFace;
  readonly rowHref?: ((row: Row) => string) | undefined;
  readonly onNavigate?: ((path: string) => void) | undefined;
  /** A heading above the lines that share this label, such as the day. */
  readonly groupBy?: ((row: Row) => string) | undefined;
  /** Give `added` of `usePages`, and the focus goes to the first new line. */
  readonly focusRow?: number | null | undefined;
  readonly testId?: string | undefined;
}) {
  const box = useRef<HTMLDivElement>(null);
  const index = focusRow ?? null;
  useEffect(() => {
    if (index !== null) {
      box.current?.querySelectorAll<HTMLElement>("[data-row]")[index]?.focus();
    }
  }, [index]);
  const groups = groupBy === undefined ? [{ label: "", rows }] : groupRows(rows, groupBy);
  const go = onNavigate ?? (() => undefined);
  return (
    <div ref={box} className="rows" role="group" aria-label={label} data-testid={testId}>
      {groups.map((group, at) => (
        <Lines key={`${group.label}-${String(at)}`} group={group} label={label} rowId={rowId} face={face} rowHref={rowHref} onNavigate={go} />
      ))}
    </div>
  );
}

function Lines<Row>({ group, label, rowId, face, rowHref, onNavigate }: {
  readonly group: RowGroup<Row>;
  readonly label: string;
  readonly rowId: (row: Row) => string;
  readonly face: (row: Row) => RowFace;
  readonly rowHref: ((row: Row) => string) | undefined;
  readonly onNavigate: (path: string) => void;
}) {
  const id = useId();
  const titled = group.label !== "";
  return (
    <>
      {titled ? <p id={id} className="rows-group">{group.label}</p> : null}
      <ul aria-label={titled ? undefined : label} aria-labelledby={titled ? id : undefined}>
        {group.rows.map((row) => (
          <li key={rowId(row)}>
            {rowHref === undefined
              ? <div className="row" data-row={rowId(row)} tabIndex={-1}><Face face={face(row)} /></div>
              : <a className="row" data-row={rowId(row)} href={rowHref(row)} onClick={openLink(onNavigate)}><Face face={face(row)} /></a>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Face({ face }: { readonly face: RowFace }) {
  return (
    <>
      <span className="row-title">{face.title}</span>
      {face.end === undefined ? null : <span className="row-end">{face.end}</span>}
      {face.detail === undefined ? null : <span className="row-detail">{face.detail}</span>}
    </>
  );
}

/** Under a table or a list: how much is loaded, and the button for more. Give it what `usePages` returns. */
export function LoadMore({ count, end, busy, failure, testId, onMore }: {
  readonly count: number;
  readonly end: boolean;
  readonly busy: boolean;
  readonly failure: Failure | null;
  readonly testId?: string | undefined;
  readonly onMore: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="load-more" data-testid={testId}>
      <p role="status">
        <span>{t("kit.rows.loaded", { count })}</span>
        {end ? <span>{t("kit.rows.end")}</span> : null}
      </p>
      {end ? null : <Button busy={busy} onClick={onMore}>{t("kit.rows.more")}</Button>}
      <Alert failure={failure} />
    </div>
  );
}
