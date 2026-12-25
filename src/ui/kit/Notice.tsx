import type { ReactNode } from "react";

import { Icon } from "./Icon.tsx";
import { NOTICE, type NoticeTone } from "./look.ts";

/**
 * A message that appears without a page load. Render it always, with `null`
 * while there is nothing to say: the region has to be on the page before its
 * text is (WEB-A11Y-003). An error interrupts, and the other tones wait.
 */
export function Notice({
  tone,
  testId,
  action,
  children,
}: {
  readonly tone: NoticeTone;
  readonly testId?: string | undefined;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="region" role={tone === "error" ? "alert" : "status"}>
      {children === null ? null : (
        <div className={NOTICE[tone]}>
          <Icon name={tone} />
          <p data-testid={testId}>{children}</p>
          {action}
        </div>
      )}
    </div>
  );
}
