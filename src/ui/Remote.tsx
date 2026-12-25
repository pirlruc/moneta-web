import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Failure } from "../api/outcome.ts";
import { errorText } from "../i18n/messages.ts";
import { Button } from "./kit/Button.tsx";
import { Notice } from "./kit/Notice.tsx";
import { Skeleton } from "./kit/Skeleton.tsx";

/**
 * A live region that is on the page before its text is (WEB-A11Y-003). With
 * `onRetry` it also offers the request again, once any `Retry-After` has passed.
 */
export function Alert({
  testId,
  failure,
  retryTestId,
  onRetry,
}: {
  readonly testId?: string | undefined;
  readonly failure: Failure | null;
  readonly retryTestId?: string | undefined;
  readonly onRetry?: (() => void) | undefined;
}) {
  const { i18n } = useTranslation();
  return (
    <Notice
      tone="error"
      testId={testId}
      action={onRetry === undefined ? null : <Retry testId={retryTestId} wait={waitOf(failure)} onRetry={onRetry} />}
    >
      {failure === null ? null : errorText(i18n, failure)}
    </Notice>
  );
}

/** The seconds the server asked for before the next request. */
function waitOf(failure: Failure | null): number {
  return failure?.kind === "refused" ? failure.retryAfter ?? 0 : 0;
}

function Retry({ testId, wait, onRetry }: { readonly testId: string | undefined; readonly wait: number; readonly onRetry: () => void }) {
  const { t } = useTranslation();
  const [waiting, setWaiting] = useState(wait > 0);
  useEffect(() => {
    if (wait === 0) {
      return undefined;
    }
    const handle = setTimeout(() => { setWaiting(false); }, wait * 1000);
    return () => { clearTimeout(handle); };
  }, [wait]);
  return <Button testId={testId} blocked={waiting ? t("remote.wait") : null} onClick={onRetry}>{t("remote.retry")}</Button>;
}

/** A first read that is still loading, or that failed. */
export function Waiting({
  prefix,
  failure,
  onRetry,
}: {
  readonly prefix: string;
  readonly failure: Failure | null;
  readonly onRetry: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section data-testid={failure === null ? undefined : `${prefix}-error-panel`}>
      <Alert testId={`${prefix}-error`} retryTestId={`${prefix}-retry`} failure={failure} onRetry={onRetry} />
      {failure === null ? (
        <>
          <p className="loading" role="status" data-testid={`${prefix}-loading`}>{t("remote.loading")}</p>
          <Skeleton shape="row" count={6} />
        </>
      ) : null}
    </section>
  );
}

/** A later read that failed while the earlier value is still on screen. */
export function Reloaded({
  prefix,
  load,
}: {
  readonly prefix: string;
  readonly load: { readonly failure: Failure | null; readonly reload: () => void };
}) {
  return (
    <Alert testId={`${prefix}-reload-error`} retryTestId={`${prefix}-reload-retry`} failure={load.failure} onRetry={load.reload} />
  );
}
