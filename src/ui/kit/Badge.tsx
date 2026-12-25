import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { BADGE, CONFIDENCE, SCOPE, type BadgeTone, type ConfidenceBand, type ScopeKind } from "./look.ts";

/** A short state. It is always a word, because a colour alone says nothing. */
export function Badge({
  tone = "neutral",
  testId,
  children,
}: {
  readonly tone?: BadgeTone | undefined;
  readonly testId?: string | undefined;
  readonly children: ReactNode;
}) {
  return <span className={BADGE[tone]} data-testid={testId}>{children}</span>;
}

/** How many lines wait. It shows the number and reads the whole sentence. */
export function PendingCount({ count, testId }: { readonly count: number; readonly testId?: string | undefined }) {
  const { t } = useTranslation();
  return (
    <span className="badge badge-count" data-testid={testId}>
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{t("kit.count.pending", { count })}</span>
    </span>
  );
}

/** How sure a proposal is: the word, and three bars that fill from the left. */
export function Confidence({ band }: { readonly band: ConfidenceBand }) {
  const { t } = useTranslation();
  const { key, bars, look } = CONFIDENCE[band];
  return (
    <span className={look}>
      <svg viewBox="0 0 14 12" aria-hidden="true" focusable="false">
        {[1, 2, 3].map((bar) => (
          <rect key={bar} className={bar <= bars ? "conf-on" : "conf-off"} x={(bar - 1) * 5 + 0.5} y={12 - bar * 3.5} width="3" height={bar * 3.5 - 0.5} />
        ))}
      </svg>
      {t(key)}
    </span>
  );
}

/** Whose line it is. `fallback` marks a scope that is only the default of the account. */
export function ScopeTag({
  kind,
  name,
  fallback = false,
}: {
  readonly kind: ScopeKind;
  readonly name: string;
  readonly fallback?: boolean | undefined;
}) {
  const { t } = useTranslation();
  return (
    <span className={SCOPE[kind]}>
      <span className="scope-dot" aria-hidden="true" />
      {name}
      {fallback ? <Badge tone="warn">{t("kit.scope.default")}</Badge> : null}
    </span>
  );
}
