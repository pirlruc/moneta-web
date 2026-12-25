import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { Failure } from "../../api/outcome.ts";
import { Alert } from "../Remote.tsx";
import { Skeleton } from "./Skeleton.tsx";

/** A titled block. `loading` and `failure` take the place of the content. */
export function Card({
  title,
  level = 2,
  actions,
  loading = false,
  failure = null,
  onRetry,
  testId,
  children,
}: {
  readonly title: string;
  readonly level?: 2 | 3 | undefined;
  /** Buttons or links at the end of the title line. */
  readonly actions?: ReactNode;
  readonly loading?: boolean | undefined;
  readonly failure?: Failure | null | undefined;
  readonly onRetry?: (() => void) | undefined;
  readonly testId?: string | undefined;
  readonly children?: ReactNode;
}) {
  const id = useId();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section className="card" aria-labelledby={id} data-testid={testId}>
      <div className="card-head">
        <Heading id={id}>{title}</Heading>
        {actions}
      </div>
      <Alert testId={testId === undefined ? undefined : `${testId}-error`} failure={failure} onRetry={onRetry} />
      {failure === null ? <CardBody loading={loading}>{children}</CardBody> : null}
    </section>
  );
}

function CardBody({ loading, children }: { readonly loading: boolean; readonly children: ReactNode }) {
  const { t } = useTranslation();
  if (!loading) {
    return children;
  }
  return (
    <>
      <p className="loading" role="status">{t("remote.loading")}</p>
      <Skeleton />
    </>
  );
}
