/** One accepted upload kind. */
export type FileKind = "pdf" | "csv" | "xls" | "xlsx";

/** The largest file the wizard will send. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Counts from a staged upload. Nothing has been registered. */
export interface BatchSummary {
  readonly id: string;
  readonly pending: number;
  readonly skipped: number;
  readonly possibleDuplicates: number;
  readonly fileName: string;
}

/** One history row. */
export interface HistoryRow {
  readonly id: string;
  readonly fileName: string;
  readonly accountName: string;
  readonly status: string;
  readonly pending: number;
  readonly lines: number;
  readonly createdAt: string;
}

/** A checking or card account the file can belong to. */
export interface AccountChoice {
  readonly id: string;
  readonly name: string;
}

/** A saved column mapping. */
export interface ProfileChoice {
  readonly id: string;
  readonly name: string;
}

/** Accounts, profiles, and recent uploads. */
export interface ImportCatalog {
  readonly accounts: readonly AccountChoice[];
  readonly profiles: readonly ProfileChoice[];
  readonly history: readonly HistoryRow[];
}

/** The wizard's choices. The file bytes stay outside this state. */
export interface WizardState {
  readonly step: "select" | "mapping" | "staged";
  readonly fileName: string | null;
  readonly fileSize: number | null;
  readonly kind: FileKind | null;
  readonly accountId: string | null;
  readonly profileId: string | null;
  readonly error: string | null;
  readonly batch: BatchSummary | null;
}

/** What the form can do. */
export type WizardEvent =
  | { readonly type: "pick"; readonly name: string; readonly size: number }
  | { readonly type: "account"; readonly id: string }
  | { readonly type: "profile"; readonly id: string }
  | { readonly type: "map" }
  | { readonly type: "profileSaved"; readonly id: string }
  | { readonly type: "staged"; readonly batch: BatchSummary }
  | { readonly type: "fail"; readonly code: string }
  | { readonly type: "reset" };

/** A profile the engine can store. The upload still uses the account parser. */
export interface ProfileDraft {
  readonly code: string;
  readonly name: string;
  readonly parser: "generic_csv";
  readonly options: {
    readonly date: string;
    readonly description: string;
    readonly amount: string;
    readonly decimal: string;
    readonly sign: string;
  };
  readonly account_id: string;
}

/** Empty choices. */
export function initialWizard(): WizardState {
  return {
    step: "select",
    fileName: null,
    fileSize: null,
    kind: null,
    accountId: null,
    profileId: null,
    error: null,
    batch: null,
  };
}

/** The extension, or null when the wizard cannot send that file. */
export function fileKind(name: string): FileKind | null {
  const ext = name.split(".").at(-1)?.toLowerCase() ?? "";
  if (ext === "pdf" || ext === "csv" || ext === "xls" || ext === "xlsx") {
    return ext;
  }
  return null;
}

/** Why a file is refused, or null when it can be sent. */
export function rejectFile(name: string, size: number): "kind" | "too_large" | null {
  if (fileKind(name) === null) {
    return "kind";
  }
  if (size < 0 || size > MAX_UPLOAD_BYTES) {
    return "too_large";
  }
  return null;
}

/** Apply one event. */
export function reduceWizard(state: WizardState, event: WizardEvent): WizardState {
  if (event.type === "reset") {
    return initialWizard();
  }
  if (event.type === "pick") {
    return applyPick(state, event.name, event.size);
  }
  return applyChoice(state, event);
}

/** A CSV with no saved profile must collect a mapping before upload. */
export function needsMapping(state: WizardState, profileCount: number): boolean {
  return state.step === "select" && state.kind === "csv" && state.profileId === null && profileCount === 0 && state.error === null;
}

/** Upload is allowed once the account and a usable file are chosen. */
export function canUpload(state: WizardState, profileCount: number): boolean {
  if (state.step !== "select" || state.accountId === null || state.kind === null || state.error !== null) {
    return false;
  }
  return !needsMapping(state, profileCount);
}

/** Review opens the inbox for this batch. Nothing is registered here. */
export function reviewHref(batchId: string): string {
  return `/review?batch=${encodeURIComponent(batchId)}`;
}

/** True on the import screen, including its history. */
export function isImportPath(path: string): boolean {
  return path === "/import" || path.startsWith("/import/");
}

/** The history table, not the upload form. */
export function isHistoryPath(path: string): boolean {
  return path === "/import/history";
}

/** Profile name stored with a mapping. A missing file name uses the account code. */
export function mappingName(fileName: string | null, accountId: string): string {
  if (fileName === null || fileName.length === 0) {
    return profileCode(accountId);
  }
  return fileName;
}

/** A profile code derived from the account id. */
export function profileCode(accountId: string): string {
  const hex = accountId.toLowerCase().replace(/[^a-z0-9]/gu, "").slice(0, 8);
  return `p${hex.padEnd(8, "0")}`;
}

/** The notice key for a local refusal. API codes use the errors catalog. */
export function noticeKey(code: string | null): "import.too_large" | "import.kind" | null {
  if (code === "too_large") {
    return "import.too_large";
  }
  if (code === "kind") {
    return "import.kind";
  }
  return null;
}

function applyPick(state: WizardState, name: string, size: number): WizardState {
  const reason = rejectFile(name, size);
  if (reason !== null) {
    return { ...state, fileName: null, fileSize: size, kind: null, error: reason, step: "select", batch: null };
  }
  return {
    ...state,
    fileName: name,
    fileSize: size,
    kind: fileKind(name),
    error: null,
    step: "select",
    batch: null,
  };
}

function applyChoice(state: WizardState, event: Exclude<WizardEvent, { type: "pick" | "reset" }>): WizardState {
  if (event.type === "account") {
    return { ...state, accountId: event.id, error: null };
  }
  if (event.type === "profile") {
    return { ...state, profileId: event.id, error: null };
  }
  if (event.type === "map") {
    return { ...state, step: "mapping", error: null };
  }
  if (event.type === "profileSaved") {
    return { ...state, profileId: event.id, step: "select", error: null };
  }
  if (event.type === "staged") {
    return { ...state, step: "staged", batch: event.batch, error: null };
  }
  return { ...state, error: event.code };
}
