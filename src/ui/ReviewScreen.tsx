import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import type { ReviewActions, ReviewBundle } from "../api/review.ts";
import { movedCard, storeEdits, type ConfirmResult } from "../api/review.ts";
import { isFailure, refused, type Failure } from "../api/outcome.ts";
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
  selectHigh,
  toggleIds,
  type ReviewCard,
  type ReviewEvent,
  type ReviewState,
} from "../domain/review.ts";
import type { CodedChoice } from "../domain/txnRead.ts";
import { AttestDialog } from "./AttestDialog.tsx";
import { ReviewTable } from "./ReviewTable.tsx";
import { useAction, useLoad, type Action } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";

const REVIEW = "review";
const NOTICE = "review-notice";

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
  const read = useCallback(() => actions.load(batch), [actions, batch]);
  const loaded = useLoad(read);
  const [queue, setQueue] = useState<ReviewState>({ cards: [], index: 0 });
  const [shown, setShown] = useState<ReviewBundle | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [changed, setChanged] = useState(false);
  const [mode, setMode] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = useState<AttestationSummary | null>(null);
  const writing = useAction(batch);
  const bundle = loaded.value;
  useEffect(() => {
    if (bundle !== null) {
      setQueue({ cards: bundle.cards, index: 0 });
      setShown(bundle);
    }
  }, [bundle]);
  if (bundle === null || shown === null) {
    return <Waiting prefix={REVIEW} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  /** A proposal the engine now holds replaces the draft and the stored row. */
  const keep = (card: ReviewCard) => {
    setQueue((current) => reduceReview(current, { type: "replace", card }));
    setShown((current) => current === null ? null : { ...current, cards: current.cards.map((item) => item.id === card.id ? card : item) });
  };
  return (
    <>
      <Reloaded prefix={REVIEW} load={loaded} />
      <Loaded
        bundle={bundle}
        queue={queue}
        setQueue={setQueue}
        stored={shown.cards}
        keep={keep}
        unsaved={unsaved}
        setUnsaved={setUnsaved}
        writing={writing}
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
        reload={loaded.reload}
      />
    </>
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

interface LoadedProps {
  readonly bundle: ReviewBundle;
  readonly queue: ReviewState;
  readonly setQueue: (value: ReviewState | ((current: ReviewState) => ReviewState)) => void;
  /** The proposals as the engine holds them, to tell which drafts were edited. */
  readonly stored: readonly ReviewCard[];
  readonly keep: (card: ReviewCard) => void;
  /** The last confirm stopped at a save. */
  readonly unsaved: boolean;
  readonly setUnsaved: (value: boolean) => void;
  readonly writing: Action;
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
  readonly reload: () => void;
}

function Loaded(props: LoadedProps) {
  const { bundle, queue, setQueue, writing, changed, setChanged, actions, locale } = props;
  const { mode, setMode, selected, setSelected, opened, setOpened } = props;
  const { t } = useTranslation();
  const card = heads(queue.cards)[queue.index] ?? null;
  if (card === null) {
    return <p data-testid="review-empty">{t("review.empty")}</p>;
  }
  const unsaved = props.unsaved && writing.failure !== null;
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
          failure={writing.failure}
          changed={changed}
          unsaved={unsaved}
          busy={writing.busy}
          onToggle={(id) => { setSelected(toggleIds(queue.cards, selected, id)); }}
          onSelectHigh={() => { setSelected(new Set(selectHigh(queue.cards))); }}
          onConfirmSelected={() => { openDialog(rows, bundle.scopes, setOpened, writing); }}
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
          failure={writing.failure}
          changed={changed}
          unsaved={unsaved}
          busy={writing.busy}
          onEvent={(event) => { setQueue(reduceReview(queue, event)); setChanged(false); }}
          onConfirm={() => { confirmOne(props, card); }}
          onSkip={(reason) => {
            const ids = groupIds(queue.cards, card.id);
            const { skip } = actions;
            writing.run(() => skip(ids, reason), () => { drop(props, ids); }, (failure) => { reloadGroup(props, failure); });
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
          busy={writing.busy}
          failure={writing.failure}
          onCancel={() => { setOpened(null); }}
          onConfirm={() => {
            if (current !== null && !isStale(opened, current)) {
              register(props, rows, current);
            }
          }}
        />
      )}
    </section>
  );
}

/** Take decided rows out of the queue, wherever the person has moved to. */
function drop(props: LoadedProps, ids: readonly string[]): void {
  props.setQueue((current) => dropIds(current, new Set(ids)));
  props.setChanged(false);
}

/**
 * The only way to confirm: save every edited row first, so the engine registers
 * what is on the screen. A refused save stops with its message.
 */
function saveThenConfirm(
  props: LoadedProps,
  rows: readonly ReviewCard[],
  steps: {
    readonly confirm: (ready: readonly ReviewCard[]) => Promise<ConfirmResult>;
    readonly done: () => void;
    readonly refused: (ready: readonly ReviewCard[], failure: Failure) => void;
    readonly unsaved?: () => void;
  },
): void {
  let ready: readonly ReviewCard[] | null = null;
  props.setUnsaved(false);
  props.writing.run(
    async () => {
      const saved = await storeEdits(props.actions.save, rows, props.stored, props.keep);
      if (isFailure(saved)) {
        return saved;
      }
      ready = saved;
      return steps.confirm(saved);
    },
    steps.done,
    (failure) => {
      if (ready === null) {
        props.setUnsaved(true);
        steps.unsaved?.();
        return;
      }
      steps.refused(ready, failure);
    },
  );
}

/** Confirm one card. The engine registers the rest of its group with it. */
function confirmOne(props: LoadedProps, card: ReviewCard): void {
  const ids = groupIds(props.queue.cards, card.id);
  const head = (ready: readonly ReviewCard[]) => ready.find((item) => item.id === card.id) ?? card;
  const others = (ready: readonly ReviewCard[]) => card.groupId === null ? [] : ready.filter((item) => item.id !== card.id);
  saveThenConfirm(props, chosenCards(props.queue.cards, new Set(ids)), {
    confirm: (ready) => props.actions.confirm(head(ready), others(ready)),
    done: () => { drop(props, ids); },
    refused: (ready, failure) => {
      reloadGroup(props, failure);
      showMoved(props, ready, head(ready), failure);
    },
  });
}

/** A group the engine holds differently is read again. */
function reloadGroup(props: LoadedProps, failure: Failure): void {
  if (failure.code === "group_incomplete") {
    props.reload();
  }
}

/** A moved hash replaces that row, or reads the queue again when none came back. */
function showMoved(props: LoadedProps, rows: readonly ReviewCard[], clicked: ReviewCard, failure: Failure): void {
  if (failure.code !== "proposal_changed") {
    return;
  }
  const next = movedCard(rows, failure, clicked);
  if (next === null) {
    props.reload();
    return;
  }
  props.keep(next);
  props.setChanged(true);
}

/**
 * Confirm the selection. A row the engine names is replaced; a summary or an
 * unnamed row that moved reads the queue again.
 */
function register(props: LoadedProps, rows: readonly ReviewCard[], summary: AttestationSummary): void {
  const { actions, selected, setSelected, setOpened } = props;
  const close = () => {
    setSelected(new Set());
    setOpened(null);
  };
  saveThenConfirm(props, rows, {
    confirm: (ready) => actions.bulk(ready, summary),
    done: () => {
      drop(props, [...selected]);
      close();
    },
    refused: (ready, failure) => { bulkRefused(props, ready, failure, close); },
    unsaved: () => { setOpened(null); },
  });
}

/** The refusals of a bulk confirm that end the dialog. */
const BULK_STALE = new Set(["attestation_mismatch", "proposal_changed", "group_incomplete"]);

function bulkRefused(props: LoadedProps, rows: readonly ReviewCard[], failure: Failure, close: () => void): void {
  if (!BULK_STALE.has(failure.code)) {
    return;
  }
  close();
  props.setChanged(failure.code === "proposal_changed");
  const next = movedCard(rows, failure);
  if (next === null) {
    props.reload();
    return;
  }
  props.keep(next);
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
  writing: Action,
): void {
  const summary = summarize(rows, scopes);
  if (summary === null) {
    writing.fail(refused(422, "scope_required"));
    return;
  }
  setOpened(summary);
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
  unsaved,
  busy,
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
  readonly failure: Failure | null;
  readonly changed: boolean;
  readonly unsaved: boolean;
  readonly busy: boolean;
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
      tabIndex={-1}
      onKeyDown={(event) => { onKey(event, onEvent, onConfirm, onSkip); }}
    >
      <p data-testid="review-place">{place}</p>
      <p data-testid="review-description">{card.description}</p>
      <p data-testid="review-date">{card.valueDate}</p>
      <p data-testid="review-amount">{formatMinor(card.amountMinor, locale)}</p>
      <Marks card={card} changed={changed} unsaved={unsaved} failure={failure} />
      <ul data-testid="review-fees">
        {members.filter((item) => item.id !== card.id).map((item) => <li key={item.id}>{item.description}</li>)}
      </ul>
      {card.parts.map((part, index) => (
        <div key={`${card.id}-${String(index)}`}>
          <label>
            <span>{t("review.column_scope")}</span>
            <select
              data-testid={`review-scope-${String(index)}`}
              disabled={busy}
              value={part.scopeCode}
              onChange={reportValue((scopeCode) => { onEvent({ type: "scope", index, scopeCode }); })}
            >
              <option value="">{t("review.none")}</option>
              {scopes.map((scope) => (
                <option key={scope.id} value={scope.code}>{codeLabel(scopes, scope.code, locale)}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{t("review.column_category")}</span>
            <select
              data-testid={`review-category-${String(index)}`}
              disabled={busy}
              value={part.categoryCode}
              onChange={reportValue((categoryCode) => { onEvent({ type: "category", index, categoryCode }); })}
            >
              <option value="">{t("review.none")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.code}>{codeLabel(categories, category.code, locale)}</option>
              ))}
            </select>
          </label>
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
  unsaved,
  failure,
}: {
  readonly card: ReviewCard;
  readonly changed: boolean;
  readonly unsaved: boolean;
  readonly failure: Failure | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      {card.defaultScope ? <p data-testid="review-default">{t("review.default_scope")}</p> : null}
      {card.duplicateOf === null ? null : <p data-testid="review-duplicate">{t("review.duplicate")}</p>}
      {changed ? <p data-testid="review-changed">{t("review.changed")}</p> : null}
      <Alert testId={NOTICE} failure={failure} />
      {unsaved ? <p data-testid="review-unsaved">{t("review.unsaved")}</p> : null}
    </>
  );
}

function onKey(
  event: KeyboardEvent,
  onEvent: (event: ReviewEvent) => void,
  onConfirm: () => void,
  onSkip: (reason: "duplicate" | "not_ours") => void,
): void {
  if (event.altKey || event.ctrlKey || event.metaKey) {
    return;
  }
  if (event.repeat) {
    holdEnter(event);
    return;
  }
  const tag = event.target instanceof HTMLElement ? event.target.tagName : "";
  runCommand(reviewCommand(event.key, tag), onEvent, onConfirm, onSkip);
}

/** A held Enter would press a focused button again, on a line not yet read. */
function holdEnter(event: KeyboardEvent): void {
  if (event.key === "Enter") {
    event.preventDefault();
  }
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
