import type { Client } from "openapi-fetch";

import { categoryIds, readDashboard, type Dashboard } from "../domain/dashboard.ts";
import { dataOf, firstFailure, outcome, unreadable, type Failure } from "./outcome.ts";
import type { paths } from "../generated/schema.ts";

/** What the dashboard asks the engine to do. It does not register a line. */
export interface DashboardActions {
  readonly load: (month: string) => Promise<DashboardBundle | Failure>;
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
export async function loadDashboard(api: Client<paths>, month: string): Promise<DashboardBundle | Failure> {
  const report = await outcome(api.GET("/api/v1/reports/dashboard", { params: { query: { month } } }));
  const categories = await outcome(api.GET("/api/v1/categories", { params: { query: { limit: 200 } } }));
  const failed = firstFailure(report, categories);
  if (failed !== null) {
    return failed;
  }
  const dashboard = readDashboard(dataOf(report));
  if (dashboard === null) {
    return unreadable();
  }
  return { dashboard, categoryIds: categoryIds(dataOf(categories)) };
}
