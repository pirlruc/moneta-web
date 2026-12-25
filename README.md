# moneta-web

Web client for the [moneta](https://github.com/pirlruc/moneta-engine) personal ledger. It is a React application that calls the engine HTTP API. The contract is the [engine v0.1.0 OpenAPI document](https://github.com/pirlruc/moneta-engine/releases/download/v0.1.0/openapi.json), stored at `vendor/moneta/openapi.json` and pinned by release and digest in `vendor/moneta/contract.lock.json`.

## Run

```bash
npm ci
npm run dev
```

The dev server is Vite. The engine is a separate process. This repository does not store bank files.

## Image

A `v*` tag publishes `ghcr.io/pirlruc/moneta-web`. Pin the digest from that release. The process listens on port 8080 and serves the built client. API calls stay on the same origin, so the proxy sends `/api/` to the engine.

```bash
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges \
  --tmpfs /tmp \
  -p 127.0.0.1:8080:8080 \
  ghcr.io/pirlruc/moneta-web@sha256:e1bd83e44d3524d6797fb0b3dcb56539fec20aaa33c0f4043dafc4ae458d7562
```

The page does not register a line. Confirmation stays on the engine.

## Check

```bash
sh scripts/check-ci-local.sh
```

It needs Docker, `gh` with a login, `uv`, and `actionlint`. It runs the checks of the workflows with the scripts of the commits that they pin, and it names each job that only GitHub or a schedule can run. Node runs in the `node:24-bookworm` image.

To move the engine contract to a newer release, run `contract_lock.py --lock vendor/moneta/contract.lock.json update <tag>` from the [pinned commondevops scripts](https://github.com/pirlruc/commondevops/blob/v6.33.0/scripts/contract_lock.py), then `npm run generate:api`.
