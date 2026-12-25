import assert from "node:assert/strict";
import { test } from "node:test";

import { createApi, csrfHeader, csrfToken } from "./client.ts";

void test("the csrf cookie is read and skipped on login", () => {
  assert.equal(csrfToken("__Host-moneta_csrf=abc"), "abc");
  assert.equal(csrfToken("other=1; __Host-moneta_csrf=a%2Fb"), "a/b");
  assert.equal(csrfToken("__Host-moneta_csrf="), null);
  assert.equal(csrfToken("__Host-moneta_csrf=%"), null);
  assert.equal(csrfToken("session=1"), null);
  assert.equal(csrfToken("moneta_csrf=plain"), "plain");
  assert.equal(csrfToken("moneta_csrf=plain; __Host-moneta_csrf=prefixed"), "prefixed");
  assert.equal(csrfHeader("GET", "/api/v1/health", "__Host-moneta_csrf=abc"), null);
  assert.equal(csrfHeader("POST", "/api/v1/auth/login", "__Host-moneta_csrf=abc"), null);
  assert.equal(csrfHeader("POST", "/api/v1/auth/password", "__Host-moneta_csrf=abc"), "abc");
  assert.equal(csrfHeader("POST", "/api/v1/auth/password", ""), null);
});

void test("mutating calls send the token and a 401 is reported", async () => {
  const seen: string[] = [];
  let unauthorized = 0;
  const api = createApi("https://moneta.test", {
    cookie: () => "__Host-moneta_csrf=token",
    onUnauthorized: () => {
      unauthorized += 1;
    },
    fetch: (input) => {
      seen.push(`${input.method} ${input.headers.get("X-CSRF-Token") ?? ""}`);
      const status = input.url.endsWith("/health") ? 401 : 200;
      return Promise.resolve(Response.json({ status: "ok" }, { status }));
    },
  });
  await api.GET("/api/v1/health");
  await api.POST("/api/v1/auth/login", { body: { username: "ada", password: "phrase" } });
  await api.POST("/api/v1/auth/password", {
    body: { current_password: "phrase", new_password: "phrase-two" },
  });
  assert.deepEqual(seen, ["GET ", "POST ", "POST token"]);
  assert.equal(unauthorized, 1);
  await api.GET("/api/v1/health");
  assert.equal(unauthorized, 2);
});

void test("a refused sign-in does not report an expired session", async () => {
  let unauthorized = 0;
  const api = createApi("https://moneta.test", {
    cookie: () => "",
    onUnauthorized: () => {
      unauthorized += 1;
    },
    fetch: () => Promise.resolve(Response.json({ code: "invalid_credentials" }, { status: 401 })),
  });
  await api.POST("/api/v1/auth/login", { body: { username: "ada", password: "phrase" } });
  assert.equal(unauthorized, 0);
});
