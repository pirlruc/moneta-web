import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement, useState } from "react";

import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

let broken = true;

function Page() {
  if (broken) {
    throw new Error("secret detail");
  }
  return createElement("p", { "data-testid": "page" }, "ok");
}

function press(host: ParentNode, testId: string): void {
  const node = host.querySelector(`[data-testid='${testId}']`);
  assert.ok(node instanceof HTMLButtonElement);
  act(() => { node.click(); });
}

void test("a render that throws offers another try and the start page", async (context) => {
  context.mock.method(console, "error", () => undefined);
  for (const locale of ["pt-PT", "en"] as const) {
    broken = true;
    const instance = await createI18n(locale);
    let started = 0;
    const view = await renderWithLocale(
      createElement(ErrorBoundary, {
        resetKey: "/a",
        onStart: () => { started += 1; broken = false; },
        children: createElement(Page),
      }),
      locale,
    );
    assert.ok(view.host.querySelector("[role='alert']"));
    assert.equal(view.host.textContent.includes("secret detail"), false);
    assert.equal(textByTestId(view.host, "crash-again"), instance.t("crash.again"));
    press(view.host, "crash-again");
    assert.equal(textByTestId(view.host, "crash-start"), instance.t("crash.start"));
    press(view.host, "crash-start");
    assert.equal(started, 1);
    assert.equal(textByTestId(view.host, "page"), "ok");
    view.unmount();
  }
});

void test("another route leaves the recovery view", async (context) => {
  context.mock.method(console, "error", () => undefined);
  broken = true;
  const instance = await createI18n("en");
  const boundary = (resetKey: string) => createElement(ErrorBoundary, { resetKey, onStart: () => undefined, children: createElement(Page) });
  let move: (path: string) => void = () => undefined;
  function Router() {
    const [path, setPath] = useState("/a");
    move = setPath;
    return boundary(path);
  }
  const view = await renderWithLocale(createElement(Router), "en");
  assert.equal(textByTestId(view.host, "crash-again"), instance.t("crash.again"));
  broken = false;
  act(() => { move("/b"); });
  assert.equal(textByTestId(view.host, "page"), "ok");
  view.unmount();
});
