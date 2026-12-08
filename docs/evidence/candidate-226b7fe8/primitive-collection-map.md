# Direct primitives and collections on `226b7fe8`

All 4,760 required cells in these two families have historical installed passes: 19 primitives and nine collections, each at five positions, through two author routes on 17 profiles. The inventory links them to 119 distinct evidence records. A reference shared by several positions or hosts is not a separate test run per cell.

The map reads the inventory blob from the candidate commit. For each cell it intersects the packaging and installed-execution references, then resolves those IDs to the original command, revision, scope and artifact paths with SHA-256 digests. A multi-target evidence record lists its complete historical artifact set; consumers must still select the package and caller for their own host and author route.

### Perl record fields

The [Perl record-field receipt](perl-collections.json) covers all 19 primitive fields, plus an array field and a record field, on both authoring routes. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48086751041/job/147549203917) ran 32 installations: four Perl ABIs, prebuilt-only and XS-only installation, two authoring routes, and two clean builds. The [replay](../../../scripts/replay-candidate-perl-callables.mjs) checks the original packages, installation traces, and observed field changes. Those installations add **42 distinct fields across the two routes**, not 32 copies of each field.

### Perl array and record parameters and results

The [Perl export receipt](perl-collection-exports.json) covers eight additional cases in those same installations. The public caller checks inputs and outputs of nested array reversal and a record transformation that maps a maximum UInt64 field to zero. It rejects sparse arrays and malformed records, then makes a valid call after each rejection. The replay checks both exported signatures against the model from each build. These are direct parameter and result cases, not field or callback cases.

```sh
node scripts/replay-candidate-perl-callables.mjs --collection-exports 48086751041 147549203917 "$CANDIDATE_CHECKOUT" build/perl-collection-exports.json
```

### Observing Unit in Java and Kotlin callbacks

The original Maven callers invoked Unit callbacks but ignored the argument. The [new callers](../../../tests/fixtures/candidate-unit-consumers) compare the argument with the public `Unit.INSTANCE` singleton, including on a repeated invocation and after an exception. The [replay](../../../scripts/replay-candidate-jvm-unit.mjs) compiles them against the exact JARs from [the original upload](https://github.com/seanmorris/lean-bridge/actions/runs/48000637237), then runs both languages before and after moving each installation. The consumer runs without a network or compiler on glibc 2.43, above the package's 2.38 minimum. The [receipt](jvm-unit-callback.json) proves four Unit callback-parameter cases: Java and Kotlin, each on both authoring routes.

### Observing Unit in .NET callbacks

The [.NET Unit caller](../../../tests/fixtures/candidate-unit-consumers/UnitCaller.cs) checks the typed callback argument against `default(Unit)`. The [NuGet replay](../../../scripts/replay-candidate-dotnet-unit.mjs) restores the exact package from a local feed and removes the project and package cache before the runtime test. Each route passes before and after relocation; all four mapped native libraries come from the deployment and match the package manifest. The [receipt](dotnet-unit-callback.json) adds two Unit callback-parameter cases, one per route.

### Observing Unit in C and C++ callbacks

The [C](c-unit-callback.json) and [C++](cpp-unit-callback.json) receipts cover the last four primitive cases: a Unit callback argument on each host and author route. The [installed callers](../../../tests/fixtures/candidate-unit-consumers) check the actual argument five times per run. C receives a zero byte and rejects nonzero input; C++ receives `std::monostate` and preserves the identity of a thrown exception. The [replay](../../../scripts/replay-candidate-c-family-unit.mjs) uses the packages from the [original hosted builds](https://github.com/seanmorris/lean-bridge/actions/runs/48035895691), removes the installation used for linking, and runs each caller offline before and after moving its deployment. Both executions resolve the shipped libraries from the deployment itself. The candidate now has installed evidence for all **3,230 primitive cases**.

### Native oracle

The [original run](https://github.com/seanmorris/lean-bridge/actions/runs/48007325332) compared the installed Shop and Telemetry libraries in C11, C++20, Python and Ruby against Lean. Both independent builds reproduced the archives on each authoring route. Each profile exercised 16 primitive and two collection types as arguments and results; records also exercised Bool, Int, Nat, String and Array fields. That gives 41 positions per profile and route, or 328 in all. No callbacks, compile-only rejections or historical inventory passes are counted. C and C++ represent Unit results by successful calls without a payload, not by returning a host object.

To replay the original upload in a new directory, with space for its 832 MB ZIP and temporary extraction:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-oracle-corpus.mjs \
  9fd25c0e177a9419f8e14055729727ae9b9caf72 48007325332 build/native-oracle-replay
```

### Ruby batch

The Ruby batch runs the candidate’s primitive callback, structured callback and compound suites with MRI 3.3.12. It retains the original gems, installed caller reports and both independent builds on each authoring route. For primitive callbacks it also installs the same gem in a clean RubyGems environment, moves that installation and repeats the public caller. Historical reports can test the checker; only candidate uploads qualify release positions.

To reproduce the [accepted receipt](rubygems-corpus.json) from the [original Ruby job](https://github.com/seanmorris/lean-bridge/actions/runs/48025343519):

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-ruby-corpus.mjs \
  bf38913a82d70c5f0d72451d09fc9926952d6b1d 48025343519 build/ruby-corpus-replay
```

The position checker follows each Ruby caller into its compiled declaration. It counts a callback argument only where the caller compares the received value. A callback carrying the alias’s underlying record is not a separate alias position. The 220 mapped positions overlap the earlier native-oracle run in 74 places. This receipt adds 88 primitive and 58 collection positions.

### Cargo batch

The [Cargo producer](https://github.com/seanmorris/lean-bridge/actions/runs/48013241283) runs the original Rust primitive callback, structured callback and compound consumers. Each fixture builds twice on each authoring route. It retains the delivered crates, models, package receipts, caller reports and exact vendored dependencies. The strict replay checks every registry package against the embedded `Cargo.lock`, then checks the public caller and its source-free execution. Compiler diagnostics do not count as runtime positions. A Unit callback input counts only if the caller actually inspects it; a callback receiving the underlying record does not also establish a named alias callback.

The [accepted Cargo receipt](cargo-corpus.json) accounts for 152 primitive and 68 collection positions. On each route the installed callers ran 35,890 primitive checks, 1,970 structured checks and 5,311 compound checks. Six direct positions appear in two suites and count once per route. Replay the original upload into a new directory:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-rust-corpus.mjs \
  719b66ec5d140869452753868b9b2bc91b72e774 48013241283 build/cargo-corpus-replay
```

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

The first batch and export review reached **266 of 280** primitive/collection cells on each npm profile. The [installed field batch](https://github.com/seanmorris/lean-bridge/actions/runs/48003335612/job/147263486665) covered the remaining 14 per profile: list, option, result, tuple, alias, variant and recursive fields on both author routes. The [original JS and browser reports](npm-field-reports.json) and [strict TypeScript replay](npm-field-typescript.json) bring this slice to **1,400 of 1,400**. A callback or export argument does not qualify a field.

The `npm-fields` batch groups those five suites on one runner with one engine/browser setup. It leaves the earlier three-fixture batch untouched. For a successful field run, use its verifier SHA and run ID:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-npm-corpus.mjs \
  "$VERIFIER_SHA" "$FIELD_RUN_ID" build/npm-fields-replay npm-fields
TMPDIR="$PWD/build" node scripts/replay-candidate-npm-fields.mjs \
  "$VERIFIER_SHA" "$FIELD_RUN_ID" build/npm-fields-replay build/npm-fields-strict
node scripts/collect-candidate-npm-field-reports.mjs \
  build/npm-fields-replay build/npm-fields-replay/original-reports.json
```

A successful batch authenticates the packages and installed tests. The second command reuses its ZIP and installs each of the ten handoffs offline. Strict TypeScript callers transform the list, option, result, tuple, alias, variant and recursive fields, check boundary values, reject malformed fields and call again after rejection. The verifier follows the compiled record and variant declarations to the actual member. Compiling a caller locally against reviewed declarations is a useful preflight but grants no runtime credit.

### JVM batch

The [JVM batch](https://github.com/seanmorris/lean-bridge/actions/runs/48000637237) finished **red**. The primitive and compound suites completed twice. The structured suite tried to compile an inline tariff fragment: the harness selected the first Java fence in the section instead of the full file labeled `StructuredExample.java`. Kotlin had the same selector. The [targeted retry](https://github.com/seanmorris/lean-bridge/actions/runs/48004411333) compiles the named Java and Kotlin files verbatim from the candidate guide. It does not change the candidate producer, edit the examples or add compiler preview flags.

The [partial receipt](jvm-partial-corpus.json) records the failed test and both successful suites. Each successful Java and Kotlin caller compiled against the original JAR/POM, ran on a runtime-only JVM and rejected bad calls. The [position review](jvm-partial-positions.json) verifies argument/result and callback types against the compiler model and the executed client. It also checks the three compound fields on `Packet`. Those original callers ignored the `Unit` callback argument. The [installed Unit supplement](jvm-unit-callback.json) later qualified all four cases.

To reproduce, point the verifier at a clean candidate checkout. The first command retrieves the original ZIP from GitHub unless you append its existing local path. Only this identified failed run can use partial mode:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-jvm-corpus.mjs \
  51db65b21469e44bde5e583cd50fbfbfb60e521f 48000637237 \
  /path/to/checkout-at-226b7fe8 build/jvm-partial jvm-partial-48000637237
node scripts/replay-candidate-jvm-positions.mjs \
  build/jvm-partial/acceptance.json build/jvm-partial/artifact.zip \
  /path/to/checkout-at-226b7fe8 build/jvm-partial/positions.json
```

The JVM retry's [position review](jvm-structured-positions.json) identifies 120 observations on Java and Kotlin, ordinary and reviewed: 24 arguments and returns already covered by the compound suite, and 96 new positions. The installed alias export takes and returns the named alias; the callback in the compiled model takes and returns the underlying record. Only the two direct alias positions count. Recursive values, record fields and uninspected Unit callback arguments get no credit from this retry.

### One Lean oracle, four downstream packages

The `oracle-native` lane runs the candidate’s shop and telemetry projects through both author routes. For each project and route it builds twice, then runs the C, C++, Python and Ruby clients against the installed packages. Each client compares its results with the Lean oracle for that project. A second Python interpreter installs the same wheel in a fresh environment.

Each build has its own verified receipt. Identical archives share a single `blobs/<sha256>` entry in the upload. The lane retains individual observations; running it does not by itself add coverage to this ledger.

The [first attempt](https://github.com/seanmorris/lean-bridge/actions/runs/48006603955) stopped before the first build: the candidate inventory lists five IR host targets while its schema lists eleven. It produced no package evidence. Collection now starts from the pinned executable corpus, not the global inventory validator. The discrepancy remains open; collecting observations neither fixes it nor waives it for release.

After a successful [four-language retry](https://github.com/seanmorris/lean-bridge/actions/runs/48007325332), authenticate the original upload and reconstruct each receipt in a fresh directory:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-oracle-corpus.mjs \
  9fd25c0e177a9419f8e14055729727ae9b9caf72 48007325332 build/oracle-native-48007325332
```

The replay links the original blobs under their package filenames and runs the public receipt verifier. It checks caller observations, oracle source, compiled declarations, both Python versions and repeated C/C++ executions. Its output names the cases observed at each position. The release ledger counts distinct positions only after review.

#### Comparing Composer and WIT with the same Lean answers

[Shop and Telemetry's reference answers](oracle-answers.json) come from the accepted four-host upload above. Each library has 62 catalog cases, including expected rejections, and 47 named Lean answers. Both source routes and all four primary hosts agreed. To reproduce the reference file, use the **original** ZIP; only the four observation entries are unpacked, to memory:

```sh
node scripts/read-candidate-oracle-answers.mjs "$ORIGINAL_NATIVE_ORACLE_ZIP" | \
  cmp - docs/evidence/candidate-226b7fe8/oracle-answers.json
```

To recompute the answers independently, pass a clean checkout of the pinned candidate and the prefix of its Lean 4.32.2 installation. This runs the two Lean source projects with their local dependency fixtures, without downloading packages or building a native distribution:

```sh
node scripts/check-candidate-lean-oracle.mjs "$CANDIDATE_CHECKOUT" "$LEAN_PREFIX"
```

The [Composer and WIT job](../../../.github/workflows/candidate-component-oracle.yml) builds both packages from a shared compiled model, twice for each project and route. The downstream PHP callers install the Composer archive offline. The WIT caller uses the packaged Wasmtime host after relocation. Each must match the existing Lean answers **and** pass its own error, isolation and toolchain checks. Each project/route has its own upload, so a failed selection does not require rebuilding the others to inspect their evidence. PHP-Wasm is a separate host and gets no coverage from this job.

After the job finishes, replay each selection into its own new receipt:

```sh
node scripts/replay-candidate-component-oracle.mjs "$RUN_ID" shop ordinary-source \
  build/shop-ordinary-component-oracle.json
```

Repeat for `shop` and `telemetry` on `ordinary-source` and `reviewed-ir`. The replay authenticates the selected upload, verifies both package-set receipts, checks the files inside the Composer ZIP and Wasmtime tarball, and compares the observations to the reference answers. It excludes unsupported and compile-only cases from runtime coverage. An optional final argument selects a retained original ZIP instead of downloading it; the replay does not delete that copy.

All four uploads from [run 48042727396](https://github.com/seanmorris/lean-bridge/actions/runs/48042727396/job/147395934157) passed replay: shop [ordinary](component-oracle-shop-ordinary-source.json) and [reviewed](component-oracle-shop-reviewed-ir.json), telemetry [ordinary](component-oracle-telemetry-ordinary-source.json) and [reviewed](component-oracle-telemetry-reviewed-ir.json). Each selection recorded 84 matches and 28 expected rejections across PHP and WIT. The ledger counts only positions with positive observations in **both** libraries on the same host and route: 144 primitive and 20 collection positions.

### Python wheels on two interpreters

The `python-corpus` job builds the ordinary and reviewed versions of each of three wheels twice. It installs each wheel offline on CPython 3.11.18 and 3.12.16. For primitive callbacks and compound values, it runs the candidate’s caller before and after moving the installation. The structured callback suite already moves both installations, runs the guide example, checks 13 invalid calls with mypy, and injects failures. The type checker is separate from the installed package.

The verifier checks the wheel’s complete file list against both its embedded receipt and its standard `RECORD`. The two Python versions are compatibility evidence for one target, not two sets of release positions. A successful build alone does not add any positions to the ledger.

The [accepted receipt](pypi-corpus.json) adds 146 positions; 74 more matched the earlier oracle. Replay the [original Python job](https://github.com/seanmorris/lean-bridge/actions/runs/48027899165) into a fresh directory:

```sh
node scripts/replay-candidate-python-corpus.mjs \
  ff66fb258a86244115854a70776f3ea0d697875a 48027899165 build/python-corpus-replay
```

### NuGet batch

The `dotnet-corpus` lane runs the candidate’s three installed C# suites: primitive callbacks, structured callbacks, and compound values. Each builds the ordinary and reviewed packages, installs from a local NuGet feed, checks rejected calls, and runs the consumer twice without the SDK. The structured suite also compiles and runs the example from the candidate’s C# guide.

The verifier repeats all three suites in new directories. It checks the assembly and model inside each `.nupkg` against the public caller’s report. Both build receipts remain in the upload. A second archive copy is omitted only after both original files pass verification and match. A green batch is not, on its own, a count of observed positions.

To replay the [NuGet batch](https://github.com/seanmorris/lean-bridge/actions/runs/48009053988) after a successful upload:

```sh
TMPDIR="$PWD/build" node scripts/replay-candidate-nuget-corpus.mjs \
  ee592eb81577e4f84cdcb2c844f31c853fb862fa 48009053988 \
  /path/to/checkout-at-226b7fe8 build/nuget-corpus-48009053988
```

### C and C++ archive qualification

The [native corpus producer](../../../scripts/run-candidate-c-family-corpus.mjs) runs the candidate's C and C++ primitive callbacks, structured callbacks and shared compound-value suites. One runner builds each author route twice in fresh directories. The copied candidate tests keep their original fault and negative callers. A separate observer compiles the same installed caller against the shipped headers, then runs its binary before and after moving it with only the packaged shared libraries. It checks the loader's actual library paths and records the caller, compiler and package identities.

Five uploads keep the suites independent. A second build's archive can be deduplicated only after its bytes and observations match the first. No new position counts until its original upload and installed caller have been replayed and mapped to that position.

To verify an upload from the [C and C++ job](https://github.com/seanmorris/lean-bridge/actions/runs/48035895691/job/147372457548), use the clean candidate checkout and a new output filename. The output is a compact receipt; temporary archive copies are removed. To reuse an existing original ZIP, pass its path as the last argument.

```sh
node scripts/replay-candidate-c-family-corpus.mjs "$CANDIDATE_CHECKOUT" \
  c-callables build/c-callables-48035895691.json
```

The five suite names are `c-callables`, `cpp-callables`, `c-structured-callables`, `cpp-structured-callables`, and `native-compounds`. Each needs its own receipt. The position review excludes callback inputs the callers ignore and aliases lost in the compiled callback signature.

All five original uploads passed replay: [C primitives](c-family-c-callables.json), [C++ primitives](c-family-cpp-callables.json), [C structured callbacks](c-family-c-structured-callables.json), [C++ structured callbacks](c-family-cpp-structured-callables.json), and [compound values in both languages](c-family-native-compounds.json). Together they add **296 distinct positions**: 172 primitive, 116 collection, and eight direct callable-identity positions. The ledger preserves the earlier native oracle wherever both suites observed the same position.

The [structured field receipt](structured-payload-fields.json) reuses the [Maven](jvm-structured-corpus.json), [NuGet](nuget-corpus.json), and [Cargo](cargo-corpus.json) uploads. The installed callers visit two named fields, `Payload.text` and `Payload.count`, when comparing records across a callback. Four hosts and two routes give 16 distinct primitive field positions. A primitive inside an option, array, or tuple is not a named field of the outer record and does not count here.

To replay from the three original ZIPs without starting CI, use a clean candidate checkout, a fresh output filename and the JDK's `javap` on your path:

```sh
node scripts/replay-candidate-payload-fields.mjs "$CANDIDATE_CHECKOUT" \
  build/structured-payload-fields.json "$MAVEN_ZIP" "$NUGET_ZIP" "$CARGO_ZIP"
```

### Native PHP callable and compound packages

The [native PHP workflow](../../../.github/workflows/candidate-php-corpus.yml) runs the candidate's primitive callbacks, compound values, and structured callbacks in sequence. Each suite builds both authoring routes twice and installs from its own Composer handoff. Both weak and strict callers run again after relocation without compilers. The structured and compound suites also repeat the public callers after separate fault probes.

Each suite uploads its own handoffs, original reports, terminal TAP, and two-build comparison. The verifier checks the deployed PHP source, all four loaded native libraries, and the packaged binding model. A historical comparison or a successful upload alone grants no positions. The earlier PHP/WIT oracle already covers some direct positions; keep its credit where the new suites overlap. PHP-Wasm is a separate target.

The [native PHP run](https://github.com/seanmorris/lean-bridge/actions/runs/48046144023/job/147407711247) passed. Its [primitive callbacks](native-php-callables.json), [compound values](native-php-compounds.json), and [structured callbacks](native-php-structured-callables.json) add **150 distinct positions**: 88 primitive, 58 collection and four direct callable identities. Replay each suite with a new output filename:

```sh
node scripts/replay-candidate-php-corpus.mjs "$CANDIDATE_CHECKOUT" \
  php-callables build/php-callables.json
```

Repeat for `php-compounds` and `php-structured-callables`. An optional final argument reuses an original ZIP and leaves it intact. The three callers can witness 228 distinct positions; 78 already have receipts from the two-library oracle. No position is added for running a second lexical mode or build.

### WIT callbacks and compound values

The Wasmtime corpus uses three separate uploads: primitive callbacks, structured callbacks, and compounds. The original compound caller already runs twice from its relocated installation; the callback suites also run their original linked executables before and after moving the installed package. The [relocation check](../../../scripts/lib/candidate-wit-relocation.mjs) compares the six libraries actually loaded to their paths and hashes in the delivered manifest. A Wasm validation or a successful C compilation is not a runtime observation.

To replay a suite from the [native WIT job](https://github.com/seanmorris/lean-bridge/actions/runs/48047995329/job/147414039821), pass a clean candidate checkout and a fresh output filename. The verifier requires both original runs and their comparison. A failed or missing suite does not qualify its positions.

```sh
node scripts/replay-candidate-wit-corpus.mjs "$CANDIDATE_CHECKOUT" \
  wit-callables build/wit-callables.json
```

The other suite names are `wit-structured-callables` and `wit-compounds`. A final optional argument selects an existing original ZIP. No WIT positions are inferred from the PHP run.

The [primitive callbacks](native-wit-callables.json) and [compound values](native-wit-compounds.json) completed both builds and passed independent replay, adding 88 primitive, 18 collection and four direct identity positions. The structured callback caller passed its first build, but the original verifier rejected its library records before the second build. That upload grants no positions.

The [structured-only retry](https://github.com/seanmorris/lean-bridge/actions/runs/48050198292/job/147421685567) passed. Its [verified receipt](native-wit-structured-callables.json) adds **40 collection positions** from eight shapes. Each route produced 3,493 callbacks and 52 expected rejections; the verifier checked both the recorded path and SHA-256 of each loaded library. For `wit-structured-callables`, the replay command selects this job and requires the other two uploads to have been skipped.

### C and C++: copied and checked record fields

The [native field workflow](../../../.github/workflows/candidate-native-fields.yml) collects two separate kinds of evidence in one runner. The copied collection suite mutates the public fields of `Records.Primitives`, checks the resulting Lean predicate, and exercises records nested in arrays. The checked-record suite uses `Packet.digit : Fin 10`, a checked word, and their proof-backed relation. It builds both author routes with full and result-only APIs. Each of the four selections has its own original upload.

The [five authenticated uploads](https://github.com/seanmorris/lean-bridge/actions/runs/48062081279/job/147462474719) qualified 64 new copied fields and 20 nested positions on the candidate. Twenty copied fields already had native oracle evidence and were not counted again. Historical controls do not qualify release positions.

After the [native field job](https://github.com/seanmorris/lean-bridge/actions/runs/48062081279/job/147462474719) finishes, authenticate each successful upload separately. The replay needs space for one ZIP and its contents, not all five at once.

```sh
node scripts/replay-candidate-native-field.mjs "$CANDIDATE_CHECKOUT" \
  native-collections build/native-collections.json
node scripts/replay-candidate-native-field.mjs "$CANDIDATE_CHECKOUT" \
  native-nested-ordinary-full build/native-nested-ordinary-full.json
```

Repeat for `native-nested-reviewed-full`, `native-nested-ordinary-result-only`, and `native-nested-reviewed-result-only`. An optional final argument reuses an existing original ZIP. The full and output-only packages qualify their author route together. No extra position is awarded for confirming the same result in both modes.

### Java and Kotlin: the array inside the record

The [structured JVM run](https://github.com/seanmorris/lean-bridge/actions/runs/48004411333) used a record whose `rows` field is an array of optional strings. Both installed callers compare the array length and each element, including the empty array, and check that a nonempty array returned through a callback is a detached copy. The [receipt](jvm-array-field.json) ties these calls to the actual Java accessor and Kotlin field inside the shipped JARs. That adds one array field per host and authoring route, not a separate Option or String field.

To reproduce it, pass the original structured JVM upload ZIP, not an extracted JAR:

```sh
node scripts/replay-candidate-jvm-array-field.mjs "$CANDIDATE_CHECKOUT" \
  "$JVM_STRUCTURED_ZIP" build/jvm-array-field.json
```

### PHP-Wasm handoff

PHP-Wasm has three deliverables: a Composer API, an npm component, and a shared npm runtime. The [handoff check](../../../scripts/lib/candidate-php-wasm-handoff.mjs) cross-checks their names, dependencies and archive identities against the Wasm packager's receipt and selects its 32-bit model. No native PHP receipt applies here. The installed [primitive](php-wasm-callables.json), [compound](php-wasm-compounds.json) and [structured](php-wasm-structured-callables.json) callers passed in Node and Chromium, adding 228 distinct positions.

The [PHP-Wasm producer](https://github.com/seanmorris/lean-bridge/actions/runs/48052404255/job/147429202981) retains both independent builds. Its Node callers use the embedded npm and Composer arrangements; its Chromium callers load a browser bundle. Each runs in strict and weak mode, with startup and lazy loading. A blocked or partial upload does not establish another suite's behavior.

Replay one original upload with a clean candidate checkout and a fresh output filename:

```sh
node scripts/replay-candidate-php-wasm-corpus.mjs "$CANDIDATE_CHECKOUT" \
  php-wasm-callables build/php-wasm-callables.json
```

Repeat for `php-wasm-compounds` and `php-wasm-structured-callables`. The optional last argument is an existing original ZIP. The [replay](../../../scripts/lib/candidate-php-wasm-installed.mjs) checks the actual three archives, the deployed package files, both Wasm libraries in the bundle, the public callers and all twelve execution arrangements. Repeated builds, browsers and loading modes do not multiply positions.

### Perl primitive callbacks

The [historical Perl runs](../perl-callables-20260918.json) exercised four interpreters, but each interpreter received a different runtime archive. They cannot establish that one CPAN release works on all four. The [candidate producer](../../../scripts/run-candidate-perl-callables.mjs) explicitly gives the original test all four paths, retains both independent builds and runs the unchanged public Perl program against each installed pair:

- Perl 5.36.3 and 5.38.2, each threaded and unthreaded.
- Prebuilt-only installation and the downstream XS-only fallback on each interpreter.
- The same caller before and after moving the installed directory, with no Lean compiler or runtime path.

The [caller check](../../../scripts/lib/candidate-perl-callables.mjs) matches all nineteen primitive results to the interpreter probe and to the ABI receipts from both distributions. The original negative test must also reject altered reviewed signatures before linking. This suite does not qualify structured callbacks, escaped callbacks or fields.

For the [four-ABI candidate run](https://github.com/seanmorris/lean-bridge/actions/runs/48055812970/job/147440900603), replay the terminal upload with `node scripts/replay-candidate-perl-callables.mjs "$CANDIDATE_CHECKOUT" build/perl-callables.json`. Both original CPAN archives and their installed file traces are checked for each route. The replay writes nothing on failure. The [replayed receipt](perl-callables.json) qualifies 152 distinct positions across the two routes, not 152 per interpreter.

### Nullable values and omitted arguments in npm

The [npm contract producer](../../../scripts/run-candidate-npm-contract.mjs) uses one locked build engine but retains two separate results. A nullable value can carry `null`, including inside a record or across a callback. An omitted argument asks Lean for its default; passing `null` is not omission.

Both fixtures compare independent builds on each author route. Node, Chromium, Firefox and WebKit run the original public callers; each browser exercises the page, a mounted React component and a dedicated worker. The verifier also installs the exact tarballs in a fresh directory, compiles a strict TypeScript client against the delivered declarations and executes it. The [nullable caller](../../../tests/fixtures/candidate-npm-consumers/host-null-demo.ts) checks nested Option, callback failures and recovery. The [optional caller](../../../tests/fixtures/candidate-npm-consumers/optional-parameters.ts) compares omitted and explicit values for all seven declared defaults.

The [nullable-value receipt](npm-host-null.json) qualifies 50 positions; the [optional-parameter receipt](npm-optional-parameter.json) qualifies 10 signatures. Multiple browser engines do not multiply that count, and the historical packages used to test the verifier earn no candidate positions.

To replay the [completed workflow](https://github.com/seanmorris/lean-bridge/actions/runs/48059749536), use the clean candidate checkout (including `site/`), set `RUN_ID=48059749536` and choose new output filenames:

```sh
node scripts/replay-candidate-npm-contract.mjs "$CANDIDATE_CHECKOUT" "$RUN_ID" \
  host-null build/npm-host-null.json
node scripts/replay-candidate-npm-contract.mjs "$CANDIDATE_CHECKOUT" "$RUN_ID" \
  optional-parameter build/npm-optional-parameter.json
```

The replay authenticates the selected upload, runs the strict client against both installed packages and matches its results to the hosted comparison. A failure in the other suite does not invalidate a successful comparison. A failed or skipped suite never qualifies.

### Maven record fields

The [Java and Kotlin workflow](../../../.github/workflows/candidate-jvm-fields.yml) shares one JDK 22.0.2, Kotlin 2.2.0 and Lean installation. Its first step builds the ordinary-source and reviewed-IR collection packages twice. Both languages install the Maven handoff offline and run the documentation example and the public record callers after removing the handoff. The verifier checks the source of the compiled program, its output, compile-time rejections and conversion failures with no native call. A passing historical Java test uses a different caller and cannot stand in for this build.

The other four selections build and check nested records on both routes, with a full API and a result-only API. Each has its own TAP, verified package report and upload. This workflow produces evidence; it does not add positions to the release ledger until the corresponding candidate archive has been independently replayed.

The [completed Maven job](https://github.com/seanmorris/lean-bridge/actions/runs/48065594161/job/147474663349) added 72 copied-field and 20 nested-record positions after deduplication. To reproduce that result, replay one upload at a time with Node 22 and `javap` on the path:

```sh
node scripts/replay-candidate-record-field.mjs "$CANDIDATE_CHECKOUT" jvm-collections build/jvm-collections.json
node scripts/replay-candidate-record-field.mjs "$CANDIDATE_CHECKOUT" jvm-nested-ordinary-full build/jvm-nested-ordinary-full.json
```

The other nested selections are `jvm-nested-ordinary-result-only`, `jvm-nested-reviewed-full` and `jvm-nested-reviewed-result-only`. Use a new output filename for each. A nested route qualifies only when both its full and result-only packages pass. A second witness for a field already accepted from another package does not increase coverage.

### Installed record fields in PHP, WIT/WASI and Perl

The [native PHP job](https://github.com/seanmorris/lean-bridge/actions/runs/48080552279/job/147527114895) built the Composer package twice and ran its weak and strict callers on both authoring routes. The [receipt](php-collections.json) covers 21 field types per route: 19 primitives, an array and a nested record. The earlier Shop package already covered five per route. The remaining **32 cases** count once each.

Run the replay from the verification checkout with `CANDIDATE_CHECKOUT` pointing to a clean checkout at `226b7fe8`. Use a fresh output path. A replay downloads one original Actions archive, checks it against the job log and the installed files, then removes its temporary copy.

```sh
node scripts/replay-candidate-installed-fields.mjs "$CANDIDATE_CHECKOUT" php-native build/php-fields.json
```

For [WIT/WASI](wit-collections.json), select `wit-wasi` instead of `php-native`. Its Wasmtime run added 32 cases after the same ten overlaps. The [PHP-Wasm receipt](php-wasm-collections.json) adds 36: six of its 42 cases already had evidence. Its [separate job](https://github.com/seanmorris/lean-bridge/actions/runs/48082857861) exercises Node and Chromium with the wasm32 runtime. Its twelve loading arrangements check the same field positions; they do not add twelve copies of each case.

```sh
node scripts/replay-candidate-php-wasm-fields.mjs "$CANDIDATE_CHECKOUT" build/php-wasm-fields.json
```

For a completed CPAN record job, use the run and job IDs from the original Actions URL:

```sh
node scripts/replay-candidate-perl-callables.mjs --records "$RUN_ID" "$JOB_ID" "$CANDIDATE_CHECKOUT" build/perl-fields.json
```

The Perl replay verifies the original package pair under four Perl configurations. Each runs both prebuilt-only and XS-only installation before and after relocation. XS-only installation may rebuild the two XS wrappers. The three loaded Lean libraries must still match the shipped bytes.
