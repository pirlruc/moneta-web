#!/bin/sh
# Local parity for the workflows (CI-008). It runs what CI runs, with the scripts of the pinned
# commits, in parts that share no file or port. A job that cannot run here prints
# `skipped: <job> (reason)`, and the run fails when a job below is neither run nor named.
# The first marker is the jobs of ci.yml (GS-CI-008). The second is the jobs of the other workflows.
# ci-jobs: node-quality required
# other-jobs: docs policy pins scaffold-verify threshold-drift suppressions secrets-sast client-contract image-guard lint build scan smoke image-checks publish cleanup version-preflight version supply-chain images release release-digests dependency-review codeql scorecard rescan rescan-packages deviation-reminder eol-node
set -eu

ROOT="$(CDPATH='' cd -- "$(dirname "$0")/.." && pwd)"
cd "${ROOT}"

# Outside the tree, so that no linter of this repository reads the tools.
CACHE="${XDG_CACHE_HOME:-${HOME}/.cache}/moneta-web-ci"
LOGS="${CACHE}/logs"
mkdir -p "${LOGS}"
# Worktrees share the logs, the image names, the Compose project, and the port, so one gate
# runs at a time.
exec 9>"${CACHE}/lock"
flock 9

NODE_IMAGE=node:24-bookworm@sha256:94e2ee3f505eff24c7ce2b866a6df9285f9652c42c9beefd1070ec3effc13e1f
GITLEAKS_IMAGE=ghcr.io/gitleaks/gitleaks@sha256:b109bc5f8f76a38196a3e413704fc5b9e3c32360bce4e4b603bd6f45b3721dbb
IMAGE=moneta-web:local
export WEB_PORT="${WEB_PORT:-18088}"
export COMPOSE_PROJECT_NAME=moneta-web-gate

# The commit that the workflows pin for one repository. It has to be the only one.
pin_of() {
	pins="$(sed -n "s|.*uses: *pirlruc/$1/\.github/workflows/[^@]*@\([0-9a-f]\{40\}\).*|\1|p" .github/workflows/*.yml | sort -u)"
	if [ "$(printf '%s\n' "${pins}" | grep -c .)" -ne 1 ]; then
		echo "error: the workflows must pin $1 at exactly one commit. Found: ${pins:-none}" >&2
		exit 1
	fi
	echo "${pins}"
}

# Fetch a repository at its pinned commit into the cache and print the folder.
checkout_pin() {
	pin="$(pin_of "$1")"
	dest="${CACHE}/$1-${pin}"
	if [ "$(git -C "${dest}" rev-parse HEAD 2>/dev/null || true)" != "${pin}" ]; then
		rm -rf "${dest}"
		mkdir -p "${dest}"
		git -C "${dest}" init -q
		git -C "${dest}" fetch -q --depth 1 "https://github.com/pirlruc/$1.git" "${pin}"
		git -C "${dest}" checkout -q --detach FETCH_HEAD
	fi
	echo "${dest}"
}

RAN=""
SKIPPED=""
ran() {
	RAN="${RAN} $*"
}
skipped() {
	echo "skipped: $1 ($2)"
	SKIPPED="${SKIPPED} $1"
}

echo "==> base branch and pinned tools"
# Every comparison with the base needs the base as GitHub has it.
git fetch --quiet origin main
COMMON="$(checkout_pin commondevops)"
CONTAINER="$(checkout_pin containerdevops)"
NODEDEVOPS="$(checkout_pin nodedevops)"
# The hash-locked tools of commondevops: the YAML parser, and semgrep for secrets-sast.
VENV="${CACHE}/venv-$(pin_of commondevops)"
if [ ! -f "${VENV}/complete" ]; then
	uv venv -q --clear --python 3.13 "${VENV}"
	VIRTUAL_ENV="${VENV}" uv pip install -q --no-deps --require-hashes \
		-r "${COMMON}/scripts/requirements.txt"
	VIRTUAL_ENV="${VENV}" uv pip install -q --require-hashes -r "${COMMON}/scripts/scaffold-requirements.txt"
	: >"${VENV}/complete"
fi

ops_and_release() {
	# docs, policy, pins, scaffold-verify, threshold-drift, suppressions, client-contract,
	# and version-preflight, from the pinned reusable workflows. It names the steps it cannot run.
	sh scripts/run-ops-local.sh .github/workflows/ops.yml
	sh scripts/run-ops-local.sh .github/workflows/release.yml
}

secrets_sast() {
	# The history of every branch, as the hosted gitleaks step reads it.
	git_common="$(git rev-parse --path-format=absolute --git-common-dir)"
	docker run --rm -u "$(id -u):$(id -g)" -v "${ROOT}:${ROOT}:ro" -v "${git_common}:${git_common}:ro" -w "${ROOT}" \
		"${GITLEAKS_IMAGE}" detect --source . --config .gitleaks.toml --no-banner --redact
	"${VENV}/bin/semgrep" scan --error --config auto .
}

web_gates() {
	docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "${ROOT}:/src" \
		-v "${NODEDEVOPS}/scripts:/gates:ro" -w /src "${NODE_IMAGE}" sh -ec '
		profile=docs/guardrails/node/profile.thresholds.yml
		STATEMENTS="$(node /gates/read-floor.mjs statement_coverage 0 "${profile}" 95)"
		BRANCHES="$(node /gates/read-floor.mjs branch_coverage 0 "${profile}" 95)"
		COMPLEXITY="$(node /gates/read-floor.mjs max_cyclomatic_complexity 0 "${profile}" 8)"
		export STATEMENTS BRANCHES
		npm ci --no-audit --no-fund
		npm run generate:api
		npx --no-install eslint .
		node /gates/check-complexity.mjs "${COMPLEXITY}"
		npm run typecheck
		node /gates/check-strict-tsc.mjs tsconfig.json
		npx --no-install knip
		node --import tsx scripts/check-i18n.mjs
		rm -f coverage/lcov.info
		npm run test:coverage
		node /gates/check-coverage.mjs coverage/lcov.info
		npm run build
		npm audit --audit-level=high'
}

image_gates() {
	docker build -q -t "${IMAGE}" .
	# hadolint, base image age, structure test, size, dive, dockle, trivy, syft, and grype.
	bash "${CONTAINER}/scripts/check-container-local.sh" --dockerfile "${ROOT}/Dockerfile" \
		--context "${ROOT}" --size-class application --image "${IMAGE}" \
		--structure-test "${ROOT}/container-structure-test.yml"
	# The step above scans only the language packages. The scan job also reads the packages of
	# the distribution, so scan those here as well, with the same script.
	scan="$(mktemp -d)"
	tools="${XDG_CACHE_HOME:-${HOME}/.cache}/containerdevops-local/tools"
	HOME="${tools}" INSTALL_ONLY=trivy,syft,grype bash "${CONTAINER}/scripts/install-container-tools.sh"
	daemon="${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}"
	for scanner in trivy:HIGH syft:high grype:high; do
		PATH="${tools}/.local/bin:${PATH}" DOCKER_HOST="${daemon}" TRIVY_CACHE_DIR="${CACHE}/trivy" \
			IMAGE="${IMAGE}" RESULTS_DIR="${scan}" PKG_TYPES=os,library SEV="${scanner#*:}" \
			bash "${CONTAINER}/scripts/scan-image.sh" "${scanner%:*}"
	done
	# image-checks: the package list of the scan, then the running image.
	python3 scripts/check-sbom-packages.py "${scan}/sbom.cdx.json"
	rm -rf "${scan}"
	python3 scripts/check-image.py "${IMAGE}"
	# compose-smoke: the same checks and script as the hosted job, on a port of the gate.
	checks="$("${VENV}/bin/python" -c 'import sys, yaml; print(yaml.safe_load(open(sys.argv[1]))["jobs"]["smoke"]["with"]["http_checks"])' \
		.github/workflows/container.yml | sed "s/127.0.0.1:8080/127.0.0.1:${WEB_PORT}/")"
	# The script does not build, so build first: an old moneta-web:smoke would pass for this tree.
	docker compose -f docker-compose.smoke.yml build --quiet
	HTTP_CHECKS="${checks}" COMPOSE_FILES=docker-compose.smoke.yml COMPOSE_PROJECT="${COMPOSE_PROJECT_NAME}" \
		bash "${CONTAINER}/scripts/compose-smoke.sh"
}

workflow_lint() {
	actionlint
	sh scripts/check-no-data-files.sh
	sh scripts/check-pins.sh
}

# Each part writes its own log. The logs print in order, and one failed part fails the run.
echo "==> ops, secrets, web, image, and workflow checks, at the same time"
PARTS="ops_and_release secrets_sast web_gates image_gates workflow_lint"
pids=""
for part in ${PARTS}; do
	(
		set -eu
		"${part}"
	) >"${LOGS}/${part}.log" 2>&1 &
	pids="${pids} ${part}:$!"
done
broken=""
for entry in ${pids}; do
	wait "${entry##*:}" || broken="${broken} ${entry%%:*}"
	echo "==> ${entry%%:*}"
	cat "${LOGS}/${entry%%:*}.log"
done
if [ -n "${broken}" ]; then
	echo "failed:${broken} (logs in ${LOGS})" >&2
	exit 1
fi

# client-contract: the lock matches the release, and web_gates generated the client again.
python3 "${COMMON}/scripts/contract_lock.py" --lock vendor/moneta/contract.lock.json check --release
git diff --exit-code -- src/generated

ran node-quality docs policy pins scaffold-verify threshold-drift suppressions secrets-sast client-contract
ran lint build scan smoke image-checks version-preflight

echo "==> jobs that only GitHub or a schedule can run"
skipped required "an aggregate of GitHub job results"
skipped image-guard "runs only on a Dependabot pull request"
skipped publish "pushes and signs the image on a tag. The arm64 build and its structure test run only there"
skipped cleanup "deletes the handoff tag from the registry"
skipped version "a one-line output of the tag, which only a tag push has"
skipped supply-chain "needs the code scanning upload of a tag run"
skipped images "calls container.yml on a tag. Its jobs are run or named here"
skipped release "needs contents: write on a tag"
skipped release-digests "needs the published image and contents: write"
skipped dependency-review "needs the pull request diff from the GitHub API"
skipped codeql "needs the code scanning upload"
skipped scorecard "needs the GitHub API and runs on the default branch"
skipped rescan "weekly: scans the published image and uploads to code scanning"
skipped rescan-packages "weekly: reads the report of rescan"
skipped deviation-reminder "weekly: writes issues"
skipped eol-node "weekly: reads endoflife.date and writes issues"

echo "==> every job of the workflows is run or named above"
PATH="${VENV}/bin:${PATH}" sh .github/scaffold/scripts/check-ci-jobs.sh .
"${VENV}/bin/python" - "${RAN}" "${SKIPPED}" <<'PY'
import pathlib
import sys

import yaml

handled = set(sys.argv[1].split()) | set(sys.argv[2].split())
lines = pathlib.Path("scripts/check-ci-local.sh").read_text(encoding="utf-8").splitlines()
listed = set()
for marker in ("# ci-jobs: ", "# other-jobs: "):
    listed |= set(next(line for line in lines if line.startswith(marker)).removeprefix(marker).split())
found = {
    job
    for path in pathlib.Path(".github/workflows").glob("*.yml")
    for job in yaml.safe_load(path.read_text(encoding="utf-8"))["jobs"]
}
problems = sorted(found ^ listed) + sorted(listed - handled)
if problems:
    sys.exit("jobs that are not in a marker, or not run or named: " + " ".join(problems))
print(f"{len(found)} job names: {len(set(sys.argv[1].split()))} run, {len(set(sys.argv[2].split()))} named as skipped")
PY

echo "==> check-ci-local passed"
