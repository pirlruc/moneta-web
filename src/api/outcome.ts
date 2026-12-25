/** One rejected field of a problem body. */
interface FieldIssue {
  readonly pointer: string;
  readonly code: string;
}

/** The server answered and said no. `body` holds the problem document, or null. */
export interface Refused {
  readonly kind: "refused";
  readonly status: number;
  readonly code: string;
  readonly fields: readonly FieldIssue[];
  readonly body: unknown;
  /** Seconds the server asked the client to wait, from `Retry-After`. */
  readonly retryAfter?: number;
}

/** No answer arrived. */
export interface Offline {
  readonly kind: "offline";
  readonly status: 0;
  readonly code: "offline";
  readonly fields: readonly FieldIssue[];
  readonly body: null;
}

export type Failure = Refused | Offline;

/** What every call to the engine turns into. */
export type Outcome<T> = { readonly kind: "ok"; readonly status: number; readonly data: T } | Failure;

/** The shape openapi-fetch resolves to. Only this module reads it. */
interface Sent<T> {
  readonly data?: T;
  readonly error?: unknown;
  readonly response: Response;
}

export const OFFLINE: Offline = { kind: "offline", status: 0, code: "offline", fields: [], body: null };

/** A refusal built from a problem body. A body without a `code` uses `unknown`. */
export function refused(status: number, code: string, body: unknown = null): Refused {
  return { kind: "refused", status, code, fields: fieldsOf(body), body };
}

/** A success the client cannot read, or a form the client will not send. */
export function unreadable(status = 200): Refused {
  return refused(status, "invalid_body");
}

export function isFailure(value: unknown): value is Failure {
  return typeof value === "object" && value !== null && "kind" in value
    && (value.kind === "refused" || value.kind === "offline");
}

/**
 * Settle one openapi-fetch call. A refused body arrives in `error`, not in
 * `data`. A rejected fetch is offline. A success that is not the declared
 * format is `invalid_body`. The returned promise does not reject.
 */
export async function outcome<T>(call: Promise<Sent<T>>): Promise<Outcome<T>> {
  try {
    const sent = await call;
    const status = sent.response.status;
    if (!sent.response.ok) {
      return { ...refused(status, problemCode(sent.error), sent.error ?? null), ...waitOf(sent.response) };
    }
    return { kind: "ok", status, data: sent.data as T };
  } catch (error) {
    return error instanceof SyntaxError ? unreadable() : OFFLINE;
  }
}

/** The first failure among several reads, or null. */
export function firstFailure(...all: readonly Outcome<unknown>[]): Failure | null {
  return all.find(isFailure) ?? null;
}

/** The data of a success. A failure has none. */
export function dataOf<T>(value: Outcome<T>): T | undefined {
  return value.kind === "ok" ? value.data : undefined;
}

/** Parse a success with `read`. A shape `read` rejects is `invalid_body`. */
export function parsed<T>(value: Outcome<unknown>, read: (data: unknown) => T | null): T | Failure {
  if (value.kind !== "ok") {
    return value;
  }
  return read(value.data) ?? unreadable(value.status);
}

/** Null on success, for calls whose body the client does not use. */
export function failureOf(value: Outcome<unknown>): Failure | null {
  return value.kind === "ok" ? null : value;
}

/** The engine sends whole seconds. A date or anything else is ignored. */
function waitOf(response: Response): { retryAfter?: number } {
  const value = response.headers.get("Retry-After") ?? "";
  return /^[1-9]\d*$/u.test(value) ? { retryAfter: Number(value) } : {};
}

function problemCode(body: unknown): string {
  const code = property(body, "code");
  return typeof code === "string" && code.length > 0 ? code : "unknown";
}

function fieldsOf(body: unknown): readonly FieldIssue[] {
  const errors = property(body, "errors");
  if (!Array.isArray(errors)) {
    return [];
  }
  return errors.flatMap(fieldOf);
}

function fieldOf(value: unknown): FieldIssue[] {
  const pointer = property(value, "pointer");
  if (typeof pointer !== "string") {
    return [];
  }
  return [{ pointer, code: problemCode(value) }];
}

function property(value: unknown, key: string): unknown {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  return Object.fromEntries(Object.entries(value))[key];
}
