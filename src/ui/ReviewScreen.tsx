import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ReviewActions } from "../api/review.ts";
import { changedCard } from "../api/review.ts";
import { reportValue } from "../app/actions.ts";
import { sameSummary, summarize, type AttestationSummary } from "../domain/attestation.ts";
import { formatMinor, type Locale } from "../domain/format.ts";
import {
  canConfirm,
  chosenCards,
  codeLabel,
  dropIds,
  groupIds,
  heads,
  reduceReview,
  reviewBatch,
  reviewCommand,
  sameDraft,
  selectHigh,
  toggleIds,
  type ReviewCard,
  type ReviewEvent,
  type ReviewState,
} from "../domain/review.ts";
import type { CodedChoice } from "../domain/txnRead.ts";
import { errorText } from "../i18n/messages.ts";
import { AttestDialog } from "./AttestDialog.tsx";
import { ReviewTable } from "./ReviewTable.tsx";

/** Pending imported lines. Confirm is the only action that registers one. */
export function ReviewScreen({
  path,
  actions,
}: {
  readonly path: string;
  readonly actions: ReviewActions;
}) {
  const { i18n } = useTranslation();
  const locale = i18n.language === "en" ? "en" : "pt-PT";
  const batch = reviewBatch(path);
  const [bundle, setBundle] = useState<Awaited<ReturnType<ReviewActions["load"]>> | null>(null);
  const [queue, setQueue] = useState<ReviewState>({ cards: [], index: 0 });
  const [seen, setSeen] = useState<ReviewCard | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = useState<AttestationSummary | null>(null);
  const holdNotice = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    void actions.load(batch).then((value) => {
      acceptLoad(live, value, setBundle, setQueue, setSeen, setFailure);
      if (!live || holdNotice.current === null) {
        return;
      }
      setFailure(holdNotice.current);
      setChanged(holdNotice.current === "proposal_changed");
      holdNotice.current = null;
    });
    return () => {
      live = false;
    };
  }, [actions, batch, attempt]);
  if (bundle === null || "code" in bundle) {
    return <Waiting bundle={bundle} failure={failure} onRetry={() => { setAttempt(attempt + 1); setFailure(null); setBundle(null); }} />;
  }
  return (
    <Loaded
      bundle={bundle}
      queue={queue}
      setQueue={setQueue}
      seen={seen}
      setSeen={setSeen}
      failure={failure}
      setFailure={setFailure}
      changed={changed}
      setChanged={setChanged}
      actions={actions}
      locale={locale}
      mode={mode}
      setMode={setMode}
      selected={selected}
      setSelected={setSelected}
      opened={opened}
      setOpened={setOpened}
      attempt={attempt}
      setAttempt={setAttempt}
      holdNotice={holdNotice}
    />
  );
}

function isStale(opened: AttestationSummary | null, current: AttestationSummary | null): boolean {
  if (opened === null) {
    return false;
  }
  if (current === null) {
    return true;
  }
  return !sameSummary(current, opened);
}

function Loaded({
  bundle,
  queue,
  setQueue,
  seen,
  setSeen,
  failure,
  setFailure,
  changed,
  setChanged,
  actions,
  locale,
  mode,
  setMode,
  selected,
  setSelected,
  opened,
  setOpened,
  attempt,
  setAttempt,
  holdNotice,
}: {
  readonly bundle: Exclude<Awaited<ReturnType<ReviewActions["load"]>>, { code: string }>;
  readonly queue: ReviewState;
  readonly setQueue: (value: ReviewState) => void;
  readonly seen: ReviewCard | null;
  readonly setSeen: (value: ReviewCard | null) => void;
  readonly failure: string | null;
  readonly setFailure: (value: string | null) => void;
  readonly changed: boolean;
  readonly setChanged: (value: boolean) => void;
  readonly actions: ReviewActions;
  readonly locale: Locale;
  readonly mode: "cards" | "table";
  readonly setMode: (mode: "cards" | "table") => void;
  readonly selected: ReadonlySet<string>;
  readonly setSelected: (value: ReadonlySet<string>) => void;
  readonly opened: AttestationSummary | null;
  readonly setOpened: (value: AttestationSummary | null) => void;
  readonly attempt: number;
  readonly setAttempt: (value: number) => void;
  readonly holdNotice: { current: string | null };
}) {
  const { t } = useTranslation();
  const card = heads(queue.cards)[queue.index] ?? null;
  if (card === null) {
    return <p data-testid="review-empty">{t("review.empty")}</p>;
  }
  const original = seen?.id === card.id ? seen : card;
  const rows = chosenCards(queue.cards, selected);
  const current = summarize(rows, bundle.scopes);
  return (
    <section data-testid="review-inbox">
      <ModeSwitch mode={mode} onMode={setMode} />
      {mode === "table" ? (
        <ReviewTable
          cards={queue.cards}
          scopes={bundle.scopes}
          categories={bundle.categories}
          locale={locale}
          selected={selected}
          failure={failure}
          changed={changed}
          onToggle={(id) => { setSelected(toggleIds(queue.cards, selected, id)); }}
          onSelectHigh={() => { setSelected(new Set(selectHigh(queue.cards))); }}
          onConfirmSelected={() => { openDialog(rows, bundle.scopes, setOpened, setFailure); }}
          onEvent={(event) => { setQueue(reduceReview(queue, event)); setChanged(false); }}
        />
      ) : (
    <ReviewCardView
      card={card}
      members={queue.cards.filter((item) => item.groupId !== null && item.groupId === card.groupId)}
      scopes={bundle.scopes}
      categories={bundle.categories}
      locale={locale}
      place={t("review.place", { index: queue.index + 1, total: heads(queue.cards).length })}
      failure={failure}
      changed={changed}
      onEvent={(event) => { setQueue(reduceReview(queue, event)); setChanged(false); }}
      onConfirm={() => {
        void commit(actions, queue, card, original).then((outcome) => {
          if (outcome.kind === "done") {
            setQueue(outcome.state);
            setSeen(heads(outcome.state.cards)[outcome.state.index] ?? null);
            setChanged(false);
            setFailure(null);
            return;
          }
          setFailure(outcome.code);
          if (outcome.proposal !== null) {
            setQueue(reduceReview(queue, { type: "replace", card: outcome.proposal }));
            setSeen(outcome.proposal);
            setChanged(true);
          }
        });
      }}
      onSkip={(reason) => {
        void actions.skip(groupIds(queue.cards, card.id), reason).then((result) => {
          if ("code" in result) {
            setFailure(result.code);
            return;
          }
          const next = reduceReview(queue, { type: "drop" });
          setQueue(next);
          setSeen(heads(next.cards)[next.index] ?? null);
          setFailure(null);
        });
      }}
    />
      )}
      {opened === null ? null : (
        <AttestDialog
          summary={opened}
          cards={rows}
          scopes={bundle.scopes}
          locale={locale}
          stale={isStale(opened, current)}
          onCancel={() => { setOpened(null); }}
          onConfirm={() => {
            if (current === null || isStale(opened, current)) {
              return;
            }
            void register(actions, rows, current, queue, selected).then((outcome) => {
              applyBulk(outcome, holdNotice, attempt, setQueue, setSeen, setSelected, setOpened, setFailure, setChanged, setAttempt);
            });
          }}
        />
      )}
    </section>
  );
}

function ModeSwitch({ mode, onMode }: { readonly mode: "cards" | "table"; readonly onMode: (mode: "cards" | "table") => void }) {
  const { t } = useTranslation();
  return (
    <div>
      <button data-testid="review-mode-cards" type="button" aria-pressed={mode === "cards"} onClick={() => { onMode("cards"); }}>{t("review.cards")}</button>
      <button data-testid="review-mode-table" type="button" aria-pressed={mode === "table"} onClick={() => { onMode("table"); }}>{t("review.table")}</button>
    </div>
  );
}

function openDialog(
  rows: readonly ReviewCard[],
  scopes: readonly CodedChoice[],
  setOpened: (value: AttestationSummary | null) => void,
  setFailure: (value: string | null) => void,
): void {
  const summary = summarize(rows, scopes);
  if (summary === null) {
    setFailure("scope_required");
    return;
  }
  setFailure(null);
  setOpened(summary);
}

type BulkOutcome =
  | { readonly kind: "done"; readonly state: ReviewState }
  | { readonly kind: "reload"; readonly code: string }
  | { readonly kind: "fail"; readonly code: string };

async function register(
  actions: ReviewActions,
  rows: readonly ReviewCard[],
  summary: AttestationSummary,
  queue: ReviewState,
  selected: ReadonlySet<string>,
): Promise<BulkOutcome> {
  const result = await actions.bulk(rows, summary);
  if (result.ok) {
    return { kind: "done", state: dropIds(queue, selected) };
  }
  if (result.code === "attestation_mismatch" || result.code === "proposal_changed") {
    return { kind: "reload", code: result.code };
  }
  return { kind: "fail", code: result.code };
}

function applyBulk(
  outcome: BulkOutcome,
  holdNotice: { current: string | null },
  attempt: number,
  setQueue: (value: ReviewState) => void,
  setSeen: (value: ReviewCard | null) => void,
  setSelected: (value: ReadonlySet<string>) => void,
  setOpened: (value: AttestationSummary | null) => void,
  setFailure: (value: string | null) => void,
  setChanged: (value: boolean) => void,
  setAttempt: (value: number) => void,
): void {
  if (outcome.kind === "done") {
    setQueue(outcome.state);
    setSeen(heads(outcome.state.cards)[outcome.state.index] ?? null);
    setSelected(new Set());
    setOpened(null);
    setFailure(null);
    setChanged(false);
    return;
  }
  if (outcome.kind === "reload") {
    holdNotice.current = outcome.code;
    setSelected(new Set());
    setOpened(null);
    setAttempt(attempt + 1);
    return;
  }
  setFailure(outcome.code);
}

function acceptLoad(
  live: boolean,
  value: Awaited<ReturnType<ReviewActions["load"]>>,
  setBundle: (value: Awaited<ReturnType<ReviewActions["load"]>>) => void,
  setQueue: (value: ReviewState) => void,
  setSeen: (value: ReviewCard | null) => void,
  setFailure: (value: string | null) => void,
): void {
  if (!live) {
    return;
  }
  setBundle(value);
  if ("cards" in value) {
    setQueue({ cards: value.cards, index: 0 });
    setSeen(heads(value.cards)[0] ?? null);
    setFailure(null);
    return;
  }
  setFailure(value.code);
}

function Waiting({
  bundle,
  failure,
  onRetry,
}: {
  readonly bundle: Awaited<ReturnType<ReviewActions["load"]>> | null;
  readonly failure: string | null;
  readonly onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (bundle !== null && "code" in bundle) {
    return <ErrorPanel code={bundle.code} onRetry={onRetry} />;
  }
  if (failure !== null) {
    return <ErrorPanel code={failure} onRetry={onRetry} />;
  }
  return <p data-testid="review-loading">{t("review.loading")}</p>;
}

function ErrorPanel({ code, onRetry }: { readonly code: string; readonly onRetry: () => void }) {
  const { t, i18n } = useTranslation();
  return (
    <section data-testid="review-error-panel">
      <p data-testid="review-error">{errorText(i18n, code)}</p>
      <button data-testid="review-retry" type="button" onClick={onRetry}>{t("review.retry")}</button>
    </section>
  );
}

function ReviewCardView({
  card,
  members,
  scopes,
  categories,
  locale,
  place,
  failure,
  changed,
  onEvent,
  onConfirm,
  onSkip,
}: {
  readonly card: ReviewCard;
  readonly members: readonly ReviewCard[];
  readonly scopes: readonly CodedChoice[];
  readonly categories: readonly CodedChoice[];
  readonly locale: Locale;
  readonly place: string;
  readonly failure: string | null;
  readonly changed: boolean;
  readonly onEvent: (event: ReviewEvent) => void;
  readonly onConfirm: () => void;
  readonly onSkip: (reason: "duplicate" | "not_ours") => void;
}) {
  const { t } = useTranslation();
  const ready = canConfirm(card);
  const label = card.parts.length === 1 ? codeLabel(scopes, card.parts[0]?.scopeCode ?? "", locale) : "";
  return (
    <section
      data-testid="review-card"
      onKeyDown={(event) => { onKey(event, onEvent, onConfirm, onSkip); }}
    >
      <p data-testid="review-place">{place}</p>
      <p data-testid="review-description">{card.description}</p>
      <p data-testid="review-date">{card.valueDate}</p>
      <p data-testid="review-amount">{formatMinor(card.amountMinor, locale)}</p>
      <Marks card={card} changed={changed} failure={failure} />
      <ul data-testid="review-fees">
        {members.filter((item) => item.id !== card.id).map((item) => <li key={item.id}>{item.description}</li>)}
      </ul>
      {card.parts.map((part, index) => (
        <div key={`${card.id}-${String(index)}`}>
          <select
            data-testid={`review-scope-${String(index)}`}
            value={part.scopeCode}
            onChange={reportValue((scopeCode) => { onEvent({ type: "scope", index, scopeCode }); })}
          >
            <option value="">{t("review.none")}</option>
            {scopes.map((scope) => (
              <option key={scope.id} value={scope.code}>{codeLabel(scopes, scope.code, locale)}</option>
            ))}
          </select>
          <select
            data-testid={`review-category-${String(index)}`}
            value={part.categoryCode}
            onChange={reportValue((categoryCode) => { onEvent({ type: "category", index, categoryCode }); })}
          >
            <option value="">{t("review.none")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.code}>{codeLabel(categories, category.code, locale)}</option>
            ))}
          </select>
        </div>
      ))}
      {ready ? null : <p data-testid="review-hold">{t("review.hold")}</p>}
      <button data-testid="review-prev" type="button" onClick={() => { onEvent({ type: "prev" }); }}>{t("review.previous")}</button>
      <button data-testid="review-next" type="button" onClick={() => { onEvent({ type: "next" }); }}>{t("review.next")}</button>
      <button data-testid="review-skip-duplicate" type="button" onClick={() => { onSkip("duplicate"); }}>{t("review.skip_duplicate")}</button>
      <button data-testid="review-skip-other" type="button" onClick={() => { onSkip("not_ours"); }}>{t("review.skip_not_ours")}</button>
      <button data-testid="review-confirm" type="button" disabled={!ready} onClick={onConfirm}>
        {card.parts.length > 1 ? t("review.confirm_split") : t("review.confirm_as", { scope: label })}
      </button>
    </section>
  );
}

function Marks({
  card,
  changed,
  failure,
}: {
  readonly card: ReviewCard;
  readonly changed: boolean;
  readonly failure: string | null;
}) {
  const { t, i18n } = useTranslation();
  return (
    <>
      {card.defaultScope ? <p data-testid="review-default">{t("review.default_scope")}</p> : null}
      {card.duplicateOf === null ? null : <p data-testid="review-duplicate">{t("review.duplicate")}</p>}
      {changed ? <p data-testid="review-changed">{t("review.changed")}</p> : null}
      {failure === null ? null : <p data-testid="review-notice">{errorText(i18n, failure)}</p>}
    </>
  );
}

function onKey(
  event: { readonly key: string; readonly altKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly target: EventTarget | null },
  onEvent: (event: ReviewEvent) => void,
  onConfirm: () => void,
  onSkip: (reason: "duplicate" | "not_ours") => void,
): void {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  runCommand(reviewCommand(event.key, event.target instanceof HTMLSelectElement), onEvent, onConfirm, onSkip);
}

function runCommand(
  command: ReturnType<typeof reviewCommand>,
  onEvent: (event: ReviewEvent) => void,
  onConfirm: () => void,
  onSkip: (reason: "duplicate" | "not_ours") => void,
): void {
  if (command === "next" || command === "prev") {
    onEvent({ type: command });
    return;
  }
  if (command === "confirm") {
    onConfirm();
    return;
  }
  if (command === "duplicate" || command === "not_ours") {
    onSkip(command);
  }
}

async function commit(
  actions: ReviewActions,
  queue: ReviewState,
  card: ReviewCard,
  original: ReviewCard,
): Promise<{ readonly kind: "done"; readonly state: ReviewState } | { readonly kind: "fail"; readonly code: string; readonly proposal: ReviewCard | null }> {
  const saved = sameDraft(card, original) ? card : await actions.save(card);
  if ("code" in saved) {
    return { kind: "fail", code: saved.code, proposal: null };
  }
  const result = await actions.confirm(saved);
  if (!result.ok) {
    return { kind: "fail", code: result.code, proposal: changedCard(saved, result) };
  }
  return { kind: "done", state: reduceReview(queue, { type: "drop" }) };
}
