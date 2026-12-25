import type { i18n } from "i18next";

const ERROR_KEYS = {
  body_too_large: "errors:body_too_large",
  conflict: "errors:conflict",
  csrf_mismatch: "errors:csrf_mismatch",
  csrf_required: "errors:csrf_required",
  database_unavailable: "errors:database_unavailable",
  disabled: "errors:disabled",
  invalid_body: "errors:invalid_body",
  invalid_credentials: "errors:invalid_credentials",
  invalid_cursor: "errors:invalid_cursor",
  internal_error: "errors:internal_error",
  locked: "errors:locked",
  merge_self: "errors:merge_self",
  migrations_pending: "errors:migrations_pending",
  not_found: "errors:not_found",
  password_is_username: "errors:password_is_username",
  rate_limited: "errors:rate_limited",
  same_category: "errors:same_category",
  share_sum: "errors:share_sum",
  unauthenticated: "errors:unauthenticated",
  unknown: "errors:unknown",
  allocation_sum_mismatch: "errors:allocation_sum_mismatch",
  attestation_mismatch: "errors:attestation_mismatch",
  empty: "errors:empty",
  scope_required: "errors:scope_required",
  sign: "errors:sign",
  proposal_changed: "errors:proposal_changed",
  group_incomplete: "errors:group_incomplete",
  cash_account_required: "errors:cash_account_required",
  referenced_by_rules: "errors:referenced_by_rules",
  ruleset_changed: "errors:ruleset_changed",
  rule_order_invalid: "errors:rule_order_invalid",
  rule_reference_invalid: "errors:rule_reference_invalid",
  rule_invalid: "errors:rule_invalid",
  invalid_regex: "errors:invalid_regex",
  rule_version_conflict: "errors:rule_version_conflict",
  preview_stale: "errors:preview_stale",
  precondition_required: "errors:precondition_required",
  offline: "errors:offline",
  unknown_status: "errors:unknown_status",
  already_imported: "errors:already_imported",
  edited_after_confirm: "errors:edited_after_confirm",
  bad_amount: "errors:bad_amount",
  bad_date: "errors:bad_date",
  busy: "errors:busy",
  encrypted_pdf: "errors:encrypted_pdf",
  header_missing: "errors:header_missing",
  layout_unrecognized: "errors:layout_unrecognized",
  no_text_layer: "errors:no_text_layer",
  parser_unavailable: "errors:parser_unavailable",
  timeout: "errors:timeout",
  too_large: "errors:too_large",
  unsupported_type: "errors:unsupported_type",
} as const;

function isErrorCode(code: string): code is keyof typeof ERROR_KEYS {
  return Object.hasOwn(ERROR_KEYS, code);
}

interface Shown {
  readonly code: string;
  readonly status?: number;
  readonly retryAfter?: number;
}

/** A proxy answers some refusals itself, without a problem body. */
const STATUS_CODES = new Map([[413, "body_too_large"]]);

/**
 * Map a failure, or a bare problem `code`, onto the `errors` namespace. A code
 * this client does not know still names the HTTP status. A `Retry-After` adds
 * how long to wait.
 */
export function errorText(instance: i18n, failure: string | Shown): string {
  const shown = typeof failure === "string" ? { code: failure } : failure;
  const text = messageOf(instance, shown);
  return shown.retryAfter === undefined ? text : `${text} ${waitText(instance, shown.retryAfter)}`;
}

function messageOf(instance: i18n, { code, status = 0 }: Shown): string {
  const known = code === "unknown" ? STATUS_CODES.get(status) ?? code : code;
  if (isErrorCode(known) && known !== "unknown") {
    return instance.t(ERROR_KEYS[known]);
  }
  if (status > 0) {
    return instance.t("errors:unknown_status", { status });
  }
  return instance.t(ERROR_KEYS.unknown);
}

function waitText(instance: i18n, seconds: number): string {
  return seconds < 60
    ? instance.t("errors:retry_in_seconds", { count: seconds })
    : instance.t("errors:retry_in_minutes", { count: Math.ceil(seconds / 60) });
}
