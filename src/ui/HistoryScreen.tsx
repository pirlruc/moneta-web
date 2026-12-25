import { useCallback } from "react";
import { useTranslation } from "react-i18next";

import type { BenchActions } from "../api/workbench.ts";
import { historyId, type Revision } from "../domain/workbench.ts";
import { useAction, useLoad } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

const BENCH = "bench";

/** Versions of one rule. Restoring copies a snapshot forward and does not rewrite history. */
export function HistoryScreen({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: BenchActions;
  readonly onNavigate: (path: string) => void;
}) {
  const id = historyId(path) ?? "";
  const read = useCallback(() => actions.revisions(id), [actions, id]);
  const loaded = useLoad(id === "" ? null : read);
  const restoring = useAction(id);
  if (id === "") {
    return null;
  }
  if (loaded.value === null) {
    return <Waiting prefix={BENCH} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <section data-testid={`${BENCH}-history`}>
      <Reloaded prefix={BENCH} load={loaded} />
      <Alert testId={`${BENCH}-error`} failure={restoring.failure} />
      <ul>
        {loaded.value.items.map((item) => (
          <RevisionRow
            key={item.version}
            item={item}
            onRestore={() => {
              restoring.run(() => actions.restore(id, item.version), () => { onNavigate(`/rules/${id}`); });
            }}
          />
        ))}
      </ul>
    </section>
  );
}

function RevisionRow({ item, onRestore }: { readonly item: Revision; readonly onRestore: () => void }) {
  const { t } = useTranslation();
  return (
    <li data-testid={`${BENCH}-version-${String(item.version)}`}>
      <p>{t("bench.version", { version: item.version })}</p>
      <p>{item.note}</p>
      <p>{item.fields.join(" ")}</p>
      <button data-testid={`${BENCH}-restore-${String(item.version)}`} type="button" onClick={onRestore}>{t("bench.restore")}</button>
    </li>
  );
}
