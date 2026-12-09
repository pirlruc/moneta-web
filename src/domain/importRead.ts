import type {
  AccountChoice,
  BatchSummary,
  HistoryRow,
  ImportCatalog,
  ProfileChoice,
} from "./importWizard.ts";

function record(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function num(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return 0;
  }
  return value;
}

function rows(value: unknown): readonly Record<string, unknown>[] {
  const body = record(value);
  if (body === null || !Array.isArray(body.items)) {
    return [];
  }
  const found: Record<string, unknown>[] = [];
  for (const item of body.items) {
    const row = record(item);
    if (row !== null && typeof row.id === "string") {
      found.push(row);
    }
  }
  return found;
}

/** Accounts from a list payload. */
function readAccounts(value: unknown): readonly AccountChoice[] {
  return rows(value).map((row) => ({ id: text(row.id), name: text(row.name) }));
}

/** Profiles from a list payload. */
function readProfiles(value: unknown): readonly ProfileChoice[] {
  return rows(value).map((row) => ({ id: text(row.id), name: text(row.name) }));
}

/** History rows from a list payload. */
function readHistory(value: unknown): readonly HistoryRow[] {
  return rows(value).map((row) => ({
    id: text(row.id),
    fileName: text(row.file_name),
    accountName: text(row.account_name),
    status: text(row.status),
    pending: num(row.pending),
    lines: num(row.lines),
    createdAt: text(row.created_at),
  }));
}

/** The three lists the wizard shows. */
export function catalogFrom(accounts: unknown, profiles: unknown, history: unknown): ImportCatalog {
  return {
    accounts: readAccounts(accounts),
    profiles: readProfiles(profiles),
    history: readHistory(history),
  };
}

/** The staged counts, or null when the body has no id. */
export function readBatch(value: unknown, fileName: string): BatchSummary | null {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || body.id.length === 0) {
    return null;
  }
  return {
    id: body.id,
    pending: num(body.pending),
    skipped: num(body.skipped),
    possibleDuplicates: num(body.possible_duplicates),
    fileName,
  };
}

/** The new profile id, or null. */
export function readProfileId(value: unknown): string | null {
  const body = record(value);
  if (body === null || typeof body.id !== "string" || body.id.length === 0) {
    return null;
  }
  return body.id;
}
