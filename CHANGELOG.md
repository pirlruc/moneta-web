# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- The image answers its health check with `/usr/bin/moneta-healthcheck`, a static program that asks only `http://127.0.0.1:8080/`.
- Hashed assets are cached as immutable, the entry page is revalidated, and scripts and styles are compressed.
- Every answer carries `Permissions-Policy` and `Cross-Origin-Opener-Policy`.
- A failed load shows a localized message and a Retry button. A render failure shows a recovery view.
- Each route sets the document title, and a navigation moves the focus to the page heading.
- One visual language for every page: colours, sizes, and distances in one file, and styled headings, forms, tables, and buttons in light and dark.
- The search for a page opens as a window over the page. The arrows choose, Enter opens, and Esc closes.
- The summary before several lines are registered is a window that names each line, marks the ones with the default scope, and shows a refusal in place.
- The charts of the dashboard and the trends show amounts, an axis, and a tooltip, work with the arrow keys, and switch to a table with the same numbers.
- Money in shows a plus sign, and each amount field explains an amount it cannot read.
- The client accepts the `moneta_csrf` cookie of an engine that runs without TLS.
- The navigation groups the pages under four headings, marks the open page, and lists Card statements. On a phone and a narrow window it is a bar with the daily pages and a menu with every page.
- Review shows in the navigation how many lines wait. The number follows each decision.
- One menu holds the language, the theme, the settings, and the way out. The theme can follow the system again.
- The first Tab stop of a page skips to its content.
- The sign-in form works with a password manager, names an empty field, and says that it is signing in.
- An address with no page says so and links to the dashboard.
- The security policy asks for a private report through GitHub.
- `busy`, `parser_unavailable`, and `internal_error` have their own messages, and a `Retry-After` says how long to wait. A busy upload offers Retry after that time and never sends the file again by itself.
- A confirm of a grouped line names the other members of the group, for engines that have groups.
- A revert says how many links to other lines it removed and how many lines of other imports went back to Review.

### Fixed

- Ctrl, Cmd, Shift, or the middle button on a link of the navigation opens a tab.
- The fields of a split, the pickers of Review, and the last column of the transactions have a name.
- A date in a table no longer breaks over two lines.
- A page that is still loading shows grey shapes in the size of the content, and a fast answer shows none.
- A second click on the confirm button of the summary no longer sends the same lines twice.
- A closed window gives the focus back to the button that opened it.
- A dark system no longer flashes a light page at the start.
- The average of a category is a line over its bar, so it also shows when it is lower than the month.
- No page scrolls sideways at 320 pixels.
- Enter on a button or a picker of the review card no longer confirms the line, and a held key does nothing.
- A scope or category changed on Review is saved before the confirm, also in table mode. When a save fails, nothing is registered.
- A split is not saved while the percents on the screen differ from its amounts.
- Applying the legacy map first saves the mapping still being edited.
- A refused request shows its own message instead of "unknown", and a changed proposal reloads.
- A lost network no longer leaves a page on "loading", and a failed action keeps what was typed.
- Back and Forward change the page.
- A missing asset answers `404` instead of the entry page.
- An expired session shows the sign-in form and returns to the same page.
- The CSV export downloads the file instead of failing to read it as JSON.
- The translation check reads each source file once, without checking the path first.
- The statement upload goes through the client, so an expired session applies to it too.
- A changed proposal updates the row the engine names, not the clicked one. An incomplete group reads the queue again.
- Group members that are already decided stay out of the review queue.
- Changing the name-conflict choice on `/rules/exchange` previews the chosen file again.
- The form for a new preview, after a stale one, lists the accounts.

### Changed

- `/taxonomy` is `/categories`, `/settings` is `/settings/profile`, the CSV export is `/settings/inputs`, `/reports` is `/reports/annual`, and `/reports/cards` is `/statements`. The old addresses redirect.
- `/members` opens the first adult, with the other adults listed above the report.
- The search text and the trend series key stay out of the address. A reload and Back keep them, and a copied link opens without them.
- **Breaking for deployments:** `/usr/bin/wget` is gone. A health check that calls it has to call `/usr/bin/moneta-healthcheck` with no argument.
- The image runs as `101:102`, and its entrypoint is `nginx -e stderr`.
- The image uses the current `node:24-alpine` base.
- ESLint 10. The `legacy-peer-deps` setting is gone.
- CI uses guardrails and github-scaffold `1.23.0`, nodedevops `1.11.0`, containerdevops `6.27.0`, and commondevops `v6.33.0`.
- The engine contract is pinned in `vendor/moneta/contract.lock.json`.

### Security

- The image ships no BusyBox, so it has no shell under any name.
- The image keeps its package list, so Trivy, Syft, and Grype see nginx, OpenSSL, pcre2, zlib, and musl. CI fails when the list is empty.
- The access log no longer stores the query string or the `Referer`.

## [0.1.0] - 2026-12-12

### Added

- Static client served by nginx. A `v*` tag publishes the image. The page does not register a line.

### Fixed

- The scratch image copies the musl loader for the platform being built.
- OpenAPI document pinned to engine release `v0.1.0`.
