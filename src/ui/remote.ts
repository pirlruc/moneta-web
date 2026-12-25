import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

import { isFailure, OFFLINE, type Failure } from "../api/outcome.ts";

/** Goes up each time an expired session is signed in again. */
export const Restored = createContext(0);

export interface Load<T> {
  /** The last success for these inputs, or null. A reload keeps it. */
  readonly value: T | null;
  /** Why the last attempt failed, or null. */
  readonly failure: Failure | null;
  /** Goes up with each new value, for a form that must start again. */
  readonly revision: number;
  readonly reload: () => void;
  /** Store a value the server already returned, without another read. */
  readonly replace: (value: T) => void;
}

type Loader<T> = (() => Promise<T | Failure>) | null;

interface Held<T> {
  readonly owner: Loader<T>;
  readonly value: T | null;
  readonly failure: Failure | null;
  readonly revision: number;
}

/**
 * Read through `load`. A new `load` identity means new inputs, so wrap it in
 * `useCallback`. A response for earlier inputs, or one that arrives after the
 * screen closed, is dropped (APP-PAGE-003). With `keep`, the earlier value
 * stays up while the new inputs load. A null `load` does nothing.
 */
export function useLoad<T extends object>(load: Loader<T>, { keep = false } = {}): Load<T> {
  const [held, setHeld] = useState<Held<T>>({ owner: null, value: null, failure: null, revision: 0 });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (load === null) {
      return undefined;
    }
    let live = true;
    void load().catch(() => OFFLINE).then((result) => {
      if (live) {
        setHeld((before) => arrived(before, load, result, keep));
      }
    });
    return () => {
      live = false;
    };
  }, [load, keep, attempt]);
  const reload = useCallback(() => {
    setHeld((before) => ({ ...before, failure: null }));
    setAttempt((value) => value + 1);
  }, []);
  const replace = useCallback((value: T) => {
    setHeld((before) => ({ owner: load, value, failure: null, revision: before.revision + 1 }));
  }, [load]);
  const current = load !== null && held.owner === load;
  const failure = current ? held.failure : null;
  useRepeatAfterSignIn(failure, reload);
  return {
    value: load !== null && (current || keep) ? held.value : null,
    failure,
    revision: held.revision,
    reload,
    replace,
  };
}

function arrived<T>(before: Held<T>, load: Loader<T>, result: T | Failure, keep: boolean): Held<T> {
  if (isFailure(result)) {
    const value = keep || before.owner === load ? before.value : null;
    return { owner: load, value, failure: result, revision: before.revision };
  }
  return { owner: load, value: result, failure: null, revision: before.revision + 1 };
}

/** A read that was refused with 401 runs again once the person signs in. */
function useRepeatAfterSignIn(failure: Failure | null, reload: () => void): void {
  const restored = useContext(Restored);
  const latest = useRef(restored);
  const lostAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    latest.current = restored;
  }, [restored]);
  useEffect(() => {
    lostAt.current = failure?.status === 401 ? latest.current : null;
  }, [failure]);
  useEffect(() => {
    if (lostAt.current !== null && lostAt.current !== restored) {
      lostAt.current = null;
      reload();
    }
  }, [restored, reload]);
}

export interface Action {
  /** Why the last run for these inputs failed, or null. */
  readonly failure: Failure | null;
  readonly busy: boolean;
  /**
   * Call `work`. `done` gets a success and `failed` a failure; neither runs
   * once the inputs changed or the screen closed. A second run for the same
   * inputs is ignored while the first is pending.
   */
  readonly run: <T>(work: () => Promise<T | Failure>, done: (value: T) => void, failed?: (failure: Failure) => void) => void;
  /** Show a refusal the client found itself. */
  readonly fail: (failure: Failure) => void;
}

interface Ran {
  readonly scope: string;
  readonly failure: Failure | null;
  readonly busy: boolean;
}

/**
 * Writes and one-off requests. `scope` names the inputs the request belongs to.
 * The hook never touches the form, so what the person typed stays.
 */
export function useAction(scope = ""): Action {
  const [ran, setRan] = useState<Ran>({ scope, failure: null, busy: false });
  const latest = useRef(scope);
  const open = useRef(false);
  const pending = useRef<string | null>(null);
  useLayoutEffect(() => {
    latest.current = scope;
  }, [scope]);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  const run = useCallback(<T,>(
    work: () => Promise<T | Failure>,
    done: (value: T) => void,
    failed?: (failure: Failure) => void,
  ) => {
    const started = latest.current;
    if (pending.current === started) {
      return;
    }
    pending.current = started;
    setRan({ scope: started, failure: null, busy: true });
    void work().catch(() => OFFLINE).then((result) => {
      pending.current = pending.current === started ? null : pending.current;
      if (!open.current || latest.current !== started) {
        return;
      }
      const failure = isFailure(result) ? result : null;
      setRan({ scope: started, failure, busy: false });
      if (isFailure(result)) {
        failed?.(result);
      } else {
        done(result);
      }
    });
  }, []);
  const fail = useCallback((failure: Failure) => {
    setRan({ scope: latest.current, failure, busy: false });
  }, []);
  const current = ran.scope === scope;
  return { failure: current ? ran.failure : null, busy: current && ran.busy, run, fail };
}

/** `value` once it has stopped changing for `delay` milliseconds. */
export function useDebounced(value: string, delay: number): string {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const handle = setTimeout(() => { setSettled(value); }, delay);
    return () => {
      clearTimeout(handle);
    };
  }, [value, delay]);
  return settled;
}
