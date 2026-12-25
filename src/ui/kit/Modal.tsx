import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";

/**
 * A layer over the page, open while it is mounted. The browser keeps the focus
 * inside and the page behind it still. When it closes, the focus returns to the
 * control that opened it. `Dialog` and the palette are built on it.
 */
export function Modal({
  className,
  label,
  labelledBy,
  describedBy,
  testId,
  first,
  light = false,
  onClose,
  children,
}: {
  readonly className: string;
  /** The name, or the id of the element that names it. */
  readonly label?: string | undefined;
  readonly labelledBy?: string | undefined;
  readonly describedBy?: string | undefined;
  readonly testId?: string | undefined;
  /** What gets the focus when it opens. */
  readonly first: RefObject<HTMLElement | null>;
  /** A click beside it closes it. */
  readonly light?: boolean | undefined;
  /** The person asked to close it. It stays open until it is not rendered any more. */
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const layer = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => openOver(layer.current, first.current), [first]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      // Before the browser closes it, which it does without a question.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };
  const onClick = (event: MouseEvent) => {
    if (light && event.target === event.currentTarget) {
      onClose();
    }
  };
  return (
    <dialog
      ref={layer}
      className={className}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-testid={testId}
      onKeyDown={onKeyDown}
      onClick={onClick}
      onCancel={(event) => { if (isOwn(event)) { event.preventDefault(); onClose(); } }}
      onClose={(event) => { if (isOwn(event)) { event.currentTarget.showModal(); onClose(); } }}
    >
      {children}
    </dialog>
  );
}

function openOver(layer: HTMLDialogElement | null, first: HTMLElement | null): () => void {
  const opener = document.activeElement;
  layer?.showModal();
  first?.focus();
  return () => {
    layer?.close();
    if (opener instanceof HTMLElement && opener.isConnected) {
      opener.focus();
    }
  };
}

/** A file field inside also sends `cancel`, and that one is not ours. */
function isOwn(event: SyntheticEvent): boolean {
  return event.target === event.currentTarget;
}
