import common from "./common.json" with { type: "json" };
import cash from "./cash.json" with { type: "json" };
import cashback from "./cashback.json" with { type: "json" };
import categories from "./categories.json" with { type: "json" };
import dashboard from "./dashboard.json" with { type: "json" };
import importPage from "./import.json" with { type: "json" };
import kit from "./kit.json" with { type: "json" };
import report from "./report.json" with { type: "json" };
import reports from "./reports.json" with { type: "json" };
import review from "./review.json" with { type: "json" };
import rules from "./rules.json" with { type: "json" };
import run from "./run.json" with { type: "json" };
import settings from "./settings.json" with { type: "json" };
import transactions from "./transactions.json" with { type: "json" };
import workbench from "./workbench.json" with { type: "json" };

/** One file for each page. The check in `audit.ts` keeps their sections apart. */
export const pages = {
  ...common,
  ...cash,
  ...cashback,
  ...categories,
  ...dashboard,
  ...importPage,
  ...kit,
  ...report,
  ...reports,
  ...review,
  ...rules,
  ...run,
  ...settings,
  ...transactions,
  ...workbench,
};
