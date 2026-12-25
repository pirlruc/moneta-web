import assert from "node:assert/strict";
import { test } from "node:test";

import { act, createElement } from "react";

import { createApi } from "../api/client.ts";
import { App } from "../app/App.tsx";
import type { SessionUser } from "../domain/session.ts";
import { createI18n } from "../i18n/index.ts";
import { renderWithLocale, textByTestId } from "../test/render.tsx";

const user: SessionUser = { id: "1", username: "ada", displayName: "Ada", locale: "pt-PT" };

void test("a signed-out visit is the form and a session opens the shell", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({
      month: "2099-04",
      pending: { count: 0, total_minor: 0 },
      transfer_minor: null,
      items: [],
    }), { status: 200, headers: { "content-type": "application/json" } })),
  });
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    const signedOut = await renderWithLocale(
      createElement(App, { instance, api, user: null, path: "/login", theme: "light" }),
      locale,
    );
    assert.equal(textByTestId(signedOut.host, "login-submit"), instance.t("login.submit"));
    signedOut.unmount();
    const signedIn = await renderWithLocale(
      createElement(App, { instance, api, user, path: "/login", theme: "dark" }),
      locale,
    );
    assert.equal(textByTestId(signedIn.host, "page-title"), instance.t("nav.dashboard"));
    signedIn.unmount();
  }
});

void test("the import path renders the wizard under the shell title", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({ items: [], next_cursor: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })),
  });
  const instance = await createI18n("pt-PT");
  const view = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/import", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(view.host, "page-title"), instance.t("nav.import"));
  assert.equal(textByTestId(view.host, "import-upload"), instance.t("import.upload"));
  view.unmount();
  const ledger = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/transactions", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    for (let step = 0; step < 8; step += 1) {
      await Promise.resolve();
    }
  });
  assert.equal(textByTestId(ledger.host, "txn-empty"), instance.t("txn.empty"));
  ledger.unmount();
  const review = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/review", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    for (let step = 0; step < 8; step += 1) {
      await Promise.resolve();
    }
  });
  assert.equal(textByTestId(review.host, "review-empty"), instance.t("review.empty"));
  review.unmount();
});

void test("joint and personal routes render under the shell", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({
      mode: "corrected",
      group: "month",
      pending: { count: 0, total_minor: 0 },
      periods: [],
      items: [{ id: "a1", display_name: "Membro Fixturea", kind: "adult", active: true }],
      next_cursor: null,
    }), { status: 200, headers: { "content-type": "application/json" } })),
  });
  const instance = await createI18n("pt-PT");
  const joint = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/joint", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(joint.host, "page-title"), instance.t("nav.joint"));
  assert.equal(textByTestId(joint.host, "joint-empty"), instance.t("report.none"));
  joint.unmount();
  const members = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/members", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(members.host, "page-title"), instance.t("nav.personal"));
  assert.equal(textByTestId(members.host, "member-a1"), "Membro Fixturea");
  members.unmount();
});

void test("reports, cashback, and cash render under the shell", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({
      pending: { count: 0, total_minor: 0 },
      years: [],
      points: [],
      tags: [],
      statements: [],
      months: [],
      lines: [],
      program: "cetelem",
      year: 2099,
      cumulative_minor: 0,
      items: [],
    }), { status: 200, headers: { "content-type": "application/json" } })),
  });
  const instance = await createI18n("pt-PT");
  const reports = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/reports/annual", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(reports.host, "page-title"), instance.t("nav.reports"));
  assert.equal(textByTestId(reports.host, "reports-empty"), instance.t("report.none"));
  reports.unmount();
  const cashback = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/cashback", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(cashback.host, "page-title"), instance.t("nav.cashback"));
  assert.equal(textByTestId(cashback.host, "cashback-empty"), instance.t("report.none"));
  cashback.unmount();
  const cash = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/cash", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(cash.host, "page-title"), instance.t("nav.cash"));
  assert.equal(textByTestId(cash.host, "cash-empty"), instance.t("report.none"));
  cash.unmount();
});

void test("taxonomy and settings render under the shell", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(new Response(JSON.stringify({ items: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })),
  });
  const instance = await createI18n("pt-PT");
  const taxonomy = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/categories", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(taxonomy.host, "page-title"), instance.t("nav.categories"));
  assert.equal(textByTestId(taxonomy.host, "tax-empty"), instance.t("tax.empty"));
  taxonomy.unmount();
  const settings = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/settings/profile", theme: "light" }),
    "pt-PT",
  );
  assert.equal(textByTestId(settings.host, "page-title"), instance.t("nav.settings"));
  assert.equal(textByTestId(settings.host, "set-locale-pt"), instance.t("locale.pt"));
  settings.unmount();
  const rules = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/rules", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
  });
  assert.equal(textByTestId(rules.host, "page-title"), instance.t("nav.rules"));
  assert.equal(textByTestId(rules.host, "rule-empty"), instance.t("rule.empty"));
  rules.unmount();
  const editor = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/rules/new", theme: "light" }),
    "pt-PT",
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  assert.equal(textByTestId(editor.host, "page-title"), instance.t("nav.rules"));
  assert.equal(textByTestId(editor.host, "editor-summary").includes(instance.t("rule.field_description")), true);
  editor.unmount();
});


async function many(): Promise<void> {
  for (let step = 0; step < 5; step += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  }
}

void test("an unknown address says so and leads to the dashboard", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: () => Promise.resolve(Response.json({ items: [] })),
  });
  const instance = await createI18n("en");
  window.history.replaceState(null, "", "/nowhere");
  const view = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/nowhere", theme: "light" }),
    "en",
  );
  assert.equal(textByTestId(view.host, "page-title"), instance.t("page.unknown"));
  const home = view.host.querySelector("[data-testid='not-found-home']");
  assert.ok(home instanceof HTMLAnchorElement);
  act(() => { home.click(); });
  await many();
  assert.equal(window.location.pathname, "/dashboard");
  assert.equal(view.host.querySelector("[data-testid='not-found']"), null);
  view.unmount();
});

void test("the adult list moves on to the first adult, and keeps the others in reach", async () => {
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized() { return undefined; },
    fetch: (request) => Promise.resolve(Response.json(request.url.includes("/reports/")
      ? { mode: "corrected", group: "month", pending: { count: 0, total_minor: 0 }, periods: [] }
      : {
        items: [
          { id: "a1", display_name: "Membro Um", kind: "adult", active: true },
          { id: "a2", display_name: "Membro Dois", kind: "adult", active: true },
        ],
        next_cursor: null,
      })),
  });
  const instance = await createI18n("en");
  window.history.replaceState(null, "", "/members");
  const entries = window.history.length;
  const view = await renderWithLocale(
    createElement(App, { instance, api, user, path: "/members", theme: "light" }),
    "en",
  );
  await many();
  assert.equal(window.location.pathname, "/members/a1");
  assert.equal(window.history.length, entries);
  assert.equal(textByTestId(view.host, "member-a2"), "Membro Dois");
  assert.equal(document.title, instance.t("title.document", { page: instance.t("title.member"), app: instance.t("app.title") }));
  view.unmount();
});
