import type errors from "./pt-PT/errors.json";
import type format from "./pt-PT/format.json";
import type { pages } from "./pt-PT/index.ts";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof pages;
      errors: typeof errors;
      format: typeof format;
    };
  }
}
