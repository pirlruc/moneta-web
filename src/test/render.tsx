import { act, createElement, type ReactElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { I18nextProvider } from "react-i18next";

import type { Locale } from "../domain/format.ts";
import { applyDocumentLocale } from "../i18n/locale.ts";
import { createI18n } from "../i18n/index.ts";

/** Render `ui` with bundled resources for one locale. */
export async function renderWithLocale(
  ui: ReactElement,
  locale: Locale,
): Promise<{ readonly host: HTMLDivElement; readonly unmount: () => void }> {
  const instance = await createI18n(locale);
  applyDocumentLocale(instance);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    flushSync(() => {
      root.render(createElement(I18nextProvider, { i18n: instance }, ui));
    });
    await Promise.resolve();
  });
  return {
    host,
    unmount() {
      root.unmount();
      host.remove();
    },
  };
}

/** Visible text of the element with this `data-testid`. */
export function textByTestId(host: ParentNode, testId: string): string {
  for (const node of host.querySelectorAll("[data-testid]")) {
    if (node.getAttribute("data-testid") === testId) {
      return node.textContent;
    }
  }
  return "";
}
