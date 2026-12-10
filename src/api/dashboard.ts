import type { Client } from "openapi-fetch";

import { categoryIds, readDashboard, type Dashboard } from "../domain/dashboard.ts";
import { problemCode } from "./errors.ts";
import type { paths } from "../generated/schema.ts";

/** What the dashboard asks the engine to do. It does not register a line. */
export interface DashboardActions {
  readonly load: (month: string) => Promise<DashboardBundle | { readonly code: string }>;
}

/** One month and the category ids a bar can filter by. */
export interface DashboardBundle {
  readonly dashboard: Dashboard;
  readonly categoryIds: Readonly<Record<string, string>>;
}

/** Engine calls for the dashboard. */
export function dashboardActions(api: Client<paths>): DashboardActions {
  return { load: (month) => loadDashboard(api, month) };
}

/** Read one month. Pending rows stay out of the totals. */
export async function loadDashboard(api: Client<paths>, month: string): Promise<DashboardBundle | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/dashboard", { params: { query: { month } } });
  const categories = await api.GET("/api/v1/categories", { params: { query: { limit: 200 } } });
  const refused = firstProblem([report, categories]);
  if (refused !== null) {
    return { code: refused };
  }
  const dashboard = readDashboard(report.data);
  if (dashboard === null) {
    return { code: "invalid_body" };
  }
  return { dashboard, categoryIds: categoryIds(categories.data) };
}

function firstProblem(sent: readonly { readonly response: Response; readonly data?: unknown }[]): string | null {
  for (const item of sent) {
    if (!item.response.ok) {
      return problemCode(item.data);
    }
  }
  return null;
}
