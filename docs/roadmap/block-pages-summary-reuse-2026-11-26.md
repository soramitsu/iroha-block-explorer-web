# 1,000-row block pages and block summaries across appends — 2026-11-26

This record continues EX-359 and the Iroha S12 block-feed work (EX-363). It
finishes the upstream change that keeps Torii's block summaries reusable while
the chain commits, bounds the memory of a full 1,000-row block page, serves the
dashboards' real projected query at that size, and moves the Network and Activity
dashboards to 1,000-row block pages. Evidence is in `output/summary-appends-20261126/`.
The home page and the dashboards' design are unchanged; the Network dashboard
already shows block intervals as a histogram ("Time between blocks"), with the
two dials reserved for commit latency and queue depth.

## Starting point and inventory

- Explorer: master `51c8c3e` (EX-361 and EX-362 merged as PRs #113–#116).
- `../iroha-explorer-chain-stats` (branch `explorer/chain-stats-endpoint`, base
  `2864406860`, 18 uncommitted paths) holds the 2026-10-25 block-feed candidate.
  Codex compared every hunk with `../iroha-explorer-summary-appends` base
  `ac3aced67b` (857 commits later): 7 files are present verbatim and the other 11
  landed in `004047600b` ("update torii", 2026-10-26) with later edits, so 23
  hunks are LANDED, the `roadmap.md` S12 hunk is SUPERSEDED, and none is missing.
  Nothing was transplanted and that worktree was left untouched.
- `../iroha-explorer-summary-appends` (branch `explorer/summary-across-appends`,
  base `ac3aced67b`, 8 uncommitted paths) held the proposed 1,000-row blocks page:
  the three OpenAPI mirrors, `explorer.rs`, `explorer_query.rs`, `openapi/tests.rs`,
  `routing.rs` and `specs/torii/collection_queries.md`. It had never been compiled.
- Both original patches, their base revisions and per-file hashes are kept in
  `original/` (`chain-stats.patch` SHA-256 `d2d219c1…`, `summary-appends.patch`
  `09e03422…`). The two patches overlap in four paths (the `execute` and walk
  bodies, a cursor-size constant and two spec paragraphs) without conflict.

## Upstream changes in Iroha

### Block summaries survive appends (Kura)

The summary cache already keyed rows by height, block hash, reader visibility
and a canonical source token, but the token hashed every journal's length and
times, so each commit invalidated every cached summary. `BlockStore` now owns a
summary-source identity: a per-store nonce, an epoch and the digest of the
journals' metadata image (object identity, link count, length, modification and
change times of the data, index, hash and marker journals; directory identity).

- Every native frame read compares the current image with the recorded one under
  the block-store lock and advances the epoch on any difference.
- The production persist path removes the recorded image before writing and
  re-arms it only when the pre-write image still matched, the write is a pure tail
  append (no pending marker, marker count and exact index/hash lengths at the
  start height), and the journals grew by exactly the appended block (same
  objects, one index entry and hash, the frame written at the old data EOF).
- Every other journal writer (marker publication outside that path, truncation,
  prune, DA-rewrite rollback, eviction promotion, handle reset, test writers)
  clears the image first, so the next observation starts a new epoch however
  coarse the filesystem timestamps are.
- The token (`iroha-canonical-summary-source-v2`) hashes the nonce, epoch,
  height, hash, slot start and length and the three journals' object identities.
  A reopened store gets a new nonce. Poison, recovery and evicted bodies keep their
  existing error/`None` results.
- Residual, documented in the spec: metadata cannot reveal a same-length foreign
  overwrite inside one append's critical section or within one timestamp tick.
  Such a change leaves previously authenticated summaries in place; summaries are
  only ever built from authenticated bodies.

### Bounded 1,000-row pages and the dashboard's query shape (Torii)

- The blocks feed alone accepts 1,000 rows (GET and POST); every other feed stays
  at 100. Its walk cap is 1,000 blocks. `InvalidLimit` now names the collection's
  own ceiling ("limit must be between 1 and 1000").
- Projection (`select`) was charged one whole B-tree leaf per selected field per
  row, so the dashboards' five-field projection of 1,000 rows needed about
  2.6 MB of scratch, beyond the 2 MiB-unit owner, and selecting all seven fields
  exceeded even the default 48 MB owner. Each projected row is now charged once
  for its container shape (one map per level of the selected-path trie, computed
  without allocating) plus the selected values' heap. Selections where one path
  is another's container keep the per-path charge. Inserting a nested path no
  longer allocates a second copy of an existing key.
- MCP block-tool descriptions say "maximum 1,000"; their pins, the OpenAPI
  Python contract test and the six affected recovery-boundary digests were updated.
  The OpenAPI release manifest already recorded different bytes at the base
  (4,529,438 recorded, 4,531,373 at `ac3aced67b`) and is not regenerated here.
- Rate-limit cost stays proportional to the requested rows (10 units for a
  1,000-row request at default costs). A routed read that moves to a larger owner
  is charged again; that predates this change and the default rate is 1,000,000/s.

## Explorer changes (branch `feat/ex-363-block-pages-1000`)

- The Torii deployed on Taira serves 100 rows per page on every feed and refuses
  a 1,000-row block page with HTTP 400 `invalid_limit` (`expected: 1..=100`;
  `sdk-taira-limit1000.err`). The first version of this branch requested 1,000
  rows unconditionally and would have broken the public dashboards, so 1,000-row
  pages are now enabled per deployment.
- Runtime config key `blockFeedPageLimit` (`100` or `1000`, default `100`), accepted
  by the generic, Taira/BPNG and CBSI profiles and by `ops/taira`'s release check.
  `1000` requires `toriiForceBaseUrl: true`: otherwise a stored, failover or
  route-scoped node, which may run an older Torii, could receive it. There is no
  retry at 100 after a refusal; a wrong setting fails visibly.
- `getBlockFeedPageLimit()` (`src/shared/api/block-feed-page-limit.ts`) reads it.
  Only `fetchBlockSamples` (the dashboards' projected block summaries) and the
  history pages of `useBlockSampleWindow` use it. `fetchBlocks` (Blocks list, home
  page, tracing), every other feed and the head refreshes after each announced
  block stay at 100 rows (`EXPLORER_PAGE_LIMIT`, `BLOCK_HEAD_REFRESH_PAGE_LIMIT`).
- With the key absent or `100`, the requests equal master's.
- Public deployments stay at 100 rows. On 2026-11-28 both `taira-explorer.sora.org` and
  `explorer-bpng.soramitsu.io` served a `config.json` with exactly `networkId`, `networkPrefix`,
  `toriiBaseUrl` and `toriiForceBaseUrl`, and `https://taira.sora.org` still refused
  `GET /v1/explorer/blocks?limit=1000` with HTTP 400 `invalid_limit` (`expected: 1..=100`).
  Those configs are rendered outside this repository by png2-deploy's `poc web-config`
  (`scripts/sogeri-poc/web/render-config.mjs`, read at png2-deploy `ff316ac`). Its `explorer-bpng`
  output is the fixed four-field object, so it can never emit `blockFeedPageLimit`, and
  `poc web` only checks that the `config.json` it publishes is a JSON object. Enabling 1,000-row
  pages on those sites therefore needs a renderer change in png2-deploy (or a reviewed config passed
  with `--config`) once every Taira validator serves the 1,000-row block feed; the README and
  `ops/taira/README.md` say so.

## Round 4 verification (2026-11-28)

The host restarted on 2026-11-27 at about 21:09 local time (-11:00). That stopped the round-2
native builds part-way (`logs/r2-build-*.log` end mid-compile) and erased the 1,001-block fixture,
which lived under `/private/tmp`. Round 4 redid both. Host load averages were 300–1,000 for the
whole round, and other jobs briefly took free disk below 8 GiB.

### Explorer suites on the post-review working files

Run one file per Vitest process (`vitest-files.sh`, retrying runs that never start a worker; the
retries are worker-start timeouts, never failures):

| File | Result |
| --- | --- |
| `useBlockSampleWindow.test.ts` | 46 passed |
| `ops/taira/release-tool.test.ts` | 152 passed, 1 skipped (the opt-in GPG integration test) |
| `dashboards.test.ts` | 9 passed (worker started on attempt 118) |
| `dashboard-api.test.ts` | 16 passed |
| `block-feed-page-limit.test.ts` | 3 passed |
| `runtime-config.test.ts` | 127 passed |

353 passed, 1 skipped (`logs/r4*-vitest-*.log`). ESLint on the 11 changed source and test files
reports no errors; its 56 warnings are all on lines this branch does not touch (`logs/r4-eslint.log`).

### Native review and one fix

A read-only review of `974a1f011d` against the four properties found no defect in per-reader
access, summary reuse after appends or journal replacement:

- Per-reader access: cached summaries are keyed by height and the reader's visibility digest
  (`can_read_all`, visible and fixed-scope dataspaces, exact-account scope); the per-row check uses
  only fields that digest fixes, and cursors still bind the visibility digest and filter.
- Summary reuse after appends: `persist_block_at_height_while_locked` holds one block-store guard
  from taking the recorded image through the append, the marker write in `flush_pending_fsync`, DA
  cleanup and the re-arm; no routine per-commit writer outside it clears the image.
- Journal replacement: every other journal writer (marker publication, hash alignment, marker
  initialisation, handle reset — the path eviction promotion and DA restore take — truncation, the
  `write_*` helpers, batch append and prune) clears the image, and every opened store takes a new
  nonce.
- Memory accounting: correct except for one gap. A `select` naming the same path twice made the
  shape charge count its key once, while projecting the repeat allocates the last key again before
  the map drops it, so a repeated scalar selection was briefly under-charged by that key's length.
  `2abb28c920` ("Charge repeated projection paths per path") sends repeated paths to the per-path
  charge, as overlapping paths already were; distinct selections, including the dashboards'
  five-field projection, keep the shape charge. Its unit test is in `collections/memory.rs`.

The native candidate is therefore `2abb28c920` (`974a1f011d` plus that fix), on upstream
`origin/optimizations` `f7a213db1c`. Both round-4 builds reached `iroha_torii` hours after the fix
was committed.

#### Native build and tests

`cargo test -p iroha_core -p iroha_torii --lib --no-default-features --features iroha_torii/default
--no-run` finished in 329 minutes (`logs/r4-build-tests.log`); rerun at `2abb28c920` it compiled
nothing (`r4-build-tests-recheck.log`). Each test binary ran from its crate root with the same
filters as rounds 1–2 (`run-native-tests.sh`):

- `iroha_torii`: 362 passed, 0 failed (`r4-test-torii.log`, 1,234 s). These include
  `dashboard_block_pages_cross_the_1001_block_boundary_cold_warm_and_after_appends`,
  `a_maximum_block_page_outgrows_the_smallest_owner_and_fits_the_next`, both
  `only_the_block_feed_*` limit tests, the projection charge tests (with the new repeated-path
  cases), `explorer_feeds_share_list_query_and_page_contract` and
  `checked_openapi_assets_match_package_authority`.
- `iroha_core`: 499 passed, 6 failed, 2 ignored (`r4-test-core.log`). All 11
  `canonical_summary_*` Kura tests and `summary_source_rearms_only_for_exactly_one_appended_block`
  pass. The six failures are upstream's and read no file this change edits:
  `world_delta_ignores_noop_touch_history_and_aborted_changes` (351 World overlay fields, expected
  350), `anonymous_ballot_tags_hash_records_the_anonymous_tables_keep`,
  `protocol_carriers_classify_every_hash_bearing_field` (`NetworkMessage` has 12 variants, expected
  11; it failed the same way on `ac3aced67b`), and three source scans that stop at three
  unclassified N14 domains in `iroha_data_model/src/governance/anonymous_ballot/runtime_enactment.rs`.
  `origin/optimizations` has not changed those inventories since `f7a213db1c`.
- State inventory: the candidate's two summary-source domains are classified (none unclassified,
  none stale). The ignored `regenerate_state_table_inventory` stops at the same three upstream
  domains, so `specs/state_table_inventory.json` cannot be fully rechecked until upstream
  classifies them (`r4-test-regenerate-inventory.log`; nothing was rewritten).
- Panic-recovery boundaries: `scripts/check_panic_recovery_boundaries.py` found stale digests for
  three files this change edits: `routing.rs` and the Torii OpenAPI asset (already stale at
  `f7a213db1c`) and `collections/memory.rs` (after the fix). `ac3b284122` records their current
  digests with unchanged boundary kinds. The guard still fails on upstream drift only: two new
  Torii spawn sites (`iroha_torii/src/da/upload.rs`, `irohad/src/network_relay.rs`) and other
  files' digests (`r4-panic-recovery-boundaries-after.log`).
- Not run: `scripts/tests/check_openapi_fail_closed_test.py` and
  `torii_mcp_manual_descriptor_asset_test.py`, because no local Python environment has `pytest`
  and `jsonschema`, and installing them would download from PyPI. The review compared the two
  OpenAPI copies (identical; 1,000 appears only on the blocks feed) and the MCP descriptions
  ("maximum 1,000") by hand.

The localnet build (`r4-build-localnet.log`) compiled everything, then failed to link `iroha3d`,
`iroha` and `kagami` with undefined `_anon.*.llvm.*` symbols referenced only from `kaigi_zk` and
`sorafs_manifest` objects: reused incremental objects from the old base. After `cargo clean -p
kaigi_zk -p sorafs_manifest --profile local-release` in that slot only, the rebuild is
`r4b-build-localnet.log`. It linked all three binaries in 6 min 44 s at `ac3b284122` (code identical
to `2abb28c920`); they are snapshotted with SHA-256s in `localnet-r4/bin-candidate/`.

### The 1,001-block fixture, rebuilt

`localnet-r4/` holds the new fixture: four peers from `scripts/deploy_localnet.sh --no-build
--telemetry-profile extended` (unchanged since `ac3aced67b`), Torii on `127.0.0.1:29080`, chain
discriminant 753, genesis `hash:04098C3D…A965#DB5D`. It was grown, like the lost one, with the
pre-reconcile `build-02` localnet binaries, snapshotted to `localnet-r4/bin-build02/` before the
round-4 build could relink them (same `wire_schema_hash` `6dd75f60…` as the lost fixture; SHA-256s
in `bin-build02.sha256`). `grow-fast.sh` kept one unwaited ping queued to height 989, then landed
on 1,001 with waited pings. All four peers then reported tip 1,001,
`hash:362AC8EF…E281#2334` (`fixture.json`). The 78 upstream commits between the two bases touch no
Kura or genesis code and, under `iroha_core/src/block`, only a test file; their new World table is
unreachable from `SignedBlock`.

### Restart on the candidate (`localnet-r4/restart-on-candidate.log`)

Every peer was stopped and started again on `bin-candidate/iroha3d`, with the same configs and
storage. Only `/status` was read, so no block-feed reader touched Torii before the SDK check.

| Peer | Old pid (build-02) | Exited after SIGTERM | New pid (candidate) | Height 1,001 again after start |
| --- | --- | --- | --- | --- |
| 0 (Torii 29080) | 97773 | 5.1 s | 54331 | 433.0 s |
| 1 | 97787 | 5.2 s | 54333 | 434.5 s |
| 2 | 97796 | 5.4 s | 54335 | 435.7 s |
| 3 | 97816 | 5.5 s | 54337 | 436.9 s |

Each old process was gone (`ps -p` failed) and every Torii port refused connections before the
start. The new processes run `localnet-r4/bin-candidate/iroha3d` and rebuilt height 1,001 from
their own Kura storage (load average ~800).

### The maintained SDK on the restarted fixture

`native-r2/sdk-fixture-verify.mjs` reads the whole feed newest-first through the Explorer's installed
`@iroha/iroha-js` 0.0.3 (`vendor/iroha-iroha-js-0.0.3-6e8204f07209.tgz`), using the dashboards'
projection and `limit: 1000`, and checks every height from the tip to 1 exactly once.

- **Cold** (first block-feed read after the restart, `sdk-cold-1001.json`): 1,001 contiguous projected
  rows, tip 1,001 `hash:362AC8EF…#2334`, genesis `hash:04098C3D…#DB5D`, in 11 requests and 24.7 s.
  Torii ended each cold page early, at 97–99 rows (the last page held 22), once the page's
  source-read budget was spent; each continuation resumed at the first unread height. This is the
  designed bound: the native `dashboard_block_pages_cross_the_1001_block_boundary_…` test asserts
  only coverage for a cold feed. The script's exact `[1000, 1]` layout check therefore failed on
  this read and passed on the next. Refusals: `limit: 1001` on the blocks feed → HTTP 400
  `invalid_limit`, `1..=1000`; transactions `limit: 100` → 100 rows; `limit: 101` → 400
  `invalid_limit`, `1..=100`.
- **Warm, at 1,001** (the one checked page of 1,000 and final row, `sdk-warm-1001.json`): passed, 2
  requests: 1,000 rows (heights 1,001–2) in 5,604 ms and the final row (height 1) in 7 ms. The tip,
  height-2 and genesis hashes equal the cold read's; 1,412 transactions, none rejected.
- **Warm across appends** (`sdk-warm-across-appends.json`): while a pinger appended a block about
  every 15 s on the candidate CLI, six full-feed reads 20 s apart saw tips 1,001, 1,003, 1,004,
  1,006, 1,007 and 1,009. Every read was 2 requests (a full 1,000-row page plus the remainder), in
  8.9, 5.0, 6.6, 4.7, 7.1 and 5.0 s at load averages 740–840. None was shortened as the cold read
  was, so the appends left the earlier summaries reusable and only the new blocks were read cold.

### Dashboard comparison and web integration

The completed `localnet-r4/dashboards-ab-r4.log` contains five paired runs of each dashboard. All 30 runs passed. These are the medians from the functional runs on this loaded host.

| Dashboard | Requests, master | Requests, candidate | Complete, master | Complete, candidate |
|---|---:|---:|---:|---:|
| Network | 6 | 4 | 605 ms | 909 ms |
| Activity | 17 | 8 | 3,265 ms | 3,640 ms |
| Ledger | 4 | 4 | 194 ms | 212 ms |

Network and Activity needed fewer requests. All three candidate median completion times were longer. Recheck elapsed times on a quiet representative target before making a performance claim. The candidate preserves the Network interval histogram and Activity's 1,000-block history window.

On November 28 the full Explorer suite passed 2,266 tests in 185 files with one opt-in test skipped on Node 24.19.0. The production build, bundle budgets and 363-row roadmap check passed. The two Python OpenAPI and MCP suites on the native trial merge `904ba5e207` passed 90 tests and 72 subtests. Public runtime configurations stay at 100 until their Torii is qualified for the larger limit.

## Native integration on shared optimizations

Explorer [PR #117](https://github.com/soramitsu/iroha-block-explorer-web/pull/117) landed on master at `3dc7c677100245d0546a4de3b5efc24dc5cd58f1`. The four-peer, SDK and 30 dashboard runs above belong to their recorded fixture.

[Native PR #5682](https://github.com/hyperledger-iroha/iroha/pull/5682) was qualified against shared `optimizations` at `00583776dff70713c1549aec1233cbb96f7eff01`, which includes `e37eef6e41`. Its signed review head is `b109162a87f80f6d4c73e9571eb8477be4e9be17` (tree `a7bcb821081c4a5fcdbe5b61db107544ca07dce1`). The native source and OpenAPI changes merged cleanly. The first integration refreshed nine fingerprints for merged files and preserved their recovery-boundary classifications.

### Historical Core failures

Five of the six historical Core failures passed on the first integration, `6adf59157571988d5e256e31d1d7d2b7239cf0c9`. The upstream parent already projected 342 World fields and eleven network variants and had retired the three anonymous-ballot domains. The sixth test, `tracked_inventory_matches_the_source`, exposed an EX-363 count error. The append-safe summary image added a classified domain while the tracked total stayed at 1,265. The native generator set the count to 1,266 and refreshed 36 source line references in `specs/state_table_inventory.json`.

### Native suites

On the corrected head, the rebuilt Core harness passed 501 affected tests with two ignored, including all six historical failures and all 12 Kura summary tests. An explicit repeat of the six passed. Running the ignored native generator separately reproduced the signed inventory byte for byte (SHA-256 `9c105fbdbc4ef18d3d567e6542c03fff7acd046eee7a73ebea1b0b44de4eb262`). The rebuilt Torii harness passed all 363 affected tests, including the 1,001-block cold, warm and append boundary. The final build used the same Cargo package and feature selection as the earlier run. Incremental writes were disabled for the two test-profile packages after the host ran out of disk. The consolidated receipt, `logs/ex363-qualification-b109162a87.json`, includes both executable hashes, all six historical test names, the 12 Kura cases and the dashboard medians.

The native merged-check log, `logs/r4-check-merged.log`, records a successful Core and Torii library check on trial `904ba5e207` against `05d554c19a`. Repeating the command on `b109162a87` passed. The command also names the binary package `irohad`, which Cargo skips with `--lib`. The four-peer fixture used the actual earlier `iroha3d` binary. An explicit `cargo check --locked --profile local-release -p irohad --bin iroha3d` then passed on `b109162a87` with the daemon’s default features. The check covered `irohad_lib` and the binary package in the existing localnet build lane. The receipt is `logs/integration-b109162a87-daemon-check.log`.

### Panic recovery inventory

The full panic guard found ten stale or missing entries on the shared parent and nine on the corrected review head. Refreshing the merged `routing.rs` removed its stale digest. All nine remaining entries have identical expected and actual values across the comparison. The guard on the corrected head emitted the same diagnostic as the first integration. The nine inherited discrepancies consist of seven stale entries and two missing entries.

### OpenAPI custody

| Source | Bytes and SHA-256 of all three OpenAPI copies | Bytes and SHA-256 recorded by both manifests |
| --- | --- | --- |
| Trial `904ba5e207` | 4,556,572 · `63aa85fa589bc811e2281b84b8f9e075d7e5449f375967c03f5e3d977b5815f3` | 4,553,353 · `f7267f98fd5d0b99aec9272f742c7c64580ffba1db8362eea808c2721f91367a` |
| Native PR head `b109162a87` | 4,471,556 · `8d5e85942ceaa7426abecd6e712caf1b9debc6b944c42675ff82ef90ecc6c6c4` | 4,153,707 · `a79298ada4f0a04bbaa1c6e737ac733f27a9879c8a1b166acc3d548b73c0f96d` |

On `b109162a87`, the OpenAPI and MCP files passed 90 tests and 72 subtests. The owner generator reproduced all three authored copies. Private output-only rehearsal `808df8e6c46cdfc640959412aa0b8c969aae727e` passed the release-input, version and unsigned alias checks. The strict verifier rejected both unsigned aliases as expected. The authored-spec receipt records `runtime_projection: not_executed`.

The owner provisioner verified the release pin against the 280,234-byte Cargo.lock, SHA-256 `0b552a9ac0f204ceb3b09e82c42a4939fc8c2ce51b84a6ad11450f62da2a5f8d`.

The I3 integration chat and shared `qualify-20261125/live-upgrade/EX-363-OpenAPI-handoff.md` carry the custody request. The release uses an operator-supplied public allowlist. I3 still needs the landed source, the release-surface reseal and an authorized external Ed25519 signer for strict signed verification.

### Native PR checks on 29 November

GitHub ran the eight failed checks on merge preview `c8a6ec266533f83092b8bc90bfb32d2665e49861`. Its parents are the tested `optimizations` commit `00583776dff70713c1549aec1233cbb96f7eff01` and signed review head `b109162a87f80f6d4c73e9571eb8477be4e9be17`. The preview and review head have the same tree. Shared `optimizations` has since incorporated repair `7e25958429`. The comparison below uses its descendant `8a6e3dad41a85e02115d7e9ca55e30229dfc4f54`. Only the Format workflow ran on the two exact base pushes. [Tested parent](https://github.com/hyperledger-iroha/iroha/actions/runs/46192255509) · [Repaired base](https://github.com/hyperledger-iroha/iroha/actions/runs/46308892919)

| Hosted check | Failure on the review head and comparison with shared optimizations |
| --- | --- |
| Numeric V1 parity on [Linux x86](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175132667), [Linux ARM](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175133044) and [Windows](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175132684) | Rust 1.99.1 denied two misplaced `#[must_use]` attributes on vendored `ark-ff` methods. Windows also reported an unused Norito helper. The tested parent and PR have identical inputs for these diagnostics. The repair removes both attributes. |
| [X.2 maximum-proof transport](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175267353) and [Sumeragi](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175267349) | X.2 hit the same `ark-ff` and Norito warnings. Sumeragi hit the Norito warning. Focused compilations reproduced the warnings on both the original parent and the PR. The unused `frame_accounting_active` helper still fails the warning gate with compression off on the repaired base. |
| [SDK and codec guards](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036386/job/141175208883) | Six JavaScript assertions failed across the browser module inventories, Connect, the package export graph and the privacy native archive profile. All six reproduced on the tested parent and all six passed on the repaired base under Node 22.23.5 with the same verified Darwin binding from `a348b41b1e8`. The hosted job supplied no binding artifact. EX-363 changed neither the SDK tree nor any of the binding’s 73 local build dependencies. |
| [FASTPQ phase-tree measurement](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175267372) | The FASTPQ prove/verify step passed. During the next step, rustc received SIGKILL compiling the Core test binary with `state-commitment-prototypes`. No keyed State candidate assertion ran on GitHub. On this Mac, the same Core feature and test selection passed all 23 tests on clean `b109162a87` after 32m19s of compilation and 294.31s of test execution. There is no matching hosted base result to establish the cause of the SIGKILL. The standalone candidate-source guard had identical failures on the tested parent and PR and passed on the repaired base. |
| [Required affected Rust validation](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141179036512) | The [classifier](https://github.com/hyperledger-iroha/iroha/actions/runs/46208036416/job/141175132335) hit its 15-minute limit during the Python guard suite. Seven downstream lanes were skipped. Direct classification on the review head selected the full lanes. The repaired workflow gives the classifier 45 minutes. |

Forty-four failure markers appeared among the first 1,956 positions with complete pytest progress. Mapping them to the 3,002 collected tests and running those cases reproduced all 44 failures on the tested parent and the PR. The repaired base passed the 36 workspace target-inventory cases. Four feature-hygiene cases, two FHE ownership cases, the panic guard and the ZK resource guard still failed. The two FHE assertions emitted the same diagnostics on the original parent and PR.

The full ZK resource checker exposed **two EX-363 regressions** within that already-failing assertion. The block page and scan ceilings lacked entries in Torii’s local-serving inventory. Signed corrective commit `bd0f686be8530dc85797f1329392caf3e0dfd2af` adds four lines to `specs/zk_resource_contract.json`. The full checker reported five diagnostics on the parent, seven on the original PR, then precisely the same five on the correction. Both source-expression mutation checks passed. I3 can take this correction with the 20 original source files. The corrective PR targets the #5682 branch for review. [Native PR #5684](https://github.com/hyperledger-iroha/iroha/pull/5684)

### I3 release and public rollout

The I3 coordinator accepted the 20 source, test and documentation files from the signed review head as a separate I3d″ layer following the 15 preceding layers. The coordinator asked that #5682 remain open while I3 carries the change. The native contribution rules require two active-maintainer approvals for a direct PR merge. GitHub showed zero submitted reviews on 29 November. [Native PR](https://github.com/hyperledger-iroha/iroha/pull/5682) · [Contribution rules](https://github.com/hyperledger-iroha/iroha/blob/00583776dff70713c1549aec1233cbb96f7eff01/CONTRIBUTING.md)

All 20 files applied to repaired base `8a6e3dad41` in a private Git index. The resulting tree was `66e1d7b5c0118aac550c1d8e0b2bedb4f14910d3`. Each file preserved its added and removed lines in order and matched Git’s three-way result. The updated surrounding lines change the full-context patch ID. A direct merge also conflicts in the lock pin, panic inventory and State inventory. I3 regenerates the lock pin and both inventories for the integrated source. The three authored OpenAPI inputs require the reviewed changes described below. The affected-suite results above qualify `b109162a87` on its recorded parent.

At `8a6e3dad41` the three authored OpenAPI files each contain 4,555,288 bytes, SHA-256 `1f8d098622a124388fd6a13d870aab2dc994f5ef93129fe17d58a9ddaf3ba626`. Both restored manifests describe an earlier signed artifact of 4,553,353 bytes, SHA-256 `f7267f98fd5d0b99aec9272f742c7c64580ffba1db8362eea808c2721f91367a`. Its historical public signing key is recorded in the I3 handoff. The historical key verified both aliases at its signed metadata commit. With the tracked empty list the same strict check refused both. I3 needs its own authorized public key binding. [Native PR #5686](https://github.com/hyperledger-iroha/iroha/pull/5686) supplies the operator-file route to the metadata and canonical CI jobs for owner and CI-admin review. All 24 local verification cases and three workflow tests passed. An accepted workflow must land before the final source freeze because it is a generator input.

### Authored OpenAPI correction on the local I3 assembly

A local replay of the 15 preceding layers reached EX-363 on `8a6e3dad41`. The replay preserved both sides of the first AMX documentation conflict, recognized two already-landed state measurement files and used the integrated source hashes for two pending-custody panic inventory entries. The coordinator must review the resulting patches before cutting I3d″. All 20 EX-363 source files retained their signed additions and deletions in order on this assembly.

On the source-only tree `542f31f6dbb4bcda791a857200057c05c599bccd`, the actual Explorer contract test failed because the block GET limit was still 100. The release generator consumes the authored authority at `artifacts/openapi/torii.json`. It cannot derive the four missing schema changes from the Rust edits. The authored root, current alias and package mirror need the block query schema, the GET and response page ceilings, and the POST query reference before the release surface is sealed. The native PR already contains those changes. The I3 handoff includes the patch against both the native PR parent and the assembled tree. [OpenAPI release authority](https://github.com/hyperledger-iroha/iroha/blob/8a6e3dad41a85e02115d7e9ca55e30229dfc4f54/tools/openapi/README.md) · [Reviewed source patch](https://github.com/hyperledger-iroha/iroha/pull/5682/files)

With those changes applied, the local diagnostic revision `008987851278a83edff7a168d4088309173e5842` (tree `e24b007131017bb2d1707d114075ba5dc4eb5b60`) passed **91 OpenAPI/MCP tests and 72 subtests**. The three copies each contain 4,556,572 bytes and match the trial SHA-256 `63aa85fa589bc811e2281b84b8f9e075d7e5449f375967c03f5e3d977b5815f3`. The owner provisioner also generated and checked a preliminary pin for the integrated 280,377-byte Cargo.lock, SHA-256 `dd97bcc8bf33280214d7c425111172fe3215640ac8285601f14864071c921144`. The local receipts are `logs/ex363-i3-authored-source-8a6e3dad41.json` and `logs/ex363-i3-authored-openapi-mcp-8a6e3dad41.log`.

### Signed local rehearsal with the resource correction

Local revision `d7f039ed0b534a9f4b14d05211e8a1a01448d381` (tree `077654e1d72e24d26941d307e090afacf1160605`) adds the signed #5684 change to the assembly with the corrected OpenAPI inputs and lock pin. The owner’s freeze tool verified the Git signature and exported that exact tree. Both API suites passed 91 tests and 72 subtests. Its full resource checker and the repaired shared base produced six byte-identical diagnostics. The earlier five-error comparison above uses the original CI parent.

The I3 OpenAPI script regenerated the 4,556,572-byte artifact and verified its unsigned metadata and aliases. All 154 release-tool tests passed. Strict verification rejected the unsigned output. The rehearsal payload SHA-256 is `ba7912dc2121273f5cacc1e619fe8adf47691645afc2201cb21a072e2e72918a`. The final signing payload must be regenerated at C. [Owner workflow](https://github.com/hyperledger-iroha/iroha/blob/8a6e3dad41a85e02115d7e9ca55e30229dfc4f54/.github/workflows/openapi.yml)

The repaired shared base’s panic guard reported 18 path discrepancies. On the assembly, before the JSON-only resource correction, it reported 23. Fourteen remained byte-for-byte identical to the base. Two upstream AMX records were resolved by the preceding layers. Nine EX-363 paths need regenerated digests, including two that already differed on the base. Their recovery-boundary classifications are unchanged. The provisional full inventory contains 1,492 rows with SHA-256 `dd295416b21844e98a414ae94b5aa183db9332d523ba92cd4b8f60de34684f3d`.

The local Core/Torii build and explicit daemon check initially failed on `d7f039ed0b`. An upstream schema-derive change had made `std::format` unused in `iroha_primitives/src/small.rs`, where warnings are denied. Signed local upstream commit `995d523d4870465e4c7ee15b9046f65072cd73dc` removes that import. It is a direct child of the repaired shared base. The five private layers replayed with identical per-layer changes onto that commit. The new signed local source is `8bc50a2bb0a4de0b4949551b44453132ef1d1dfb` (tree `9f66517995ee12e66aed25262be4e957a7d973bf`). The owner freeze verified the source. The 91 API tests, 72 subtests and 154 release-tool tests passed again. The optimized `iroha3d` type check passed on the frozen source in 21m10s, with a clean export before and after. The generated artifact hash is unchanged. The unsigned rehearsal payload on this source has SHA-256 `532bdcb52b0785247eba144a1214b37f51e02ed4216925e91961147bd832ee17`.

I3 must qualify the integrated source, reseal the release surface at generator commit C, generate the output-only metadata, verify the authorized signature and record the deployed Torii identity. The coordinator’s shared `qualify-20261125/live-upgrade/EX-363-OpenAPI-handoff.md` tracks those revisions and receipts. The operator selected the local host. It recovered above the 60 GiB release floor, and the Core/Torii build for the signed local revision was registered there. Public configurations default to 100. A public configuration may opt into 1,000 only after its pinned service deploys and verifies the matching release.

### Native suites on the repaired I3 assembly

The hosted FASTPQ job stopped before its final measurement smoke test. Running that step on `b109162a87` produced one pass, one failure and six ignored benchmarks. The same binary gave those counts on three more runs. Each failure came from the wall-time attribution check, on four different workloads across the four runs. The test builds its own three-row schema. All 46 local Cargo package trees, the lockfile, workspace manifest, Cargo configuration, toolchain and workflow matched the original parent. A fresh parent executable reproduced the same failure in 184.55 s. It recorded 9,321,707 ns of unattributed time on the linked Rescue-Prime workload. The parent finished with one pass, one failure and six ignored benchmarks. The smoke test source also matches repaired `8a6e3dad41`. The local parent result establishes that this timing failure predates EX-363. The hosted SIGKILL happened earlier during compilation. The earlier 23 passing Core candidate tests used a separate target.

On `8bc50a2bb0a4de0b4949551b44453132ef1d1dfb`, the affected Core suite passed 483 tests, failed 22 and ignored two. Two of the six historical cases passed. All 22 failures, including the other four historical cases, stopped at the same duplicate Parliament service descriptor in the State inventory. All 15 selected Kura tests passed. Torii passed all 363 affected tests, including the cold, warm and append checks at 1,001 blocks. The source tree was clean before the build and after the suites. The exact commands, binary hashes and case totals are in `logs/integration-8bc50a2bb0-rust.json`.

Restoration `7e25958429` had already classified the Parliament descriptor as `Record` and its prefix and suffix as `Test`. I3 predecessor layer 11 (`parliament-inventory-literals`, `e67e32a7ba`) replayed those three entries again before EX-363 entered. Omitting its 15 added lines in the private rehearsal produced exactly the repaired domain table plus EX-363’s reviewed summary changes. The signed local correction is `fa9e3f6dfb6e557f8e1720d3753e6fff6d2fc84a`, tree `976af5f3d5419dea55c4b83d336b7b7dd7ce7b26`. Both API suites passed 91 tests and 72 subtests there. The I3 coordinator has the patch and the exact comparison for review. The separate Parliament documentation layer is still in the assembly.

The full Core run on `fa9e3f6dfb` passed 501 tests with two ignored. Three cases and the inventory generator reported a second discrepancy. Upstream `51f21b59d72cafa6655f0abb9f5035525f789f2c` introduced a fourth `HistoryAccumulator` reference in SCCP’s streamed block commitment. The repaired base and I3 both still listed three. Private proposal `9c5c5f1229ba2d811c5a7f400658ee7385bd3a56` records all four under the existing `sccp_message_accumulator` owner. A fourth Core test failed its elapsed-time assertion in the batch and passed on two isolated reruns. The panic guard reproduced all 1,492 generated rows and the same 23 discrepancies byte for byte on `fa9e3f6dfb`.

On the signer-workflow PR, all eight completed failure diagnostics matched unrelated PR #5685 on the same `optimizations` parent. Both classifiers hit the 45-minute limit, and both aggregate jobs failed. All 2,540 pytest results visible on the signer PR matched the control in order through 84%. The proposed OpenAPI workflow did not run on this target branch. [CI comparison on PR #5686](https://github.com/hyperledger-iroha/iroha/pull/5686#issuecomment-7265018217)

### Signed rehearsal with regenerated inventories

At `9c5c5f1229ba2d811c5a7f400658ee7385bd3a56`, five historical Core cases passed before regeneration. The sixth identified the stale tracked State inventory. The normal native generator then produced 672,135 bytes, SHA-256 `aae4cf946a82addbf5b04e672a984bc19f2acce78036b208909a81b787d08a9a`, and all six cases passed. The classified domain count moved from 1,313 to 1,314. The generator replaced `iroha-canonical-summary-source-v1` with `iroha-canonical-summary-source-v2` and `iroha-canonical-summary-image-v1`, updated the SCCP count to four, and refreshed 22 citation lines. Torii passed all 363 affected tests again on this signed source, including the 1,001-block cold, warm and append case. Cargo reused the verified `8bc50a2bb0` Torii executable. The two intervening source edits belong to the Core test harness.

Signed local revision `2b4ebe517afb1118cc151a86b2c820ac8856f731` (tree `139f41cbc1d5cba068219466d25c483ad6610e9d`) includes that generated State inventory and nine Explorer panic fingerprints taken from the canonical generator output. All nine kept their original boundary categories and counts. The full panic guard still reports 14 inherited discrepancies. Its 1,492 generated rows have SHA-256 `dd295416b21844e98a414ae94b5aa183db9332d523ba92cd4b8f60de34684f3d`. I3 owns review of the full inventory on its final source.

The final private OpenAPI rehearsal passed 91 API tests, 72 subtests and 154 release-tool tests. All three authored copies and both newly generated manifest entries agreed on 4,556,572 bytes and SHA-256 `63aa85fa589bc811e2281b84b8f9e075d7e5449f375967c03f5e3d977b5815f3`. The two historical manifest entries on the signed input still describe 4,553,353 bytes at `f7267f98…`. The 280,377-byte Cargo.lock matched the pin. The unsigned payload SHA-256 was `cbf4a83deeb6d5aa55113afadcd36d11bac716adf624b7ca68c03917bbfee09d`. Private output-only commit `45681675093de7b863198b6e92dccfe5c92fc7b7` passed release-input, version and unsigned alias verification. Strict verification refused both unsigned aliases. The I3 owner still needs to land the source, generate the final signing payload at C, obtain the authorized signature and record the matching deployment.

The affected native suites on this exact signed source passed 505 Core tests (two ignored) and all 363 Torii tests, including the 1,001-block cold, warm and append case. Both source checkouts verified clean after execution. All six historical failures passed in a separate exact run. The build, selectors, binary hashes and results are in `logs/integration-2b4ebe517a-rust.json`. The ignored native generator was also invoked explicitly and reproduced the signed State inventory byte for byte. The full resource checker returned the same six diagnostics, byte for byte, as repaired shared base `8a6e3dad41`. The earlier optimized daemon check on `8bc50a2bb0` passed. Its 670-node Cargo dependency graph includes none of the four files that changed before `2b4ebe517a`. The separate daemon check on `2b4ebe517a` waited for local capacity. It was superseded before compilation when the corrected owner proposal entered the queue.

### I3 coordinator candidate on the repaired head

The coordinator assembled all 20 reviewed EX-363 source files at signed layer `a7ed6c05e111e90cd888fe458485cb568755cadf` on local base `2af9c55aad`. Its I3d″ landing candidate is `729917b2fdce3b6fb95309251905f9ef4679ee4f` (tree `df04b8e95c56c2f15659c16f86ed5d89caf7893d`). The following `04e7b81158` commit carries an evidence harness. The owner's regenerated panic guard passed at the landing candidate with 1,492 rows. The shared native branch still pointed to `8a6e3dad41` at the time of comparison. The official build gates require 60 GiB of local free space.

Testing the clean owner candidate reproduced one API failure. Its GET block schema still advertised a maximum of 100. The other 90 tests and all 72 subtests passed. Each of the three authored copies measured 4,555,288 bytes, SHA-256 `1f8d098622a124388fd6a13d870aab2dc994f5ef93129fe17d58a9ddaf3ba626`. The historical signed manifests continued to describe 4,553,353 bytes at `f7267f98…`. The owner tool rejected the stale lock pin. Restoring the three reviewed schema copies made all 91 tests and 72 subtests pass. The owner provisioner regenerated the pin from the 280,377-byte Cargo.lock, and the combined check passed again.

The coordinator has six independently applicable patches against `729917b2fd`. They remove the duplicated Parliament classifications, correct the inherited SCCP count, refresh the State inventory, apply the two resource limits from [native PR #5684](https://github.com/hyperledger-iroha/iroha/pull/5684), restore the three authored OpenAPI copies and regenerate the lock pin. The private signed proposal is `055a52e79962e81202f65c613e4dadbbb4faaceb` (tree `0db37fb98913f6146cb5ebeeda67f1aa919a37af`). At this intermediate commit, the coordinator’s census and panic inventory still match their original blobs. The resource guard reproduced eight diagnostics on the owner candidate and six on this corrected proposal. The remaining six match repaired shared optimizations byte for byte. All 3,676 Rust files scanned by the State generator match the independently tested inputs on `2b4ebe517a` after the two module corrections. The patch digests and scoped commits are in `logs/ex363-owner-correction-729917b2fd.json`. On clean signed proposal `055a52e799`, all 91 OpenAPI/MCP tests and 72 subtests passed. The I3 release tool passed all 154 tests. It reproduced the 4,556,572-byte schema at `63aa85fa…` in all three copies and both regenerated manifests. The proposal’s unsigned payload has SHA-256 `c341cc6742170417e43d3d4b1234ed499cd39b3641997c42fe312d310a89c375`. Private output-only commit `5f92ba31815c6d8fd9543f341cd095eadb838710` passed unsigned verification. Strict verification refused both unsigned aliases.

The JavaScript contract fixture check on `729917b2fd` found a stale source-closure digest across 4,665 files. The isolated diagnostic used a hash-verified earlier compiler and reproduced the contract program and manifest. I3 still needs to run that check with a compiler built from its accepted source. The normal release route also requires the generator revision from that source, authorized signed metadata and a matching deployed Torii. Public pages continue to use 100 rows.


The panic guard on `055a52e799` detected that the restored package-local OpenAPI file still had its previous digest in the recovery inventory. Updating that single `repository-file` row produced signed proposal `c1e67368d0238af36599589b2775552053d096f2` (tree `7401493fd2ce3bc3e657e688784a094f4d1652d9`). All 1,492 rows retained their classifications. The seventh patch and its signature-verified revision are in `logs/ex363-owner-correction-final-729917b2fd.json`. The original `729917b2fd` inventory passes on its original authored bytes. Restoring the schema and refreshing this one digest together preserves that check. On the signed child, the normal panic guard and its inventory-reporting mode both passed with zero discrepancies. The API suites passed 91 tests and 72 subtests, and the owner’s release tooling passed 154 tests. Both new manifests record 4,556,572 bytes at `63aa85fa…`. Private output-only commit `c51f67ea8a23ba674430eecd6cc2187dbda37b29` passed unsigned verification. Strict verification refused both unsigned aliases. The signing payload for this private proposal has SHA-256 `82f3a328beb069d7c55ec527121fe4d5e05b29e84d971b8c6a97a40fe7096f60`. I3 must generate its production payload at its accepted, resealed source.


The corrected proposal’s full resource checker produced exactly the repaired base’s six diagnostics, SHA-256 `831df8ace1ea65883259f777b22f87c5b4185aeee44d8b9422783c8177e50320`. Its source remained clean. The local I3 build controller registered `c1e67368d0` for the historical cases, native inventory generator, affected Core and Torii suites and the optimized `iroha3d` type check. At registration the Mac had 13.2 GiB free. I3 preserves a 60 GiB floor, and these warm builds have a measured 20 GiB growth allowance. The earlier run’s executables are archived. The stage, command and disk receipts are under `logs/ex363-native-c1e67368d0/`. The Rust totals above apply to `2b4ebe517a`. The local build of `c1e67368d0` awaits admission.


### Reproducing the I3 signer check

The I3 signing guide and [native PR #5686](https://github.com/hyperledger-iroha/iroha/pull/5686) were reviewed separately. The guide’s revision 3 described the metadata job reading the tracked empty allowlist. Its example omitted the argument that the proposed job passes. On the historical signed fixture, the old instructions passed the input and version checks and rejected both aliases even with the matching operator file available. With the corrected signature command, both aliases verified. Empty and mismatched files each rejected both aliases.

The coordinator correction adds `--allowed-signers="${OPENAPI_ALLOWED_SIGNERS_FILE:?}"` to the example. It explains that the metadata and canonical jobs each write `OPENAPI_ALLOWED_SIGNERS_JSON` to a temporary file. The canonical job passes the path to its shell verifier. An absent or empty repository variable yields an empty allowlist. The production gate requires the release owner’s governed public file and signed metadata for both aliases. The private workflow integration at `bfb602eeedcd2a3d1698e430df13cd129e389ad7` contains the exact workflow blob from #5686 on `c1e67368d0`. The corrected README is on signed proposal `247c06cfc2f7c07611c011df551eb0b5e981beb2`. The coordinator can apply the two-hunk delta to its reviewed revision 3. Its SHA-256 is `57b092e29aa951966cf43a8754440fd860e018145838983c4211022f5603eaae`.

The owner’s release-surface check covered 14,099 paths. Applying the workflow alone changed its observed digest from `247f821c4e42eab4bbb1944a4fa2dff28e6671be3571f660d75c2570a4c73a72` to `c178e7a2f5250522756e52875d474e8788a74b09e5bb6bf2ed34a88b000250fd`. Both the workflow and the README are OpenAPI generator inputs. The README is outside the release surface. The handoff places the workflow below the compiler fixture so the coordinator can use the normal fixture-to-reseal procedure.

The coordinator’s private order rehearsal applied that README, resealed the release surface at `fcd73dc4d915a7944a4d1592720b37feda78db56` and generated metadata at `f36c16fdc0e6e66e1da1902c30f7488ddfde09bb`. Exactly three metadata files changed. The three schema copies and both manifests agreed on 4,556,572 bytes at `63aa85fa…`. The README checks passed seven Node tests and one Python test. All 154 release-tool tests passed, both unsigned aliases verified, and strict verification refused both. Reversing the last two steps produced a generator-source digest mismatch. The private payload SHA-256 was `227b3c85f13e4ea0ef32452eaacc35df4b6fe3314792ea4557223372b3db154d`. The rehearsal omits the compiler-generated JavaScript fixture, which still requires a matching `koto` build. I3 must regenerate the production payload at the accepted source and obtain the authorized signature.

Separately, the archived `2b4ebe517a` Core harness ran all six historical cases and its compiled-source identity check against the clean `c1e67368d0` checkout. All seven passed. The native source inventory matched its tracked bytes, and the checkout and inventory digest were unchanged after the run. These results bind the earlier binary and the later source files. The fresh build of `c1e67368d0` has its own disk-gated registration.
