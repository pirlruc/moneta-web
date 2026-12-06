import type { i18n } from "i18next";
import { I18nextProvider } from "react-i18next";

import { Greeting } from "../ui/Greeting.tsx";

/** The signed-out shell. Pages come later. */
export function App({
  instance,
  ready,
}: {
  readonly instance: i18n;
  readonly ready: boolean;
}) {
  return (
    <I18nextProvider i18n={instance}>
      <Greeting ready={ready} />
    </I18nextProvider>
  );
}
