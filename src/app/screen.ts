import type { LoginOutcome, SessionUser } from "../domain/session.ts";

/** What the root renders. */
export type Screen =
  | { readonly kind: "login"; readonly error: string | null }
  | { readonly kind: "shell"; readonly user: SessionUser; readonly path: string; readonly palette: boolean };

/** Login when signed out. The dashboard replaces `/login` once signed in. */
export function initialScreen(user: SessionUser | null, path: string): Screen {
  if (user === null) {
    return { kind: "login", error: null };
  }
  const next = path === "/login" || path === "/" ? "/dashboard" : path;
  return { kind: "shell", user, path: next, palette: false };
}

/** A successful sign-in opens the dashboard. A failure stays on the form. */
export function screenFromLogin(result: LoginOutcome): Screen {
  if ("user" in result) {
    return { kind: "shell", user: result.user, path: "/dashboard", palette: false };
  }
  return { kind: "login", error: result.code };
}

/** Move the shell. The login form ignores navigation. */
export function move(screen: Screen, path: string): Screen {
  if (screen.kind !== "shell") {
    return screen;
  }
  return { kind: "shell", user: screen.user, path, palette: false };
}

/** Replace the signed-in user after a locale save. */
export function replaceUser(screen: Screen, user: SessionUser): Screen {
  if (screen.kind !== "shell") {
    return screen;
  }
  return { kind: "shell", user, path: screen.path, palette: screen.palette };
}

/** Open or close the palette. */
export function togglePalette(screen: Screen): Screen {
  if (screen.kind !== "shell") {
    return screen;
  }
  return { kind: "shell", user: screen.user, path: screen.path, palette: !screen.palette };
}
