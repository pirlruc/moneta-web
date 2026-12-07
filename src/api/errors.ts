/** A problem response the UI can map to `errors.<code>`. */
export interface ApiError {
  readonly status: number;
  readonly code: string;
}

/** Stable problem `code`, or `unknown` when the body has none. */
export function problemCode(value: unknown): string {
  if (typeof value !== "object" || value === null || !("code" in value)) {
    return "unknown";
  }
  const code: unknown = value.code;
  if (typeof code !== "string" || code.length === 0) {
    return "unknown";
  }
  return code;
}

/** Read RFC 9457 `code` from a response. A body that is not JSON uses `unknown`. */
export async function apiError(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return { status: response.status, code: problemCode(body) };
}
