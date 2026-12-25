import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import { preventThen } from "../../app/actions.ts";
import { Button } from "./Button.tsx";
import { Modal } from "./Modal.tsx";

/**
 * A question or a form over the page. Esc and the cancel button close it, unless
 * the request is running. A `dirty` form asks before it throws the text away.
 */
export function Dialog({
  title,
  description,
  cancel,
  actions,
  first,
  busy,
  dirty,
  testId,
  cancelTestId,
  onClose,
  onSubmit,
  children,
}: {
  readonly title: string;
  readonly description?: string | undefined;
  /** The text of the button that closes it. */
  readonly cancel?: string | undefined;
  /** The buttons after the cancel button. The primary one is last. */
  readonly actions?: ReactNode;
  /** Use `cancel` when the action cannot be undone. */
  readonly first?: "heading" | "cancel" | undefined;
  readonly busy?: boolean | undefined;
  readonly dirty?: boolean | undefined;
  readonly testId?: string | undefined;
  readonly cancelTestId?: string | undefined;
  readonly onClose: () => void;
  /** With it, the content is a form and Enter in a field sends it. */
  readonly onSubmit?: (() => void) | undefined;
  readonly children?: ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    if (busy !== true) {
      leave(dirty, leaving, setLeaving, onClose);
    }
  };
  return (
    <Modal
      className="dialog"
      labelledBy={`${id}-title`}
      describedBy={description === undefined ? undefined : `${id}-text`}
      testId={testId}
      first={first === "cancel" ? cancelButton : heading}
      onClose={close}
    >
      <Frame onSubmit={onSubmit}>
        <div className="dialog-head">
          <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>{title}</h2>
          {description === undefined ? null : <p id={`${id}-text`}>{description}</p>}
        </div>
        <div className="dialog-body">{children}</div>
        <div className="dialog-foot">
          {leaving ? (
            <Leave onStay={() => { setLeaving(false); }} onLeave={onClose} />
          ) : (
            <>
              <CancelButton button={cancelButton} busy={busy} testId={cancelTestId} onClose={close}>{cancel ?? t("kit.cancel")}</CancelButton>
              {actions}
            </>
          )}
        </div>
      </Frame>
    </Modal>
  );
}

function CancelButton({
  button,
  busy,
  testId,
  onClose,
  children,
}: {
  readonly button: RefObject<HTMLButtonElement | null>;
  readonly busy: boolean | undefined;
  readonly testId: string | undefined;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  return <button ref={button} type="button" className="btn" data-testid={testId} aria-disabled={busy === true ? true : undefined} onClick={onClose}>{children}</button>;
}

/** Close, or ask first when there is a text to lose. Esc on the question keeps the text. */
function leave(dirty: boolean | undefined, leaving: boolean, setLeaving: (value: boolean) => void, onClose: () => void): void {
  if (dirty === true) {
    setLeaving(!leaving);
    return;
  }
  onClose();
}

function Frame({ onSubmit, children }: { readonly onSubmit: (() => void) | undefined; readonly children: ReactNode }) {
  if (onSubmit === undefined) {
    return <div className="dialog-frame">{children}</div>;
  }
  return <form className="dialog-frame" onSubmit={preventThen(onSubmit)}>{children}</form>;
}

/** The question of a dirty form, in the place of its buttons. */
function Leave({ onStay, onLeave }: { readonly onStay: () => void; readonly onLeave: () => void }) {
  const { t } = useTranslation();
  return (
    <>
      <p role="alert">{t("kit.dialog.unsaved")}</p>
      <Button autoFocus onClick={onStay}>{t("kit.dialog.stay")}</Button>
      <Button variant="danger" onClick={onLeave}>{t("kit.dialog.discard")}</Button>
    </>
  );
}
