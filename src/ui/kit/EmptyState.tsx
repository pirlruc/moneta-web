import type { ReactNode } from "react";

/**
 * Nothing to show, and the one thing to do about it. "There is nothing yet"
 * and "nothing matches the filters" are different sentences with different actions.
 */
export function EmptyState({
  text,
  action,
  testId,
}: {
  readonly text: string;
  /** One `Button` or `ButtonLink`. */
  readonly action?: ReactNode;
  readonly testId?: string | undefined;
}) {
  return (
    <div className="empty" data-testid={testId}>
      <p>{text}</p>
      {action}
    </div>
  );
}
