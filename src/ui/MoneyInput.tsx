import { parseMinor, type Locale } from "../domain/format.ts";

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
}: {
  readonly locale: Locale;
  readonly text: string;
  readonly onText: (value: string) => void;
  readonly testId?: string;
}) {
  const parsed = parseMinor(text, locale);
  const invalid = text.trim() !== "" && !parsed.ok;
  return (
    <input
      data-testid={testId}
      type="text"
      value={text}
      aria-invalid={invalid}
      onChange={reportMoney(onText)}
    />
  );
}
