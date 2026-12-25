import assert from "node:assert/strict";
import { test } from "node:test";

import { createI18n } from "../i18n/index.ts";
import { apiReturning } from "../test/api.ts";
import { pageActions } from "./pageActions.ts";
import { GROUPS, NAVIGATION, pageLabel, routeFor, ROUTES, titleKey } from "./routes.tsx";

void test("every route is found by its own path, and a parameter takes any segment", () => {
  for (const route of ROUTES) {
    assert.equal(routeFor(route.path.replace(":id", "abc"))?.path, route.path);
  }
  assert.equal(routeFor("/rules/new")?.titleKey, "rule.new");
  assert.equal(routeFor("/rules/r1")?.titleKey, "title.rule");
  assert.equal(routeFor("/rules/r1/history")?.titleKey, "bench.history");
});

void test("a heading and a title follow the path, whatever its query", () => {
  assert.equal(pageLabel("/import/history"), "nav.import");
  assert.equal(pageLabel("/transactions?q=a"), "nav.transactions");
  assert.equal(pageLabel("/review?batch=b1"), "nav.review");
  assert.equal(pageLabel("/members/a1"), "nav.personal");
  assert.equal(titleKey("/members/a1"), "title.member");
  for (const path of ["/missing", "/transactions/", "/cash/x", "/reports/nope", "/dashboard/1"]) {
    assert.equal(routeFor(path), null);
    assert.equal(pageLabel(path), "page.unknown");
    assert.equal(titleKey(path), "page.unknown");
  }
});

void test("the navigation lists each page once, under a named group", async () => {
  assert.equal(new Set(NAVIGATION.map((page) => page.testId)).size, NAVIGATION.length);
  assert.deepEqual(
    GROUPS.map((group) => NAVIGATION.filter((page) => page.group === group.id).map((page) => page.href)),
    [
      ["/dashboard", "/transactions", "/review", "/import"],
      ["/joint", "/members", "/cash"],
      ["/reports/annual", "/cashback", "/statements"],
      ["/rules", "/categories", "/settings/profile"],
    ],
  );
  for (const locale of ["pt-PT", "en"] as const) {
    const instance = await createI18n(locale);
    for (const route of ROUTES) {
      assert.equal(instance.exists(route.titleKey), true, route.titleKey);
    }
  }
});

void test("every route renders its page with the path it was given", () => {
  const actions = pageActions(apiReturning(200, {}));
  for (const route of ROUTES) {
    const page = route.render({ path: route.path, actions, onNavigate: () => undefined, onLocale: () => undefined });
    assert.equal((page.props as { readonly path: string }).path, route.path);
  }
});
