import type { Client } from "openapi-fetch";

import { csrfHeader } from "./client.ts";
import { problemCode } from "./errors.ts";
import { catalogFrom, readBatch, readProfileId } from "../domain/importRead.ts";
import type { ImportCatalog, ProfileDraft } from "../domain/importWizard.ts";
import type { ImportActions } from "../ui/ImportScreen.tsx";
import type { paths } from "../generated/schema.ts";

type UploadBody = {
  readonly code: string;
} | {
  readonly batchId: string;
  readonly pending: number;
  readonly skipped: number;
  readonly possibleDuplicates: number;
};

/** Engine calls for the wizard. An upload is staged and is not registered. */
export function importActions(api: Client<paths>, cookie = () => document.cookie): ImportActions {
  return {
    load: () => loadCatalog(api),
    upload: (accountId, file) => uploadFile(cookie(), accountId, file),
    saveProfile: (draft) => saveProfile(api, draft),
    revert: (batchId) => revertBatch(api, batchId),
  };
}

/** Read the three lists. Missing payloads become empty lists. */
export async function loadCatalog(api: Client<paths>): Promise<ImportCatalog> {
  const accounts = await api.GET("/api/v1/accounts");
  const profiles = await api.GET("/api/v1/import-profiles");
  const history = await api.GET("/api/v1/imports");
  return catalogFrom(accounts.data, profiles.data, history.data);
}

/** Stage one file. The response counts are not a registration. */
export async function uploadFile(cookie: string, accountId: string, file: File): Promise<UploadBody> {
  const form = new FormData();
  form.set("account_id", accountId);
  form.set("file", file, file.name);
  const headers = new Headers();
  const token = csrfHeader("POST", "/api/v1/imports", cookie);
  if (token !== null) {
    headers.set("X-CSRF-Token", token);
  }
  const response = await fetch(new URL("/api/v1/imports", window.location.origin), {
    method: "POST",
    body: form,
    credentials: "same-origin",
    headers,
  });
  return uploadBody(response.status, await readJson(response), file.name);
}

/** Store a CSV mapping. */
export async function saveProfile(
  api: Client<paths>,
  draft: ProfileDraft,
): Promise<{ readonly code: string } | { readonly id: string }> {
  const sent = await api.POST("/api/v1/import-profiles", { body: draft });
  const id = readProfileId(sent.data);
  if (sent.response.ok && id !== null) {
    return { id };
  }
  return { code: problemCode(sent.data) };
}

/** Discard one batch. */
export async function revertBatch(
  api: Client<paths>,
  batchId: string,
): Promise<{ readonly code: string } | null> {
  const sent = await api.POST("/api/v1/imports/{batch_id}:revert", { params: { path: { batch_id: batchId } } });
  if (sent.response.ok) {
    return null;
  }
  return { code: problemCode(sent.data) };
}

/** Map an upload response onto the wizard's counts. */
export function uploadBody(status: number, body: unknown, fileName: string): UploadBody {
  const batch = readBatch(body, fileName);
  if (status === 201 && batch !== null) {
    return {
      batchId: batch.id,
      pending: batch.pending,
      skipped: batch.skipped,
      possibleDuplicates: batch.possibleDuplicates,
    };
  }
  return { code: problemCode(body) };
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
