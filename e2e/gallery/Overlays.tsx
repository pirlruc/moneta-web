import { useState } from "react";

import { OFFLINE } from "../../src/api/outcome.ts";
import { NAVIGATION } from "../../src/app/routes.tsx";
import type { ReviewCard } from "../../src/domain/review.ts";
import type { Shortcut } from "../../src/domain/shortcuts.ts";
import { AttestDialog } from "../../src/ui/AttestDialog.tsx";
import { CommandPalette } from "../../src/ui/CommandPalette.tsx";
import { Button } from "../../src/ui/kit/Button.tsx";
import { Card } from "../../src/ui/kit/Card.tsx";
import { Dialog } from "../../src/ui/kit/Dialog.tsx";
import { Field } from "../../src/ui/kit/Field.tsx";
import { Shortcuts } from "../../src/ui/kit/Shortcuts.tsx";
import { useToast } from "../../src/ui/kit/Toast.tsx";
import { useLocale } from "../../src/ui/kit/useLocale.ts";
import { useBoth } from "./both.ts";

const KEYS: readonly Shortcut<"confirm" | "scope" | "next">[] = [
  { command: "confirm", key: "Enter" },
  { command: "scope", code: "Digit1", shift: true },
  { command: "next", key: "ArrowRight" },
];

const SCOPES = [
  { id: "s1", code: "conjunta", label: { pt: "Conjunta", en: "Joint" } },
  { id: "s2", code: "ana", label: { pt: "Ana", en: "Ana" } },
];

const LINES: readonly ReviewCard[] = ["LOJA TESTE", "MERCADO EXEMPLO", "COMPRA 1234 LIVRARIA EXEMPLO COM UM NOME COMPRIDO", "FARMACIA EXEMPLO"].map((description, index) => ({
  id: String(index),
  groupId: null,
  description,
  valueDate: "2026-11-28",
  amountMinor: -8460 + index * 2000,
  currency: "EUR",
  hash: "",
  band: "high",
  defaultScope: index === 1,
  duplicateOf: null,
  parts: [],
}));

const SUMMARY = {
  byScope: [{ scopeId: "s1", count: 3, totalMinor: -16920 }, { scopeId: "s2", count: 1, totalMinor: -4920 }],
  totalCount: 4,
  totalMinor: -21840,
};

type Open = "form" | "danger" | "attest" | "stale" | "failed" | "palette" | null;

/** Everything that opens over the page. The names of the buttons are what the browser checks press. */
export function Overlays() {
  const t = useBoth();
  const toast = useToast();
  const locale = useLocale();
  const [open, setOpen] = useState<Open>(null);
  const close = () => { setOpen(null); };
  return (
    <Card title={t("Camadas", "Layers")}>
      <div>
        <Button testId={TEST.openForm} onClick={() => { setOpen("form"); }}>{t("Formulário", "Form")}</Button>
        <Button testId={TEST.openDanger} onClick={() => { setOpen("danger"); }}>{t("Sem retorno", "No way back")}</Button>
        <Button testId={TEST.openAttest} onClick={() => { setOpen("attest"); }}>{t("Resumo", "Summary")}</Button>
        <Button testId={TEST.openStale} onClick={() => { setOpen("stale"); }}>{t("Resumo antigo", "Old summary")}</Button>
        <Button testId={TEST.openFailed} onClick={() => { setOpen("failed"); }}>{t("Resumo recusado", "Refused summary")}</Button>
        <Button testId={TEST.openPalette} onClick={() => { setOpen("palette"); }}>{t("Procurar", "Search")}</Button>
        <Shortcuts testId={TEST.openKeys} table={KEYS} label={(command) => ({ confirm: t("Confirmar", "Confirm"), scope: t("Primeiro âmbito", "First scope"), next: t("Linha seguinte", "Next line") })[command]} />
        <Button testId={TEST.openToast} onClick={() => { toast({ text: t("142 registados.", "142 registered.") }); }}>{t("Mensagem", "Message")}</Button>
        <Button
          testId={TEST.openToastAction}
          onClick={() => { toast({ text: t("Registado como Conjunta · Lazer.", "Registered as Joint · Leisure."), action: { label: t("Alterar", "Change"), onAct: close } }); }}
        >
          {t("Mensagem com ação", "Message with an action")}
        </Button>
      </div>
      {open === "form" ? <FormDialog onClose={close} /> : null}
      {open === "danger" ? (
        <Dialog
          title={t("Anular a importação", "Revert the import")}
          description={t("Apaga 230 movimentos registados e 13 por confirmar.", "This deletes 230 registered transactions and 13 that wait.")}
          first="cancel"
          testId={TEST.dialog}
          onClose={close}
          actions={<Button variant="danger" onClick={close}>{t("Anular a importação", "Revert the import")}</Button>}
        />
      ) : null}
      {open === "attest" || open === "stale" || open === "failed" ? (
        <AttestDialog summary={SUMMARY} cards={LINES} scopes={SCOPES} locale={locale} stale={open === "stale"} failure={open === "failed" ? OFFLINE : null} onConfirm={close} onCancel={close} />
      ) : null}
      {open === "palette" ? <CommandPalette pages={NAVIGATION} onNavigate={close} onClose={close} /> : null}
    </Card>
  );
}

function FormDialog({ onClose }: { readonly onClose: () => void }) {
  const t = useBoth();
  const [name, setName] = useState("");
  return (
    <Dialog
      title={t("Nova conta", "New account")}
      dirty={name !== ""}
      testId={TEST.dialog}
      onClose={onClose}
      onSubmit={onClose}
      actions={<Button type="submit" variant="primary">{t("Guardar", "Save")}</Button>}
    >
      <Field label={t("Nome", "Name")}>
        {(control) => <input {...control} type="text" value={name} onChange={(event) => { setName(event.currentTarget.value); }} />}
      </Field>
    </Dialog>
  );
}

const TEST = {
  openForm: "open-form",
  openDanger: "open-danger",
  openAttest: "open-attest",
  openStale: "open-stale",
  openFailed: "open-failed",
  openPalette: "open-palette",
  openKeys: "open-keys",
  openToast: "open-toast",
  openToastAction: "open-toast-action",
  dialog: "dialog",
} as const;
