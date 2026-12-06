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
| P0 T4 | Local CI green on Node 24. Vite, i18n, money format, one component test, OpenAPI vendor pin. TSX branches map in lcov, so node:test stays. |

## Commands

```bash
bash scripts/check-ci-local.sh
```

Host Node older than 24 runs that script in `node:24-bookworm`. CI calls nodedevops `node-quality.yml` at `0840bcd1`.

## Layout

`src/domain` is pure TypeScript. `src/ui` and `src/app` are React. `vendor/moneta/openapi.json` is the engine document. `vendor/moneta/SHA256` is its digest. `npm run generate:api` refuses a mismatch and writes `src/generated/schema.ts`.

## Known pitfalls

- The host may be Node 22. The coverage gate is Node 24. `Greeting.tsx` line 6 is two `BRDA` counts, so the tsx loader attributes TSX branches.
- `src/main.tsx` and `src/generated/**` are outside the coverage include. Do not hide a TSX branch that way.
- `openapi-typescript` 7.13 declares a TypeScript 5 peer. `.npmrc` sets `legacy-peer-deps` so `npm ci` can install TypeScript 6. The generated schema typechecks.
- `coverage/coverage-summary.json` counts every lcov `DA` line, including imports Node records as uncovered. That total sits just above 95. Keep new source covered.
- `.gitignore` ignores `/coverage/` only. `src/coverage/` is the adapter under test. A bare `coverage/` pattern hides it from git, and CI then misses those tests.
- Node's lcov reporter does not create `coverage/`. `test:coverage` runs `mkdir -p coverage` first. A clean checkout fails with ENOENT otherwise.

## Suggested next work

1. Generate the typed client and a signed-in shell against the vendored document.
2. Add pages on top of this skeleton. The TSX coverage spike stayed on node:test.

*Last updated: 2026-12-06*
