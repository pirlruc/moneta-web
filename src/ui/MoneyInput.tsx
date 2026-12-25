import { parseMinor, type Locale } from "../domain/format.ts";
import type { FieldControl } from "./kit/look.ts";

/** Forward a change event to the parent. */
export function reportMoney(
  onText: (value: string) => void,
): (event: { readonly currentTarget: { readonly value: string } }) => void {
  return (event) => {
    onText(event.currentTarget.value);
  };
}

/** A text field whose value is parsed with the active locale. */
export function MoneyInput({
  locale,
  text,
  onText,
  testId = "money-input",
  control,
}: {
  readonly locale: Locale;
  readonly text: string;
  readonly onText: (value: string) => void;
  readonly testId?: string | undefined;
  /** From the `Field` around it. */
  readonly control?: FieldControl | undefined;
}) {
  const parsed = parseMinor(text, locale);
  const invalid = text.trim() !== "" && !parsed.ok;
  return (
    <input
      {...control}
      data-testid={testId}
      type="text"
      inputMode="decimal"
      value={text}
      aria-invalid={invalid || control?.["aria-invalid"] === true}
      onChange={reportMoney(onText)}
    />
  );
}
