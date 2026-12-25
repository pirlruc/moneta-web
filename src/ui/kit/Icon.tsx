import { ICON, type IconName } from "./look.ts";

/** A drawing beside a text. A screen reader skips it, so the text says it too. */
export function Icon({ name }: { readonly name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={ICON[name]} />
    </svg>
  );
}
