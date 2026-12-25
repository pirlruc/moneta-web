import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { parseMinor } from "../../domain/format.ts";
import { MoneyInput } from "../MoneyInput.tsx";
import { Icon } from "./Icon.tsx";
import type { FieldControl } from "./look.ts";
import { useLocale } from "./useLocale.ts";

/**
 * A label above one control, with its help and its error. Spread the argument
 * of `children` on the control, so that both texts are read with it.
 */
export function Field({
  label,
  help,
  error = null,
  testId,
  children,
}: {
  readonly label: string;
  readonly help?: string | undefined;
  readonly error?: string | null | undefined;
  readonly testId?: string | undefined;
  readonly children: (control: FieldControl) => ReactNode;
}) {
  const id = useId();
  const helpId = help === undefined ? null : `${id}-help`;
  const errorId = error === null ? null : `${id}-error`;
  const described = [errorId, helpId].filter((item) => item !== null).join(" ");
  return (
    <div className="field" data-testid={testId}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": described === "" ? undefined : described, "aria-invalid": error !== null })}
      {errorId === null ? null : <p id={errorId} className="field-error"><Icon name="error" />{error}</p>}
      {helpId === null ? null : <p id={helpId} className="field-help">{help}</p>}
    </div>
  );
}

/** An amount. A text that is not an amount in this language gets an error. */
export function MoneyField({
  label,
  help,
  error = null,
  text,
  testId,
  onText,
}: {
  readonly label: string;
  readonly help?: string | undefined;
  readonly error?: string | null | undefined;
  readonly text: string;
  readonly testId?: string | undefined;
  readonly onText: (value: string) => void;
}) {
  const { t } = useTranslation();
  const locale = useLocale();
  const unreadable = text.trim() !== "" && !parseMinor(text, locale).ok;
  return (
    <Field label={label} help={help} error={unreadable ? t("kit.money.invalid") : error}>
      {(control) => <MoneyInput locale={locale} text={text} onText={onText} testId={testId} control={control} />}
    </Field>
  );
}

/** Move the focus to the first field with an error. True when there is one. */
export function focusFirstInvalid(form: ParentNode): boolean {
  const field = form.querySelector<HTMLElement>("[aria-invalid='true']");
  field?.focus();
  return field !== null;
}
