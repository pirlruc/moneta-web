import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { BenchActions } from "../api/workbench.ts";
import { historyId, type Revision } from "../domain/workbench.ts";
import { errorText } from "../i18n/messages.ts";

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
  const [nonce, setNonce] = useState(0);
  const loaded = useHistory(actions, id, nonce);
  if (id === "") {
    return null;
  }
  if (loaded.items === null) {
    return <Wait failure={loaded.failure} onRetry={() => { setNonce((value) => value + 1); }} />;
  }
  return (
    <section data-testid={`${BENCH}-history`}>
      <ul>
        {loaded.items.map((item) => (
          <RevisionRow key={item.version} item={item} onRestore={() => { void restore(actions, id, item.version, onNavigate); }} />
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

function Wait({ failure, onRetry }: { readonly failure: string | null; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  if (failure !== null) {
    return (
      <section data-testid={`${BENCH}-error-panel`}>
        <p data-testid={`${BENCH}-error`}>{errorText(i18n, failure)}</p>
        <button data-testid={`${BENCH}-retry`} type="button" onClick={onRetry}>{t("dash.retry")}</button>
      </section>
    );
  }
  return <p data-testid={`${BENCH}-loading`}>{t("dash.loading")}</p>;
}

function useHistory(actions: BenchActions, id: string, nonce: number): { readonly items: readonly Revision[] | null; readonly failure: string | null } {
  const [items, setItems] = useState<readonly Revision[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => {
    if (id === "") {
      return undefined;
    }
    let live = true;
    void actions.revisions(id).then((result) => {
      if (!live) {
        return;
      }
      if ("code" in result) {
        setFailure(result.code);
        setItems(null);
        return;
      }
      setFailure(null);
      setItems(result.items);
    });
    return () => {
      live = false;
    };
  }, [actions, id, nonce]);
  return { items, failure };
}

async function restore(actions: BenchActions, id: string, version: number, onNavigate: (path: string) => void): Promise<void> {
  const result = await actions.restore(id, version);
  if (!("code" in result)) {
    onNavigate(`/rules/${id}`);
  }
}
