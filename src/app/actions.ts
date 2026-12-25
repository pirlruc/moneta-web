import { isFailure, OFFLINE, type Failure } from "../api/outcome.ts";
import type { Locale } from "../domain/format.ts";
import type { LoginOutcome, SessionUser } from "../domain/session.ts";
import type { Theme } from "../domain/theme.ts";
import { fail, move, replaceUser, signIn, togglePalette, type Screen } from "./screen.ts";

type Update = (screen: Screen) => Screen;

export interface ActionDeps {
  readonly signedIn: boolean;
  readonly submit: (username: string, password: string) => Promise<LoginOutcome>;
  readonly saveLocale: (locale: Locale) => Promise<SessionUser | Failure>;
  readonly logout: () => Promise<Failure | null>;
  readonly applyLocale: (locale: Locale) => void;
  readonly rememberLocale: (locale: Locale) => void;
  readonly applyTheme: (theme: Theme) => void;
  readonly go: (path: string) => void;
  readonly arrive: () => string;
}

/** Run a shell request. A rejected promise counts as offline. */
function settle<T>(request: Promise<T>, done: (value: T | Failure) => void): void {
  void request.catch(() => OFFLINE).then(done);
}

/** Handlers the shell view calls. State changes go through `setScreen`. */
export function createActions(
  setScreen: (update: Update) => void,
  setTheme: (theme: Theme) => void,
  deps: ActionDeps,
) {
  const report = (failure: Failure | null): void => {
    setScreen((current) => fail(current, failure));
  };
  const login = (username: string, password: string): void => {
    report(null);
    settle(deps.submit(username, password), (result) => {
      if (!("user" in result)) {
        report(result);
        return;
      }
      deps.applyLocale(result.user.locale);
      const path = deps.arrive();
      setScreen((current) => signIn(current, result.user, path));
    });
  };
  const chooseLocale = (locale: Locale): void => {
    if (!deps.signedIn) {
      deps.rememberLocale(locale);
      deps.applyLocale(locale);
      return;
    }
    settle(deps.saveLocale(locale), (user) => {
      if (isFailure(user)) {
        report(user);
        return;
      }
      deps.applyLocale(user.locale);
      setScreen((current) => replaceUser(current, user));
    });
  };
  const chooseTheme = (theme: Theme): void => {
    deps.applyTheme(theme);
    setTheme(theme);
  };
  const navigate = (path: string): void => {
    deps.go(path);
    setScreen((current) => move(current, path));
  };
  const openPalette = (): void => {
    setScreen((current) => togglePalette(current));
  };
  const signOut = (): void => {
    settle(deps.logout(), (failure) => {
      if (failure !== null) {
        report(failure);
        return;
      }
      deps.go("/login");
      setScreen(() => ({ kind: "login", error: null }));
    });
  };
  return { login, chooseLocale, chooseTheme, navigate, togglePalette: openPalette, signOut };
}

/** Stop the browser from following a link, then navigate. */
export function followLink(navigate: (path: string) => void) {
  return (event: {
    preventDefault: () => void;
    currentTarget: { getAttribute: (name: string) => string | null };
  }) => {
    event.preventDefault();
    const href = event.currentTarget.getAttribute("href");
    if (href !== null) {
      navigate(href);
    }
  };
}

/** Read a controlled input. */
export function reportValue(set: (value: string) => void) {
  return (event: { currentTarget: { value: string } }) => {
    set(event.currentTarget.value);
  };
}

/** Submit without a full page load. */
export function preventThen(run: () => void) {
  return (event: { preventDefault: () => void }) => {
    event.preventDefault();
    run();
  };
}
