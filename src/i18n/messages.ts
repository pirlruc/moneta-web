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
} as const;

type ErrorKey = (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS];

function isErrorCode(code: string): code is keyof typeof ERROR_KEYS {
  return Object.hasOwn(ERROR_KEYS, code);
}

/** Map a problem `code` onto the `errors` namespace. */
export function errorText(instance: i18n, code: string): string {
  const key: ErrorKey = isErrorCode(code) ? ERROR_KEYS[code] : ERROR_KEYS.unknown;
  return instance.t(key);
}
