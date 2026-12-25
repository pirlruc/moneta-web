import assert from "node:assert/strict";
import { test } from "node:test";

import { refused, type Failure } from "../api/outcome.ts";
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
    logout: () => Promise.resolve(null),
    arrive: () => "/dashboard",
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

async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

void test("sign-in applies the server locale and a failure keeps the code", async () => {
  const ok = harness(false, { user });
  ok.actions.login("ada", "phrase");
  await settle();
  assert.equal(ok.screen.kind === "shell" ? ok.screen.path : "", "/dashboard");
  assert.deepEqual(ok.locales, ["en"]);
  const denied = harness(false, refused(401, "invalid_credentials"));
  denied.actions.login("ada", "phrase");
  await settle();
  assert.equal(denied.screen.kind === "login" ? denied.screen.error?.code : "", "invalid_credentials");
  assert.deepEqual(denied.locales, []);
});

void test("the language menu is local before login and saved after", async () => {
  const guest = harness(false, refused(429, "locked"));
  guest.actions.chooseLocale("pt-PT");
  assert.deepEqual(guest.locales, ["pt-PT", "pt-PT"]);
  const member = harness(true, { user });
  member.actions.chooseLocale("en");
  await settle();
  assert.equal(member.screen.kind === "shell" ? member.screen.user.locale : "", "en");
});

function shellActions(overrides: Partial<ActionDeps>) {
  let screen: Screen = initialScreen(user, "/dashboard");
  const paths: string[] = [];
  const actions = createActions(
    (update) => {
      screen = update(screen);
    },
    () => undefined,
    {
      signedIn: true,
      submit: () => Promise.resolve({ user }),
      saveLocale: () => Promise.resolve(user),
      logout: () => Promise.resolve(null),
      arrive: () => "/dashboard",
      applyLocale() { return undefined; },
      rememberLocale() { return undefined; },
      applyTheme() { return undefined; },
      go(path) { paths.push(path); },
      ...overrides,
    },
  );
  const failure = (): Failure | null => (screen.kind === "shell" ? screen.failure : screen.error);
  return { actions, paths, failure, get screen() { return screen; } };
}

void test("a refused or lost shell request is shown, not dropped", async () => {
  const rejected = () => Promise.reject(new TypeError("network down"));
  const saving = shellActions({ saveLocale: () => Promise.resolve(refused(422, "invalid_body")) });
  saving.actions.chooseLocale("pt-PT");
  await settle();
  assert.equal(saving.screen.kind === "shell" ? saving.screen.user.locale : "", "en");
  assert.equal(saving.failure()?.code, "invalid_body");
  const offline = shellActions({ submit: rejected, saveLocale: rejected, logout: rejected });
  offline.actions.login("ada", "phrase");
  await settle();
  assert.equal(offline.failure()?.kind, "offline");
  offline.actions.navigate("/rules");
  assert.equal(offline.failure(), null);
  offline.actions.chooseLocale("pt-PT");
  await settle();
  assert.equal(offline.failure()?.kind, "offline");
  offline.actions.signOut();
  await settle();
  assert.equal(offline.screen.kind, "shell");
  assert.deepEqual(offline.paths, ["/rules"]);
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
  await settle();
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
