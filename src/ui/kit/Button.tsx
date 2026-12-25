import { useId, type ComponentProps, type MouseEvent, type ReactNode } from "react";

import { followLink } from "../../app/actions.ts";
import { BUTTON, type ButtonVariant } from "./look.ts";

/** An action. A link to another page is a `ButtonLink`. */
export function Button({ variant, busy, blocked, testId, children, ...native }:
  Omit<ComponentProps<"button">, "className" | "style" | "disabled" | "aria-disabled"> & {
    readonly variant?: ButtonVariant | undefined;
    /** The request is running. The button keeps its label and its focus, and ignores a click. */
    readonly busy?: boolean | undefined;
    /** Why the action is not possible now. The text is shown, and the button ignores a click. */
    readonly blocked?: string | null | undefined;
    readonly testId?: string | undefined;
  },
) {
  const reason = useId();
  const refusal = refusalOf(busy === true, blocked ?? null, reason);
  return (
    <>
      <button type="button" {...native} {...refusal} className={BUTTON[variant ?? "secondary"]} data-testid={testId}>
        {busy === true ? <span className="spinner" aria-hidden="true" /> : null}
        {children}
      </button>
      {typeof blocked === "string" ? <span id={reason} className="btn-reason">{blocked}</span> : null}
    </>
  );
}

/**
 * What a button carries while it does nothing. `disabled` would drop the focus,
 * so the button stays reachable and says why.
 */
function refusalOf(busy: boolean, blocked: string | null, reason: string): ComponentProps<"button"> {
  if (blocked !== null) {
    return { "aria-disabled": true, "aria-describedby": reason, onClick: refuse };
  }
  return busy ? { "aria-disabled": true, onClick: refuse } : {};
}

/** Also stops the form that a submit button would send. */
function refuse(event: MouseEvent): void {
  event.preventDefault();
}

/** A link that looks like a button, for an action that opens another page. */
export function ButtonLink({
  href,
  variant,
  testId,
  onNavigate,
  children,
}: {
  readonly href: string;
  readonly variant?: ButtonVariant | undefined;
  readonly testId?: string | undefined;
  readonly onNavigate: (path: string) => void;
  readonly children: ReactNode;
}) {
  return <a href={href} className={BUTTON[variant ?? "secondary"]} data-testid={testId} onClick={followLink(onNavigate)}>{children}</a>;
}
