import assert from "node:assert/strict";
import { test } from "node:test";

import type { Client } from "openapi-fetch";

import type { paths } from "../generated/schema.ts";
import { ruleQuery } from "../domain/rules.ts";
import {
  archiveRule,
  bulkRules,
  createGroup,
  duplicateRule,
  loadGroups,
  loadRules,
  reorderRules,
  rulesActions,
  setGroupEnabled,
} from "./rules.ts";

interface Seen {
  readonly path: string;
  readonly query: unknown;
  readonly body: unknown;
}

function client(status: number, data: unknown, seen: Seen[]): Client<paths> {
  const response = new Response(null, { status });
  const call = (path: string, init?: { params?: { query?: unknown }; body?: unknown }) => {
    seen.push({ path, query: init?.params?.query, body: init?.body });
    return Promise.resolve({ data, response });
  };
  return { GET: call, POST: call, PATCH: call } as unknown as Client<paths>;
}

const rule = {
  id: "r1",
  name: "Regra teste",
  ruleset_version: 4,
  priority: 10,
  enabled: true,
  origin: "manual",
  action: { type: "classify", category_code: "varias" },
};

void test("the list follows a cursor and stops when it repeats", async () => {
  const seen: Seen[] = [];
  let calls = 0;
  const api = {
    GET: (path: string, init?: { params?: { query?: unknown } }) => {
      calls += 1;
      seen.push({ path, query: init?.params?.query, body: null });
      const next = calls === 1 ? "c1" : "c1";
      const data = calls === 1
        ? { items: [rule], next_cursor: next }
        : { items: [{ ...rule, id: "r2", name: "Casa" }], next_cursor: "c1" };
      return Promise.resolve({ data, response: new Response(null, { status: 200 }) });
    },
  } as unknown as Client<paths>;
  const page = await loadRules(api, ruleQuery("/rules"));
  assert.equal("items" in page ? page.items.length : 0, 2);
  assert.equal("complete" in page ? page.complete : false, true);
  assert.equal("version" in page ? page.version : 0, 4);
  assert.equal(seen.length, 2);
});

void test("a refused page and a blank body stay on the list", async () => {
  const refused = await loadRules(client(401, { code: "unauthenticated" }, []), ruleQuery("/rules"));
  assert.equal("code" in refused ? refused.code : "", "unauthenticated");
  const blank = await loadRules(client(200, {}, []), ruleQuery("/rules?q=Regra"));
  assert.equal("code" in blank ? blank.code : "", "invalid_body");
  const groups = await loadGroups(client(200, { items: [{ id: "g1", name: "Grupo teste", enabled: true, sort: 0 }] }, []));
  assert.equal("items" in groups ? groups.items.length : 0, 1);
  const missing = await loadGroups(client(200, {}, []));
  assert.equal("code" in missing ? missing.code : "", "invalid_body");
});

void test("a walk that never repeats is incomplete", async () => {
  let calls = 0;
  const api = {
    GET: () => {
      calls += 1;
      return Promise.resolve({
        data: { items: [], next_cursor: `c${String(calls)}` },
        response: new Response(null, { status: 200 }),
      });
    },
  } as unknown as Client<paths>;
  const page = await loadRules(api, ruleQuery("/rules"));
  assert.equal("complete" in page ? page.complete : true, false);
  assert.equal(calls, 100);
});

void test("reorder, bulk, groups, duplicate, and archive report a refusal", async () => {
  const seen: Seen[] = [];
  assert.equal(await reorderRules(client(200, { updated: 2 }, seen), 4, ["r1", "r2"]), null);
  assert.deepEqual(seen[0]?.body, { ruleset_version: 4, ordered_ids: ["r1", "r2"] });
  const stale = await reorderRules(client(409, { code: "ruleset_changed" }, []), 1, ["r1"]);
  assert.equal(stale?.code, "ruleset_changed");
  const moved = await bulkRules(client(200, { updated: 1 }, seen), "move", ["r1"], "g1");
  assert.deepEqual(moved, { updated: 1 });
  const cleared = await bulkRules(client(200, { updated: 1 }, seen), "disable", ["r1"], "");
  assert.equal("updated" in cleared ? cleared.updated : 0, 1);
  const bad = await bulkRules(client(200, {}, []), "enable", ["r1"], "");
  assert.equal("code" in bad ? bad.code : "", "invalid_body");
  const denied = await bulkRules(client(422, { code: "rule_reference_invalid" }, []), "move", ["r1"], "");
  assert.equal("code" in denied ? denied.code : "", "rule_reference_invalid");
  assert.equal(await setGroupEnabled(client(200, {}, []), "g1", false), null);
  assert.equal(await createGroup(client(201, {}, []), "Grupo teste"), null);
  assert.equal(await duplicateRule(client(201, {}, []), "r1"), null);
  assert.equal(await archiveRule(client(200, {}, []), "r1"), null);
  const refused = await archiveRule(client(409, { code: "conflict" }, []), "r1");
  assert.equal(refused?.code, "conflict");
});

void test("the bundle loads rules and groups", async () => {
  const api = {
    GET: (path: string) => Promise.resolve({
      data: path.includes("group")
        ? { items: [{ id: "g1", name: "Grupo teste", enabled: true, sort: 1 }] }
        : { items: [rule], next_cursor: null },
      response: new Response(null, { status: 200 }),
    }),
  } as unknown as Client<paths>;
  const wired = rulesActions(api);
  const page = await wired.load("/rules");
  assert.equal("rules" in page ? page.rules.items[0]?.name : "", "Regra teste");
  const failed = await rulesActions(client(401, { code: "unauthenticated" }, [])).load("/rules");
  assert.equal("code" in failed ? failed.code : "", "unauthenticated");
  let calls = 0;
  const groupsFail = {
    GET: () => {
      calls += 1;
      const ok = calls === 1;
      return Promise.resolve({
        data: ok ? { items: [], next_cursor: null } : { code: "not_found" },
        response: new Response(null, { status: ok ? 200 : 404 }),
      });
    },
  } as unknown as Client<paths>;
  const refused = await rulesActions(groupsFail).load("/rules");
  assert.equal("code" in refused ? refused.code : "", "not_found");
  const denied = await loadGroups(client(401, { code: "unauthenticated" }, []));
  assert.equal("code" in denied ? denied.code : "", "unauthenticated");
});
