import type { Client } from "openapi-fetch";

import {
  readAdults,
  readJoint,
  readMember,
  type Adult,
  type JointReport,
  type MemberReport,
  type ReportWindow,
} from "../domain/household.ts";
import { problemCode } from "./errors.ts";
import type { paths } from "../generated/schema.ts";

/** What Conjunta and Pessoal ask the engine to do. Neither call registers a line. */
export interface HouseholdActions {
  readonly loadJoint: (window: ReportWindow) => Promise<JointReport | { readonly code: string }>;
  readonly loadAdults: () => Promise<{ readonly adults: readonly Adult[] } | { readonly code: string }>;
  readonly loadMember: (id: string, window: ReportWindow) => Promise<MemberReport | { readonly code: string }>;
}

/** Engine calls for the joint and member reports. */
export function householdActions(api: Client<paths>): HouseholdActions {
  return {
    loadJoint: (window) => loadJoint(api, window),
    loadAdults: () => loadAdults(api),
    loadMember: (id, window) => loadMember(api, id, window),
  };
}

/** Read joint totals. The request always uses corrected mode. */
export async function loadJoint(
  api: Client<paths>,
  window: ReportWindow,
): Promise<JointReport | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/joint", { params: { query: query(window) } });
  return readReport(report, readJoint);
}

/** Read the adults the Pessoal list can open. */
export async function loadAdults(
  api: Client<paths>,
): Promise<{ readonly adults: readonly Adult[] } | { readonly code: string }> {
  const page = await api.GET("/api/v1/members", { params: { query: { limit: 200 } } });
  if (!page.response.ok) {
    return { code: problemCode(page.data) };
  }
  const adults = readAdults(page.data);
  if (adults === null) {
    return { code: "invalid_body" };
  }
  return { adults };
}

/** Read one adult. The request always uses corrected mode. */
export async function loadMember(
  api: Client<paths>,
  id: string,
  window: ReportWindow,
): Promise<MemberReport | { readonly code: string }> {
  const report = await api.GET("/api/v1/reports/members/{member_id}", {
    params: { path: { member_id: id }, query: query(window) },
  });
  return readReport(report, readMember);
}

function query(window: ReportWindow): { from: string; to: string; group: ReportWindow["group"]; mode: "corrected" } {
  return { from: window.from, to: window.to, group: window.group, mode: "corrected" };
}

function readReport<T>(
  report: { readonly response: Response; readonly data?: unknown },
  read: (value: unknown) => T | null,
): T | { readonly code: string } {
  if (!report.response.ok) {
    return { code: problemCode(report.data) };
  }
  const body = read(report.data);
  if (body === null) {
    return { code: "invalid_body" };
  }
  return body;
}
