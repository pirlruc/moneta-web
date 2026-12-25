/** The fields a condition can read. */
export const FIELD_LIST = ["description", "merchant", "amount", "sign"] as const;

/** How far back a test of the rule looks. */
export const PERIODS = ["3m", "12m", "24m", "all"] as const;

/** The text of each operator. */
export const OP_KEYS = {
  contains: "rule.op_contains",
  equals: "rule.op_equals",
  starts_with: "rule.op_starts_with",
  ends_with: "rule.op_ends_with",
  regex: "rule.op_regex",
  eq: "rule.op_eq",
  lt: "rule.op_lt",
  lte: "rule.op_lte",
  gt: "rule.op_gt",
  gte: "rule.op_gte",
  between: "rule.op_between",
  is: "rule.op_is",
} as const;
