import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";

import { reportValue } from "../app/actions.ts";
import type { Reverted } from "../api/nextContract.ts";
import type { Failure } from "../api/outcome.ts";
import { useAction, useLoad } from "./remote.ts";
import { Alert, Reloaded, Waiting } from "./Remote.tsx";
import {
  canUpload,
  initialWizard,
  isHistoryPath,
  mappingName,
  needsMapping,
  noticeKey,
  profileCode,
  reduceWizard,
  reviewHref,
  type ImportCatalog,
  type ProfileDraft,
  type WizardEvent,
  type WizardState,
} from "../domain/importWizard.ts";

const IMPORT = "import";
const FAILURE = "import-failure";
const HISTORY_NOTICE = "import-history-notice";

const decimalComma = "comma";
const decimalDot = "dot";

/** What the screen asks the engine to do. None of these register a line. */
export interface ImportActions {
  readonly load: () => Promise<ImportCatalog | Failure>;
  readonly upload: (accountId: string, file: File) => Promise<Failure | { readonly batchId: string; readonly pending: number; readonly skipped: number; readonly possibleDuplicates: number }>;
  readonly saveProfile: (draft: ProfileDraft) => Promise<Failure | { readonly id: string }>;
  readonly revert: (batchId: string) => Promise<Failure | Reverted>;
}

/** Upload form and import history. Confirmation happens on Review. */
export function ImportScreen({
  path,
  actions,
  onNavigate,
}: {
  readonly path: string;
  readonly actions: ImportActions;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const read = useCallback(() => actions.load(), [actions]);
  const loaded = useLoad(read);
  const catalog = loaded.value;
  const [wizard, setWizard] = useState(initialWizard);
  const [file, setFile] = useState<File | null>(null);
  const [revertId, setRevertId] = useState<string | null>(null);
  const sending = useAction([wizard.step, wizard.accountId, wizard.profileId, wizard.fileName].join("\n"));
  const reverting = useAction();
  const [reverted, setReverted] = useState<Reverted | null>(null);
  if (catalog === null) {
    return <Waiting prefix={IMPORT} failure={loaded.failure} onRetry={loaded.reload} />;
  }
  if (isHistoryPath(path)) {
    return (
      <>
        <Reloaded prefix={IMPORT} load={loaded} />
        <HistoryTable
          catalog={catalog}
          revertId={revertId}
          onRevert={setRevertId}
          notice={reverting.failure}
          reverted={reverted}
          onConfirm={(id) => {
            setReverted(null);
            reverting.run(() => actions.revert(id), (result) => {
              setReverted(result);
              setRevertId(null);
              loaded.reload();
            }, () => { setRevertId(null); });
          }}
          onNavigate={onNavigate}
        />
      </>
    );
  }
  const upload = () => {
    if (file === null || wizard.accountId === null) {
      return;
    }
    const accountId = wizard.accountId;
    sending.run(() => actions.upload(accountId, file), (result) => {
      setWizard(reduceWizard(wizard, staged(result, file.name)));
    });
  };
  return (
    <>
      <Reloaded prefix={IMPORT} load={loaded} />
      <SendingFailure failure={sending.failure} onRetry={wizard.step === "mapping" ? null : upload} />
      <Wizard
        catalog={catalog}
        wizard={wizard}
        notice={noticeOf(wizard.error, t)}
        onFile={(next) => {
          setFile(next);
          setWizard(reduceWizard(wizard, picked(next)));
        }}
        onAccount={(id) => { setWizard(reduceWizard(wizard, { type: "account", id })); }}
        onProfile={(id) => { setWizard(reduceWizard(wizard, { type: "profile", id })); }}
        onMap={() => { setWizard(reduceWizard(wizard, { type: "map" })); }}
        onBack={() => { setWizard(reduceWizard(wizard, { type: "reset" })); }}
        onUpload={upload}
        onSave={(draft) => {
          sending.run(() => actions.saveProfile(draft), (result) => {
            setWizard(reduceWizard(wizard, { type: "profileSaved", id: result.id }));
            loaded.replace({ ...catalog, profiles: [...catalog.profiles, { id: result.id, name: draft.name }] });
          });
        }}
        onNavigate={onNavigate}
      />
    </>
  );
}

/** Refusals that pass with time. The person decides when to send the file again. */
const PASSING = new Set(["busy", "parser_unavailable"]);

function SendingFailure({ failure, onRetry }: { readonly failure: Failure | null; readonly onRetry: (() => void) | null }) {
  const retry = onRetry !== null && failure !== null && PASSING.has(failure.code) ? { onRetry, retryTestId: "import-retry" } : {};
  return <Alert testId={FAILURE} failure={failure} {...retry} />;
}

function picked(next: File | null): WizardEvent {
  if (next === null) {
    return { type: "fail", code: "kind" };
  }
  return { type: "pick", name: next.name, size: next.size };
}

function noticeOf(code: string | null, t: (key: "import.too_large" | "import.kind") => string): string {
  const key = noticeKey(code);
  return key === null ? "" : t(key);
}

function staged(
  result: { readonly batchId: string; readonly pending: number; readonly skipped: number; readonly possibleDuplicates: number },
  fileName: string,
): WizardEvent {
  return {
    type: "staged",
    batch: {
      id: result.batchId,
      pending: result.pending,
      skipped: result.skipped,
      possibleDuplicates: result.possibleDuplicates,
      fileName,
    },
  };
}

function Wizard({
  catalog,
  wizard,
  notice,
  onFile,
  onAccount,
  onProfile,
  onMap,
  onBack,
  onUpload,
  onSave,
  onNavigate,
}: {
  readonly catalog: ImportCatalog;
  readonly wizard: WizardState;
  readonly notice: string;
  readonly onFile: (file: File | null) => void;
  readonly onAccount: (id: string) => void;
  readonly onProfile: (id: string) => void;
  readonly onMap: () => void;
  readonly onBack: () => void;
  readonly onUpload: () => void;
  readonly onSave: (draft: ProfileDraft) => void;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const staged = wizard.step === "staged" ? wizard.batch : null;
  if (staged !== null) {
    return <Staged batch={staged} onNavigate={onNavigate} />;
  }
  if (wizard.step === "mapping") {
    return <Mapping wizard={wizard} notice={notice} onBack={onBack} onSave={onSave} />;
  }
  return (
    <form className="import-form" data-testid="import-form">
      <p data-testid="import-notice">{notice}</p>
      <label>
        <span>{t("import.file")}</span>
        <input
          data-testid="import-file"
          type="file"
          onChange={(event) => { onFile(event.currentTarget.files?.item(0) ?? null); }}
        />
      </label>
      <label>
        <span>{t("import.account")}</span>
        <select data-testid="import-account" value={wizard.accountId ?? ""} onChange={reportValue(onAccount)}>
          <option value="">{t("import.none")}</option>
          {catalog.accounts.map((account) => (
            <option key={account.id} value={account.id}>{account.name}</option>
          ))}
        </select>
      </label>
      <label>
        <span>{t("import.profile")}</span>
        <select data-testid="import-profile" value={wizard.profileId ?? ""} onChange={reportValue(onProfile)}>
          <option value="">{t("import.none")}</option>
          {catalog.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>{profile.name}</option>
          ))}
        </select>
      </label>
      <a data-testid="import-history-link" href="/import/history" onClick={(event) => {
        event.preventDefault();
        onNavigate("/import/history");
      }}
      >
        {t("import.history")}
      </a>
      {needsMapping(wizard, catalog.profiles.length) ? (
        <button data-testid="import-map" type="button" onClick={onMap}>{t("import.mapping")}</button>
      ) : (
        <button
          data-testid="import-upload"
          type="button"
          disabled={!canUpload(wizard, catalog.profiles.length)}
          onClick={onUpload}
        >
          {t("import.upload")}
        </button>
      )}
    </form>
  );
}

function Mapping({
  wizard,
  notice,
  onBack,
  onSave,
}: {
  readonly wizard: WizardState;
  readonly notice: string;
  readonly onBack: () => void;
  readonly onSave: (draft: ProfileDraft) => void;
}) {
  const { t } = useTranslation();
  const [date, setDate] = useState("date");
  const [description, setDescription] = useState("description");
  const [amount, setAmount] = useState("amount");
  const [decimal, setDecimal] = useState(decimalComma);
  const accountId = wizard.accountId ?? "";
  return (
    <form className="import-form" data-testid="import-mapping">
      <p data-testid="import-notice">{notice}</p>
      <label>
        <span>{t("import.date")}</span>
        <input data-testid="import-date" value={date} onChange={reportValue(setDate)} />
      </label>
      <label>
        <span>{t("import.description")}</span>
        <input data-testid="import-description" value={description} onChange={reportValue(setDescription)} />
      </label>
      <label>
        <span>{t("import.amount")}</span>
        <input data-testid="import-amount" value={amount} onChange={reportValue(setAmount)} />
      </label>
      <label>
        <span>{t("import.decimal")}</span>
        <select data-testid="import-decimal" value={decimal} onChange={reportValue(setDecimal)}>
          <option value={decimalComma}>{t("import.decimal_comma")}</option>
          <option value={decimalDot}>{t("import.decimal_dot")}</option>
        </select>
      </label>
      <button data-testid="import-back" type="button" onClick={onBack}>{t("import.back")}</button>
      <button
        data-testid="import-save-profile"
        type="button"
        onClick={() => {
          onSave({
            code: profileCode(accountId),
            name: mappingName(wizard.fileName, accountId),
            parser: "generic_csv",
            options: { date, description, amount, decimal, sign: "signed" },
            account_id: accountId,
          });
        }}
      >
        {t("import.save_profile")}
      </button>
    </form>
  );
}

function Staged({
  batch,
  onNavigate,
}: {
  readonly batch: NonNullable<WizardState["batch"]>;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <section data-testid="import-staged">
      <p data-testid="import-not-registered">{t("import.not_registered")}</p>
      <p data-testid="import-pending">{t("import.pending", { count: batch.pending })}</p>
      <p data-testid="import-skipped">{t("import.skipped", { count: batch.skipped })}</p>
      <p data-testid="import-duplicates">{t("import.duplicates", { count: batch.possibleDuplicates })}</p>
      <button data-testid="import-review" type="button" onClick={() => { onNavigate(reviewHref(batch.id)); }}>
        {t("import.review")}
      </button>
      <button data-testid="import-later" type="button" onClick={() => { onNavigate("/import/history"); }}>
        {t("import.later")}
      </button>
    </section>
  );
}

function HistoryTable({
  catalog,
  revertId,
  notice,
  reverted,
  onRevert,
  onConfirm,
  onNavigate,
}: {
  readonly catalog: ImportCatalog;
  readonly revertId: string | null;
  readonly notice: Failure | null;
  readonly reverted: Reverted | null;
  readonly onRevert: (id: string | null) => void;
  readonly onConfirm: (id: string) => void;
  readonly onNavigate: (path: string) => void;
}) {
  const { t } = useTranslation();
  const rows = catalog.history.length === 0
    ? <p data-testid="import-empty">{t("import.empty")}</p>
    : (
      <table data-testid="import-history">
        <tbody>
          {catalog.history.map((row) => (
            <tr key={row.id}>
              <td>{row.fileName}</td>
              <td>{row.accountName}</td>
              <td>{row.status}</td>
              <td>{row.pending}</td>
              <td>
                <button data-testid={`import-continue-${row.id}`} type="button" onClick={() => { onNavigate(reviewHref(row.id)); }}>
                  {t("import.continue")}
                </button>
                {revertId === row.id ? (
                  <button data-testid={`import-revert-confirm-${row.id}`} type="button" onClick={() => { onConfirm(row.id); }}>
                    {t("import.revert_confirm")}
                  </button>
                ) : (
                  <button data-testid={`import-revert-${row.id}`} type="button" onClick={() => { onRevert(row.id); }}>
                    {t("import.revert")}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  return (
    <section data-testid="import-history-panel">
      <Alert testId={HISTORY_NOTICE} failure={notice} />
      <Effects reverted={reverted} />
      {rows}
    </section>
  );
}

/** What the last revert changed in other imports. */
function Effects({ reverted }: { readonly reverted: Reverted | null }) {
  const { t } = useTranslation();
  const unlinked = reverted?.unlinked ?? 0;
  const reopened = reverted?.reopened ?? 0;
  return (
    <div role="status">
      {unlinked > 0 ? <p data-testid="import-unlinked">{t("import.unlinked", { count: unlinked })}</p> : null}
      {reopened > 0 ? <p data-testid="import-reopened">{t("import.reopened", { count: reopened })}</p> : null}
    </div>
  );
}
