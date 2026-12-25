#!/bin/sh
# Fail when the project gates disagree with the pinned node profile.
set -eu

cd "$(git rev-parse --show-toplevel)"
PROFILE=docs/guardrails/node/profile.thresholds.yml

threshold() {
	value="$(sed -n "s/^$1:[[:space:]]*\([0-9][0-9]*\).*/\1/p" "${PROFILE}")"
	if [ -z "${value}" ]; then
		echo "missing $1 in ${PROFILE}" >&2
		exit 1
	fi
	echo "${value}"
}

expect() {
	if ! grep -F -q -- "$2" "$1"; then
		echo "pinned gates drifted: $1 lacks $2" >&2
		exit 1
	fi
}

lines="$(threshold statement_coverage)"
branches="$(threshold branch_coverage)"
complexity="$(threshold max_cyclomatic_complexity)"
expect package.json "--test-coverage-lines=${lines} "
expect package.json "--test-coverage-branches=${branches} "
expect eslint.config.js "complexity: [\"error\", ${complexity}]"
echo "coverage ${lines}/${branches}, complexity ${complexity}"
