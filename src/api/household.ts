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
import { outcome, parsed, type Failure } from "./outcome.ts";
import type { paths } from "../generated/schema.ts";

/** What Conjunta and Pessoal ask the engine to do. Neither call registers a line. */
export interface HouseholdActions {
  readonly loadJoint: (window: ReportWindow) => Promise<JointReport | Failure>;
  readonly loadAdults: () => Promise<{ readonly adults: readonly Adult[] } | Failure>;
  readonly loadMember: (id: string, window: ReportWindow) => Promise<MemberReport | Failure>;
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
export async function loadJoint(api: Client<paths>, window: ReportWindow): Promise<JointReport | Failure> {
  return parsed(await outcome(api.GET("/api/v1/reports/joint", { params: { query: query(window) } })), readJoint);
}

/** Read the adults the Pessoal list can open. */
export async function loadAdults(api: Client<paths>): Promise<{ readonly adults: readonly Adult[] } | Failure> {
  const page = await outcome(api.GET("/api/v1/members", { params: { query: { limit: 200 } } }));
  return parsed(page, (data) => {
    const adults = readAdults(data);
    return adults === null ? null : { adults };
  });
}

/** Read one adult. The request always uses corrected mode. */
export async function loadMember(
  api: Client<paths>,
  id: string,
  window: ReportWindow,
): Promise<MemberReport | Failure> {
  return parsed(await outcome(api.GET("/api/v1/reports/members/{member_id}", {
    params: { path: { member_id: id }, query: query(window) },
  })), readMember);
}

function query(window: ReportWindow): { from: string; to: string; group: ReportWindow["group"]; mode: "corrected" } {
  return { from: window.from, to: window.to, group: window.group, mode: "corrected" };
}
