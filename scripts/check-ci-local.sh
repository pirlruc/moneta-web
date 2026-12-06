#!/bin/sh
# Local parity for the Node quality gates (CI-008).
set -eu

ROOT="$(CDPATH='' cd -- "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

major="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${major}" -lt 24 ] && [ -z "${MONETA_WEB_IN_NODE:-}" ]; then
  exec docker run --rm -e MONETA_WEB_IN_NODE=1 -v "${ROOT}:/src" -w /src node:24-bookworm \
    bash scripts/check-ci-local.sh
fi

npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm audit --audit-level=high
sh scripts/check-no-data-files.sh
sh scripts/check-submodule-pins.sh
