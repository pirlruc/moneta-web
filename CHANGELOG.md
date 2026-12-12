# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-12

### Added

- Static client served by nginx. A `v*` tag publishes the image. The page does not register a line.

### Fixed

- The scratch image copies the musl loader for the platform being built.
- OpenAPI document pinned to engine release `v0.1.0`.
