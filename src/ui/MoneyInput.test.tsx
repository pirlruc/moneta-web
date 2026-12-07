import assert from "node:assert/strict";
import { test } from "node:test";

import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { MoneyInput, reportMoney } from "./MoneyInput.tsx";

function render(text: string, locale: "pt-PT" | "en"): HTMLInputElement {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => {
    root.render(createElement(MoneyInput, { locale, text, onText: () => undefined }));
  });
  const input = host.querySelector("[data-testid='money-input']");
  assert.ok(input instanceof HTMLInputElement);
  root.unmount();
  host.remove();
  return input;
}

void test("the field is invalid only when the text cannot be parsed", () => {
  assert.equal(render("", "pt-PT").getAttribute("aria-invalid"), "false");
  assert.equal(render("12,34", "pt-PT").getAttribute("aria-invalid"), "false");
  assert.equal(render("1.234", "en").getAttribute("aria-invalid"), "true");
});

void test("a change event reports the field value", () => {
  let next = "";
  reportMoney((value) => {
    next = value;
  })({ currentTarget: { value: "1" } });
  assert.equal(next, "1");
});
