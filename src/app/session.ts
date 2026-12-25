type Listener = () => void;

const listeners = new Set<Listener>();

/** A request other than sign-in answered 401. Safe to call many times. */
export function expireSession(): void {
  for (const listener of listeners) {
    listener();
  }
}

/** Subscribe to `expireSession`. Returns the unsubscribe. */
export function subscribeExpiry(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
