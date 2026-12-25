import { useState } from "react";

import { OFFLINE } from "../../src/api/outcome.ts";
import { Badge, Confidence, PendingCount, ScopeTag } from "../../src/ui/kit/Badge.tsx";
import { Button, ButtonLink } from "../../src/ui/kit/Button.tsx";
import { Card } from "../../src/ui/kit/Card.tsx";
import { EmptyState } from "../../src/ui/kit/EmptyState.tsx";
import { Field, MoneyField } from "../../src/ui/kit/Field.tsx";
import { MoneyCell } from "../../src/ui/kit/MoneyCell.tsx";
import { Notice } from "../../src/ui/kit/Notice.tsx";
import { Alert, Waiting } from "../../src/ui/Remote.tsx";
import { useBoth } from "./both.ts";

const ANA = "Ana";
const BRUNO = "Bruno";
const GALLERY = "gallery";
const NOTHING = () => undefined;

/** Buttons, fields, badges, cards, messages, and the empty and loading states. */
export function Basics() {
  const t = useBoth();
  return (
    <>
      <Buttons />
      <Fields />
      <Card title={t("Etiquetas", "Badges")}>
        <div>
          <Badge>{t("Rascunho", "Draft")}</Badge>
          <Badge tone="ok">{t("Reconciliado", "Reconciled")}</Badge>
          <Badge tone="warn">{t("Possível duplicado", "Possible duplicate")}</Badge>
          <Badge tone="danger">{t("Recusado", "Refused")}</Badge>
          <Badge tone="info">{t("Nova", "New")}</Badge>
          <PendingCount count={12} />
          <PendingCount count={250} />
        </div>
        <div>
          <Confidence band="high" />
          <Confidence band="medium" />
          <Confidence band="low" />
        </div>
        <div>
          <ScopeTag kind="joint" name={t("Conjunta", "Joint")} />
          <ScopeTag kind="personal1" name={ANA} />
          <ScopeTag kind="personal2" name={BRUNO} fallback />
        </div>
      </Card>
      <Card title={t("Montantes", "Amounts")} level={3}>
        <dl>
          <div><dt>{t("Receitas", "Income")}</dt><dd><MoneyCell minor={320000} /></dd></div>
          <div><dt>{t("Despesas", "Expenses")}</dt><dd><MoneyCell minor={-214055} /></dd></div>
          <div><dt>{t("Dinheiro", "Cash")}</dt><dd><MoneyCell minor={0} /></dd></div>
          <div><dt>{t("Investido", "Invested")}</dt><dd><MoneyCell minor={null} /></dd></div>
        </dl>
      </Card>
      <Messages />
    </>
  );
}

function Buttons() {
  const t = useBoth();
  const [busy, setBusy] = useState(true);
  return (
    <Card title={t("Botões", "Buttons")} actions={<Button variant="quiet">{t("Exportar", "Export")}</Button>}>
      <div>
        <Button variant="primary">{t("Confirmar", "Confirm")}</Button>
        <Button>{t("Cancelar", "Cancel")}</Button>
        <Button variant="quiet">{t("Mais filtros", "More filters")}</Button>
        <Button variant="danger">{t("Anular a importação", "Revert the import")}</Button>
        <ButtonLink href="#review" onNavigate={NOTHING}>{t("Rever 12", "Review 12")}</ButtonLink>
      </div>
      <div>
        <Button aria-pressed>{t("Gráfico", "Chart")}</Button>
        <Button aria-pressed={false}>{t("Tabela", "Table")}</Button>
        <Button variant="primary" busy={busy} onClick={() => { setBusy(true); }}>{t("A enviar", "Sending")}</Button>
        <Button variant="primary" blocked={t("Faltam 12,00 € por dividir.", "€12.00 are still to split.")}>{t("Guardar", "Save")}</Button>
      </div>
    </Card>
  );
}

function Fields() {
  const t = useBoth();
  const [amount, setAmount] = useState("12,3x");
  return (
    <Card title={t("Campos", "Fields")}>
      <Field label={t("Descrição", "Description")} help={t("Como aparece no extrato.", "As the statement shows it.")}>
        {(control) => <input {...control} type="text" defaultValue="LOJA TESTE" />}
      </Field>
      <Field label={t("Conta", "Account")} error={t("Escolha uma conta.", "Choose an account.")}>
        {(control) => (
          <select {...control}>
            <option value="">{t("Nenhuma", "None")}</option>
            <option value="1">{t("Conta Casa", "Home account")}</option>
          </select>
        )}
      </Field>
      <MoneyField label={t("Montante", "Amount")} text={amount} onText={setAmount} />
      <Field label={t("Só de leitura", "Read only")}>
        {(control) => <input {...control} type="text" readOnly value="28/11/2026" />}
      </Field>
      <label><input type="checkbox" defaultChecked />{t("Tem cabeçalho", "Has a header")}</label>
    </Card>
  );
}

function Messages() {
  const t = useBoth();
  return (
    <>
      <Notice tone="info">{t("Nada fica registado até confirmar em Rever.", "Nothing is registered until you confirm it in Review.")}</Notice>
      <Notice tone="warn" action={<Button>{t("Rever 12", "Review 12")}</Button>}>{t("12 movimentos por confirmar neste mês. Os totais podem mudar.", "12 transactions wait for you this month. The totals can change.")}</Notice>
      <Notice tone="ok">{t("142 registados.", "142 registered.")}</Notice>
      <Alert failure={OFFLINE} onRetry={NOTHING} />
      <Card title={t("A carregar", "Loading")} loading />
      <Card title={t("Falhou", "Failed")} failure={OFFLINE} onRetry={NOTHING} />
      <Waiting prefix={GALLERY} failure={null} onRetry={NOTHING} />
      <EmptyState text={t("Sem movimentos registados.", "No registered transactions.")} action={<Button variant="primary">{t("Importar", "Import")}</Button>} />
    </>
  );
}
