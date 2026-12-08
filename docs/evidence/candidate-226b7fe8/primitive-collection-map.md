# Direct primitives and collections on `226b7fe8`

All 4,760 required cells in these two families have historical installed passes: 19 primitives and nine collections, each at five positions, through two author routes on 17 profiles. The inventory links them to 119 distinct evidence records. A reference shared by several positions or hosts is not a separate test run per cell.

The map reads the inventory blob from the candidate commit. For each cell it intersects the packaging and installed-execution references, then resolves those IDs to the original command, revision, scope and artifact paths with SHA-256 digests. A multi-target evidence record lists its complete historical artifact set; consumers must still select the package and caller for their own host and author route.

```sh
node scripts/candidate-corpus-map.mjs --summary
node scripts/candidate-corpus-map.mjs --rows node-typescript
node scripts/candidate-corpus-map.mjs --sources npm-callables-installed
```

At the JVM milestone, none of the 555 historical artifact entries matched the 20 distinct component archives authenticated by the Node, browser, Python, C/C++ and JVM nominal-Subtype receipts. None matched even the separately tracked shared npm runtime. Running a direct primitive through a nominal wrapper does not establish the direct API contract.

## First hosted batch

Three original npm fixtures share one locked component engine, runtime and browser setup:

| Test | Installed package | Why run it |
| --- | --- | --- |
| `tests/component-callables.test.mjs` | `callables` | Direct primitive calls and primitive callback arguments/results |
| `tests/component-structured-callables.test.mjs` | `structured` | Callback arguments/results for all nine collection shapes |
| `tests/component-records.test.mjs` | `records` | Primitive fields, nested records and arrays |

Together these historical references occur on **890 primitive and 240 collection cells** across Node JavaScript, strict TypeScript, browser JavaScript, React and workers. This is the upper bound to review, **not coverage awarded at dispatch**. Browser engines and repeated builds do not multiply cells. The per-cell map identifies the remaining npm rows and all other consumer profiles.

The hosted verifier checks out the candidate separately and runs its unmodified tests twice with fresh temporary roots. It preserves the original TAP, installed reports, component and runtime tarballs, and package receipts. Each handoff must verify independently; package identities and observed values must agree across builds per author route. Failing fixtures retain their available evidence and do not suppress the other fixtures. Only a CI tag naming the exact verifier commit (or an explicit manual dispatch) starts this job; it does not publish packages or move the PR.

The [first batch](https://github.com/seanmorris/lean-bridge/actions/runs/47994394749/job/147234100342) uses verifier `46d9e4f` to build candidate `226b7fe8`. After a successful upload, replay it into a new directory:

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/replay-candidate-npm-corpus.mjs \
  46d9e4f0890cb86e0ba2f980d8dcb4d7cb8b6c39 47994394749 build/npm-corpus-47994394749
```

Replay verifies the GitHub run and original ZIP digest, both builds' tarballs and receipts, the exact candidate sources and callers, and all three browser reports. A successful replay writes `acceptance.json`; it does not itself change the release ledger.

The original strict TypeScript records example passes an empty record array. Its type annotations alone are not a runtime witness for all 19 fields. The [supplemental typed caller](../../../tests/fixtures/candidate-npm-consumers/records.ts) installs the original handoffs offline and exercises every field: it sends populated records, compares returned values, rejects malformed fields, and checks nested arrays and independent copies. To replay both routes without another download, provide the original ZIP from the preceding command:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-ts-records.mjs \
  46d9e4f0890cb86e0ba2f980d8dcb4d7cb8b6c39 47994394749 \
  build/npm-corpus-47994394749/artifact.zip build/ts-records-47994394749
```

The checker authenticates the ZIP against GitHub again, compares both clean builds, and records the source, declarations, emitted JavaScript and TypeScript compiler digests. It verifies `records` only, not the other npm packages or other languages.

## Accepted scope

The [hosted batch receipt](npm-direct-corpus.json), [strict records receipt](npm-strict-records.json), and [strict callbacks receipt](npm-strict-callbacks.json) qualify **1,130 distinct cells**. Each of the five npm profiles accounts for 226 cells, including both author routes. The [callables](npm-report-callables.json), [structured-callables](npm-report-structured-callables.json) and [records](npm-report-records.json) reports retain the browser versions, original package graph and host results. The reports were byte-identical between the two independent builds. The consumer and archive hashes are bound to the authenticated Actions upload.

| Package | Positions exercised and matched to inventory | Cells |
| --- | --- | ---: |
| callables | Export arguments/results for 16 primitives; callback arguments/results for all 19 | 700 |
| structured | Callback arguments/results for all nine collection shapes | 180 |
| records | All 19 primitive record fields; array and record export arguments, results and fields | 250 |

The same original JS checks ran in Node, three browser engines, mounted React, and workers. A separate strict TypeScript caller exercised boundary values, rejected malformed inputs and callback replies, and called the API again after rejection. To reproduce the callback supplement without downloading or compiling Lean again:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-ts-callbacks.mjs \
  46d9e4f0890cb86e0ba2f980d8dcb4d7cb8b6c39 47994394749 \
  build/npm-corpus-47994394749 build/ts-callbacks-47994394749
```

### Direct arguments and results

The [signature receipt](npm-export-positions.json) adds **200** cells outside that historical intersection. The installed callers passed Char, USize, ISize, List, Option, Result, tuple, alias, variant and recursive values to a public function, observed the callback, then compared the function's return value to the original input. The replay matches the actual exported declaration and binding IR in both builds to the executed JS and strict TypeScript callers. That distinction matters: TypeScript spells both USize and ISize as `number`, while the binding IR distinguishes them. For recursive values the verifier checks that a tree branch actually refers back to the tree type.

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-npm-export-positions.mjs \
  46d9e4f0890cb86e0ba2f980d8dcb4d7cb8b6c39 47994394749 \
  build/npm-corpus-47994394749/artifact.zip build/npm-export-positions
```

Each of the five npm profiles now has **266 of 280** primitive/collection cells. The remaining 14 per profile are **record fields** on two routes: list, option, result, tuple, alias, variant and recursive. Use the installed lists, compounds, aliases, variants and recursive consumer suites for those positions; a callback or export argument does not qualify a field.

The `npm-fields` batch groups those five suites on one runner with one engine/browser setup. It leaves the earlier three-fixture batch untouched. For a successful field run, use its verifier SHA and run ID:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-npm-corpus.mjs \
  "$VERIFIER_SHA" "$FIELD_RUN_ID" build/npm-fields-replay npm-fields
```

A successful batch authenticates the packages and installed tests. Award field positions only after matching the field declarations to the JS and executed strict TypeScript callers, with a supplemental installed caller wherever the original test lacks field-level assertions.

### JVM batch

The [JVM batch](https://github.com/seanmorris/lean-bridge/actions/runs/48000637237) runs original Java and Kotlin public callers for primitive callbacks, structured callbacks and compounds. One test helper copies the already-created package-set handoff before its consumer removes it. The candidate producer, test bodies and downstream callers remain unchanged. The hosted job and its independent archive replay must pass before it can add cells.

To independently check a successful JVM upload, point the verifier at a clean checkout of the candidate. It reconstructs each caller from the original test sources and checks the JAR/POM, compiled declarations, runtime-only deployment, tools and observations from both relocated builds:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-jvm-corpus.mjs \
  51db65b21469e44bde5e583cd50fbfbfb60e521f 48000637237 \
  /path/to/checkout-at-226b7fe8 build/jvm-corpus-48000637237
```
