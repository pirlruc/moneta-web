#!/bin/sh
# SC-DEP-004: both gitlinks equal the peeled annotated tags. scripts/check-submodule-pins.sh is
# refreshed by sync-templates.sh and keeps the guardrails tag, so the scaffold tag is checked here.
set -eu

ROOT="$(git rev-parse --show-toplevel)"
cd "${ROOT}"
sh scripts/check-submodule-pins.sh

# Peeled commit for annotated tag github-scaffold 1.23.0.
SCAFFOLD_TAG="1.23.0"
SCAFFOLD_EXPECT="6147210a9d803e4d94833f325843cd50dc27fa9b"

got="$(git rev-parse 'HEAD:.github/scaffold')"
if [ "${got}" != "${SCAFFOLD_EXPECT}" ]; then
	echo "SC-DEP-004: .github/scaffold gitlink ${got} != ${SCAFFOLD_TAG} ${SCAFFOLD_EXPECT}" >&2
	exit 1
fi
echo "SC-DEP-004: .github/scaffold @ ${SCAFFOLD_TAG} (${SCAFFOLD_EXPECT})"
