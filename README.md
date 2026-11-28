# iroha2-block-explorer-web

This repository is managed by Terraform!

## Build

Node 24.19.0 with Corepack is required; the exact release runtime is also recorded in `.node-version`.

```bash
corepack enable
pnpm i
pnpm build
```

The production container independently pins the readable Node and Caddy tags to their OCI
multi-platform index digests, asserts Node `24.19.0`, and installs the same integrity-pinned pnpm
`10.11.0` used by the local/CI exact-toolchain bootstrap.

### Exact CI and local gate runner

The Jenkins worker is the multi-architecture, digest-pinned Playwright 1.58.2 Noble image so its
Chromium build and native browser dependencies cannot drift. That image ships Node 24.13.0, not the
required Node 24.19.0. Jenkins therefore uses `scripts/bootstrap-exact-toolchain.sh` to download the
official Node 24.19.0 archive for Linux x64/arm64 and verify the checked-in SHA-256. The archive is
rehash-verified on every invocation and freshly extracted into an owner-only per-run directory
before any repository JavaScript executes; cached executables are never trusted. The exact runtime
then installs integrity-pinned Corepack pnpm 10.11.0 into an owner-only per-run directory and runs
every repository gate from the canonical checkout with `CI=1`, a fresh pnpm store, and a forced
frozen/offline install. Corepack registry, credential, and integrity-key overrides are discarded. No project
package or test is executed by the image's original Node binary or a stale Playwright server.

Use the same path locally on macOS or Linux to reproduce the final Jenkins gates:

```bash
sh scripts/bootstrap-exact-toolchain.sh node scripts/run-ci-gates.mjs
```

Enable the live Mochi browser gate only with a clean, canonical checkout at the profile-pinned
Iroha revision. Start that Mochi sandbox first; the CI gate verifies its deterministic seed and
drives Chromium, but does not create or replace the running sandbox. An explicit path is useful
when the qualified checkout is not the literal sibling:

```bash
RUN_LIVE_MOCHI_E2E=1 \
IROHA_REPO_ROOT=/absolute/canonical/path/to/iroha \
sh scripts/bootstrap-exact-toolchain.sh node scripts/run-ci-gates.mjs
```

The path control is discarded unless the live gate is explicitly enabled, and only that gate
receives it. Relative, missing, non-directory, and symlink-traversing paths fail closed; the Mochi
wrapper also rejects any tracked or untracked checkout change before executing upstream code.

The first run populates `iroha-explorer-web-toolchain` under the operating system's temporary
directory. Set `IROHA_EXPLORER_TOOLCHAIN_CACHE` to a normalized absolute path for a different
isolated cache. Its parent must already be canonical and either owner-controlled or the operating
system's sticky temporary root; the cache itself must be a real current-account-owned mode-`0700`
directory. Filesystem roots, home/temp roots, immediate root children, repository paths, symlinks,
and permissive existing caches are rejected. Only rehash-verified archives are trusted from this
cache; Node, Corepack, and pnpm executables are freshly materialized per run. The bootstrap and gate children
also discard `NODE_OPTIONS` and `NODE_PATH`. Local machines without the Playwright Chromium payload can install
the matching browser through the same exact toolchain before running the gates:

```bash
sh scripts/bootstrap-exact-toolchain.sh pnpm playwright:install
```

Build artifacts will be located at `dist` dir.

The SDK dependency is the current browser consumer archive built in the canonical
`../iroha/javascript/iroha_js` checkout at HEAD `b7c167b282a78b1c832f8c27049e819cf2d16d64`,
including the pending contract-call draft-intent API correction.
Its SHA-256 is `24041ddb8c7d46f2fffc5dee587c2ebf47d830a2bb265fa64b99930c681d28f6`.
Two canonical `npm pack` runs under Node 24.19.0 produced identical archives;
`prepack` ran the upstream engine check and atomic `build:dist` owner. The 243-file
inventory records exact package bytes, actual source hashes and build tools in
`vendor/iroha-iroha-js-0.0.3-24041ddb8c7d.files.json`; it does not claim a clean source tree.

Install, `pnpm check:sdk`, and normal build verify the archive and every installed
package file. The checker is read-only: missing distribution files fail
verification. CI checks the archive before dependency installation; postinstall
checks the installed package. The browser HTTP client uses JavaScript; canonical
account and instruction codecs require native Rust and are unavailable in browsers.
Retired Wasm artifacts are absent and the bundle gate rejects emitted Wasm. All
startup assets remain subject to the 540,000-byte gzip entry and total budgets.
The lazy `iroha-compiler` chunk has an 18,000-byte gzip cap: this SDK adds embedded
call-schema/Norito validation and expands compiler response validation. The measured
current chunk is 17,970 bytes. The lazy KotodamaStudio route is 115,966 gzip
bytes with the current SDK’s locked-package and diagnostic contracts; its cap is
118,000 bytes. The 540,000-byte startup cap and all other chunk/route caps remain
unchanged. The app consumes only `compileKotodamaProgram` plus erased type imports;
no new broad browser import contributes to this increase.
Package integrity identifies this consumer build; it does not establish signed
SDK or application release qualification.

### Docker

`Dockerfile` is also provided.

## Development

Frontend talks directly to Torii. Without a `toriiBaseUrl` in `config.json`, a `VITE_API_URL` or a node saved in the
node selector, it uses the page's own origin as the Torii origin, matching the current routes exposed by the upstream
`../iroha` repo.

Set `VITE_API_URL` to a different Torii origin, with no path (for example `http://127.0.0.1:8080`), when developing
against a remote node. Vite’s dev server forwards only the Torii requests the Explorer issues to `http://127.0.0.1:29080`
by default (override with `VITE_TORII_PROXY_TARGET`): the allow-listed `/v1` routes in `vite.config.mts`, including the
read-only collection queries behind the home page and the Network, Activity and Ledger dashboards
(`POST /v1/explorer/{blocks,transactions,transactions/latest,accounts,domains,asset-definitions}/query`) and the Connect
WebSocket, and exactly `GET /status`. Other requests to `/v1` or `/status` get a 404 from the dev server, and root routes
such as `/metrics`, `/health` and `/status/*` never reach Torii. To read through the proxy, create `public/config.json`
pointing at the dev server itself, for example `"toriiBaseUrl": "http://localhost:5173"` with `"toriiForceBaseUrl": true`
and the network's `networkPrefix` (see the runtime config section below). The Network dashboard's `/status` read needs
a Torii built with telemetry whose profile serves it.
The production `Caddyfile` now only serves the built Explorer; there is no `/api` reverse proxy because all data is
fetched directly from Torii’s `/v1/explorer/*` and `/v1/*` app API endpoints and its root `/status` endpoint.

## Runtime config (`config.json`)

The Explorer requires runtime configuration before mounting the app. The file is fetched only from
`${BASE_URL}config.json` (for example `/explorer-iroha2/config.json`). Missing files, invalid profiles, transport
errors, and missing network prefixes reject startup with an explicit retry; no other config location or default
network is selected.

On `taira-explorer.sora.org` and `explorer-bpng.soramitsu.io`, configuration contains exactly
`toriiBaseUrl: "https://taira.sora.org"`, `toriiForceBaseUrl: true`, the authenticated deployment's canonical checked
`networkId`, and `networkPrefix: 369`, optionally with `blockFeedPageLimit` (see below). These production hosts reject
proxy endpoints, absent or different prefixes, and other extra settings. Unpinned development hosts must explicitly configure their selected network's integer prefix from 0 through
65535; all instruction decoding receives that same value without inferring it from addresses or payloads.

On `bokolo-explorer.soramitsu.io`, the only accepted four-field configuration (plus the optional
`blockFeedPageLimit`) binds
`toriiBaseUrl: "https://bokolo.soramitsu.io"` and `toriiForceBaseUrl: true`.
`networkId` must be the canonical checked identity and `networkPrefix` must be the
integer prefix from authenticated CBSI deployment metadata; neither value is copied
from Taira or selected by the browser. The separate Bokolo website remains at the
Torii origin's `/` route. Publish this Explorer config only after the Bokolo
`/v1/*` routes, CORS for the Explorer origin, native revision, signed SDK and
application artifact have been verified together. The Taira-only release tool in
`ops/taira` does not authorize a CBSI Explorer release.

Supported keys:

- `toriiBaseUrl` (string): default Torii base URL used by the node selector when no user override is stored.
- `toriiForceBaseUrl` (boolean): binds every request to the configured endpoint and disables manual, scoped-route, and peer failover overrides.
- `networkPrefix` (integer, required): selected network prefix supplied from authenticated deployment metadata. Taira and
  BPNG require `369`; other profiles accept integers from `0` through `65535`. No string coercion or default is applied.
- `networkId` (string): exact Iroha NetworkId for Connect session identity binding. The production Taira and BPNG hosts require
  the checksum-valid Norito JSON spelling `hash:<64 uppercase hex>#<4 uppercase CRC16>` and preserves it losslessly.
  Raw hexadecimal NetworkIds are rejected. Connect remains disabled when
  this value is absent or invalid; the Explorer never infers it from a Torii URL or substitutes a generic/test
  NetworkId. Production deployments should project it from authenticated ledger metadata.
- `kotodamaCompilerUrl` (string): explicit base URL of a trusted canonical Rust Kotodama compiler service. The Studio
  sends `POST /v1/kotodama/compile` beneath this base URL and sends the complete generated source. This service is
  separate from Torii; the Explorer does not infer or default it from `toriiBaseUrl`. Production URLs must use HTTPS
  (the upstream SDK permits HTTP only for loopback development). Studio compilation remains disabled when this key is
  absent. A build can instead provide the same explicit value through `VITE_KOTODAMA_COMPILER_URL`.
- `blockFeedPageLimit` (`100` or `1000`, default `100`): rows per page of the Network and Activity dashboards' block
  history. Set `1000` only when every node behind the configured Torii origin serves the 1,000-row block feed (Torii
  builds before it refuse such a page with `invalid_limit`, `1..=100`); the dashboards then read a 1,000-block window in
  one request. `1000` requires `toriiForceBaseUrl: true`, so no stored, failover or route-scoped node receives it. Head
  refreshes after each new block, the Blocks list, the home page's latest blocks and every other feed stay at 100 rows.
  The Taira, BPNG and CBSI profiles, and `ops/taira`'s release check, accept the key, so it can be added to a
  deployment's config once its Torii serves that feed. The public Taira and BPNG configs are rendered outside this
  repository by png2-deploy's `poc web-config` (`scripts/sogeri-poc/web/render-config.mjs`), which writes exactly the
  four-field profile without this key, so those sites keep 100-row pages; `poc web` publishes the `config.json` it is
  given after checking only that it is a JSON object. Enabling `1000` there takes a renderer change in png2-deploy (or
  a reviewed config passed with `--config`) after every Taira validator's Torii serves the 1,000-row block feed.
- `sorafsPublicBaseUrl` (string): optional public gateway origin used to build `/sorafs/cid/<cid>/...` links on
  `/sorafs/registry`. When omitted, the explorer falls back to the active Torii base URL and then
  `window.location.origin`.

Example file: `public/config.json.example` (copy to `public/config.json` for local development; it is gitignored).
Production builds intentionally exclude that root file: the deployment server must inject its independently signed and
verified `config.json` instead of accepting developer-local bytes from `dist/`.

History lists use the current native `cursor`/`limit` protocol. Blocks, transactions,
instructions, and deployment history do not synthesize numbered pages or totals. Reads use
Torii responses and validated stream events directly; there is no persisted history cache.
Econometrics uses the authoritative snapshot routes. RWA domain identifiers accept the native
ASCII wire form (`domain.dataspace`), including validated punycode labels.

### Local run

```bash
corepack enable
pnpm i
pnpm dev --host 0.0.0.0 --port 5173
```

### Deterministic Mochi integration chain

The Explorer pins its accepted local integration network in `tests/mochi/explorer-profile.json`.
This local runtime profile is separate from signed Taira release admission. Its integration
evidence must be refreshed for the admitted SDK before supporting new release claims.
The wrapper uses the literal sibling unless `IROHA_REPO_ROOT` names an explicit checkout. At the
Mochi consumer boundary it requires that path to be absolute, normalized, existing, and a canonical
real directory (not a symlink). It also refuses to execute a different revision or a checkout with
tracked or untracked changes, so an upstream bump must be reviewed together with the profile pin and
a fresh Explorer typecheck/build.
It also gives the debug peer runtime a 32 MiB worker-stack floor; set `RUST_MIN_STACK` explicitly
to override that floor for a constrained or instrumented environment.
The wrapper also loads `tests/mochi/explorer-local.toml`, which enables Torii's native CORS policy
only for the explicit loopback Vite/Playwright origins used by this repository.

```bash
pnpm mochi:up
pnpm mochi:status
pnpm mochi:verify-seed
```

Mochi writes runtime-only bootstrap material to `.env.local` and `.mochi/generated/*`; both stay
uncommitted. Use `pnpm mochi:mcp-add-command` to print the exact local MCP registration command,
and `pnpm mochi:down` when the integration chain is no longer needed. `pnpm mochi:reset` wipes only
the profile-scoped local chain state before recreating a fresh deterministic run.
The wrapper selects `/usr/bin/python3` on macOS and `python3` elsewhere for the upstream helper;
set `MOCHI_PYTHON` explicitly to use another validated interpreter.

### Nginx subpath deployment

Explorer can be served from any nginx virtual host under the `/explorer-iroha2/` subpath.

Build the frontend for that subpath:

```bash
VITE_APP_BASE_PATH=/explorer-iroha2 pnpm build
```

Then:

1. Sync `dist/` into the nginx-served subdirectory:

```bash
sudo mkdir -p /var/www/iroha2-block-explorer-web/explorer-iroha2
sudo rsync -a --delete dist/ /var/www/iroha2-block-explorer-web/explorer-iroha2/
```

2. Include `ops/nginx/explorer.subpath.locations.conf` in the existing nginx `server { ... }` block for the target host.
3. Validate and reload nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

`VITE_APP_BASE_PATH` defaults to `/`, so normal root deployments remain unchanged.

### Taira root deployment

The live Taira explorer is served from the nginx root documented in
`ops/taira/README.md`. On the Taira host, run:

```bash
export TAIRA_RUNTIME_CONFIG=/secure/operator/taira-explorer-config.json
ops/taira/deploy-explorer.sh deploy
```

The release runbook requires a clean signed checkout, exact SDK/runtime pin parity, an audited
operator config, a verified nginx root, immutable manifests, atomic cutover, and a retained rollback
release. Complete the one-time baseline initialization in `ops/taira/README.md` before first use.

## Compatibility and Versioning

This frontend tracks the current upstream `../iroha` Torii route surface. There is no `/v2` compatibility layer in the
Explorer routing code; update this repo when Torii routes move.

### Ledger hash routes

Explorer responses contain checksum-bound `hash:<HEX>#<CRC>` identifiers. Keep
that complete identifier when displaying or linking it, and percent-encode each
route segment so `#` is not interpreted as a URL fragment. Before calling Torii
transaction, block, instruction, pipeline, or proof selectors, the API adapter
uses `requireIrohaHash32` to validate the checksum and Iroha marker bit and then
sends raw lowercase hexadecimal. Malformed identifiers fail before a request;
there is no alternate endpoint or unchecked checksum stripping. Instruction
share links retain the current query scope and select the requested instruction.

### Prepared Taira reset candidate (2026-10-09)

The Sogeri candidate uses the current canonical browser SDK identified by the exact archive and source inventory above. Contract events expose committed native emissions, with `emitted` provenance, execution hashes and output/emission indices; the retired derived-event shape and module/alias event filters are rejected. The fresh NetworkId must come from the signed genesis before runtime configuration and publication. Local build and fixture tests do not establish live readiness.
