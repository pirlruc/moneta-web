import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { act } from "react";

import { byRole } from "../../test/roles.ts";
import { renderWithLocale } from "../../test/render.tsx";
import { NotFound } from "../NotFound.tsx";
import { Shell } from "../Shell.tsx";
import { ButtonLink } from "./Button.tsx";

const HOME = "Go to the dashboard";
const START = "/dashboard";
const RULES = "/rules";

/** Click as a browser does, and tell whether the browser would follow the link itself. */
function leftToBrowser(link: HTMLElement, type: string, options: MouseEventInit): boolean {
  let left = false;
  const stop = (event: Event) => {
    left = !event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener(type, stop, { once: true });
  act(() => { link.dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, ...options })); });
  return left;
}

async function holdsForEveryClick(context: TestContext, link: HTMLElement, paths: string[], href: string): Promise<void> {
  for (const options of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    await context.test(JSON.stringify(options), () => {
      assert.equal(leftToBrowser(link, "click", options), true);
      assert.deepEqual(paths, []);
    });
  }
  assert.equal(leftToBrowser(link, "auxclick", { button: 1 }), true);
  assert.equal(leftToBrowser(link, "click", {}), false);
  assert.deepEqual(paths, [href]);
}

void test("a click that asks for a tab stays with the browser, in the navigation", async (context) => {
  const paths: string[] = [];
  const nothing = () => undefined;
  const view = await renderWithLocale(
    <Shell
      path={START}
      name={HOME}
      theme="light"
      palette={false}
      onNavigate={(path) => { paths.push(path); }}
      onTheme={nothing}
      onLocale={nothing}
      onPalette={nothing}
      onSignOut={nothing}
    />,
    "en",
  );
  await holdsForEveryClick(context, byRole(byRole(view.host, "navigation", "Pages"), "link", "Rules"), paths, RULES);
  view.unmount();
});

void test("a click that asks for a tab stays with the browser, on a page and on a button", async (context) => {
  const lost: string[] = [];
  const missing = await renderWithLocale(<NotFound onNavigate={(path) => { lost.push(path); }} />, "en");
  await holdsForEveryClick(context, byRole(missing.host, "link", HOME), lost, START);
  missing.unmount();
  const paths: string[] = [];
  const view = await renderWithLocale(<ButtonLink href={RULES} onNavigate={(path) => { paths.push(path); }}>{HOME}</ButtonLink>, "en");
  await holdsForEveryClick(context, byRole(view.host, "link", HOME), paths, RULES);
  view.unmount();
});
