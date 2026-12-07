# AI agent handoff — moneta-web

## Identity

| Field | Value |
| --- | --- |
| System | moneta-web: browser client for the moneta ledger |
| Checkout | this repository |
| Engine | https://github.com/pirlruc/moneta-engine |
| Pins | guardrails 1.19.1 `3d404035`, scaffold 1.18.0 `a9a98af`, nodedevops 1.3.0 `0840bcd1` |

## Delivery status

| Phase | State |
| --- | --- |
| P0 T4 | On `main`. Vite, i18n, money format, OpenAPI vendor pin. TSX branches map in lcov, so node:test stays. |
| P7 T2 | Typed client, pagination cap, `parseMinor`, and `MoneyInput`. fast-check round-trips both locales. |
| P7 T3a | Catalog checks, namespaces, and the pre-login locale. |

## Commands

```bash
bash scripts/check-ci-local.sh
```

Host Node older than 24 runs that script in `node:24-bookworm`. CI calls nodedevops `node-quality.yml` at `0840bcd1`.

## Layout

`src/domain` is pure TypeScript. `src/api` is the typed client. `src/ui` and `src/app` are React. `vendor/moneta/openapi.json` is the engine document. `vendor/moneta/SHA256` is its digest. `npm run generate:api` refuses a mismatch and writes `src/generated/schema.ts`.

## Known pitfalls

- The host may be Node 22. The coverage gate is Node 24. `Greeting.tsx` line 6 is two `BRDA` counts, so the tsx loader attributes TSX branches.
- `src/main.tsx` and `src/generated/**` are outside the coverage include. Do not hide a TSX branch that way.
- `openapi-typescript` 7.13 declares a TypeScript 5 peer. `.npmrc` sets `legacy-peer-deps` so `npm ci` can install TypeScript 6. The generated schema typechecks.
- `coverage/coverage-summary.json` counts every lcov `DA` line, including imports Node records as uncovered. New source needs tests so that total stays at or above 95.
- A one-digit fraction is tenths (`1,5` is `1,50`), so `parseMinor` pads with `padEnd`.
- `.gitignore` ignores `/coverage/` only. `src/coverage/` is the adapter under test. A bare `coverage/` pattern hides it from git, and CI then misses those tests.
- Node's lcov reporter does not create `coverage/`. `test:coverage` runs `mkdir -p coverage` first. A clean checkout fails with ENOENT otherwise.
- `scripts/check-i18n.mjs` ignores the JSON catalogs when it looks for unused keys. Common keys are quoted paths (`"app.title"`). Other namespaces are quoted as `errors:code`. The vendored OpenAPI document has no error-code enum, so that gate matches an empty set until the engine publishes one.
- Before login, `localStorage` key `moneta.locale` stores `pt-PT` or `en`. Anything else falls through to `navigator.languages`. After login the server locale wins.

## Suggested next work

1. Login shell, theme, and language menu (P7 T3b). Parsers stay after the shell.

*Last updated: 2026-12-07*
