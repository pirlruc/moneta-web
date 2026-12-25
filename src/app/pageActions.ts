import type { Client } from "openapi-fetch";

import { dashboardActions } from "../api/dashboard.ts";
import { extraActions } from "../api/extra.ts";
import { householdActions } from "../api/household.ts";
import { importActions } from "../api/imports.ts";
import { ledgerActions } from "../api/ledger.ts";
import { runActions } from "../api/reclassify.ts";
import { reviewActions } from "../api/review.ts";
import { editorActions } from "../api/ruleEditor.ts";
import { rulesActions } from "../api/rules.ts";
import { taxonomyActions } from "../api/taxonomy.ts";
import { benchActions } from "../api/workbench.ts";
import type { paths } from "../generated/schema.ts";

/** The engine calls of every page. Build once for each client. */
export function pageActions(api: Client<paths>) {
  return {
    dashboard: dashboardActions(api),
    extra: extraActions(api),
    household: householdActions(api),
    importing: importActions(api),
    ledger: ledgerActions(api),
    reviewing: reviewActions(api),
    rules: rulesActions(api),
    editor: editorActions(api),
    runs: runActions(api),
    bench: benchActions(api),
    taxonomy: taxonomyActions(api),
  };
}

export type PageActions = ReturnType<typeof pageActions>;
