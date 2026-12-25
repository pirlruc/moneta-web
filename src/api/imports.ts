import type { Client } from "openapi-fetch";

import { revertCounts, type Reverted } from "./nextContract.ts";
import { dataOf, firstFailure, isFailure, outcome, parsed, type Failure } from "./outcome.ts";
import { catalogFrom, readBatch, readProfileId } from "../domain/importRead.ts";
import type { ImportCatalog, ProfileDraft } from "../domain/importWizard.ts";
import type { ImportActions } from "../ui/ImportScreen.tsx";
import type { paths } from "../generated/schema.ts";

type Staged = {
  readonly batchId: string;
  readonly pending: number;
  readonly skipped: number;
  readonly possibleDuplicates: number;
};

/** Engine calls for the wizard. An upload is staged and is not registered. */
export function importActions(api: Client<paths>): ImportActions {
  return {
    load: () => loadCatalog(api),
    upload: (accountId, file) => uploadFile(api, accountId, file),
    saveProfile: (draft) => saveProfile(api, draft),
    revert: (batchId) => revertBatch(api, batchId),
  };
}

/** Read the three lists. */
export async function loadCatalog(api: Client<paths>): Promise<ImportCatalog | Failure> {
  const accounts = await outcome(api.GET("/api/v1/accounts"));
  const profiles = await outcome(api.GET("/api/v1/import-profiles"));
  const history = await outcome(api.GET("/api/v1/imports"));
  return firstFailure(accounts, profiles, history)
    ?? catalogFrom(dataOf(accounts), dataOf(profiles), dataOf(history));
}

/**
 * Stage one file. The response counts are not a registration. The engine
 * document declares no body, so the form is handed to the serializer as is.
 */
export async function uploadFile(api: Client<paths>, accountId: string, file: File): Promise<Staged | Failure> {
  const form = new FormData();
  form.set("account_id", accountId);
  form.set("file", file, file.name);
  const sent = await outcome(api.POST("/api/v1/imports", { body: form as never, bodySerializer: () => form }));
  return parsed(sent, (data) => stagedOf(data, file.name));
}

/** Store a CSV mapping. */
export async function saveProfile(
  api: Client<paths>,
  draft: ProfileDraft,
): Promise<{ readonly id: string } | Failure> {
  const sent = await outcome(api.POST("/api/v1/import-profiles", { body: draft }));
  return parsed(sent, (data) => {
    const id = readProfileId(data);
    return id === null ? null : { id };
  });
}

/** Discard one batch. */
export async function revertBatch(api: Client<paths>, batchId: string): Promise<Reverted | Failure> {
  const sent = await outcome(api.POST("/api/v1/imports/{batch_id}:revert", { params: { path: { batch_id: batchId } } }));
  return isFailure(sent) ? sent : revertCounts(sent.data);
}

function stagedOf(body: unknown, fileName: string): Staged | null {
  const batch = readBatch(body, fileName);
  if (batch === null) {
    return null;
  }
  return {
    batchId: batch.id,
    pending: batch.pending,
    skipped: batch.skipped,
    possibleDuplicates: batch.possibleDuplicates,
  };
}
