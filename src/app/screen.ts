import type { Failure } from "../api/outcome.ts";
import { redirect } from "../domain/redirects.ts";
import type { SessionUser } from "../domain/session.ts";

export interface ShellState {
  readonly kind: "shell";
  readonly user: SessionUser;
  readonly path: string;
  readonly palette: boolean;
  /** The session ended. The shell stays mounted behind the sign-in form. */
  readonly expired: boolean;
  /** Times the session was signed in again, so failed loads can repeat. */
  readonly restored: number;
  /** A refused sign-in while expired, or a failed shell action otherwise. */
  readonly failure: Failure | null;
}

/** What the root renders. */
export type Screen = { readonly kind: "login"; readonly error: Failure | null } | ShellState;

function shellFor(user: SessionUser, path: string): ShellState {
  return { kind: "shell", user, path: pageOf(path), palette: false, expired: false, restored: 0, failure: null };
}

/** `/login` and `/` have no page of their own once signed in, and old addresses move. */
function pageOf(path: string): string {
  return path === "/login" || path === "/" ? "/dashboard" : redirect(path);
}

export function initialScreen(user: SessionUser | null, path: string): Screen {
  return user === null ? { kind: "login", error: null } : shellFor(user, path);
}

/**
 * A successful sign-in opens `path`. The same person signing in again keeps
 * the page as it was; anyone else gets a new one.
 */
export function signIn(screen: Screen, user: SessionUser, path: string): Screen {
  if (screen.kind === "shell" && screen.user.id === user.id) {
    return { ...screen, user, expired: false, restored: screen.restored + 1, failure: null };
  }
  return shellFor(user, path);
}

/** Show the sign-in form. A second 401 changes nothing. */
export function expire(screen: Screen): Screen {
  if (screen.kind !== "shell" || screen.expired) {
    return screen;
  }
  return { ...screen, expired: true, palette: false, failure: null };
}

/** Keep a failure where the person can see it. */
export function fail(screen: Screen, failure: Failure | null): Screen {
  return screen.kind === "shell" ? { ...screen, failure } : { kind: "login", error: failure };
}

/** Move the shell. The login form ignores navigation. */
export function move(screen: Screen, path: string): Screen {
  if (screen.kind !== "shell") {
    return screen;
  }
  return { ...screen, path: pageOf(path), palette: false, failure: null };
}

/** Replace the signed-in user after a locale save. */
export function replaceUser(screen: Screen, user: SessionUser): Screen {
  return screen.kind === "shell" ? { ...screen, user, failure: null } : screen;
}

/** Open or close the palette. */
export function togglePalette(screen: Screen): Screen {
  return screen.kind === "shell" ? { ...screen, palette: !screen.palette } : screen;
}
