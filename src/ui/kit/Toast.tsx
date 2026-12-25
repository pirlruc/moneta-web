import { createContext, useCallback, useContext, useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "./Button.tsx";
import { Icon } from "./Icon.tsx";
import { TOAST_MS, type ToastMessage } from "./look.ts";

const Toasts = createContext<(message: ToastMessage | null) => void>(() => undefined);

/** Show one message at the bottom of the page. A new one takes the place of the last, and `null` removes it. */
export function useToast(): (message: ToastMessage | null) => void {
  return useContext(Toasts);
}

/**
 * The place of the message, once around the pages. A message without an action
 * leaves after six seconds, but not while the pointer or the focus is on it. One
 * with an action stays, so that nobody is too late for it.
 */
export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const [held, setHeld] = useState(false);
  const before = useRef<HTMLElement | null>(null);
  const leaves = message !== null && message.action === undefined && !held;
  useEffect(() => {
    if (!leaves) {
      return undefined;
    }
    const timer = setTimeout(() => { setMessage(null); }, TOAST_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [leaves, message]);
  const show = useCallback((next: ToastMessage | null) => {
    setHeld(false);
    setMessage(next);
  }, []);
  const close = () => {
    before.current?.focus();
    show(null);
  };
  const enter = (event: FocusEvent) => {
    setHeld(true);
    if (event.relatedTarget instanceof HTMLElement && !event.currentTarget.contains(event.relatedTarget)) {
      before.current = event.relatedTarget;
    }
  };
  return (
    <Toasts value={show}>
      {children}
      <div
        className={message === null ? "toast toast-empty" : "toast"}
        onPointerEnter={() => { setHeld(true); }}
        onPointerLeave={() => { setHeld(false); }}
        onFocus={enter}
        onBlur={() => { setHeld(false); }}
      >
        <div role="status">{message === null ? null : <ToastText message={message} />}</div>
        {message === null ? null : <ToastButtons message={message} onClose={close} />}
      </div>
    </Toasts>
  );
}

function ToastText({ message }: { readonly message: ToastMessage }) {
  return <p><Icon name={message.tone ?? "ok"} />{message.text}</p>;
}

function ToastButtons({ message, onClose }: { readonly message: ToastMessage; readonly onClose: () => void }) {
  const { t } = useTranslation();
  const { action } = message;
  return (
    <>
      {action === undefined ? null : <Button variant="quiet" testId={TEST.action} onClick={() => { onClose(); action.onAct(); }}>{action.label}</Button>}
      <Button variant="quiet" testId={TEST.close} onClick={onClose}>{t("kit.close")}</Button>
    </>
  );
}

const TEST = { action: "toast-action", close: "toast-close" } as const;
