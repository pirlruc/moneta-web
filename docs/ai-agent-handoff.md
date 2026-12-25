# AI agent handoff — moneta-web

## Identity

| Field | Value |
| --- | --- |
| System | moneta-web: browser client for the moneta ledger |
| Checkout | this repository |
| Engine | <https://github.com/pirlruc/moneta-engine> |
| Pins | guardrails 1.23.0 `dbf920f7`, scaffold 1.23.0 `6147210a`, methodologies 1.19.0, nodedevops 1.11.0 `1a9ec968`, containerdevops 6.27.0 `ddad4e92`, commondevops v6.33.0 `f7932e71` |

## Delivery status

| Phase | State |
| --- | --- |
| P0 T4 | On `main`. Vite, i18n, money format, OpenAPI vendor pin. TSX branches map in lcov, so node:test stays. |
| P7 T2 | Typed client, pagination cap, `parseMinor`, and `MoneyInput`. fast-check round-trips both locales. |
| P7 T3a | Catalog checks, namespaces, and the pre-login locale. |
| P7 T3b | Login form, shell, theme, language menu, and command palette. Page bodies are titles only. |
| P7 T4 | On `main` as `3e2144b` (PR #6). Upload wizard on `/import`. A CSV with no saved profile collects a mapping and stores it. The upload is still the account file, so the mapping does not change the parser. History is `/import/history`. Review is a link. Nothing is registered here. |
| P7 T5 | On `main` as `d24b23b` (PR #8). Registered lines on `/transactions`. The drawer edits the split: equal shares, percents, add, remove, and a remainder that must be zero before save. A scope change asks for confirmation and sends the attestation. A part that already has a subcategory cannot be replaced, because the engine has no subcategory list. The detail has no beneficiary, so a save sends none. Tags are names. The list filter is the `q` query only. Explain, templates, bulk edit, and link editing are not on this page. |
| P7 T6 | On `main` as `f2d9010` (PR #12). Card mode and table mode on `/review`. A pending line is confirmed with the proposal hash the person saw. Changing the scope or category patches the proposal first, then confirms. A `proposal_changed` refusal replaces the card. Skip and confirm take the whole confirmation group. Table mode selects at most the loaded page. "Confirmar selecionados" shows the per-scope summary and sends it with `POST /api/v1/staging:confirm`. A high-confidence row brings the rest of its confirmation group with it. |
| P8 T1 | On `main` as `0e4ce67` (PR #14). Dashboard on `/dashboard`. The month comes from `GET /api/v1/reports/dashboard`. Pending rows stay out of the totals and, when any are waiting, a banner links to Rever. Category bars and the twelve-month columns are drawn from `chartOptions.ts`. A bar opens Movimentos filtered by that category id. The transfer figure has no adult name: null means the household has no pair, zero means nothing is owed. |
| P8 T2 | On `main` as `61f7517` (PR #16). Conjunta on `/joint`. Pessoal lists active adults on `/members` and opens one adult at `/members/:id`. The year and the grouping come from the query, and both reports ask for corrected mode. Pending rows stay out of the totals and, when any are waiting, a banner links to Rever. Conjunta shows each period's category totals. Pessoal shows received, own expenses, joint share, expenses, and difference. The joint document has no transfer figure and no rates. The member document has no own-category columns and no yearly rates. |
| P8 T3 | On `main` as `fc4a262` (PR #18). Relatórios on `/reports/:tab` (annual history, one trend series, tag totals, card reconciliation). Cashback on `/cashback` for one programme and one year. Dinheiro on `/cash` lists withdrawals, recorded cash, unexplained cash, and the cash lines. The cash form posts `POST /api/v1/transactions`; that save is the confirmation. |
| P8 T4 | On `main` as `2bd174e` (PR #20). Categorias on `/taxonomy` (now `/categories`) (bilingual labels, missing-English filter, tags, legacy map). Definições on `/settings` (now `/settings/profile` for the language and `/settings/inputs` for the CSV export). |
| P8 T5 | On `main` as `9f3ee8b` (PR #22). Regras on `/rules`: the active list, groups, reorder of the full list, and bulk enable, disable, archive, and move. |
| P8 T6 | On `main` as `7a07395` (PR #24). `/rules/new` and `/rules/:id` edit one rule: a condition tree, classify / tag / split, a 400 ms test, and a version conflict dialog. Saving, validating, and testing do not register a line. |
| P8 T7 | On `main` as `4b9298d` (PR #26). `/rules/runs/:id` previews a ruleset, accepts each scope change on its own and category changes together, then queues the apply and can undo it. Movimentos opens that preview. Applying changes registered lines. It does not register an import. |
| P8 T8 | `1fe3a30` (PR #28). `/rules/suggestions`, `/rules/diagnostics`, `/rules/merchants`, `/rules/exchange`, and `/rules/:id/history`. Accepting a suggestion opens the editor and does not save the rule. Restore copies a snapshot forward. Export warns that the file holds merchant names. None of these register a line. |
| P9 T1 | `7118c21` (PR #32). The web image serves the built client on port 8080 as the nginx user. The final stage is scratch and contains nginx from the Alpine package plus the client. The content-security policy is same-origin. A `v*` tag publishes and signs the image. The page does not register a line. Container lint runs hadolint only. The nested ci-lint image is not readable from this repository, and the quality workflow still scans secrets. The engine image is `6b47f04` (PR #71). |
| P9 T2 | `40b6c89` (PR #36) pins engine `v0.1.0`. Tag `v0.1.0` is `0ed6014`. The signed index is `ghcr.io/pirlruc/moneta-web@sha256:e1bd83e44d3524d6797fb0b3dcb56539fec20aaa33c0f4043dafc4ae458d7562`. The page does not register a line. |
| P9 T3 | [homelab-docker-catalog](https://github.com/NidavellirMetal/homelab-docker-catalog) `8b84229` pins that index. [homelab-fleet-gitops](https://github.com/NidavellirMetal/homelab-fleet-gitops) `e413a7d` follows the catalog. Traefik sends `/` to this image. The page does not register a line. |
| P9 T5 | The authored backlog is `docs/issues.yml`. MW-001 is `done`. MW-006-T3 is `done`. MW-006-T4 stays `open` because this repo has no browser end-to-end tests. `docs/continuous-improvement.md` is the reviewer prompt. |
| P8 T9 | `ee116ae` (PR #30). The transaction drawer explains the line from `GET /transactions/{id}/explain`. A deciding rule links to the editor. A stale version offers the existing reapply preview. "Criar regra" prefills the editor and does not save the rule. The override hint appears when a part came from a rule that already has a `high_override` finding. The finding has no count. None of this registers an import. |
| MW-007-T1, T2 | Every engine call ends in one `Outcome`. Screens load and write through `useLoad` and `useAction`. Popstate, route titles, heading focus, expired sessions, and error boundaries are in. |
| MW-007-T3 | The image has no shell: nginx, its libraries, the apk package list, and the static probe `/usr/bin/moneta-healthcheck` (`docker/healthcheck.c`). Cache headers, compression, five security headers on every answer, and a log without the query. Branch `feature-image-probe`, stacked on `feature-real-errors` (PR #69). No release has this image yet. |
| MW-009-T1, kit | Design tokens, base styles, and the first components are in `src/styles` and `src/ui/kit`. The pages keep their markup and get their look from `base.css` and `layout.css` until each one is rebuilt. |
| MW-009-T1, layers | `Dialog`, `Toast`, and `Shortcuts` are in `src/ui/kit`. The palette and the summary before a bulk confirmation use them. No page sends a toast or lists its keys yet. |
| MW-009-T1, data | `DataTable`, `RowList`, `LoadMore`, `FilterBar`, `MonthPicker`, `Tabs`, and `ToggleGroup` are in `src/ui/kit`, `usePages` in `src/ui`, and `BarList`, `Columns`, and `Lines` in `src/ui/charts`. Only the charts are on a page (dashboard, trends). The colour of a category follows its place in the catalog; the dashboard report does not say which categories are expenses, so `dashSeries` skips the ones it does not hold. |
| MW-007 | Done, all four tasks. |
| MW-009-T1, shell | The sidebar, the bar and menu of a phone, the menu of the person, the skip link, the number of lines that wait, and the sign-in form are in. |

## Commands

```bash
sh scripts/check-ci-local.sh
```

It runs what the workflows run, from the pinned commits, in parallel parts. Tool checkouts and logs are under `~/.cache/moneta-web-ci`. It needs Docker, `gh`, `uv`, and `actionlint`, and `HEAD` has to hold the submodule pins. Commit a submodule move before running it.

| Workflow | Jobs |
| --- | --- |
| `ci.yml` | nodedevops `node-quality`: ESLint, complexity, typecheck, strict tsconfig, knip, i18n, tests with LCOV floors, build, audit |
| `ops.yml` | docs, policy, pins, scaffold, threshold drift, suppressions, secrets and SAST, client contract |
| `container.yml` | image guard, lint, build, scan, image checks, Compose header checks, handoff cleanup. Publishes only when `release.yml` calls it |
| `release.yml` | `v*` tag: version preflight, supply chain, signed image, GitHub release, digests |
| `security.yml` | dependency review, CodeQL, Scorecard (also weekly) |
| `weekly.yml` | rescan of the published image, its package list, deviation reminder, Node end of life |

A new job goes into a marker line of `scripts/check-ci-local.sh`, or that script fails. `scripts/check-pins.sh` holds the scaffold tag, and `scripts/check-submodule-pins.sh` the guardrails tag, which `sync-templates.sh` rewrites.

`npm run build:gallery` builds `e2e/gallery` into `dist-gallery`: every component of the kit in every state, with `?lang=en` for English. It is not part of the client. Serve it behind the headers of `nginx/default.conf` when you look at it.

## Layout

`src/domain` is pure TypeScript. `src/api` is the typed client. `src/ui` and `src/app` are React. Every client call is wrapped in `outcome()` from `src/api/outcome.ts`; ESLint rejects a raw call or a bare `fetch`. `src/ui/remote.ts` holds `useLoad`, `useAction`, and `useDebounced`; `src/ui/Remote.tsx` holds `Alert`, `Waiting`, and `Reloaded`. `src/ui/kit` holds one component per file, and `look.ts` their class names. The styles are five files in cascade layers: `tokens`, `base` (elements), `layout` (frame, and pages without components), `components`, and `charts`. `layout.css` styles only elements without a class, so a component is never touched by it. `src/styles/contrast.test.ts` fails when a colour drops below its contrast. Tests use the real client over a fake `fetch` (`src/test/api.ts`). `vendor/moneta/openapi.json` is the engine document. `vendor/moneta/contract.lock.json` names its release and digest, and `common-client-contract` checks both and the generated `src/generated/schema.ts`.

## Known pitfalls

- The kit texts are the section `kit` in `src/i18n/*/kit.json`, part of the `common` namespace. A prop such as `testId` needs a constant, because the literal-string rule reads every JSX attribute.
- Test a component by role and name with `src/test/roles.ts`.
- The image is `scratch` plus a rootfs that `apk add --root=/rootfs --initdb` fills. `/lib/apk/db/installed` is what the scanners read. Do not copy binaries in by hand again: they would be invisible to the scan.
- nginx asks for `/bin/sh`, so apk installs BusyBox. The Dockerfile removes its files and package records. A new nginx dependency that brings a program fails `scripts/check-image.py`.
- The apk pins (nginx, OpenSSL, pcre2, zlib, musl, gcc) have no Dependabot updater. Alpine drops a superseded version, so a base image bump can need new pins. `musl-dev` has to match `musl`, because the probe links it statically and the scanners see only the package.
- `COPY --chmod=644` gives a directory that it creates the mode 644. The Dockerfile makes `conf.d` first.
- A location with its own `add_header` inherits none. Include `nginx/security-headers.conf` in it, and keep `error_log` at `crit`: lower messages quote the query.
- The probe tests run inside the image build (`RUN --network=none`), for each platform.
- **The weekly `rescan-packages` job fails until a release after `v0.1.0` is published**, because `v0.1.0` has no package list. The catalog pin of `v0.1.0` still calls `/usr/bin/wget`; move the pin and the health check together.
- Publish smoke is `/usr/sbin/nginx -t`, run as the entrypoint. Tag `v0.1.0` on `1218d26` pushed `sha256:5976827aafa1d9958330d61adcee5e48fdc509f7fb311ca84a1698277a4351c5` unsigned. The tag is now `0ed6014`. Cosign signed `sha256:e1bd83e44d3524d6797fb0b3dcb56539fec20aaa33c0f4043dafc4ae458d7562`.
- The tests load TypeScript through `scripts/test-loader.mjs`, which keeps the lines of the source. `tsx` joins its output into one line, and Node then counted imports, constants and types as code that never ran: 94.96 instead of 99.29. Do not load the tests with `tsx`.
- Gate runs from two worktrees share `moneta-web:local`, `moneta-web:smoke`, the Compose project, and port 18088. `check-ci-local.sh` now takes a lock, but a branch without this change does not.
- The host may be Node 22. Node runs in `node:24-bookworm`. `Greeting.tsx` line 6 is two `BRDA` counts, so the tsx loader attributes TSX branches.
- `src/main.tsx` and `src/generated/**` are outside the coverage include. Do not hide a TSX branch that way.
- `package.json` has two `overrides`: `openapi-typescript` 7.13 declares a TypeScript 5 peer, and `eslint-plugin-react` 7.37.5 stops at ESLint 9. Remove each one when the package catches up. Only `react/no-danger` is on from that plugin; check that it still reports after an update.
- TypeScript 7 is not usable yet: `typescript-eslint` requires a version below 6.1. Node 25 is not an LTS line, so the image stays on 24.
- Secrets and SAST, and the release supply chain, run in a public job image, because this repository cannot pull the private `ci-lint` and `ci-supply-chain` packages.
- There is no mutation gate (NODE-TEST-005). `src/domain` and `src/api` give about 7,300 mutants, and one run of their tests takes about 25 s, so the StrykerJS command runner does not finish in a hosted job.
- There is no formatter (NODE-RUN-002); `node-quality` prints a warning.
- The coverage floor reads every `DA` line of `coverage/lcov.info`, so a type comment that Node lists as uncovered counts too.
- A one-digit fraction is tenths (`1,5` is `1,50`), so `parseMinor` pads with `padEnd`.
- Node's lcov reporter does not create `coverage/`. `test:coverage` runs `mkdir -p coverage` first. A clean checkout fails with ENOENT otherwise.
- `scripts/check-i18n.mjs` ignores the JSON catalogs when it looks for unused keys. Page keys are quoted paths (`"app.title"`). Other namespaces are quoted as `errors:code`. The vendored OpenAPI document has no error-code enum, so that gate matches an empty set until the engine publishes one.
- Before login, `localStorage` key `moneta.locale` stores `pt-PT` or `en`. Anything else falls through to `navigator.languages`. After login the server locale wins, via `PATCH /api/v1/auth/me`.
- `moneta.theme` stores `light` or `dark`. The choice `system` removes the key and `data-theme`, and the style sheet asks the device. Tokens live in `src/styles/tokens.css`.
- `Shell` draws `Sidebar` from 1024 pixels and `BottomBar` below it (`src/ui/Navigation.tsx`). Both are always in the document and CSS hides one, so a test looks inside the navigation it means. The test ids of the bar start with `bar-`.
- `usePending` (`src/app/pending.ts`) reads `/staging/summary` again after every POST to `/staging` or `/imports` that succeeds, so a page does not have to tell the shell. A read that fails keeps the last number.
- Every link navigates through `openLink` (`src/ui/kit/links.ts`), which leaves Ctrl, Cmd, Shift, Alt, and middle clicks to the browser.
- A pinned bar covers what is under it: `--bar-h` is in the bottom padding of the page, in `scroll-padding-bottom`, and under the toast.
- Compare nodes in a test with `assert.ok(a === b)`. A failure of `assert.equal` prints both nodes with the whole page, and that took 9 GB of memory. The lint rule for the tests catches a query inside the call, not a node in a variable.
- `moneta.shortcuts` stores `off` when the person does not want keys of one character. `src/domain/shortcuts.ts` reads it. No page writes it yet.
- `sessionStorage` keeps `moneta.chart.<id>` as `chart` or `table`.
- ESLint forbids the `style` attribute. A size that comes from data is an SVG attribute, and a tooltip stands in a `foreignObject`. A browser tool that hides the caret for a screenshot adds empty `style` attributes of its own.
- Define the columns, chips, and chart ids of a page before its `return`. Inside JSX the literal-string rule reads them as text.
- `.sr-only` is absolute, so a box that scrolls needs `position: relative`, or the page scrolls sideways.
- `Modal` calls `showModal()`, so the browser traps the focus. jsdom has no `showModal`; `src/test/setup.ts` adds one that only sets `open`, so a test cannot prove the trap. Look at it in a browser.
- Every page is one entry of `ROUTES` in `src/app/routes.tsx` (`path`, `group`, `labelKey`, `titleKey`, `testId`, `render`). A `testId` puts it in the navigation and the palette. A fixed path goes before a `:` path of the same shape, and anything else is "page not found". Do not add a second router beside `src/app/location.ts`.
- A moved address gets a line in `src/domain/redirects.ts`. `/members` is the one redirect that needs data, so `MemberScreen` does it with `replace`.
- `q`, `merchant`, and the trend `key` never reach the address. `location.ts` keeps them in `history.state` (`src/domain/privateQuery.ts`), and screens still read them from their `path`. A new typed filter goes in that file. A `<a href>` must not carry one.
- Each page has one translation file per language under `src/i18n/<locale>/`, bundled by that folder's `index.ts`. A file holds its own top-level section, `common.json` holds what the shell shares, and `report.json` what the period reports share. `check-i18n.mjs` compares each file between the languages.
- What the engine sends after 0.1.0, and the vendored contract does not declare, is in `src/api/nextContract.ts` (`members`, `row_id`, the revert counts). W11 replaces that file when the release candidate is pinned. Do not edit the vendored document or the generated types. Engine 0.1.0 refuses an extra request field, so send `members` only for a card with a group.
- `Outcome` carries `retryAfter` from the `Retry-After` header. `errorText` adds it to the message and the Retry button of `Alert` waits it out. An upload is never repeated by the client.
- The client has no password-change screen. Its refusals already have messages.
- The client calls `onUnauthorized` for every 401 except the login request. The shell stays mounted, hidden, behind the sign-in form, so a half-filled form survives; another account gets a new shell.
- A new `load` function identity means new inputs to `useLoad`, so wrap it in `useCallback`. `useAction` runs one request at a time per scope and ignores a second click while it is pending.
- A new engine error code needs a line in both `errors.json` files and in `ERROR_KEYS`. Without it the page shows the status only. The engine answers 422 `invalid_body` without field errors.
- The tests need Node 24. Node 22 fails in jsdom with `ERR_VM_MODULE_LINK_FAILURE`. Without Node 24 on the host, run one command in the image: `docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/w" -w /w node:24-alpine npm run -s test`. `scripts/check-ci-local.sh` already uses that version.
- fast-check 5 returns a promise from `fc.assert`. A property test without `await` checks nothing. The lint rule `no-floating-promises` catches it.
- Import list and detail JSON is an empty object in the engine document, so the generated client types those bodies as unknown. The upload body is `never` in the generated types, so `uploadFile` passes the form through `bodySerializer`. A saved profile is options only.
- The history and staged summary show pending, skipped, and possible duplicates. The engine does not return a balance check or confidence bands, so the wizard does not invent them. Revert asks twice. A refusal stays on the page as an errors-catalog notice.
- Allocation replace wants a subcategory code, and there is no list of subcategories. A part that has a subcategory id is left unchanged. Saving `subcategory_code: null` would clear it. The detail also omits `beneficiary_id`, so a save sends null. Tag ids on the detail are resolved through `GET /api/v1/tags` by name. An unknown tag blocks the save.
- Playwright is not in this repo. The list, the split editor, the review cards, the attestation dialog, and the dashboard are covered by component tests and fast-check. A staged line is registered only by confirm. Charts are CSS bars from `chartOptions.ts`. ECharts is not a dependency.
- The transaction list reads `q` and `category`. `category` is a category id sent as `category_ids`. The dashboard bar uses it. The list still has no other filters.
- The joint report is periods of category totals. The member report is received, own expenses, joint share, expenses, and difference. Neither document includes a transfer figure, a partner name, own-category columns, or yearly rates, so those pages do not invent them. Both requests use corrected mode.
- Relatórios draws annual years, one trend series, tag totals, and card status. There is no beneficiary catalog and no second year on the trend. Cashback is one programme for one year; a missing programme stays on the page as `not_found`. Dinheiro lists withdrawals, recorded cash, unexplained cash, and the lines. The cash form posts a manual line, and that save is the confirmation. Charts stay CSS bars.
- Categorias has no subcategory list, so the page cannot show a tree of existing children or a merge picker. A subcategory created in the session is the POST response only. Deactivating a category that rules still name returns `referenced_by_rules` until the save sends `disable_rules`. Legacy apply marks mappings applied and does not register a line. CSV export downloads confirmed allocations. Language reuses `PATCH /api/v1/auth/me`.
- Reorder sends every active rule id and the ruleset version. It is offered only on the unfiltered list, because a filtered subset is not the active set. A `ruleset_changed` refusal reloads the list. Bulk enable, disable, archive, and move do not register a line.
- The editor saves a rule and does not register a line. Validate and test write nothing. An unreadable tree is locked. Amounts are integer minor units (`low,high` for between). The history test waits 400 ms. A version conflict reloads the returned rule or resubmits on its version.
- A reclassify preview does not change a line. Apply sends `If-Match` with the preview hash and queues a job. Each scope change needs its own tick. Category changes share one toggle. A scope summary is required only when a chosen line changes scope. The preview item has parts, not a description or a date. Undo restores lines that still match the applied parts.
- A suggestion list has the merchant, the sign, the support, and the share. The proposed action arrives only from accept, and the rule is not saved until the editor is saved. The draft is held in memory until that editor opens; a reload opens a blank rule. Lint queues a job and there is no job-status route. Saving an alias queues a merchant-key recompute and does not rewrite descriptions. Export warns that the file holds merchant names. Import apply writes the accepted rules or none of them. Restore appends a new version and does not rewrite history.
- The drawer explanation is the pipeline trace: the deciding step, the rule link, matched conditions, failed pointers, tag rules, history count and share, model ranks, and inactive rules. It does not render a snapshot. `high_override` has no count, so the hint has no number and reads the first lint page. "Criar regra" holds the prefill in memory. Reapply is the same preview the list already opens. Nothing here registers an import.
- Confirm compares the posted allocations with the stored proposal hash. An edited card is patched first, which stores a new hash, and that hash is what confirm sends. A 409 `proposal_changed` body includes `proposal` and no row id, so a bulk refusal reloads the page. The inbox list does not return an account name. The attestation counts a line once per scope it touches and sums the part amounts; `total_count` is the number of lines and `total_minor` is the sum of the line amounts. An edit after the dialog opens disables confirm. Top-3 suggestions and Alt+1..9 are not on this page.

- Card keys act only while the focus is inside the card. A picker or a field keeps every key, a button or a link keeps Enter, and a repeated key does nothing. The card has `tabindex="-1"`, so a click on its text gives it the keys.
- Every confirm on Review goes through `saveThenConfirm`, which patches each row that differs from the stored proposal first. A new way to confirm must use it. The same rule applies anywhere: a button that acts on stored data saves, or refuses, what is edited on screen.
- Not fixed, found on the way: the import profile picked on `/import` is not sent, because the engine document declares no field for it. On `/rules/exchange` the plan on screen is not previewed again when the name-conflict choice changes. On `/rules/runs/:id` the ticks are not cleared when a new preview replaces a stale one.

## Suggested next work

1. Release the image of PR #70, and move the homelab pin and health check together.
2. MW-008: browser tests of the built image. MW-006-T4 stays open until then.
3. Do not register an imported line without confirmation.

*Last updated: 2026-12-25 (navigation, menus, and sign-in; before that the route table, page groups and redirects, merged with the MW-007-T3 image work).*
