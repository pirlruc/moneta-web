import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import type { ReviewActions, ReviewBundle } from "../api/review.ts";
import { changedCard } from "../api/review.ts";
import { refused, type Failure } from "../api/outcome.ts";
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
  const [seen, setSeen] = useState<ReviewCard | null>(null);
  const [changed, setChanged] = useState(false);
  const [mode, setMode] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [opened, setOpened] = useState<AttestationSummary | null>(null);
  const writing = useAction(batch);
  const bundle = loaded.value;
  useEffect(() => {
    if (bundle !== null) {
      setQueue({ cards: bundle.cards, index: 0 });
      setSeen(heads(bundle.cards)[0] ?? null);
      setShown(bundle);
    }
  }, [bundle]);
  if (bundle === null || shown === null) {
    return <Waiting prefix={REVIEW} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  return (
    <>
      <Reloaded prefix={REVIEW} load={loaded} />
      <Loaded
        bundle={bundle}
        queue={queue}
        setQueue={setQueue}
        seen={seen}
        setSeen={setSeen}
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
  readonly seen: ReviewCard | null;
  readonly setSeen: (value: ReviewCard | null) => void;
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
  const { bundle, queue, setQueue, seen, writing, changed, setChanged, actions, locale } = props;
  const { mode, setMode, selected, setSelected, opened, setOpened } = props;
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
          failure={writing.failure}
          changed={changed}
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
          onEvent={(event) => { setQueue(reduceReview(queue, event)); setChanged(false); }}
          onConfirm={() => { confirmOne(props, card, original); }}
          onSkip={(reason) => {
            const ids = groupIds(queue.cards, card.id);
            const { skip } = actions;
            writing.run(() => skip(ids, reason), () => { drop(props, ids); });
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
  const next = dropIds(props.queue, new Set(ids));
  props.setQueue((current) => dropIds(current, new Set(ids)));
  props.setSeen(heads(next.cards)[next.index] ?? null);
  props.setChanged(false);
}

/** Confirm one card. An edited one is stored first, which gives it a new hash. */
function confirmOne(props: LoadedProps, card: ReviewCard, original: ReviewCard): void {
  const { actions, writing } = props;
  let sent = card;
  writing.run(
    async () => {
      const saved = sameDraft(card, original) ? card : await actions.save(card);
      if ("kind" in saved) {
        return saved;
      }
      sent = saved;
      return actions.confirm(saved);
    },
    () => { drop(props, groupIds(props.queue.cards, card.id)); },
    (failure) => { showMoved(props, sent, failure); },
  );
}

/** A moved hash replaces the card, or reads the queue again when none came back. */
function showMoved(props: LoadedProps, card: ReviewCard, failure: Failure): void {
  if (failure.code !== "proposal_changed") {
    return;
  }
  const next = changedCard(card, failure);
  if (next === null) {
    props.reload();
    return;
  }
  props.setQueue((current) => reduceReview(current, { type: "replace", card: next }));
  props.setSeen(next);
  props.setChanged(true);
}

/** Confirm the selection. A summary or hash that moved reads the queue again. */
function register(props: LoadedProps, rows: readonly ReviewCard[], summary: AttestationSummary): void {
  const { actions, selected, setSelected, setOpened } = props;
  const close = () => {
    setSelected(new Set());
    setOpened(null);
  };
  props.writing.run(
    () => actions.bulk(rows, summary),
    () => {
      drop(props, [...selected]);
      close();
    },
    (failure) => {
      if (failure.code === "attestation_mismatch" || failure.code === "proposal_changed") {
        props.setChanged(failure.code === "proposal_changed");
        close();
        props.reload();
      }
    },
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
  readonly failure: Failure | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      {card.defaultScope ? <p data-testid="review-default">{t("review.default_scope")}</p> : null}
      {card.duplicateOf === null ? null : <p data-testid="review-duplicate">{t("review.duplicate")}</p>}
      {changed ? <p data-testid="review-changed">{t("review.changed")}</p> : null}
      <Alert testId={NOTICE} failure={failure} />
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
