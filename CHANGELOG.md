# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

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
