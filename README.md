# moneta-web

Web client for the [moneta](https://github.com/pirlruc/moneta-engine) personal ledger. It is a React application that calls the engine HTTP API. The contract is the OpenAPI document in `vendor/moneta/openapi.json`, pinned by the digest in `vendor/moneta/SHA256`.

## Run

```bash
npm ci
npm run dev
```

The dev server is Vite. The engine is a separate process. This repository does not store bank files.

## Check

```bash
bash scripts/check-ci-local.sh
```

Node 24 is required. A host with an older Node runs that script inside the `node:24-bookworm` image.
