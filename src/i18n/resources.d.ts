import type common from "./pt-PT/common.json";
import type errors from "./pt-PT/errors.json";
import type format from "./pt-PT/format.json";
import type kit from "./pt-PT/kit.json";
import type rules from "./pt-PT/rules.json";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof common & typeof kit;
      errors: typeof errors;
      rules: typeof rules;
      format: typeof format;
    };
  }
}
