import assert from "node:assert/strict";
import { test } from "node:test";

import { renderWithLocale } from "./render.tsx";
import { byRole, nameOf } from "./roles.ts";

const LOST = "nowhere";
const LEFT = "Um";
const RIGHT = "Dois";

void test("a lookup by role needs exactly one match, and says what is there", async () => {
  const view = await renderWithLocale(<><button type="button">{LEFT}</button><button type="button">{RIGHT}</button></>, "en");
  assert.equal(byRole(view.host, "button", LEFT).textContent, LEFT);
  assert.throws(() => byRole(view.host, "button"), /2 of role button named anything/u);
  assert.throws(() => byRole(view.host, "button", LOST), /0 of role button named nowhere. On the page: Um, Dois/u);
  view.unmount();
});

void test("a name comes from the label of an element, and a lost label is empty", async () => {
  const view = await renderWithLocale(<><p aria-labelledby={LOST}>{LEFT}</p><nav aria-label={RIGHT}>{LEFT}</nav></>, "en");
  assert.equal(nameOf(byRole(view.host, "navigation")), RIGHT);
  const paragraph = view.host.querySelector("p");
  assert.ok(paragraph !== null);
  assert.equal(nameOf(paragraph), "");
  view.unmount();
});
