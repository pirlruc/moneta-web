# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A failed load shows a localized message and a Retry button. A render failure shows a recovery view.
- Each route sets the document title, and a navigation moves the focus to the page heading.
- The client accepts the `moneta_csrf` cookie of an engine that runs without TLS.
- The navigation groups the pages under four headings, and lists Card statements.
- An address with no page says so and links to the dashboard.
- The security policy asks for a private report through GitHub.

### Fixed

- Enter on a button or a picker of the review card no longer confirms the line, and a held key does nothing.
- A scope or category changed on Review is saved before the confirm, also in table mode. When a save fails, nothing is registered.
- A split is not saved while the percents on the screen differ from its amounts.
- Applying the legacy map first saves the mapping still being edited.
- A refused request shows its own message instead of "unknown", and a changed proposal reloads.
- A lost network no longer leaves a page on "loading", and a failed action keeps what was typed.
- Back and Forward change the page.
- An expired session shows the sign-in form and returns to the same page.
- The CSV export downloads the file instead of failing to read it as JSON.
- The translation check reads each source file once, without checking the path first.
- The statement upload goes through the client, so an expired session applies to it too.

### Changed

- `/taxonomy` is `/categories`, `/settings` is `/settings/profile`, the CSV export is `/settings/inputs`, `/reports` is `/reports/annual`, and `/reports/cards` is `/statements`. The old addresses redirect.
- `/members` opens the first adult, with the other adults listed above the report.
- The search text and the trend series key stay out of the address. A reload and Back keep them, and a copied link opens without them.
- The image uses the current `node:24-alpine` base, and its health probe is busybox `1.38.0-r13`.
- ESLint 10. The `legacy-peer-deps` setting is gone.
- CI uses guardrails and github-scaffold `1.23.0`, nodedevops `1.11.0`, containerdevops `6.27.0`, and commondevops `v6.33.0`.
- The engine contract is pinned in `vendor/moneta/contract.lock.json`.

### Security

- The image no longer ships a busybox with CVE-2026-124747.

## [0.1.0] - 2026-12-12

### Added

- Static client served by nginx. A `v*` tag publishes the image. The page does not register a line.

### Fixed

- The scratch image copies the musl loader for the platform being built.
- OpenAPI document pinned to engine release `v0.1.0`.
