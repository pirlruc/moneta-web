import assert from "node:assert/strict";
import { test } from "node:test";

import type { Locale } from "../domain/format.ts";
import type { LoginOutcome, SessionUser } from "../domain/session.ts";
import { followLink, preventThen, reportValue, createActions, type ActionDeps } from "./actions.ts";
import { initialScreen, type Screen } from "./screen.ts";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "en" };

function harness(signedIn: boolean, outcome: LoginOutcome) {
  let screen = signedIn ? initialScreen(user, "/dashboard") : initialScreen(null, "/login");
  const locales: Locale[] = [];
  const themes: string[] = [];
  const paths: string[] = [];
  const deps: ActionDeps = {
    signedIn,
    submit: () => Promise.resolve(outcome),
    saveLocale: (locale) => Promise.resolve({ ...user, locale }),
    logout: () => Promise.resolve(),
    applyLocale(locale) {
      locales.push(locale);
    },
    rememberLocale(locale) {
      locales.push(locale);
    },
    applyTheme(theme) {
      themes.push(theme);
    },
    go(path) {
      paths.push(path);
    },
  };
  const actions = createActions(
    (update) => {
      screen = update(screen);
    },
    () => undefined,
    deps,
  );
  return { get screen() { return screen; }, locales, themes, paths, actions };
}

void test("sign-in applies the server locale and a failure keeps the code", async () => {
  const ok = harness(false, { user });
  ok.actions.login("ada", "phrase");
  await Promise.resolve();
  assert.equal(ok.screen.kind === "shell" ? ok.screen.path : "", "/dashboard");
  assert.deepEqual(ok.locales, ["en"]);
  const denied = harness(false, { code: "invalid_credentials" });
  denied.actions.login("ada", "phrase");
  await Promise.resolve();
  assert.equal(denied.screen.kind === "login" ? denied.screen.error : "", "invalid_credentials");
  assert.deepEqual(denied.locales, []);
});

void test("the language menu is local before login and saved after", async () => {
  const guest = harness(false, { code: "locked" });
  guest.actions.chooseLocale("pt-PT");
  assert.deepEqual(guest.locales, ["pt-PT", "pt-PT"]);
  const member = harness(true, { user });
  member.actions.chooseLocale("en");
  await Promise.resolve();
  assert.equal(member.screen.kind === "shell" ? member.screen.user.locale : "", "en");
  const refused: ActionDeps = {
    signedIn: true,
    submit: () => Promise.resolve({ user }),
    saveLocale: () => Promise.resolve(null),
    logout: () => Promise.resolve(),
    applyLocale() { return undefined; },
    rememberLocale() { return undefined; },
    applyTheme() { return undefined; },
    go() { return undefined; },
  };
  let screen: Screen = initialScreen(user, "/dashboard");
  const actions = createActions(
    (update) => {
      screen = update(screen);
    },
    () => undefined,
    refused,
  );
  actions.chooseLocale("pt-PT");
  await Promise.resolve();
  assert.equal(screen.kind === "shell" ? screen.user.locale : "", "en");
});

void test("theme, palette, navigation, and sign-out update the shell", async () => {
  const shell = harness(true, { user });
  shell.actions.chooseTheme("dark");
  assert.deepEqual(shell.themes, ["dark"]);
  shell.actions.navigate("/import");
  assert.deepEqual(shell.paths, ["/import"]);
  assert.equal(shell.screen.kind === "shell" ? shell.screen.path : "", "/import");
  shell.actions.togglePalette();
  assert.equal(shell.screen.kind === "shell" ? shell.screen.palette : false, true);
  shell.actions.signOut();
  await Promise.resolve();
  assert.equal(shell.screen.kind, "login");
  assert.deepEqual(shell.paths, ["/import", "/login"]);
  let submitted = false;
  preventThen(() => {
    submitted = true;
  })({ preventDefault() { return undefined; } });
  assert.equal(submitted, true);
  let value = "";
  reportValue((next) => {
    value = next;
  })({ currentTarget: { value: "ada" } });
  assert.equal(value, "ada");
  let href = "";
  followLink((path) => {
    href = path;
  })({
    preventDefault() { return undefined; },
    currentTarget: { getAttribute: () => "/rules" },
  });
  followLink(() => undefined)({
    preventDefault() { return undefined; },
    currentTarget: { getAttribute: () => null },
  });
  assert.equal(href, "/rules");
});
