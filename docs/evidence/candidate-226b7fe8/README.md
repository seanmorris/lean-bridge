# PR #11 exact-archive ledger: `226b7fe8`

The [primitive and collection test map](primitive-collection-map.md) links the next 4,760 cells to their original tests and package identities. It is a worklist, not a release receipt.

The [Node npm job](https://github.com/seanmorris/lean-bridge/actions/runs/47795643655/job/146548644297) passed on this revision. [VO #1224 receipt 5924](nominal-subtype-npm.json) records the original ZIP digest, component and runtime archive digests, package receipts, runtime, and installed/relocated outcomes. Both author routes reproduce their component and runtime archives from two builds. Each full consumer ran 1,213 checks (283 rejections); each result-only consumer ran 578 checks. Local replay verified the original installed records, not a new compilation.

**60 of 6,732 required cells have scoped evidence on this SHA:** 12 for Node JavaScript and strict TypeScript, 18 for browser JavaScript, React, and workers, 6 for Python, 12 for C and C++, and 12 for Java and Kotlin. Each profile covers nominal primitive-base Subtypes at parameter, result, and field positions through ordinary and reviewed authoring. Full API evidence covers all three positions; result-only evidence applies to outputs. These receipts do not qualify direct primitive APIs or callbacks.

```sh
npm run --silent candidate:gaps -- --candidate 226b7fe8
npm run --silent candidate:gaps -- --candidate 226b7fe8 --rows node-typescript
```

To replay the npm receipt from its original GitHub upload, use a new directory. The checker requires the candidate Git object, authenticated GitHub CLI access, and the original Actions archive and job log.

```sh
node scripts/check-nominal-subtype-candidate.mjs \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47795643655 build/npm-47795643655-replay
```

## Reconciliation against the previous candidate

The [old ledger](../candidate-95fcc027/README.md) remains valid for its own revision. The two candidate trees differ only in `nix/component-engine-source-boundary.json`; the fixture sources and the type inventory blob are unchanged. Hashing each exact Git tree's engine inputs using `identifyBuildEngine` yields 175 files on the old revision and 179 on the new one, with different engine identities.

The [per-receipt comparison](predecessor-reconciliation.json) covers all 12 older receipt files (11 package lanes plus the supplemental npm owned-Subtype receipt). It compares the archive digests named in their 46 routes against the newly accepted npm handoffs. For the older receipts without individual archive hashes, the comparison reads the package-set receipts from the digest-verified original ZIPs and checks their hashes against the old ledger.

The shared npm runtime is byte-identical on four old checked-record routes and two old owned-Subtype routes. None of the 72 prior archive entries match a newly verified **component**. These are different component families: no conclusion about whether rebuilding an old component would reproduce its original bytes follows from this comparison. No old receipt or supported cell transfers merely because the runtime or source tree matches.

## Browser coverage

The [browser job](https://github.com/seanmorris/lean-bridge/actions/runs/47805586712/job/146582599555) passed on Chromium, Firefox and WebKit. [VO #1224 receipt 5926](nominal-subtype-browser.json) records 48 hosted executions across four routes. Each route's component archive, runtime archive and handoff receipt matched the separate Node job byte for byte (SHA-256). The three engines validate the same three browser profiles; they do not multiply the cell count. Node execution inside the browser job earns no additional Node credit.

Replay the browser upload separately:

```sh
node scripts/check-nominal-subtype-candidate.mjs --browser \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47805586712 build/browser-47805586712-replay
```

## Python wheel coverage

The [Python wheel job](https://github.com/seanmorris/lean-bridge/actions/runs/47818393102/job/146626324478) ran each caller on CPython 3.11 and 3.12, first after offline installation and again after moving the installation. [VO #1224 receipt 5928](nominal-subtype-python.json) records all four wheel digests and 16 executions. Each full caller ran 1,225 checks, including 283 rejections; each result-only caller ran 587 checks. Both Python versions exercise the same six cells.

To replay the original upload, point `TMPDIR` at a filesystem with room for the extracted wheels. The checker retains the downloaded ZIP in the new evidence directory and removes its temporary extraction.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --python \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47818393102 build/python-47818393102-replay
```

## Native C and C++ coverage

The [C/C++ job](https://github.com/seanmorris/lean-bridge/actions/runs/47834007107/job/146680012910) exercised two separately packaged consumers on Linux x86_64: C11 with GMP and C++20. [VO #1224 receipt 5930](nominal-subtype-native.json) records both archive digests for each of the four author-route/API selections. Each caller ran after offline installation and again after relocation (16 replays total, in addition to eight setup executions). Full and result-only runs overlap at the result position; they do not add a second result cell.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --native \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47834007107 build/native-47834007107-replay
```

## Java and Kotlin Maven coverage

The [JVM job](https://github.com/seanmorris/lean-bridge/actions/runs/47842789995/job/146710558219) checked Java and Kotlin callers after offline installation, relocation and removal of the consumer sources. [VO #1224 receipt 5932](nominal-subtype-jvm.json) records the verified Maven JAR and POM for each of four selections (24 executions total). Java 22.0.2 and Kotlin 2.2.0 compiler and interpreter measurements are bound to the authenticated job log. Each language earns six nominal-Subtype cells; result-only evidence applies only to output.

```sh
mkdir -p build
TMPDIR="$PWD/build" node scripts/check-nominal-subtype-candidate.mjs --jvm \
  226b7fe8db2bfef130b0587bcfabd9b218e1f759 47842789995 build/jvm-47842789995-replay
```
