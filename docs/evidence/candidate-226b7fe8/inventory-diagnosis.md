# Why the pinned inventory does not pass

The [existing six-name change](https://github.com/seanmorris/lean-bridge/commit/74f72a31dcb922af83906e0b450b08906f99729a) fixes the structural error on `226b7fe8`. It does **not** fix evidence validation. The [path audit](inventory-live-drift.json) found 99 files whose candidate bytes differ from the hashes the inventory cites. All 99 are live paths outside `docs/evidence/`; 318 evidence records cite at least one of them.

The diagnosis compares every IR classification, not just the first assertion. Only `hostTarget` differs. Inserting the six schema values produces exactly the previously reviewed inventory blob, `bfe005cf3e42b3bda30e08cf6d8860dc26bbaae8`. The candidate’s structural validator accepts that in-memory change. No host mappings or observations change.

### What can be recovered?

The audit checked every cited live path and also checked distinct Git blobs sharing a claimed SHA-256. For each mismatch it then hashed the same path at each cited producer revision. All 174 referenced commits were available.

| Observation | Count | Meaning |
| --- | ---: | --- |
| Mismatching paths with a byte-identical retained copy among the checked blobs | 26 of 99 | The bytes exist. Confirm the copy belongs to the claimed run before changing its reference. |
| Matching producer revision/path pairs | 28 of 1,319 | These specific producer files reproduce the cited digest. |
| Nonmatching producer revision/path pairs | 1,259 of 1,319 | Moving the reference to that revision does not fix it. |
| Path absent at its cited revision | 32 of 1,319 | The commit exists; the claimed path does not. |
| Mismatching paths with neither a retained match in this scan nor a match at any cited producer | 71 of 99 | Locate the original inputs or rerun their acceptance. Do not substitute the current file’s hash. |

For example, the checked-in `src/backends/perl/Runtime.xs` has changed; the [retained producer source](../callback-subtype-perl-20261022/sources/producer/src/backends/perl/Runtime.xs) matches the cited bytes. Byte equality alone does not establish that this archive proves a different observation.

### What did the history search establish?

The [source witness list](inventory-source-witnesses.json) identifies a commit and blob with the expected SHA-256 at the original path for **all 99 files**. The search hashed 2,943 distinct versions of those paths (235,012,364 bytes) on the candidate’s first-parent history, and resolved each proposed commit/path again against its tree. This recovers the files; it does not establish when a hosted job used them.

Of the 1,319 distinct cited revision/path pairs, 28 match at the stated revision. For 1,272 the matching versions found on this history are descendants of that revision. For the other 19 the witness history diverges. In particular, for 78 paths *every* citation has only a later first-parent witness. To repair an execution claim, link its original run, archive and inputs, or rerun the acceptance on the candidate. Do not repoint the citation to a later commit or credit an installed position from this list.

### Can we point each record at its producer commit?

No. None of the 318 affected records has all its listed files at the stated producer commit with the stated hashes. For 317 records, one of the 99 changed paths already rules that out. Across producer revisions, 69 paths contain more than one version: for example, the citations for `.github/workflows/consumer-matrix.yml` span 87 distinct file versions at 89 revisions.

The remaining record illustrates the problem. In `npm-scalar-fin-rejection-installed`, the runtime matches at the producer. Of the other ten files, nine differ and the [retained report](../npm-scalar-fin-rejection-20261007.md) is absent. At the candidate, the report and nine other files match, but the runtime differs. Neither revision describes the whole record. That does not invalidate the ten independently tested candidate `Fin` positions.

For a replacement record, distinguish **inputs used by the producer** (commit, path and digest) from **outputs retained after the run** (run, artifact and digest). Record current integration checks separately. Link those parts to the same execution before relying on the record. Finding identical bytes elsewhere in Git cannot make that link.

### Which installed claims does the drift touch?

Of the 318 records, 313 are cited by a passing historical installed-execution stage for at least one required position. The other five do not support such a claim. Counting each position once across records gives:

| Current state of a position with an affected historical citation | Positions |
| --- | ---: |
| Installed receipt, no open issue for this position | 4,640 |
| Installed receipt, still needs evidence that the default installation works after moving | 904 |
| Missing current installed receipt | 63 |
| Compiler refuses a proof-valued result | 34 |
| **Distinct positions** | **5,641** |

This is not a list of 5,641 tests to rerun. Of the 1,164 open candidate positions, 1,001 appear here and 163 do not. The per-record lists overlap; do not add them. To see which source versions and installed receipts support a particular claim:

```sh
node scripts/candidate-release-gaps.mjs --inventory-impact
node scripts/candidate-release-gaps.mjs --inventory-impact hosted-direct-proof-erasure-complete
node scripts/candidate-release-gaps.mjs --inventory-impact npm-scalar-fin-rejection-installed --verify-files
```

The last command compares every file in the selected record at the candidate and producer revisions. It checks sizes first and skips the content comparison if the distinct blobs exceed 32 MiB; skipped files are not matches. These commands diagnose historical references without changing the candidate or granting release credit. Use `--check` for the release verdict.

### A dependent record is not a dependent function argument

The inventory requires the public call `dependent(bound, value)` to reject `value >= bound`. The [browser workflow referenced by the aggregate](../../../.github/workflows/dependent-signature-complete.yml) runs the [dependent **record** suite](../../../scripts/run-dependent-checked-record-browser-ci.sh). Its client passes one record to `dependentTotal({bound, below})`. Even when both programs reject the same numbers, the record check does not exercise a function whose second parameter has type `Fin bound`.

For candidate acceptance, build the [two-argument Lean fixture](../../../tests/fixtures/onboarding/dependent-signatures/DependentSignatures.lean) on each authoring route. Check the shipped second argument's `fin-parameter` reference to argument 0 and execute the [boundary and recovery cases](../../../tests/helpers/dependent-signature-fixture.mjs) through the installed API. Historical record runs earn no direct-signature credit.

The [focused npm producer](../../../scripts/run-candidate-direct-signature.mjs) makes two clean builds per route. It compares the archives, removes the author directories, then calls the installed package from Node, strict TypeScript, a browser page, React, and a worker. The [public caller](../../../tests/fixtures/candidate-npm-consumers/direct-dependent.mjs) tries zero, equality, a value above its bound, and a bound larger than 128 bits. A valid call must still work after each rejection. The three browser engines and repeat builds validate the same ten route/host cases; they do not multiply the count. The producer alone grants no inventory credit.

The [hosted dependent-signature run](https://github.com/seanmorris/lean-bridge/actions/runs/48094575898/job/147577076238) and its [independently replayed receipt](npm-direct-dependent.json) qualify all ten npm host/route pairs. Each package rejects an index equal to its bound, including a bound larger than 128 bits, and accepts a valid call after each rejection. The second parameter refers to the first in both packaged bindings; a one-argument record cannot substitute. The [archive replay](../../../scripts/replay-candidate-direct-signature.mjs) checks GitHub’s artifact digest against the original job log, verifies the recorded browser executions, and reinstalls both authoring routes for fresh JavaScript and strict TypeScript calls.

```sh
node scripts/replay-candidate-direct-signature.mjs "$CANDIDATE_CHECKOUT" 48094575898 build/npm-direct-dependent.json
```

### Checking an npm callback argument and reply

The [first callback job](https://github.com/seanmorris/lean-bridge/actions/runs/48087342811) stopped while registering its tests. Its uploads contain diagnostics, not passing calls. The [replacement job](https://github.com/seanmorris/lean-bridge/actions/runs/48098609159/job/147591452587) restores the 20 original source-history JSON files that both test modules read at import time. A registration check runs before the engine build; it does not qualify any positions. To inspect a successful suite's original upload after the job finishes, run the replay from the verification checkout, with the locked TypeScript dependency installed:

```sh
node scripts/replay-candidate-npm-contract.mjs "$CANDIDATE_CHECKOUT" 48098609159 callback-subtype build/npm-callback-subtype.json
```

Use `callback-checked-record` and a fresh output filename for the other upload. Both uploads passed independent replay: [Subtype](npm-callback-subtype.json) and [checked record](npm-callback-checked-record.json). Each receipt covers the argument passed into the host callback and the reply returned to Lean, on five npm hosts and two authoring routes. Together they qualify 40 checked-value positions. The replay checks both builds of each route, executes emitted TypeScript offline and verifies the Lean constructor in the packaged callback contract.

The [proof-erasure receipt](npm-callback-proof.json) verifies a separate
claim using that same upload: `Interval.ordered` does not cross the callback boundary.
The [erasure replay](../../../scripts/replay-candidate-npm-callback-proof.mjs)
matches the original Lean field to the installed bundle, checks that the
record has exactly two natural-number fields, and checks the hosted callbacks
on all three browser engines. A fresh [strict TypeScript caller](../../../tests/fixtures/candidate-npm-consumers/callback-proof.ts)
inspects the actual keys, sends a valid reply wider than 128 bits, and checks
that Lean rejects a reversed interval and accepts the next reply. This covers
20 proof cases across the five hosts and two routes. It covers the proof field
in a callback argument and reply, not a function returning a proof.

```sh
node scripts/replay-candidate-npm-callback-proof.mjs build/npm-callback-proof.json
```

The same two npm uploads also identify the original reviewed *author inputs*.
To prepare a new downstream run, reconstruct the inputs and check their byte
length and SHA-256 against the reviewed source manifests in both builds:

```sh
node scripts/restore-candidate-callback-review.mjs callback-checked-record --verify
node scripts/restore-candidate-callback-review.mjs callback-subtype --verify
```

Replace `--verify` with a new filename to save the verified contract. These are
38,057 bytes for checked records and 24,285 bytes for subtypes. The installed
binding IR has a different digest: it describes the built interface and is
not a substitute for the submitted author file. Recovering an input does
not qualify a downstream language; that still requires its installed client.

### Reproduce

From the verifier checkout with the cited Git revisions available:

```sh
node scripts/audit-candidate-inventory.mjs --size
node scripts/audit-candidate-inventory.mjs --live live-drift.json
node scripts/locate-candidate-inventory-sources.mjs source-witnesses.json
```

`--live` exits 1 after writing all found discrepancies. It hashes 2,658 selected candidate blobs (26,756,500 bytes), then checks relevant historical files. It is **not** a verification of all 123,815 cited paths. The complete pass (`--verify`) streams 21,001 unique candidate blobs totaling 27,251,324,408 bytes without writing an evidence checkout. Reserve that pass for the release evidence check. No mode modifies the candidate, accepts a matrix position, or changes a recorded digest.
