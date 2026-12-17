# Installed evidence after the author CLI package repair

The [original Workshop job](https://github.com/seanmorris/lean-bridge/actions/runs/48957314597/job/150578223907) failed before producing a release. Seven modules in the author CLI imported `src/release/linux-sdk-layout.mjs`, which neither npm file list included. [The repair](https://github.com/seanmorris/lean-bridge/commit/f3376a057d6bef9e0a88ea157d7e21c4245dfcf9) adds that same source file to both lists. It does not change its contents or the implementation of any importer.

Set `PRODUCT` to a clean checkout of `f3376a057d6bef9e0a88ea157d7e21c4245dfcf9`. Run `node scripts/check-workshop-author-cli.mjs "$PRODUCT"` from the verifier. It builds the standalone CLI tarball, installs it offline with lifecycle scripts disabled, loads the canonical build and the seven importers, and invokes the installed CLI. The locally checked archive SHA-256 is `42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4`. This checks the author, not a downstream Workshop application.

After a successful hosted build, independently verify both original Workshop releases using:

```sh
node scripts/replay-candidate-workshop-objects.mjs --successor "$PRODUCT" \
  "$RUN_ID" "$JOB_ID" docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json
```

Keep results for this product separate from the [c601940 inventory](../successor-c601940/README.md). The source repair alone does not certify any previously counted downstream package on the new revision.

### Lint the verified inputs

Run `npm run lint` from the verifier checkout. The CLI archive contains four
source files whose formatting affects its digest. The installed-client receipts
also identify 73 test inputs by their exact bytes. Reformatting either group
would change what the release checks verify.

The [reviewed input list](../../../config/installed-release-style.v1.json)
pairs each path with its SHA-256 at `5f6cc9d`. The
[lint policy](../../../scripts/lib/installed-release-style.mjs) checks the text
ESLint receives. Only that exact path and digest qualify for the listed
indentation, operator placement, comma placement, spacing and JSDoc exceptions.
Changed text or a copied file gets the ordinary rules. ESLint still reports
all correctness diagnostics.

Ten TypeScript clients deliberately put invalid calls inside `if (false)`
so the compiler checks them without executing them. One unused assignment
also checks that a synchronous `Meter` is not a `Promise<Meter>`.
`npm run lint` runs ESLint once over the repository and
[checks these 11 diagnostics](../../../scripts/lib/installed-release-lint.mjs)
as negative test results. Each must match the reviewed path, source hash,
rule, severity, message and location. A missing client, a missing or changed
diagnostic, or any additional error or warning fails the command.
Running ESLint directly still shows the 11 errors.

Run `node --test tests/helpers/installed-release-negative-types.mjs` to check
the lint contract and both sets of archived declarations. The TypeScript
tests remove only the expected-error directives in memory and require the
16 intended compiler errors on each authoring route.

When replacing an input, remove its entry and verify the new package or client.
Do not refresh a digest to clear a lint failure. Run
`node --test tests/helpers/installed-release-source-history-tests.mjs` to check
the policy against changed text, renamed files and correctness diagnostics.

### Reproduce the NuGet packet builds

The [NuGet packet workflow](../../../.github/workflows/repaired-clr-packets.yml) targets six field cases: an alias, a variant and a list, each from ordinary Lean source and reviewed IR. To check the two original C# callers and their negative fixtures without compiling packages:

```sh
LEAN_BRIDGE_CLR_PACKET_INPUT="$PRODUCT" LEAN_BRIDGE_CLR_PACKET_REPAIR=1 \
  node --test tests/helpers/candidate-nuget-packet-checks.mjs
```

The hosted job runs the original callers against both clean builds of each route. It retains the NuGet packages, compiler captures, rejected C# programs' diagnostics and SDK-free execution logs. The preflight does not qualify an install. Count these cases only after checking the hosted artifacts and replaying the exact packages independently.

The [alias control](nuget-packets-aliases-control.json) and [variant control](nuget-packets-variants-control.json) used the earlier product, `226b7fe8`. A new project requested only the component by name from an offline feed. Without the project, feed or SDK, the alias program passed 3,876 checks and the variant program passed 209,519, both before and after moving the deployment, on each author route. These controls test the installer; they don't count toward the repaired product.

To repeat the checks, set `LEAN_BRIDGE_DOTNET` to the .NET 8.0.424 executable and `TMPDIR` to a scratch filesystem with at least 3 GiB free. The runtime-only executions use the pinned local image `sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6`. Each invocation authenticates the original Actions upload and writes a new receipt only after both routes pass:

```sh
node scripts/reinstall-clr-packets.mjs --control "$EARLIER_CHECKOUT" aliases "$TMPDIR/control-aliases.json"
node scripts/reinstall-clr-packets.mjs --control "$EARLIER_CHECKOUT" variants "$TMPDIR/control-variants.json"
```

For the repaired product, use `--repair "$PRODUCT"` with fresh output names. This mode requires [the pinned repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49191480131) to have succeeded. It checks both independently built sets of package bytes and their compiler receipts before repeating the stock NuGet installs.

The [repaired alias receipt](nuget-packets-aliases-installs.json) and [repaired variant receipt](nuget-packets-variants-installs.json) verify six installed field cases. There are four packages: each authoring route produces an alias package and a variant package; the latter exercises both variant and list fields. For each package, two cold builds produced identical bytes, and a fresh C# project restored the component by name from an offline feed. The installed caller passed before and after relocation without the SDK, feed or Lean source. These receipts do not cover host-object fields or iterator signatures.

### Reproduce the C# synchronous iterator installs

The [iterator build](https://github.com/seanmorris/lean-bridge/actions/runs/49193651278) compiled both routes twice. A [second runner](https://github.com/seanmorris/lean-bridge/actions/runs/49194213346) restored the exact `Acme.Dials` packages by name, removed the feed, SDK access and application sources, and ran both C# callers before and after moving the deployment. The callers exercised exhaustion, unit-valued pulls, factory and step failures, recovery and close-on-shutdown. The [receipt](nuget-iterator-installs.json) covers two synchronous iterator signatures, not asynchronous streams. To authenticate and collect it again, run `node scripts/collect-repaired-clr-iterator.mjs /path/to/new-receipt.json`.

### Reproduce the Java and Kotlin synchronous iterator installs

The [Maven build](https://github.com/seanmorris/lean-bridge/actions/runs/49195447006) produced a JAR and POM twice for each authoring route. An [independent runner](https://github.com/seanmorris/lean-bridge/actions/runs/49196183862) restored each package by coordinate from an offline Maven repository and ran separate Java and Kotlin callers. Each caller checked iteration, exhaustion, failures and close-on-shutdown before and after moving its deployment, using a JRE containing only `java.base`. The [receipt](maven-iterator-installs.json) verifies four synchronous iterator cases. To authenticate the original runs and collect the receipt again:

```sh
node scripts/collect-repaired-managed-iterator.mjs /path/to/new-receipt.json --maven
```

### Reproduce the Java and Kotlin host-object field installs

The [original Maven job](https://github.com/seanmorris/lean-bridge/actions/runs/49195827184) retained four cold builds of `org.leanbridge:workshop:1.0.0`. The [independent restore](maven-host-field-installs.json) opened all four handoffs and installed each distinct JAR and POM into a fresh offline project. The Java and Kotlin callers checked that the record still referred to the application's original meter objects, while its data arrays were copied. Both compilers rejected a caller supplying the wrong meter type. Both valid applications passed again after moving to a second path in a networkless, JRE-only container.

To reproduce, select the JDK 22.0.2 executables (`LEAN_BRIDGE_JAVA`, `LEAN_BRIDGE_JAVAC`), Kotlin 2.2.0 directory (`LEAN_BRIDGE_KOTLIN_HOME`), Maven executable (`LEAN_BRIDGE_MAVEN`), and the locked third-party Maven seed (`LEAN_BRIDGE_HOST_NULL_MAVEN_SEED`). With the [pinned container image](../../../scripts/lib/repaired-jvm-recursive-installs.mjs) available locally, run:

```sh
node scripts/replay-candidate-jvm-host-fields.mjs /path/to/new-receipt.json --repair
```

### Reproduce the Java and Kotlin recursive field checks

The [four cold builds](https://github.com/seanmorris/lean-bridge/actions/runs/49197146192) compiled the Maven package exposing `Recursive.Envelope.tree`. The [independent receiver](https://github.com/seanmorris/lean-bridge/actions/runs/49198158121) installed the two distinct packages by coordinate. Its Java and Kotlin programs verified independent tree copies at depths 0 and 12, rejected a cycle, and recovered on the next call. Each compiler rejected a string in place of a tree. Moving the application and its `java.base` runtime preserved the observations. To authenticate and collect the [receipt](maven-recursive-field-installs.json) again, run `node scripts/collect-repaired-jvm-recursive-field.mjs /path/to/new-receipt.json`.

### Reproduce the Java and Kotlin Subtype field checks

The [field receipt](maven-subtype-fields.json) uses the two full `NestedCheckedRecords` Maven packages from the [original builds](https://github.com/seanmorris/lean-bridge/actions/runs/49090057693). Java and Kotlin passed a 131-bit word to `Api.first`, checked that a zero word was rejected specifically by `mkWord`, then distinguished the enclosing `mkPacket` rejection and called the API again. Both programs ran from fresh Maven installs and again after relocation. This covers the field, not a direct Subtype parameter.

With the pinned JDK, Kotlin, Maven and third-party feed used for the nested Maven installs, an empty output directory, and the repaired checkout in `PRODUCT`:

```sh
for route in ordinary-full reviewed-full; do
  node scripts/reinstall-nested-maven.mjs --repair "$PRODUCT" "$OUT" "$route" 49090057693 151004311467 --word-field
done
node scripts/archive-nested-maven-word.mjs "$OUT" "$OUT/maven-subtype-fields.json"
```

### Reproduce the C# host-object field installs

The [host-field build](https://github.com/seanmorris/lean-bridge/actions/runs/49194271131) produced `Workshop.Host` twice on each route. Two fresh C# projects restored the exact packages from offline feeds and compiled only the original caller and its negative fixture. The C# compiler rejected a `Pair<object>` where the API required `Pair<Meter>` (CS1503). The valid caller confirmed that the two fields retained the original object identities, including after relocation, while byte arrays were copied. The [receipt](nuget-host-field-installs.json) binds both runs to the assemblies and native libraries in each package. Reproduce it with `node scripts/replay-candidate-clr-host-fields.mjs /path/to/new-receipt.json --repair`, using the same pinned .NET host and isolated runtime image as the NuGet packet replay.

The [immediate IO receipt](workshop-immediate-io.json) reuses the exact Workshop uploads to qualify ten previously unobserved signatures. `Workshop.identity : Box → IO Box` synchronously calls an application-owned object. Node, strict TypeScript, browser JavaScript, a mounted React component and a dedicated worker each checked effect order, the original thrown exception, refusal of a foreign object, and recovery on the same binding. The browser clients ran in Chromium, Firefox, and WebKit. Every application moved after installation and ran again, on both builds of both author routes. This is not evidence for a typed `EIO` payload or a new task operation.

To repeat the check, use the Node, TypeScript, Playwright and browser toolchain from the original Workshop receipt. No Lean compilation or new hosted producer is needed:

```sh
node scripts/replay-repaired-workshop-io.mjs "$PRODUCT" "$scratch/workshop-io.json"
```

The [successful repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/48958990920/job/150583544539) and [independent receipt](npm-workshop-objects-hosted.json) establish **40 installed host-object cases**: parameter, result, callback parameter and callback result on both routes across all five npm hosts. Both authoring routes shipped the same runtime, but distinct components. Run `node scripts/compare-package-repair-coverage.mjs` to separate cases verified only on the earlier product, only on the repair, on both, or on neither. The earlier compiler-only controls are also reported separately.

The [downstream task job](https://github.com/seanmorris/lean-bridge/actions/runs/48960206913/job/150587413050) used those four original handoffs without rebuilding Lean. It exercised pending tasks, cancellation, late replies, recovery, and React unmount. The [independent receipt](workshop-settlements-hosted.json) adds **20 task and cancellation cases**, for 60 installed cases on the repaired product. It verifies the hosted browser observations and independently repeats the relocated Node and TypeScript calls and React dependency installation. To reproduce it, choose a fresh output path:

```sh
node scripts/replay-successor-workshop-settlement.mjs \
  c71896a23fc1713e02f81bdac093da85b14b9af3 48960206913 150587413050 "$PRODUCT" \
  docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json "$OUTPUT"
```

### Check the complete installed matrix

Run the same check as Core and the downstream documentation job from a
checkout with the original producer history and retained candidate,
successor and repaired receipts:

```sh
node scripts/compare-package-repair-coverage.mjs --check --process-audits --require-complete
```

The check matches each repaired installation to the current profile,
shape, author route and position. Each installed case must also have
exactly one source of [process evidence](process-harness-audit.md).
A missing, duplicate or unexpected case fails the check even when the
totals match. Replace `--require-complete` with `--ids` to inspect gaps.

The repaired product has 6,698 installed positions across 17 profiles. The other 34 positions are compiler refusals for proof results. They cannot substitute for installed calls. The per-profile totals in the strict report keep these two groups separate. This gate checks the retained releases; it does not treat a later source revision as a tested package.

The downstream summary checks these profile counts against the shapes, routes,
positions and exclusions in the current type inventory. It checks that
the separate audits and original installers account for every position
in each profile without overlap. The counts describe the retained product,
not fresh calls on the workflow commit.

For the live run, each consumer row must come from its own shard's artifact
for the tested commit. The report records those artifact names. If a shard
does not deliver its rows, the summary keeps the other validated rows, names
the missing consumers and fails. A duplicate row, renamed file or row from
the wrong shard also fails validation.

### Reusing earlier results

Run `node scripts/compare-package-repair-coverage.mjs --worklist` for the remaining case IDs, grouped by host and type. In `worklist.earlierOnly`, each case lists the receipts that passed on the earlier release. In `worklist.unverifiedOnBoth`, the source names are leads for writing a consumer test, not passing evidence. Neither group includes compiler-only controls.

Reconcile by release, not by case count. For each distinct earlier handoff, compare the component, every runtime or provider, the public declarations and the dependency closure with the two clean builds from the repaired product. If the deliverables are byte-identical, the original installed runs tested those same bytes. Retain links to both producer records, the original calls and their toolchain; check that the caller, negative probes and acceptance rules have not changed. Where they have changed, rerun the affected calls. Where a package or runtime differs, install and exercise the new bytes. Keep an earlier observation in the earlier column until its comparison has actually been made.

The [direct npm corpus rebuild](https://github.com/seanmorris/lean-bridge/actions/runs/48961281323/job/150590830066) covers the primitive callback, structured callback and record packages on both authoring routes. After a successful build, run `node scripts/check-successor-npm-corpus.mjs "$OUTPUT" --repair`. It checks both original builds, reruns their strict TypeScript clients, and reports differences from each earlier delivery individually, including changes to caller code, declarations, package resolution, tool versions and outputs.

The original browser fixture explicitly installs two tarballs: the component and its runtime. A successful rebuild alone does not demonstrate automatic runtime installation for those browser callers. The downstream command below installs only the named component (plus React for the app that uses it), runs the original JavaScript and TypeScript, then checks the plain page, dedicated worker and mounted React app in three browsers before and after moving the built sites. It uses no Lean compiler or runtime build. Use a fresh output path for each command.

```sh
node scripts/run-repaired-npm-corpus-clients.mjs "$PRODUCT" "$NAMED_OUTPUT"
```

## Portable checked callbacks

The portable producer builds the ordinary and reviewed projects twice for each of two suites: a callback that accepts and returns a checked record, and a callback with a checked scalar subtype. The checked-record boundary probe also inspects the runtime payload: the interval contains only its two data fields, with no proof field. Python, Ruby and Rust run the public caller and a separate boundary probe, then run both again after moving the application.

Only the component is declared by the caller. Pip resolves the conditional typing dependency on Python 3.11.18 but not on 3.12.16. RubyGems selects the gem by name and exact version. Cargo selects the crate by name from a closed registry; the app declares no path dependency. A separate negative control rejects a changed lock checksum.

To rehearse one route without compiling Lean, recover the submitted review from the verified [npm callback packages](../successor-c601940/README.md), then run the historical archive with the new installers. Use fresh output paths, the two pinned Python interpreters, Ruby 3.3.12 and Rust 1.90.0. The Python wheel requires glibc 2.38 or newer. Set the absolute tool paths in `LEAN_BRIDGE_COLLECTION_PYTHONS` (a JSON array), `LEAN_BRIDGE_RUBY`, `LEAN_BRIDGE_GEM`, `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO`.

```sh
export LEAN_BRIDGE_FIN_SUITE=callback-checked-record  # or callback-subtype
export LEAN_BRIDGE_CALLBACK_ROUTE=ordinary           # or reviewed
export LEAN_BRIDGE_CALLBACK_REVIEW="$SCRATCH/$LEAN_BRIDGE_FIN_SUITE.json"
export GITHUB_SHA="$(git -C "$VERIFIER" rev-parse HEAD)"
node "$VERIFIER/scripts/restore-candidate-callback-review.mjs" --successor \
  "$LEAN_BRIDGE_FIN_SUITE" "$LEAN_BRIDGE_CALLBACK_REVIEW"
cd "$PRODUCT"
node "$VERIFIER/scripts/run-candidate-language-fin.mjs" --successor "$PWD" --frozen-control
```

The optional `LEAN_BRIDGE_CHECKED_CONTROL_HOST` limits this historical rehearsal to `python`, `ruby` or `rust`. It cannot select or skip a host in the qualifying build. A cached original upload may be supplied via `LEAN_BRIDGE_CHECKED_CONTROL_ZIP`; the checker still verifies its size and SHA-256. No historical rehearsal counts toward qualification of the repaired release.

The independent verifier for the [repaired callback job](https://github.com/seanmorris/lean-bridge/actions/runs/48959911141/job/150586474639) requires all four successful uploads on the first attempt. For each suite it reopens the wheel, gem, crate and Cargo registry from both routes, checks the actual archive metadata, then installs each release again by name and runs its original and boundary callers before and after relocation. It compares the selected distributions, checksums and observed results, not the paths or binary hashes of the local interpreter installation. It does not compile Lean.

The independent [checked-record receipt](portable-callback-checked-record.json) establishes 24 cases: checked records and their erased proof fields at callback inputs and returns, on both routes in Python, Ruby and Rust. The [scalar subtype receipt](portable-callback-subtype.json) establishes 12 more at those two callback positions. Both Python versions are required for every Python case; the second interpreter does not double the case count. Together with Workshop, the repair has 96 verified installed cases.

The [recursive-value receipt](portable-recursive.json) adds **24** previously unverified cases. Each named wheel, gem and crate passed its original caller and boundary checks before and after relocation. The public function and its borrowed callback both take and return a recursive tree. Those four positions count on each authoring route in each of the three languages. The array inside the tree does not, by itself, prove a separate field crossing.

The same prebuilt packages expose separate callbacks for a named alias and its plain target. The [alias receipt](portable-alias-callbacks.json) adds **12** first-time cases: callback arguments and returns on both routes in Python, Ruby and Rust. The independent clients exercised both callbacks after a named install and after relocation. The Rust checks also compiled a valid program, rejected incorrect argument and return types separately, and compiled the corrected program. Reproduce the receipt with the same toolchain settings as the recursive replay:

```sh
node scripts/replay-repaired-portable-alias.mjs "$PRODUCT" "$scratch/alias-callbacks.json"
```

```sh
node scripts/replay-candidate-portable-checked.mjs --successor "$PRODUCT" \
  "$LEAN_BRIDGE_FIN_SUITE" "$LEAN_BRIDGE_CALLBACK_REVIEW" "$OUTPUT"
```

Run each suite with a fresh output file and the same interpreter variables as above. The optional `LEAN_BRIDGE_CHECKED_ZIP_DIR` lets the verifier read a saved `<upload-id>.zip`; it still authenticates the ZIP against GitHub. On an older Linux host, `LEAN_BRIDGE_SCRIPTING_RUNNER_JSON` can supply an argument array for a compatible userspace with the same absolute paths for Node, the project and scratch storage. Only Python and Ruby use that wrapper. Cargo runs natively. Set `TMPDIR` to a filesystem with room for one ZIP, its extraction and an isolated install.

For the [recursive build](https://github.com/seanmorris/lean-bridge/actions/runs/48965725934/job/150604949141), use the same tool selection. The Ruby userspace must also provide libyaml for RubyGems to read the package specification.

```sh
node scripts/replay-candidate-portable-nested.mjs "$PRODUCT" \
  48965725934 150604949141 "$scratch/recursive.json" --repair-recursive
```

### Subtype results and fields

The portable callback-subtype packages also export `callHost : (Positive → Positive) → Positive`. The [direct-result receipt](portable-subtype-export-result.json) records six installed results: Python (on both interpreter floors), Ruby, and Rust on each author route. The boundary clients inspect the value returned by the public function, reject zero, and recover on the next valid call. These are six direct results, distinct from the previously counted callback results. To reproduce from the original release uploads and authenticated review:

```sh
node scripts/replay-repaired-portable-result.mjs "$SCRATCH/callback-subtype.json" "$SCRATCH/direct-result.json"
```

The [weighted-field receipt](portable-weighted-subtype-field.json) checks a different package. The public callers reject both `Weighted(0, 5)` (weight is not positive) and `Weighted(6, 5)` (weight exceeds the limit), then successfully use `Weighted(5, 5)`. The packaged model assigns the positivity check specifically to `weight`. This verifies six Subtype fields and does not establish a direct Subtype parameter. To replay:

```sh
node scripts/replay-repaired-portable-result.mjs "$SCRATCH/callback-checked-record.json" "$SCRATCH/weighted.json" --weighted-field
```

## Packet fields in Python, Ruby and Rust

The alias packet keeps its public `count` field while its value wraps around the 32-bit boundary. The variant packet carries both a single signal and a list of signals. The applications check the returned fields, reject invalid inputs and make another successful call. Rust also compiles two deliberately invalid field assignments: each must fail at the expected line with a type mismatch.

The [alias control](packet-aliases-control.json) and [variant control](packet-variants-control.json) record stock installs of the earlier release. Each covers ordinary Lean source and reviewed IR, CPython 3.11 and 3.12, Ruby 3.3, and Rust 1.90. Every application requests its wheel, gem or crate by its public name from an offline feed and runs again after moving. The earlier controls alone do not count toward the repaired release.

To repeat a control, set `TMPDIR` on a filesystem with space for an extracted upload and one consumer toolchain. Set the two Python paths, Ruby and RubyGems paths, and Rust and Cargo paths as described above. Use dedicated toolchain prefixes and the pinned local Linux container image recorded in the controls. For example, to replay the alias field on Rust:

```sh
node scripts/stage-original-portable-packets.mjs "$EARLIER_CHECKOUT" aliases "$TMPDIR/alias-control"
node scripts/reinstall-portable-packet.mjs "$TMPDIR/alias-control/ordinary-source" rust "$TMPDIR/alias-rust.json"
```

The [repaired alias build](https://github.com/seanmorris/lean-bridge/actions/runs/49053680135) produced identical archives from two clean builds of each author route. The [producer receipt](packet-aliases-producer.json) records all four compilations. The [independent installs](packet-aliases-installs.json) verified those same package bytes through pip, RubyGems and Cargo. This qualifies **six alias-field positions**: one field on each of two author routes for each of three targets.

The [repaired variant build](https://github.com/seanmorris/lean-bridge/actions/runs/49054587185/job/150891417541) repeated both author routes. Its [producer receipt](packet-variants-producer.json) identifies the exact wheel, gem and crate from each build. The [independent installs](packet-variants-installs.json) called the public API before and after relocation, checking both the single signal (`current`) and the signal list (`events`). This qualifies **12 variant-packet positions**: two field shapes on each of two routes for three targets. The second Python version tests compatibility; it does not add another position.

## PHP-Wasm prices: callbacks and returned functions

The price application passes callable fields to Lean, receives another callable, and uses it after the original call. A second program exercises the same API at the 32-bit boundary. Both check that releasing a binding returns the live-handle count to zero.

The [stock-installer control](zend-prices-install-control.json) reproduces the [earlier price delivery](../candidate-226b7fe8/zend-prices.json). The application asks npm for `@example/tariff-quotes`; npm resolves its Lean runtime and PHP interpreter. Composer installs `example/tariff-quotes` and its dependency by name. The test-only observer links against the **installed** runtime and must match the original observer's hash. For each author route, both programs run in Node and Chromium, using embedded or Composer bindings and startup or lazy loading. The harness moves the installed application and repeats all calls without its feeds. These 64 executions establish the earlier control, not repaired-release credit.

To repeat it, use an empty output path, the original `php-wasm@0.1.0` npm tarball, the pinned PHP 8.4 headers and Emscripten SDK. Set `CHROMIUM_PATH` to the browser executable:

```sh
node scripts/reinstall-zend-prices.mjs --control "$EARLIER_PRODUCT" "$PHP_WASM_0_1_0_TARBALL" \
  "$PHP_84_HEADERS" "$EMSDK_3_1_68" "$OUTPUT"
```

The [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49055862942/job/150895653837) compiled each author route twice with caching off. The [producer receipt](zend-prices-producer.json) identifies the four separate compiler invocations, their archives, and the original Node and Chromium results. The [independent repaired installs](zend-prices-installs.json) repeated all 64 executions against the repaired archives. They reproduced the original outputs, including the boundary prices and lifetime checks.

The [file-by-file comparison](zend-prices-package-delta.json) found a different PHP-header digest in the component metadata. That changed the component identity and its references in npm and Composer. The runtime package, Wasm libraries and public PHP API did not change. This qualifies **16 installed positions**: four callback and four closure positions on each of two author routes. Neither the number of VMs nor the repeat after relocation multiplies that count.

To verify the repaired release independently, use `--repair` with the repaired checkout and two new output paths:

```sh
node scripts/reinstall-zend-prices.mjs --repair "$REPAIRED_PRODUCT" "$PHP_WASM_0_1_0_TARBALL" \
  "$PHP_84_HEADERS" "$EMSDK_3_1_68" "$INSTALL_RECEIPT" "$PRODUCER_RECEIPT"
node scripts/compare-recursive-zend-packages.mjs "$PACKAGE_COMPARISON" --prices "$PRODUCER_RECEIPT"
```

## Native signature SDKs: optional arguments and erased proofs

The compiler-only result below does not cover proof **arguments** in a delivered SDK. The native signature run tests that separate contract by compiling ordinary and reviewed Lean projects twice, then exercising their prebuilt C, C++ and Wasmtime packages. A second suite tests omitted and explicit optional arguments. [Earlier proof-erasure records](../successor-c601940/native-proof-sdk-hosted.json) cover 12 installed positions, and [earlier optional-argument records](../successor-c601940/native-defaults-hosted.json) cover six. Those earlier records alone do not count for the repaired release.

To stage an authenticated package set for an independent application, choose `direct-proof-erasure` or `optional-parameter` and an unused destination:

```sh
node scripts/stage-signature-installs.mjs --control "$FAMILY" "$EARLIER_HANDOFFS"
node scripts/stage-signature-installs.mjs --repair "$FAMILY" "$REPAIRED_HANDOFFS"
```

Each command checks the job log, upload digest, compiler records, installed caller output and archive bytes. It keeps just the handoffs and their receipt. Staging does not claim an independent installation.

The independent [optional-argument control](native-optional-signature-control.json) and [proof-argument control](native-proof-signature-control.json) use fresh, network-disabled containers with no author checkout. Each compiles the original public C or C++ client using pkg-config and CMake; the Wasmtime SDK publishes a pkg-config module. Each binary runs from the installed SDK, after moving the SDK, and after putting duplicate libraries at the old path. The loader must still select every library from the moved SDK. The C++ null rejection and the C, C++ and Wasmtime proof-argument rejections use the original test programs.

The [repaired build and uploads](https://github.com/seanmorris/lean-bridge/actions/runs/49057311340/job/150900417436) and the independent [optional-argument](native-optional-signature.json) and [proof-erasure](native-proof-signature.json) installations verify **18 installed cases**. All 12 shipped archives match the earlier release byte for byte. Some application executables built by CI differ across runs; the independently built applications in fixed-layout containers, their actual loaded libraries, their results and their rejection diagnostics match.

For example, run the ordinary Wasmtime application with the pinned local compiler image and an available CPU number:

```sh
LEAN_BRIDGE_NATIVE_REPLAY_CPU="$CPU" node scripts/reinstall-native-signature.mjs \
  "$FAMILY" "$EARLIER_HANDOFFS" ordinary wit-wasi "$OUTPUT"
```

## Native signatures: bounds supplied by the caller

The C, C++ and Wasmtime programs pass a bound and an index to a Lean function that expects a `Fin` of that bound. The same index can be valid on one call and invalid on the next. Each program makes 2,036 checks, including repeated rejected calls followed by successful calls. The [earlier independent installations](native-dependent-signature-control.json) exercised six SDKs across both ordinary Lean source and reviewed IR. The [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49058870287/job/150905452869) runs the same programs and records both uncached builds per author.

The [repaired installations](native-dependent-signature.json) verified all six cases. Each shipped archive matches its earlier counterpart byte for byte. With the source and compiler absent, each downstream executable still rejected out-of-bounds indices after the SDK moved, including when the old library path was occupied.

To repeat a stock installation, stage the [original upload](https://github.com/seanmorris/lean-bridge/actions/runs/48906829736/job/150411810203) and use a new output path. Use `--repair` to select the repaired product.

```sh
node scripts/stage-dependent-sdk-installs.mjs --control "$EARLIER_HANDOFFS"
LEAN_BRIDGE_NATIVE_REPLAY_CPU=1 node scripts/reinstall-native-signature.mjs \
  dependent-fin "$EARLIER_HANDOFFS" reviewed cpp "$OUTPUT"
```

## Synchronous iterator lifecycle in an installed SDK

The [repaired iterator job](https://github.com/seanmorris/lean-bridge/actions/runs/49059792837/job/150908398668) built each of six SDKs twice from ordinary or reviewed source. The [installed receipts](iterator-sdks.json) match every archive from the [earlier release](../successor-c601940/systems-iterators.json). Independent C and C++ applications linked with pkg-config and CMake and observed the cursor's finalizer. The Wasmtime client exercised the bundled and external component, abandonment, and a deliberate trap. Each client ran again after moving the SDK and after reinstalling the SDK at the old path. The WIT client also relinked separately; a relink does not substitute for moving the original executable.

To reproduce on Linux, use a fresh staging directory for each release. The verifier uses the repository's locked Rollup, the pinned offline consumer image, and wasm-tools 1.245.1 for the trap control. The container receives one SDK and one public caller at a time, without the author checkout or Lean toolchain.

```sh
node scripts/check-successor-iterator-upload.mjs --stage --repair "$HANDOFFS"
LEAN_BRIDGE_NATIVE_REPLAY_CPU="$CPU" node scripts/reinstall-iterator-applications.mjs "$HANDOFFS" "$OUTPUT"
```

Repeat with `--control` for the earlier release. Together these runs qualify **six iterator signatures** (two each for C, C++ and WIT/WASI).

## Managed proof arguments in NuGet and Maven

The [paired managed run](https://github.com/seanmorris/lean-bridge/actions/runs/49060995977) builds C#, Java and Kotlin programs against each product separately. An accepted program passes one runtime argument. Its companion tries to supply two erased proof slots; the compiler must reject that call specifically. A missing package or toolchain is not a passing negative test. These programs exercise parameters and signatures, not record fields.

After the selected product job finishes, stage a successful suite with the product's full revision, using `dotnet` or `jvm` for `GROUP`. Use separate absolute paths for each product and group.

```sh
node scripts/stage-managed-proof-installs.mjs "$REVISION" "$GROUP" "$HANDOFFS"
node scripts/reinstall-managed-proof.mjs "$HANDOFFS" "$OUTPUT"
```

The downstream check restores by package name, recompiles the forbidden call and runs the valid client before and after relocation. Use the same locked third-party Maven feed, .NET 8.0.424 SDK, JDK 22, Kotlin 2.2.0, and offline runtime images as the other managed installs. A hosted build alone does not qualify an installed case.

The [C# installation receipt](managed-proof-dotnet.json) qualifies four cases: parameter and signature on both author routes. Stock NuGet selected only `DirectProofErasure.Api/1.0.0`. Each caller completed 1,005 checks both before and after relocation; the three-argument call failed because the API has no `_before` parameter.

The NuGet archives reproduce within each revision, not across revisions. MSBuild embeds the Git revision in the DLL. The comparison checks every DLL byte after masking the two exact revision strings, COFF timestamp, and module version ID, then recomputes the affected package-manifest digests. All other receipted package members, including the native libraries, match without masking.

The [Java and Kotlin installations](managed-proof-jvm.json) qualify eight more cases: both call sites on each route in each language. Stock Maven resolved the published component POM, Kotlin standard library and annotations from a closed feed. Each original program ran 1,005 checks on the installed and relocated classpath. Java rejected the three-argument overload; Kotlin rejected the named `_before` argument. Each route's JAR and POM match their earlier counterparts byte for byte. This receipt does not cover proof-valued record fields.

## Proof arguments in wheels, gems and crates

The [paired language run](https://github.com/seanmorris/lean-bridge/actions/runs/49062915699) tests each product's unchanged caller with the compiler cache disabled. Its three uploads per product are independent. A wheel must also run on both CPython 3.11 and 3.12; a gem or crate is not evidence for a different language. This run does not exercise Perl or record fields.

To reproduce a completed suite, choose `python`, `ruby`, or `rust`. Stage its packages before starting the consumer. Neither command rebuilds Lean:

```sh
node scripts/stage-language-proof-installs.mjs "$REVISION" "$PROFILE" "$HANDOFFS"
node scripts/reinstall-language-proof.mjs "$HANDOFFS" "$OUTPUT"
```

Supply `PY311` and `PY312` for the two Python interpreters; `LEAN_BRIDGE_RUBY` and `LEAN_BRIDGE_GEM` for Ruby 3.3.12; or `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO` for Rust 1.90.0. On a host below the package's glibc floor, use the compatible guest runner described under portable Ticket installs. Count a case only after checking both product receipts and the independent installations.

The [Python receipt](language-proof-python.json) qualifies four cases: proof parameters and function signatures for each authoring route. Stock pip selected each wheel by name. On both CPython versions, the installed and relocated applications each ran 1,005 calls, checked the UInt32 boundaries, and rejected the proof arguments. Neither a field nor a proof-valued result is counted here.

The [Ruby receipt](language-proof-ruby.json) qualifies the same four positions for Ruby. RubyGems 3.5.22 installed the platform gem by name on Ruby 3.3.12. Its public method accepted one argument and rejected three before and after relocation. A Ruby guest must include libyaml for RubyGems to inspect and verify the original gem.

The [Rust receipt](language-proof-rust.json) qualifies four Rust positions. Cargo resolved the crate by name from a closed registry, and rustc rejected the three-argument call at the original source line with `E0061`. After removing the registry and sources, the installer ran the standalone executables at the original and relocated paths. Each invocation uses the pinned Ubuntu 24.04 image (`ubuntu@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391`); preload it before replay. Only the hash-checked executable enters the offline container.

## Fixed bounds, dependent bounds and defaults in managed languages

Java and Kotlin use the [Maven build](https://github.com/seanmorris/lean-bridge/actions/runs/49064291435); C# uses the [corrected NuGet build](https://github.com/seanmorris/lean-bridge/actions/runs/49067801521). Both test the same public callers as the earlier release for fixed bounds, dependent bounds and default arguments. Each suite has two authoring routes and two fresh builds per route.

To recover the originals, choose `direct-fin`, `dependent`, or `defaults` and supply two **new** directories on the same filesystem as their parents:

```sh
node scripts/stage-managed-signature-control.mjs "$SUITE" "$EARLIER_HANDOFFS"
if [ "$GROUP" = dotnet ]; then
  node scripts/stage-repaired-managed-signatures.mjs --nuget "$SUITE" "$REPAIRED_HANDOFFS"
else
  node scripts/stage-repaired-managed-signatures.mjs "$SUITE" "$REPAIRED_HANDOFFS"
fi
```

The first command recovers packages from the accepted historical uploads. The second checks the repaired job's completed build and upload steps, then reconstructs the comparison from the downloaded archive. Both verify the package-set receipt after copying. Neither staging command counts as an independent downstream installation.

Run a separate application against each handoff. Select `jvm` for the Java and Kotlin callers or `dotnet` for C#. Use the locked Maven feed, JDK 22.0.2, Kotlin 2.2.0, or the .NET 8.0.424 SDK and recorded runtime image as appropriate. Each invocation needs a new output file:

```sh
node scripts/reinstall-managed-signatures.mjs "$SUITE" control "$GROUP" "$EARLIER_HANDOFFS" "$EARLIER_OUTPUT"
node scripts/reinstall-managed-signatures.mjs "$SUITE" repaired "$GROUP" "$REPAIRED_HANDOFFS" "$REPAIRED_OUTPUT"
```

The applications use the archive selected by the stock package manager, run the original caller and a separate boundary caller after relocation, and check both invalid source lines for default arguments.

The earlier release's independent installations passed for [fixed bounds](managed-direct-fin-install-controls.json), [dependent bounds](managed-dependent-install-controls.json), and [default arguments](managed-defaults-install-controls.json). Each receipt includes the stock NuGet selection for C# and the Maven classpath used by Java and Kotlin on both authoring routes. These are comparison controls, not a claim about the repaired release.

The [repaired fixed-bound Java and Kotlin installs](managed-direct-fin-jvm-installs.json) qualify eight positions: argument and result on both authoring routes in both languages. The JARs and POMs match their controls byte for byte. The Maven resolution and both installed and relocated caller outputs also match.

The [dependent-bound JVM installs](managed-dependent-jvm-installs.json) qualify four more signatures. The boundary is supplied by another argument at runtime; these are not inferred from the fixed-bound results.

The [default-argument JVM installs](managed-defaults-jvm-installs.json) qualify four signatures. The original and boundary callers ran against the installed Java and Kotlin packages on both routes, and their compilers rejected the two invalid calls.

The first managed build did **not** qualify the C# packages. Its job-level `PRODUCT` variable became an MSBuild property, so `AssemblyProductAttribute` contained the SHA instead of the library name. The fixed-bound producer also selected a different .NET SDK patch. The verifier now uses a namespaced revision variable, isolates the original publisher SDKs, and compares each NuGet archive against the earlier release before accepting the job. The optional [metadata inspector](../../../scripts/fixtures/managed-signature-assembly/Program.cs) explains the first run's changed attribute without executing package code; it cannot grant coverage.

The [corrected NuGet job](https://github.com/seanmorris/lean-bridge/actions/runs/49067801521/job/150934119373) reproduced the earlier fixed-bound packages byte for byte. The [independent C# installs](managed-direct-fin-dotnet-installs.json) then restored each package by name from the closed feed. On both authoring routes, the original caller ran 2,022 checks and the boundary caller reproduced the original values before and after relocation. That qualifies four fixed-bound positions: argument and result on each route.

The [dependent-bound C# installs](managed-dependent-dotnet-installs.json) qualify two signatures. Each restored package ran the original 2,036 checks and a separate boundary program. The boundary program rejected an argument equal to its supplied bound and accepted a value at the large-integer boundary, both before and after relocation.

The [C# default-argument installs](managed-defaults-dotnet-installs.json) qualify two signatures. Both packages reproduced the original 21 checks and the separate boundary program after relocation. Compiling the two invalid calls against either installed package failed at the expected source lines.

For C#, stage the [corrected producer](https://github.com/seanmorris/lean-bridge/actions/runs/49067801521) with `node scripts/stage-repaired-managed-signatures.mjs --nuget "$SUITE" "$REPAIRED_HANDOFFS"`. The independent C# installer rejects receipts from the first job.

## C# worker identity, tasks and async streams

The [worker producer](https://github.com/seanmorris/lean-bridge/actions/runs/49067292608) called the offline-installed CLI six times: two cold builds each for the primary ordinary author, its peer, and the reviewed author. The unchanged C# caller tested identity, callbacks, task failure, stream exhaustion, cancellation and shutdown. The [verified build receipt](clr-worker-builds.json) joins the original test output, package receipts, assembly and native libraries to the CLI invocations. The three repaired packages match their respective original NuGet archives byte for byte.

To authenticate the producer yourself, pass a checkout of `f3376a0` and a new output file:

```sh
node scripts/replay-candidate-clr-workers.mjs --repair "$PRODUCT" "$scratch/clr-workers.json"
```

The independent delivery job starts as a downstream application. It resolves `Acme.Workshop` and `Acme.Peer` by name from the prepared feed, verifies the NuGet cache, compiles the original callers, removes the project and cache, and runs each application again after relocation. An async iterator on the peer is not evidence for the primary package's iterator.

The [independent C# application run](https://github.com/seanmorris/lean-bridge/actions/runs/49070639601/job/150943156096) passed. Its [receipt](clr-worker-delivery.json) matches the earlier application's assemblies, native libraries and installed outputs across both load orders. It qualifies 20 positions: eight host-object boundaries, ten signatures for IO, typed errors, declared errors, tasks and cancellation, and two async-iterator signatures. The async-iterator checks are tied to the primary package's `Workers.series` stream.

## Unit callback arguments in C#, Java and Kotlin

The [NuGet reinstall](nuget-unit-restore.json) and [Maven reinstall](jvm-unit-restore.json) cover six callback-parameter cases. On each author route the applications received Unit five times, checked that a callback exception kept its identity, and called the API successfully afterward. The same programs passed after relocation. C# also rejected a null callback argument. These runs cover arguments *to callbacks*; they do not add evidence for callback results.

No new Lean builds were needed. The applications installed from the existing [repaired NuGet upload](https://github.com/seanmorris/lean-bridge/actions/runs/48966660540/job/150607863939) and [repaired Maven upload](https://github.com/seanmorris/lean-bridge/actions/runs/48962778811/job/150595584305). To reproduce the checks, use the original workflow artifact ZIPs, the .NET 8.0.424 SDK, JDK 22.0.2, Kotlin 2.2.0 and Maven 3.8.7. Preload the Ubuntu image recorded in the receipts; the applications run without network access. Maven's verifier seeds its plugins and third-party libraries by digest before the offline restore.

```sh
node scripts/replay-candidate-dotnet-unit.mjs --repair "$NUGET_ZIP" "$DOTNET_SDK_DIR" "$NEW_DOTNET_RECEIPT"
export LEAN_BRIDGE_MAVEN=/path/to/apache-maven-3.8.7/bin/mvn
node scripts/replay-candidate-jvm-unit.mjs --repair "$MAVEN_ZIP" "$JDK_DIR" "$KOTLIN_HOME" "$NEW_JVM_RECEIPT"
```

## Unit callback arguments in C and C++

The [C](c-unit-installs.json) and [C++](cpp-unit-installs.json) installs qualify four callback-parameter cases on the two author routes. C received canonical zero five times and rejected invalid inputs; C++ received `std::monostate` five times and preserved exception identity. Both recovered after an error. These are dedicated Unit callers, not results inferred from a broader callback test.

For each of the two builds, the consumer linked once with pkg-config and once with CMake. Each binary ran against the installed SDK, after it moved, and after the former path was occupied again. The checks verify the loaded library paths and digests on every run. They compare the release archives byte for byte, not separately compiled downstream executables across machines.

```sh
export LEAN_BRIDGE_NATIVE_REPLAY_IMAGE=sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6
node scripts/reinstall-native-unit.mjs c "$NEW_C_RECEIPT"
node scripts/reinstall-native-unit.mjs cpp "$NEW_CPP_RECEIPT"
```

## Portable signatures in Python, Ruby and Rust

For the separate Python, Ruby and Rust signature lanes, use the portable producer with `--defaults --repair` or `--dependent --repair`. From an unmodified `f3376a0` checkout, check the inputs without compiling:

```sh
node "$VERIFIER/scripts/run-candidate-portable-direct-fin.mjs" "$PWD" --preflight --defaults --repair
node "$VERIFIER/scripts/run-candidate-portable-direct-fin.mjs" "$PWD" --preflight --dependent --repair
```

Each cold build must reproduce the earlier wheel, gem and crate on its author route. The installed public callers must also reproduce their original outputs and boundary cases. Preflight checks source inputs and reviews, not installed signatures.

For an independent install, set `WORK` to an empty directory, and `EARLIER_PRODUCT` to the `226b7fe8` checkout. The following stages both earlier optional-parameter releases. It checks the control upload and all four package uploads before releasing either author route for use:

```sh
node scripts/replay-candidate-portable-dependent.mjs "$EARLIER_PRODUCT" \
  "$WORK/control-defaults.json" --defaults --stage "$WORK/control-defaults"
```

Set `LEAN_BRIDGE_COLLECTION_PYTHONS` to a JSON array of the absolute Python 3.11.18 and 3.12.16 executable paths, in that order. Set `LEAN_BRIDGE_RUBY` and `LEAN_BRIDGE_GEM` to the MRI 3.3.12 tools, and `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO` to the Rust 1.90.0 tools. Each offline consumer receives only its stock toolchain, publication, caller inputs and required dependencies. It resolves the component by name and runs the same callers after moving the installation.

```sh
for route in ordinary-source reviewed-ir; do
  for host in python ruby rust; do
    node scripts/reinstall-portable-packet.mjs "$WORK/control-defaults/$route" "$host" \
      "$WORK/control-defaults-$route-$host.json" || exit 1
  done
done
node scripts/collect-stock-portable-signatures.mjs "$WORK" control defaults "$WORK/defaults-control-installs.json"
```

For dependent bounds, use `dependent` in the paths and collector argument, and omit `--defaults`. For either repaired suite, pass the `f3376a0` checkout, add `--repair "$RUN_ID" "$JOB_ID"` before `--stage`, and replace `control` with `repaired` in paths and collector arguments. Neither staging nor a historical install counts as repaired-product coverage.

The [original optional-argument installs](portable-defaults-install-control.json) establish the comparison for both author routes. Python and Ruby each ran 23 original checks, and Rust ran 21. The boundary caller exercised the default values after relocation; Rust also rejected both invalid call sites with `E0308`.

The [repaired optional-argument job](https://github.com/seanmorris/lean-bridge/actions/runs/49074028842/job/150953832862) reproduced those wheels, gems and crates on four cold builds. The [independent repaired installs](portable-defaults-installs.json) selected each package by name and reproduced the public defaults, boundary values and Rust rejections after relocation. This qualifies six optional-parameter signatures.

The [earlier dependent-bound installs](portable-dependent-install-control.json) checked 2,038 Python, 2,037 Ruby and 2,035 Rust outcomes per original caller, plus a boundary program on each route. These are historical controls, not repaired-product credit.

For dependent bounds, the [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49074991066/job/150956822036) reproduced the three distributions on both author routes. The [independent installed callers](portable-dependent-installs.json) verified that the accepted range changes with the value of the earlier argument, before and after relocation. This qualifies six dependent signatures, separate from the six default-argument signatures above.

## PHP-Wasm signature installations

The PHP-Wasm signature installer separately exercises optional arguments, value-dependent bounds and closed specializations. Each application requests only the component from npm and the API from Composer. npm resolves the shared runtime and its PHP-Wasm engine; Composer resolves Brick Math. Both original and boundary PHP programs execute in weak and strict mode, using embedded and Composer API loading, startup and lazy library loading, and Node and Chromium. The browser component is bundled with Vite. The same calls run after moving the application; phase checks verify that native libraries load at the expected point.

The [historical optional-argument control](zend-signature-defaults-control.json) passed both author routes and all 12 execution modes per program, before and after relocation. It validates the installer, not the repaired release. To reproduce a control or independently check the repaired release, select `defaults`, `dependent` or `specializations`, use the Chromium version in the product lockfile, and supply the authenticated `php-wasm-0.1.0.tgz` engine archive:

```sh
node scripts/reinstall-zend-signatures.mjs --control "$EARLIER_PRODUCT" "$SUITE" "$ENGINE_ARCHIVE" "$scratch/control.json"
node scripts/reinstall-zend-signatures.mjs --repair "$PRODUCT" "$SUITE" "$ENGINE_ARCHIVE" "$scratch/installs.json"
```

Set `CHROMIUM_PATH` if the locked browser is outside the normal Playwright cache. Each output path must be new, and the temporary directory needs at least 2 GiB of free space.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49199824812/job/151354519367) passed all three suites. The [independent default-argument installations](zend-signature-defaults-installs.json) qualify two signature cases, one per author route. Both public programs reproduced the original results and library-loading phases in all supported execution modes after relocation.

The [independent dependent-bound installations](zend-signature-dependent-installs.json) qualify two more signature cases. The valid and boundary programs check a bound determined by the earlier argument, including rejection and recovery, in the same 12 execution modes before and after relocation.

The [independent specialization installations](zend-signature-specializations-installs.json) qualify the six generic, implicit and instance signature cases. The original finite specializations, wide integer and string boundaries, and later successful calls all pass in the installed and relocated applications. Together, these three independent suites qualify ten PHP-Wasm signatures.

## Native PHP signatures

Separate native PHP signature controls cover [default arguments](composer-defaults-install-control.json), [dependent bounds](composer-dependent-install-control.json), and [closed specializations](composer-specializations-install-control.json). Stock Composer installs each original ZIP by package name. The original PHP program and its boundary-case companion run in both weak and strict mode, then run again after the installed application is moved. These historical controls alone do not qualify the repaired packages.

To repeat a control, select `defaults`, `dependent`, or `specializations` and use the pinned Composer image shown below. Pass a new path for the receipt:

```sh
node scripts/reinstall-composer-signature-control.mjs "$SUITE" "$OUTPUT"
```

The [repaired Composer job](https://github.com/seanmorris/lean-bridge/actions/runs/49070690801/job/150943307393) reproduced all six release ZIPs. A separate application then requested each component by name, let Composer select `brick/math`, and repeated the original and boundary calls in both modes before and after relocation. The resulting receipts qualify ten native PHP signatures: two [default arguments](composer-defaults-installs.json), two [dependent bounds](composer-dependent-installs.json), and six [generic, implicit and instance specializations](composer-specializations-installs.json).

To reproduce a repaired receipt, point `PRODUCT` at a checkout of `f3376a0` and choose a new output file:

```sh
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
node scripts/reinstall-repaired-composer-signatures.mjs "$PRODUCT" "$SUITE" 49070690801 150943307393 "$OUTPUT"
```

## Subtype arguments in C#, Ruby, Rust and native PHP

The [historical install receipt](direct-subtype-install-control.json) covers two author routes and four package managers: NuGet, RubyGems, Cargo and Composer. Each application requested its component by name and used its public constructor. The original caller ran 4,119 checks, including 1,042 expected rejections. A separate boundary caller accepted a 131-bit positive integer and rejected zero. Both ran again after the downstream application was moved. The receipt is a baseline; it does not qualify the repaired product.

To reproduce the baseline, start with a checkout of `226b7fe8`. Set `RUN_DIR` to a new, empty directory. Use the SDKs listed in the [original producer receipt](../candidate-226b7fe8/native-direct-subtype.json): set `LEAN_BRIDGE_DOTNET`, `LEAN_BRIDGE_RUBY`, `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO` to their executable paths. Preload the three replay images pinned by the installer and set `LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE` as in the native PHP section. MRI 3.3.12's RubyGems needs stock libyaml for reading gem specifications; the installer verifies its digest before starting Ruby. All component and Lean libraries must come from the package.

```sh
node scripts/stage-direct-subtype-releases.mjs "$EARLIER_PRODUCT" "$RUN_DIR/control"
for profile in dotnet ruby rust php-native; do
  node scripts/reinstall-direct-subtype.mjs "$RUN_DIR/control" "$profile" "$RUN_DIR/control-$profile.json" || exit 1
done
node scripts/collect-direct-subtype-installs.mjs "$RUN_DIR" control "$RUN_DIR/earlier.json"
```

For the repaired release, stage `"$PRODUCT" "$RUN_DIR/repaired" --repair "$RUN_ID" "$JOB_ID"` and use `repaired` in place of `control` in the install and collect commands. Staging authenticates the original workflow, both uploaded archives and the four cold builds before downstream installation.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49072932193/job/150950412244) reproduced the original packages. The [independent installs](direct-subtype-installs.json) verified the same public constructors and boundary results before and after relocation for C#, Ruby, Rust and native PHP. This qualifies eight Subtype **parameter** cases, one per language and author route. It does not qualify results or record fields.

### C and C++ callback arguments and results

The [C-family control](native-callback-subtype-install-control.json) uses the [earlier SDKs](../successor-c601940/native-callback-subtypes.json), not the direct-parameter packages above. GCC compiled the original 16-check C client and G++ compiled the 13-check C++ client. Each used both advertised interfaces: pkg-config and CMake. The same executables resolved the shipped libraries after moving the SDK, including with another copy at its original path. These are controls for eight callback argument/result cases; they are not repaired-product evidence.

To repeat the comparison, point `PRODUCT` at `f3376a0`, preload the compiler image, and choose new output paths. The control uses the original SDK archives and verifies that the public caller bytes still match. For a repaired run, first authenticate the four builds and their uploads:

```sh
export LEAN_BRIDGE_NATIVE_REPLAY_IMAGE=sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6
node scripts/reinstall-native-callback-subtypes.mjs "$PRODUCT" "$CONTROL" --control
node scripts/replay-candidate-native-callback-subtype.mjs "$PRODUCT" "$RUN_ID" "$JOB_ID" "$PRODUCER" --repair
node scripts/reinstall-native-callback-subtypes.mjs "$PRODUCT" "$INSTALLS" --repair "$PRODUCER"
```

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49075855743/job/150959595889) reproduced the SDK archives from both author routes in two uncached builds. The [independent installs](native-callback-subtype-installs.json) qualified eight cases: callback argument and result in C and C++, on each route. To reproduce the downstream executable comparison as well, append `--fixed-client-path` to both install commands. That gives each compiler the same source path on a fresh private filesystem. The [earlier](native-callback-subtype-fixed-control.json) and [repaired](native-callback-subtype-fixed-installs.json) executable hashes match for both pkg-config and CMake. Each executable still ran after moving its SDK and reoccupying its old location.

### C and C++ host-object fields

The [Gauge install control](native-gauge-install-control.json) checks that a record field retains the original host owner, survives copying, and rolls back on invalid input. GCC and G++ each compiled an application through pkg-config and CMake on both author routes. The applications ran with the SDK installed, moved, and with its old location occupied by another copy. The receipt identifies the loaded libraries and their initialization order. The control describes the earlier release only.

Use the same stock compiler image as for callback Subtypes. The first command restores the original control. For a completed repaired build, the second command authenticates the upload, reopens each SDK, and writes separate build and install receipts:

```sh
node scripts/reinstall-gauge-fields.mjs "$CONTROL" --control
node scripts/reinstall-gauge-fields.mjs "$INSTALLS" --repair "$RUN_ID" "$JOB_ID" "$PRODUCER"
```

The [repaired Gauge build](https://github.com/seanmorris/lean-bridge/actions/runs/49077324828/job/150964215955) reproduced all four SDK archives on both uncached passes. The [independent installs](native-gauge-installs.json) matched the original owners, rejected calls, recovery, and loaded libraries on both link interfaces. This qualifies the host-object field for C and C++ on both author routes, not the separate worker callback cases below.

### C and C++ host-worker callbacks

The [C control](native-host-worker-c-install-control.json) and [C++ control](native-host-worker-cpp-install-control.json) install two SDKs, Workshop and Peer. The original clients use a host object as a callback argument and return value. Each client links Workshop first and then Peer first, using both pkg-config and CMake. The observations record which component libraries the loader selected before and after the installation moved, even with the old location reoccupied. These controls use the earlier release; they do not qualify a repaired package.

Use the stock compiler image above and set `HOST` to `c` or `cpp`. Each repaired run covers one host and both author routes:

```sh
node scripts/reinstall-paired-host-workers.mjs "$HOST" "$CONTROL" --control
node scripts/reinstall-paired-host-workers.mjs "$HOST" "$INSTALLS" --repair "$RUN_ID" "$JOB_ID" "$PRODUCER"
```

The [repaired C build](https://github.com/seanmorris/lean-bridge/actions/runs/49077970304/job/150966261626) reproduced the ordinary Workshop, reviewed Workshop and Peer packages on both passes. The [separate C installs](native-host-worker-c-installs.json) verified the same callbacks, actual link order and library providers after moving the executable and SDKs. This counts four C positions: callback argument and result on both author routes.

The [C++ build](https://github.com/seanmorris/lean-bridge/actions/runs/49078391814/job/150967592455) and [independent C++ installs](native-host-worker-cpp-installs.json) passed the same two-component tests with the original C++ caller. Together the two hosts qualify eight callback positions.

### C and C++ host-object arguments and returns

The [original independent installations](workshop-stock-install-control.json) cover the Workshop and Peer Box APIs, not the worker callbacks. The original C and C++ clients exercise ownership, a nested call and cleanup after retiring the runtime. The C++ client also checks shared identity and the original exception. Both link orders must select the expected component libraries after moving the SDKs. The two orderings do not count as additional API positions.

With the stock compiler image above, run the earlier control or supply a completed repaired producer:

```sh
node scripts/reinstall-stock-workshops.mjs "$CONTROL" --control
node scripts/reinstall-stock-workshops.mjs "$INSTALLS" --repair "$RUN_ID" "$JOB_ID" "$PRODUCER"
```

The [repaired Workshop build](https://github.com/seanmorris/lean-bridge/actions/runs/49078973320/job/150969411628) reproduced all six SDKs twice. The [independent installs](workshop-stock-installs.json) ran the C and C++ callers in both link orders against the packaged Workshop and Peer libraries. The same executables passed after moving the installation and putting other files at the old paths. This qualifies eight host-object positions: parameter and result, on both author routes, for each language.

### A variant inside a C or C++ record

The public caller inspects the `current` field of a returned `Variants.Packet`. The [baseline stock installs](native-variant-stock-install-control.json) cover plain C, GMP-backed C and C++ on both author routes. Each application links with both pkg-config and CMake and checks the paths of the libraries it actually loads before and after the SDK moves. Putting libraries back at the old location must not change which ones the application loads.

To reproduce the control, select the pinned stock native compiler image used above and supply the repaired checkout for its install helpers. The container gets the original caller, the verified archive and the checkers, not the Lean author project.

```sh
node scripts/check-successor-variant-upload.mjs "$PRODUCER" --install "$REPAIRED_CHECKOUT" "$INSTALL_RECEIPT"
```

The two C profiles exercise the same C field; the list field in this fixture is not another variant-field result. Across both routes, only four distinct positions can qualify.

All four qualified on the repaired release. The [hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/49081199922/job/150976405104) checked twelve fresh builds; the [independent installs](native-variant-stock-installs.json) repeated the original C, GMP C, and C++ calls through both SDK link interfaces. To replay the repaired packages instead of the control, add `--repair 49081199922 150976405104` before `--install`.

## Recursive callbacks in native PHP

The [earlier Composer control](php-recursive-install-control.json) installs `lean-bridge/structured` by name from the original ZIP. Composer resolves `brick/math` offline. The unchanged application passes trees and nested callback aliases through the public API in both weak and strict PHP; each run checks 1,130 outcomes, including 389 expected rejections. The control repeats each program after moving the installation and checks the identities of all four loaded native libraries. It does not cover PHP-Wasm.

The [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49065976061) runs the same acceptance test against the repaired release. To reproduce the independent install, preload the Composer image used by the control, select `control` or `repaired` for a completed job, and choose a new receipt path:

```sh
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
node scripts/reinstall-recursive-composer.mjs "$REVISION_KIND" "$OUTPUT"
```

The [repaired Composer installs](php-recursive-installs.json) passed. Both author routes produced the same ZIP bytes as their respective controls. Composer selected those packages by name; the original weak and strict callers agreed both before and after relocation. This qualifies 12 native PHP cases: four recursive positions and two alias callback positions on each route.

## PHP-Wasm iterator lifecycle

For the separate owned-record application, see [PHP-Wasm ownership across two installed packages](#php-wasm-ownership-across-two-installed-packages).

The [iterator job](https://github.com/seanmorris/lean-bridge/actions/runs/49082976781/job/150981953296) builds the ordinary Lean project and its independently reviewed interface twice. To verify the upload after the job succeeds, point `ENGINE_TARBALL` at the unmodified `php-wasm@0.1.0` npm archive and choose a new receipt path:

```sh
node scripts/replay-successor-php-wasm-iterators.mjs "$ENGINE_TARBALL" "$INSTALL_RECEIPT" --repair 49082976781 150981953296
```

The [independent replay](php-wasm-iterator-installs.json) matched all 64 hosted calls. It verified the four fresh builds and repeated the cursor calls after moving the installs, in Node and Chromium, with both embedded and Composer-loaded clients. This qualifies the two iterator signatures: one on each author route.

## PHP-Wasm ownership across two installed packages

This application distinguishes a ticket returned by one package from a ticket owned by its peer, even though both were built from the same Lean declarations. It also exercises proof fields and callback arguments and results. The [original hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/48194794341/job/147931636462) tested the full and result-only interfaces on each author route.

To compare the repaired sources with those original packages, choose a new output directory for the archive:

```sh
node scripts/check-php-wasm-candidate.mjs --with-shapes 226b7fe8db2bfef130b0587bcfabd9b218e1f759 48194794341 "$ORIGINAL_RECEIPTS"
node scripts/check-repaired-zend-owner-authors.mjs "$REPAIRED_CHECKOUT" "$ORIGINAL_RECEIPTS/artifact.zip"
```

The preflight matched all four primary and both distinct peer source trees, as well as the public caller sources. It does not establish that the repaired packages build or that downstream calls pass.

The [pinned control](zend-owner-build-control.json) keeps the original package receipts, build identities and hashes of the installed callers’ observations. To reproduce that file, append `--save-control NEW_FILE` to the archive-based preflight. CI uses `--control` in place of the ZIP. It sets `LEAN_BRIDGE_CACHE=off` for the installed CLI and verifies that the response to each of the 16 builds reports caching disabled. Node and Chromium must reproduce the original primary and cross-package behavior on all four routes.

To independently reinstall one earlier route, point `CHROMIUM_PATH` at the browser executable and use the pinned PHP-Wasm engine tarball, PHP headers and Emscripten SDK:

```sh
node scripts/reinstall-zend-owners.mjs --control "$ORIGINAL_PRODUCT" "$ENGINE_TARBALL" "$PHP_HEADERS" \
  "$EMSDK" "$RECEIPTS" "$ORIGINAL_RECEIPTS/artifact.zip" ordinary-full
```

The first app requests only the primary package. The second requests the primary and peer together. npm resolves their shared runtime and engine; Composer resolves the public PHP APIs and their math dependency. After removing the feeds, the checker runs the original ownership callers, moves both app directories, and repeats them. Append `--check-only` to verify a saved route against the authenticated reference without installing again. Omit the route to process all four.

All four control receipts are available: [ordinary full API](zend-owner-stock-ordinary-full.json.gz), [ordinary result only](zend-owner-stock-ordinary-result-only.json.gz), [reviewed full API](zend-owner-stock-reviewed-full.json.gz), and [reviewed result only](zend-owner-stock-reviewed-result-only.json.gz). Each records 80 matching calls across two installed apps and the same 80 after relocation. They cover embedded and Composer loading, startup and lazy loading, weak and strict calls, and both package load orders. Use `gzip -dc` to inspect a receipt. To reproduce one, run `node scripts/archive-zend-owner-control.mjs "$ORIGINAL_RECEIPTS/artifact.zip" "$RECEIPTS/ordinary-full.json" "$RECEIPTS/ordinary-full.json.gz"`. These are historical controls only.

The [first repaired ownership build](https://github.com/seanmorris/lean-bridge/actions/runs/49087286973/job/150995630929) passed all five package tests but restored the collections suite's shared runtime. Its library filename alone reproduced all four mismatched Node and Chromium observation digests. That run uploaded no packages and does not qualify. The corrected workflow restores only the runtime from the historical **ownership** upload and checks it against all eight primary and peer receipts before building any component.

To check which API positions the hosted calls exercised, replay the upload against the packaged npm and Composer APIs:

```sh
node scripts/inspect-zend-owner-sites.mjs --control "$ORIGINAL_PRODUCT" "$RECEIPTS/original-sites.json" "$ORIGINAL_RECEIPTS/artifact.zip"
node scripts/inspect-zend-owner-sites.mjs --repair "$REPAIRED_PRODUCT" "$RECEIPTS/repaired-sites.json" "$QUALIFIED_RUN" "$QUALIFIED_JOB"
```

The control reproduces the previous acceptance, shape and erased-proof receipts byte for byte. The repaired replay checks its own TAP, package receipts, and archive contents against the same public sites and behavior. Neither command substitutes for a fresh stock install.

The [corrected ownership run](https://github.com/seanmorris/lean-bridge/actions/runs/49092726266/job/151012691831) passed with the original shared runtime. Its [packaged APIs and ownership results](zend-owner-repaired-sites.json) match the control. The **whole reports** differ: they also record absolute paths, cache settings, the PHP header digest, and the resulting npm, Composer, and browser assets. The [field-by-field audit](zend-owner-context-audit.json) records the before/after hashes and the count and digest of the 259 changed leaves on each route. It rejects a changed return value, rejection, request filename or unrecognized asset. Reproduce the audit from the two untouched Actions ZIPs:

The four independently reinstalled primary/peer routes qualify 24 repaired-release positions in the matrix comparator: ten checked-record positions, six resource positions, two subtype fields, and six erased-proof positions. The comparator rechecks the hosted origin, all four installed receipts, the original stock controls, package locks, Node/Chromium observations, and relocation before counting them.

```sh
node scripts/audit-zend-owner-contexts.mjs "$ORIGINAL_RECEIPTS/artifact.zip" "$REPAIRED_ZIP" "$RECEIPTS/context-audit.json"
```

To check the installed locks independently, run `node scripts/check-stock-zend-owner-deliveries.mjs --control "$ORIGINAL_RECEIPTS/artifact.zip"`. It reads the primary and peer archives and recomputes the expected Composer SHA-1, npm integrity and installed file-tree hashes. On the repaired release, pass `--repair "$RECEIPTS" "$RECEIPTS/repaired-sites.json" "$OUTPUT_DIR"` after the four installations. Set `LEAN_BRIDGE_ZEND_OWNER_ZIP` to reuse a downloaded repaired Actions ZIP; all three commands still authenticate its digest against the hosted job.

Once the [corrected producer](https://github.com/seanmorris/lean-bridge/actions/runs/49092726266/job/151012691831) succeeds and all four independent deliveries are saved, run `node scripts/qualify-stock-zend-owners.mjs "$SITES" "$DELIVERIES" "$INDEX"` with a new output filename. The index binds both package managers’ installed files, the previously checked primary and peer build receipts, the moved Node and Chromium results, and the packaged public API. All four routes are required; the index lists the 24 distinct positions rather than counting browser executions as extra cases.

## Recursive record fields in NuGet and native Composer packages

The field test passes an empty tree and a twelve-level tree through `Recursive.envelope`, reads the returned `Envelope.tree`, rejects a cycle, and then makes a valid call. The [.NET and PHP control](../candidate-226b7fe8/recursive-envelope.json) records the original applications before and after relocation.

From the repaired checkout, run `node "$VERIFIER/scripts/run-candidate-recursive-envelope.mjs" . --preflight --repair` with `VERIFIER` pointing to this verifier checkout. It checks both author projects, the independently supplied binding IR and both consumer programs before compiling. The repaired producer then records two cache-disabled builds per author and runs both applications on each handoff. Preflight alone does not qualify either language's field cases.

The [independent stock installs](recursive-envelope-stock-controls.json) show what a downstream application observed on the original release. Each .NET application requests only `Lean.Recursive`; each PHP application requests only `lean-bridge/recursive`. They repeat the calls after moving the application, without a Lean checkout or compiler. The NuGet restore hash is checked against the original `.nupkg`, and both PHP typing modes must agree. These controls establish the baseline for four field cases; they do not qualify the repaired packages.

To repeat the controls, point `LEAN_BRIDGE_DOTNET` at the .NET 8.0.424 SDK executable and use the native and Composer replay images pinned above. Set `CONTROL_CHECKOUT` to the `226b7fe8` checkout and `RUN_DIR` to an empty directory. Run from the verifier checkout:

```sh
for route in ordinary-source reviewed-ir; do
  node scripts/reinstall-recursive-envelope.mjs --control "$CONTROL_CHECKOUT" "$route" "$RUN_DIR/$route-stock.json"
done
node scripts/archive-stock-recursive-envelope.mjs --control "$RUN_DIR" "$RUN_DIR/controls.json"
```

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49092805573/job/151012941334) and [independent stock installs](recursive-envelope-stock-installs.json) qualify **four recursive field cases**: `Envelope.tree` in .NET and native PHP on both author routes. Both clean builds on each route reproduced the original NuGet and Composer archives. The independent applications checked the empty and twelve-level trees, rejected a cycle, and recovered after moving the installation. The .NET receipt records each shipped assembly and native library separately from files built by the downstream application.

To repeat the repaired check, point `REPAIRED_CHECKOUT` at `f3376a0` and use a new `RUN_DIR`. Each command checks the original upload digest before opening either handoff.

```sh
for route in ordinary-source reviewed-ir; do
  node scripts/reinstall-recursive-envelope.mjs --repair "$REPAIRED_CHECKOUT" "$route" "$RUN_DIR/$route-stock.json" 49092805573 151012941334
done
node scripts/archive-stock-recursive-envelope.mjs --repair "$RUN_DIR" "$RUN_DIR/installs.json"
```

## Bounded callback arguments and replies in Python, Ruby and Rust

The [argument and reply fixtures](../candidate-226b7fe8/language-fin.md) test different directions. The argument check observes every `Fin 5` value Lean passes into the application. The reply check returns `Option (Fin n)` from the application, rejects out-of-range replies, and verifies that the next callback was not invoked. A bounded value returned by a Lean closure is not a substitute for that latter case.

The repaired portable workflow uses the two original submitted IR files, retained with their corresponding boundary callers. To check both ordinary and reviewed inputs ahead of CI, run the following from the clean `f3376a0` checkout with `VERIFIER` pointing to this verifier checkout:

```sh
export GITHUB_SHA="$(git -C "$VERIFIER" rev-parse HEAD)"
for suite in language-fin option-fin; do
  LEAN_BRIDGE_FIN_SUITE="$suite" node "$VERIFIER/scripts/run-candidate-language-fin.mjs" --repair-fin "$PWD" --preflight
done
```

To recover the source of either submitted review, run `node scripts/recover-portable-fin-author.mjs SUITE NEW_FILE` in the verifier checkout. It authenticates the historical upload and compares the bytes with the original compiler model. The repaired workflow builds twice per author and asks pip, RubyGems and Cargo for only the public package. Preflight and historical controls add no repaired coverage.

For an independent install, use the two Python toolchains, MRI and Rust configured for the portable packet checks. The runner gives a network-disabled consumer only its package, caller, downstream toolchain and offline dependencies. It runs the application at the install location and after moving it. For example:

```sh
node scripts/reinstall-stock-portable-fin.mjs --control language-fin ordinary "$RUN_DIR/argument-control.json"
node scripts/reinstall-stock-portable-fin.mjs --repair option-fin reviewed "$RUN_DIR/reply-installs.json" "$RUN_ID" "$JOB_ID"
```

Repeat with both suites and both routes. To inspect just the hosted handoff, replace the output filename with `--verify-handoff`. This checks the packages and producer observations; it does not run a fresh consumer or qualify a case.

## Optional bounded callback replies in Perl

For the narrower callback that returns an optional bounded number, the [independent Perl control](perl-fin-stock-install-control.json) requests only `LeanBridge::FinReplies`. Stock cpanm must install the matching runtime as a dependency. On both author routes, the original callers run on Perl 5.36.3 and 5.38.2, threaded and unthreaded, once with prebuilt XS and once with locally built XS. Each application checks valid and invalid replies before and after moving the installation.

Set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the pinned native compiler image above and supply the directory containing the four Perl prefixes. Use new output paths:

```sh
node scripts/check-successor-perl-fin-upload.mjs "$PRODUCER" --install "$REPAIRED_CHECKOUT" "$PERL_ROOT" "$INSTALL_RECEIPT"
```

Both Perl callback-result cases qualified on the repaired release. The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/49081983578/job/150978851552) passed all 32 installs. The [16 independent module-name installs](perl-fin-stock-installs.json) reproduced the control’s dependency resolution, runtime and component XS traces, bounded replies, rejection and recovery. Each ran before and after relocation. To repeat the repaired run, insert `--repair 49081983578 150978851552` before `--install`.

## Packet fields in Perl

The original programs read and update five kinds of fields: a result and a tuple in `Compounds`, an alias in `Aliases`, and a variant and a list in `Variants`. The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49087507029/job/150996308605) builds each project twice on each author route and runs the original programs and boundary checks. It keeps one copy of matching archives and the receipts, compiler observations, and installed-file traces from both builds. The [previous attempt](https://github.com/seanmorris/lean-bridge/actions/runs/49084096032/job/150985438355) stopped because its verifier expected the component to precede the runtime in every receipt. It supplies no qualifying archives.

To run the independent clients, use the pinned native consumer image and the four Perl interpreter prefixes described above. Choose an existing, empty receipt directory. The control uses the `226b7fe8` checkout; the repaired run uses `f3376a0`. For example:

```sh
node scripts/replay-stock-perl-packets.mjs "$ORIGINAL_PRODUCT" "$PERL_ROOT" "$CONTROL_RECEIPTS" --control
node scripts/replay-stock-perl-packets.mjs "$REPAIRED_CHECKOUT" "$PERL_ROOT" "$REPAIRED_RECEIPTS" --repair
```

Each client asks stock CPAN for the component module by name. CPAN must select the shared runtime, and both the original program and its field-boundary checks must pass again after moving the install. One receipt is saved per suite and author route. To repeat a single group, append its suite and route, such as `variants reviewed-ir`, and choose a new output path.

The [complete historical control](perl-packet-stock-control.json.gz) records 48 installs: three suites × two author routes × four Perl configurations × two XS modes. Each program ran before and after relocation. The [ordinary Compounds receipt](perl-packet-control-compounds-ordinary.json) is also available uncompressed. The controls do not qualify the repaired release.

Read the complete record with `gzip -dc perl-packet-stock-control.json.gz`. To verify all six fresh receipts against their original hosted builds and save them as one file, run:

```sh
node scripts/archive-stock-perl-packets.mjs --control "$CONTROL_RECEIPTS" "$CONTROL_RECEIPTS/control.json.gz"
```

The [repaired stock installs](perl-packet-stock-installs.json.gz) qualify **ten field cases**: alias, list, result, tuple and variant on each authoring route. All 48 installs matched the control’s dependency resolution, loaded XS libraries and original and boundary outputs before and after relocation. Each repaired upload is pinned separately, so one route cannot stand in for another.

## Optional, dependent and specialized Perl signatures

Three separate CPAN clients test [default arguments](../candidate-226b7fe8/cpan-defaults.json), [dependent bounds](../candidate-226b7fe8/cpan-dependent.json), and [generic, implicit and instance arguments](../candidate-226b7fe8/cpan-specializations.json). The repaired producer builds each author twice with the cache off and runs every client on four Perl configurations in both XS modes. It saves one copy of archives with matching digests, along with both compiler invocations and sets of install observations. Preflight alone does not qualify a signature.

The [repaired signature job](https://github.com/seanmorris/lean-bridge/actions/runs/49096447032/job/151024448768) is separate from the stock application check. To reproduce one historical control, the independent installer requests only the public component from an offline CPAN mirror. It verifies which runtime and XS module were actually installed, moves the app, and repeats both Perl programs without the old directory:

```sh
node scripts/reinstall-stock-perl-signatures.mjs "$ORIGINAL_PRODUCT" "$PERL_BINS" defaults ordinary-source "$RECEIPTS/defaults-ordinary.json"
```

Use `--verify-inputs` in place of the output file to authenticate the upload and both programs without installing anything. Use `dependent` or `specializations` for the other interfaces and `reviewed-ir` for the other author route.

For the repaired product, add `--repair` before the checkout path and supply a new output file. The replay permits one retained set of archive bytes only after it matches the receipts and compiler captures from **both** uncached builds. It checks the compiler inputs, reviewed IR, runtime identity, archives, and original positive and boundary observations before executing the independent apps.

To check the repaired author inputs and client programs before allocating a runner, run this from the clean `f3376a0` checkout:

```sh
for suite in defaults dependent specializations; do
  LEAN_BRIDGE_REPAIRED_PERL_SIGNATURES=1 node "$VERIFIER/scripts/run-candidate-perl-direct-fin.mjs" "$PWD" --preflight "$suite"
done
```

The [stock-CPAN receipt checker](../../../scripts/lib/stock-perl-signature-installs.mjs) joins the historical and repaired archives to independent offline `cpanm` installations for all three suites and both author routes. Its 12 pinned receipts record 48 ABI/XS combinations per product (Perl 5.36.3 and 5.38.2, threaded and unthreaded, prebuilt and locally built XS); each application is rerun after relocation. The gate checks the resolved component/runtime pair, public outputs, and exact release archive identities against the original evidence. The repaired installations qualify **10 unique signature positions**; repeated ABIs, XS modes, and relocation runs do not inflate the count.

| Suite | Ordinary source | Reviewed IR |
| --- | --- | --- |
| Defaults | [control](perl-signatures-stock-defaults-ordinary-control.json), [repaired](perl-signatures-stock-defaults-ordinary-repair.json) | [control](perl-signatures-stock-defaults-reviewed-control.json), [repaired](perl-signatures-stock-defaults-reviewed-repair.json) |
| Dependent bounds | [control](perl-signatures-stock-dependent-ordinary-control.json), [repaired](perl-signatures-stock-dependent-ordinary-repair.json) | [control](perl-signatures-stock-dependent-reviewed-control.json), [repaired](perl-signatures-stock-dependent-reviewed-repair.json) |
| Generic, implicit and instance arguments | [control](perl-signatures-stock-specializations-ordinary-control.json), [repaired](perl-signatures-stock-specializations-ordinary-repair.json) | [control](perl-signatures-stock-specializations-reviewed-control.json), [repaired](perl-signatures-stock-specializations-reviewed-repair.json) |

## Recursive callbacks in Perl

The [historical CPAN control](perl-recursive-install-control.json) uses the [original two-route release](https://github.com/seanmorris/lean-bridge/actions/runs/48248784361/job/148113739043). The application asks stock `cpanm` for `LeanBridge::Recursive`; the installer selects `LeanBridge::Runtime` from the closed mirror. Perl 5.36.3 and 5.38.2 each ran threaded and unthreaded, with both prebuilt XS and XS built at install time. All 16 installations ran the original program before and after relocation: 206 checks per threaded invocation, 204 per unthreaded invocation. Rebuilding XS does not rebuild Lean. This receipt is the comparison control, not evidence that the repaired release passed.

To repeat the control with a clean checkout of `226b7fe8`, the four interpreter prefixes in `PERL_BINS`, and fresh output paths:

```sh
node scripts/replay-candidate-perl-recursive.mjs "$EARLIER_PRODUCT" "$PRODUCER" --handoffs "$HANDOFFS"
node scripts/reinstall-perl-recursive.mjs "$PRODUCER" "$HANDOFFS" "$PERL_BINS" "$RESULTS" "$RECEIPT"
```

The same installer accepts the repaired handoffs. Recover them from its completed producer with `node scripts/replay-candidate-perl-recursive.mjs "$PRODUCT" "$PRODUCER" --repair "$RUN_ID" "$JOB_ID" --handoffs "$HANDOFFS"`. Both replays require the offline Linux consumer image recorded in the control, stock `cpanm`, and fresh directories. They run one ABI at a time.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49070967501/job/150944181203) passed. Its [build receipt](perl-recursive-builds.json) binds the two cold builds on each route to the original component and runtime archives, Perl binding identity, ABI configurations and caller outcomes. The build receipt alone does not qualify the independent installations.

The [independent repaired installs](perl-recursive-installs.json) also passed. Stock `cpanm` resolved the runtime when the application requested only `LeanBridge::Recursive`. Each of the 16 combinations (two routes, four Perl configurations, two XS modes) reproduced its original result after relocation. These qualify 12 positions: recursive arguments, results and both callback directions, plus the two alias callback directions on each route.

## Proof-valued results stop at the compiler

Both authoring routes asked to export a proof as a runtime value alongside a valid function. Lean identified the proof; the bridge refused to emit a runtime result for it and kept the function. The [repaired compiler receipt](proof-refusal-control.json) covers the two routes for all 17 profiles. These are **34 compiler-only controls, not 34 installed calls**.

Two local passes on the repaired checkout used independent Lake workspaces and produced identical reports. The reports also match the [earlier hosted compiler run](https://github.com/seanmorris/lean-bridge/actions/runs/48923188734) byte for byte. The compact receipt references those existing bytes; it does not describe that CI run as a build of the repair.

To reproduce, set `LEAN_PREFIX` to the approved Lean 4.32.2 installation and `OUTPUT` to a new receipt path. From the verifier checkout:

```sh
scratch=$(mktemp -d)
for pass in first second; do
  LEAN_NUM_THREADS=1 node scripts/qualify-successor-proof-control.mjs \
    "$PRODUCT" "$LEAN_PREFIX" "$scratch/$pass" --repair || exit 1
done
node scripts/check-repaired-proof-control.mjs "$PRODUCT" "$LEAN_PREFIX" \
  "$scratch/first" "$scratch/second" "$OUTPUT"
```

## Replaying the JVM and npm corpus

For Java and Kotlin, the application POM names one component. Maven must select the Kotlin standard library and annotations transitively. Set `LEAN_BRIDGE_JAVA` and `LEAN_BRIDGE_JAVAC` to the JDK 22 executables, and `LEAN_BRIDGE_MAVEN` to the Maven executable. The verifier uses a private repository for each install. Prepare its third-party feed in writable scratch space:

```sh
export LEAN_BRIDGE_PACKET_MAVEN_FEED="$scratch/third-party.tar.gz"
node scripts/prepare-candidate-jvm-maven-feed.mjs "$LEAN_BRIDGE_PACKET_MAVEN_FEED"
node scripts/check-successor-jvm-corpus.mjs "$PRODUCT" "$scratch/maven.json" --repair
```

The feed contains no Lean Bridge artifacts. The checker gets each JAR and POM from the [repaired Maven job](https://github.com/seanmorris/lean-bridge/actions/runs/48962778811/job/150595584305). It authenticates both builds, reinstalls all six releases offline, and compares the installed bytes with the Java and Kotlin reports.

The [verified Maven receipt](jvm-corpus-hosted.json) adds **432 installed cases**: 216 Java and 216 Kotlin. All six repaired JAR/POM pairs and their caller observations match the earlier release. This count comes from the new builds and named installs, not from assuming the earlier results still apply.

Collections, aliases, and variants ship as three different Maven components. The [six named installation controls](jvm-field-install-controls.json) restore their original JARs and POMs offline, one public coordinate per application, from both authoring routes. These controls use the **previous release**. They do not establish the 96 field cases for the repaired release. To repeat them, use the JDK, Maven, and locked feed above:

```sh
for suite in collections aliases variants; do
  node scripts/rehearse-repaired-jvm-fields.mjs "$suite" "$scratch/$suite.json" || exit 1
done
node scripts/assemble-jvm-field-controls.mjs "$scratch" "$scratch/jvm-field-controls.json"
```

For the repaired field run, use the same toolchain and feed. The [first producer](https://github.com/seanmorris/lean-bridge/actions/runs/48992456084/job/150689907640) did not include the alias and variant caller sources in its sparse verifier checkout. Its retained first builds passed when replayed with those files present, but that job did not finish both builds. The [corrected producer](https://github.com/seanmorris/lean-bridge/commit/0a6918723cff4bdd53d22999e9265e596cc5c7c8) checks all four Java and Kotlin packet caller inputs in preflight. The verifier checks the original job attempt, restores the second build's identical archives by digest, and checks the calls and compiler rejections for both builds. Run it after all three suites have succeeded:

```sh
node scripts/check-repaired-jvm-fields.mjs "$PRODUCT" "$RUN_ID" "$JOB_ID" "$scratch/repaired-jvm-fields.json"
```

The [corrected Maven run](https://github.com/seanmorris/lean-bridge/actions/runs/48995070970/job/150698203633) passed. The [replay receipt](jvm-fields.json) qualifies **96 field cases** across Java and Kotlin. Six offline installs resolved the component and its dependencies by Maven coordinate. The six JARs match the earlier release byte for byte; the qualification comes from checking this run's builds, installs and consumer results.

For npm there are **two jobs**. The [original build](https://github.com/seanmorris/lean-bridge/actions/runs/48961281323/job/150590830066) provides the packages and original caller results. Its [independent build receipt](npm-original-corpus.json) shows that all six component/runtime pairs, dependency trees, declarations and caller observations match the preceding release. Each strict TypeScript app resolved the runtime transitively. The downstream job installs each component **by name**; the runtime must arrive as a dependency there too. It runs Node, strict TypeScript and three browsers, including a dedicated worker and mounted React component, before and after relocation.

```sh
node scripts/check-successor-npm-corpus.mjs "$scratch/npm-build.json" --repair
node scripts/check-repaired-npm-clients.mjs "$PRODUCT" "$scratch/npm-build.json" \
  "$CLIENT_RUN_ID" "$CLIENT_JOB_ID" "$scratch/npm-clients.json"
```

Use the [first-attempt downstream run and job](https://github.com/seanmorris/lean-bridge/actions/runs/48965325938/job/150603676028): `CLIENT_RUN_ID=48965325938` and `CLIENT_JOB_ID=150603676028`. Both verifiers require completed jobs and read access to their GitHub Actions artifacts. Give `TMPDIR` room for the original upload and one expanded build. Generating the build receipt alone does not add npm coverage.

The [named-client receipt](npm-named-corpus.json) adds **1,330 installed cases**: 266 each in Node JavaScript, strict TypeScript, browser JavaScript, a dedicated worker, and React. The independent verifier reopened the original package archives and reran the Node and TypeScript calls for all six releases. It checked each browser's original and relocated observations against the authenticated downstream job.

At the named-client milestone, 4,280 of 6,698 installed cases had been verified on the repaired release. For the current totals across all ecosystems, run `node scripts/compare-package-repair-coverage.mjs`. The 34 compiler-only controls are tracked separately.

The [collection-field job](https://github.com/seanmorris/lean-bridge/actions/runs/48967258329/job/150609761689) covers five additional packages: `compounds`, `lists`, `aliases`, `variants` and `recursive`. Each has its own original upload. Replay a completed suite with the following command, substituting its name for `SUITE`:

```sh
node scripts/replay-successor-npm-fields.mjs SUITE 48967258329 150609761689 \
  "$PRODUCT" "$scratch/SUITE-fields.json" --repair
```

The five verified receipts add **70 distinct installed field cases**: [compounds](npm-compounds-fields.json) contributes 30, and [lists](npm-lists-fields.json), [aliases](npm-aliases-fields.json), [variants](npm-variants-fields.json) and [recursive values](npm-recursive-fields.json) contribute 10 each. The checker compares the component and caller with the earlier release and verifies that the chosen runtime matches the repaired core corpus. A field is counted only when a consumer reads or writes it through the installed package.

The [checked-record callback receipt](npm-callback-checked-record.json) adds 50 cases and the [scalar callback receipt](npm-callback-subtype.json) adds 30. Across the five npm hosts and two author routes, 60 cover callback arguments and returns. The remaining 20 establish previously unverified sites: the enclosing scalar return and the weighted record field. To rehearse an offline install, substitute either suite name below. The rehearsal uses a historical archive and does not qualify the repair.

```sh
node scripts/run-successor-npm-checked-clients.mjs "$PRODUCT" callback-subtype --preflight --repair
node scripts/run-successor-npm-checked-clients.mjs "$PRODUCT" callback-subtype --node-control --repair
```

To verify the actual [repaired callback job](https://github.com/seanmorris/lean-bridge/actions/runs/48974004370/job/150631091536), use its first-attempt IDs and a new output file for each suite:

```sh
node scripts/replay-successor-npm-checked.mjs callback-subtype 48974004370 150631091536 \
  "$PRODUCT" "$scratch/npm-callback-subtype.json" --repair
```

The replay distinguishes two additional sites from the callback itself. For a scalar it checks the result of the public `callHost` export. For a weighted record it checks the `weight` field: zero differs from a positive value above the record's limit, and the caller succeeds again at the limit. The original JavaScript caller exercises this field in Node and the three browser hosts. A separate strict TypeScript program exercises it before and after moving the installation. To test the verifier with an earlier release, without counting it as the repair:

```sh
node scripts/rehearse-npm-refinement-sites.mjs callback-checked-record "$scratch/npm-weight-control.json"
```

## Replaying the C# corpus

The C# app declares exactly one package by its NuGet name and version. It restores from a local feed with no fallback, then builds and runs the original callers. Both authoring routes must agree across two clean builds. The repaired verifier restores each of the six original packages again with SDK 8.0.424, in a fresh consumer. It checks NuGet's resolved dependency graph and package hash, and reads the actual installed managed assembly, native libraries and component receipt.

Set `LEAN_BRIDGE_DOTNET` to the absolute path of the SDK's `dotnet` executable. To replay a completed repaired job (no Lean rebuild), use:

```sh
node scripts/check-successor-system-corpus.mjs dotnet "$PRODUCT" "$scratch/nuget.json" \
  --repair 48966660540 150607863939
```

Those identifiers select the [first repaired NuGet job](https://github.com/seanmorris/lean-bridge/actions/runs/48966660540/job/150607863939). To rehearse the installer against the earlier release, pass its checkout and use `--nuget-restore-control` instead of the repair flag and identifiers. That output is explicitly marked as a historical control and does not count toward the repair.

The [independently restored NuGet receipt](nuget-corpus-hosted.json) adds **218 C# cases**. All six package archives and original caller results matched their earlier counterparts. The Unit callback parameter is not counted on either route: those callers do not inspect the argument.

## Replaying the Rust corpus

For the distinct collections caller, see [Installing collection fields](#installing-collection-fields).

The [Rust worker job](https://github.com/seanmorris/lean-bridge/actions/runs/49028810635/job/150807628255) uses the packaged CLI to build the primary crate from source, the reviewed primary crate, and an independent peer. It repeats the builds in new directories with caching off. The public Cargo program requests `workshop`, `peer`, and the ordinary `async-io` dependency. Cargo must select one shared provider for both components without a direct request for the runtime.

To independently compile those clients, set `CARGO_HOME` to a disposable directory and set `LEAN_BRIDGE_CARGO` and `LEAN_BRIDGE_RUSTC` to Cargo and rustc 1.90.0. The first command fetches only the locked third-party archives. After the hosted job succeeds, the second command reconstructs both handoffs, compiles offline, removes the registry and build tree, and runs the original binary before and after moving it:

```sh
node scripts/warm-rust-task-deps.mjs
node scripts/replay-candidate-rust-workers.mjs --repair 49028810635 150807628255 "$scratch/rust-workers.json"
```

The [independent Rust worker installs](rust-workers.json) passed on both author routes. The three component crates and shared provider matched the historical archives byte for byte. The fresh programs resolved both components against one runtime, preserved object identity across the peer boundary, delivered typed failures, cancelled tasks and closed streams. Both programs produced the same output after moving the binaries. These installs qualify **18 positions** on the repaired release.

The [installer control](rust-worker-install-control.json) used the older 226b7fe8 crates. Two independent Cargo applications reproduced the original output before and after relocation, including the primary-to-peer object handoff, typed failure and cancellation. This validates the installer but does not count toward the repaired release. To repeat it, omit `--repair`, use run `48223698143` and job `148030006311`, and pass `--compile-client` after the new output filename.

The [repaired Cargo job](https://github.com/seanmorris/lean-bridge/actions/runs/48968399790/job/150613361850) builds three crates through both authoring routes. Each consumer requests exactly one crate by name and version. Cargo resolves it offline, and the verifier checks the resolved crate and every registry dependency against the archived checksums.

Set `LEAN_BRIDGE_CARGO` and `LEAN_BRIDGE_RUSTC` to the absolute paths of Cargo and rustc 1.90.0. After the job succeeds, replay all six installs:

```sh
node scripts/check-successor-system-corpus.mjs rust "$PRODUCT" "$scratch/cargo.json" \
  --repair 48968399790 150613361850
```

The verifier compiles the original callers and checks that the compiler rejects each original invalid program at the expected source with the expected diagnostic. It deletes the consumer sources and registry, then runs both binaries before and after moving them. Use `--cargo-restore-control` with the earlier checkout instead of the repair flag and IDs to rehearse that process; a historical rehearsal does not count as repaired coverage.

The [independently restored Cargo receipt](cargo-corpus-hosted.json) adds **220 installed Rust cases**. Both routes passed the original valid and boundary clients, and rustc rejected all 30 distinct invalid programs on each route. The six crate archives and the original caller observations match the earlier product.

## Replaying the RubyGems install

The [Ruby worker job](https://github.com/seanmorris/lean-bridge/actions/runs/49029738608/job/150810617460) builds ordinary, reviewed and peer gems twice with caching disabled. The public gems embed the runtime; RubyGems installs `workshop` and `workshop-peer` from the closed local feed by name and version. The independent installer checks the cached gem bytes before removing them, then runs five applications before and after moving the gems. The cases include object identity, callback return types, owner-thread errors, task cancellation and cleanup after the peer retires.

Set `LEAN_BRIDGE_RUBY` to the absolute path of MRI 3.3.12. After the hosted run passes:

```sh
node scripts/replay-candidate-ruby-workers.mjs --repair 49029738608 150810617460 "$scratch/ruby-uploads" "$scratch/ruby-workers.json"
```

The [independent MRI installs](ruby-workers.json) passed all 32 named-application invocations across the ordinary and reviewed gems before and after relocation. They verified the original object crossings, typed and IO failures, owner-thread dispatch, cancellation and retirement with no live roots. The three repaired gems match the historical release bytes. These fresh installations qualify **20 Ruby positions**.

The [historical installer control](ruby-worker-install-control.json) reproduced 32 executions: two author routes, eight application invocations, before and after moving. It does not qualify the repaired release. Use `--rehearse-repair` in place of the repair flag and IDs to repeat it.

The Ruby app asks RubyGems for a component by name and version. Its offline feed contains just the original gem. The verifier checks the installed gemspec, native libraries, and files against the archive, removes the feed, and runs the original callers before and after moving the app. The compound and structured suites also run their fault programs; the structured suite runs the documented Ruby example.

Set `LEAN_BRIDGE_RUBY` and `LEAN_BRIDGE_GEM` to the executables from MRI 3.3.12. Use a Linux userspace compatible with the packaged native library. To check the installer against the earlier release without building Lean:

```sh
node scripts/rehearse-ruby-corpus.mjs "$EARLIER_PRODUCT" "$scratch/ruby-control.json"
```

`EARLIER_PRODUCT` is a clean checkout of `c601940973e36c37c08b118f29538180f435b2ae`. An optional third argument supplies a saved original GitHub ZIP; the verifier checks the archive digest either way. This command does not qualify any repaired Ruby case.

The [RubyGems receipt](rubygems-corpus-hosted.json) adds **220 installed Ruby cases**. All six gem archives and the original caller observations matched the earlier product. To independently reinstall the archives from the [repaired RubyGems job](https://github.com/seanmorris/lean-bridge/actions/runs/48970260033/job/150619229213) and reproduce the comparison:

```sh
node scripts/check-successor-scripted-corpus.mjs ruby 48970260033 150619229213 \
  "$scratch/rubygems.json" --repair "$PRODUCT"
```

## Replaying the Python wheel install

The worker-wheel check uses two public components, `lean-meter` and `lean-meter-peer`. Pip resolves their runtime from the local wheel directory. The consumer exercises ownership, callback errors, cursor cancellation and shutdown, then repeats the same calls after moving the install. Run it with independent CPython 3.11 and 3.12 installations:

```sh
export PY311=/absolute/path/to/python3.11 PY312=/absolute/path/to/python3.12
node scripts/replay-candidate-python-workers.mjs --repair 49028006056 150805033951 "$scratch/python-workers.json"
```

The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/49028006056/job/150805033951) recorded 12 uncached CLI builds: primary, reviewed and peer, twice per ABI. The [independent installs](python-workers.json) ran the public applications on CPython 3.11.16 and 3.12.14. The checks cover nominal object identity, owner-thread callbacks, typed errors, tasks, iterator cleanup and cancellation. They qualify **18 positions**; the two CPython versions validate the same positions rather than doubling the count.

To test the installer against known wheels, use `--rehearse-repair 48221544832 148022705019` in place of the repaired run and job. The [recorded rehearsal](python-worker-install-control.json) passed on both CPython ABIs. It does not qualify the repaired release.

Each corpus app names one distribution at version 1.0.0. Pip resolves it from a closed feed in a fresh venv. The verifier checks the archive pip selected, the installed module path and files, and the public caller's output before and after moving the app. For the structured package it also runs the published example, fault tests, and strict typing checks (including the original 13 invalid programs). It compares each interpreter with its own original output.

Set `LEAN_BRIDGE_COLLECTION_PYTHONS` to a JSON array containing the absolute paths to CPython 3.11.18 and 3.12.16, in that order. Set `LEAN_BRIDGE_COLLECTION_MYPY_PYTHON` to a separate Python interpreter with the pinned mypy 2.3.1 toolchain; the application itself does not install mypy. To replay the earlier release:

```sh
node scripts/rehearse-scripted-corpus.mjs --python "$EARLIER_PRODUCT" "$scratch/pip-control.json"
```

A saved original ZIP can be supplied after the output path. As with the Ruby control, this does not verify the repaired product.

The [wheel receipt](pypi-corpus-hosted.json) adds **220 installed Python cases**. All six wheels and original caller results matched the earlier release, including each interpreter's distinct callable count. To reinstall the original archives from the [repaired Python job](https://github.com/seanmorris/lean-bridge/actions/runs/48971693713/job/150623752374), use the same two interpreters and checker:

```sh
node scripts/check-successor-scripted-corpus.mjs python 48971693713 150623752374 \
  "$scratch/pypi.json" --repair "$PRODUCT"
```

## Replaying the C and C++ callback SDKs

The original C11 and C++20 applications use two public SDK interfaces: a named pkg-config module and an exact-version CMake package. Each links the unchanged application without a Lean compiler or a manually supplied runtime path. The verifier checks which shared libraries the executable loaded, moves the installed application and SDK together, then runs the same binaries again. It verifies both the ordinary Lean and reviewed-IR packages.

To rehearse against the earlier release, use a Linux consumer with the SDK's glibc floor, Node 22 or later, the C/C++ compilers, CMake, pkg-config, and Python 3. Alternatively, set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the full local Docker image ID (`sha256:…`) of such a toolchain. The verifier will not pull an image: it sends only the verified archive, caller, and checker into a fresh, network-disabled container with a read-only root and one CPU.

```sh
node scripts/check-successor-callback-upload.mjs cpp-callables "$scratch/cpp-control.json" --unified --rehearse
```

The suite names are `c-callables`, `cpp-callables`, `c-structured-callables`, and `cpp-structured-callables`. Historical rehearsals do not add repaired-release coverage.

The [repaired SDK run](https://github.com/seanmorris/lean-bridge/actions/runs/48973497496) builds one suite at a time. Once its specific job has successfully uploaded both builds, replay the same installed applications against that repaired SDK:

```sh
node scripts/check-successor-callback-upload.mjs cpp-callables "$scratch/cpp-repaired.json" --repair
```

The [C++ callable receipt](cpp-callables-sdk.json) and [C callable receipt](c-callables-sdk.json) each add **154 distinct cases**. On both authoring routes, the public headers, caller results, package archives and loaded libraries matched the earlier release. Fresh pkg-config and CMake consumers ran before and after relocation.

The [C structured-callback receipt](c-structured-callables-sdk.json) and [C++ structured-callback receipt](cpp-structured-callables-sdk.json) add **60 cases each**. All four SDK suites together verify 428 distinct cases across the public C and C++ interfaces.

## Replaying native PHP with Composer

The PHP worker fixture passes application objects through callbacks, tasks and async iterators. Its ordinary author declares exports in Lean; the reviewed author consumes a [frozen binding](php-worker-review.json) recovered from the [earlier reviewed Composer archive](https://github.com/seanmorris/lean-bridge/actions/runs/48312941568/job/148334668406). The verifier checks the original public PHP program, reconstructs both author trees, and refuses to use the new ordinary build as the source of the review. Run the preflight with no compiler:

```sh
node scripts/run-candidate-php-workers.mjs --repair "$PRODUCT" --preflight
```

The [worker installer control](php-worker-install-control.json) uses the earlier release. Composer resolves the workshop by name, including its Brick Math, Amp and Revolt dependencies, with the network disabled. The original PHP client completes 43 checks with no live PHP references. The loader trace identifies all five native libraries inside the installation both before and after moving it. Neither this control nor a build preflight counts as a repaired-release verification.

To repeat the worker control, point `LEAN_BRIDGE_PHP_SCHEDULER_CACHE` at the directory containing the two pinned scheduler ZIPs (the workflow records their URLs and digests), then run:

```sh
node scripts/replay-candidate-php-workers.mjs --install-control "$EARLIER_PRODUCT" "$scratch/php-worker-control.json"
```

The [repaired worker build](https://github.com/seanmorris/lean-bridge/actions/runs/49034084315/job/150824668849) and [independent installation receipt](php-workers.json) verify **20 native PHP cases**. Each author route exercised object identity in arguments, results and both sides of a callback, plus IO, EIO, declared errors, tasks, cancellation and async iteration. The two uncached builds produced the same Composer ZIP per route. After installation and relocation the original PHP client reproduced all 43 checks and loaded the same five native libraries as the control.

```sh
node scripts/replay-candidate-php-workers.mjs --repair 49034084315 150824668849 "$PRODUCT" "$scratch/php-workers.json"
```

The application asks Composer for the component by name and version. A local repository supplies the component ZIP and Brick Math; no Composer plugins or lifecycle scripts run. The verifier runs the original weak and strict PHP programs, moves the application, then runs both again. The observed values and loaded library hashes must match the original job on both authoring routes.

The verifier needs PHP 8.3.6 with FFI and ZIP, and Composer 2.7.1. To use a compiler-free Linux container, build the supplied Dockerfile and select the resulting immutable local image. Only the two ZIPs, caller inputs and verifier enter the network-disabled container.

```sh
docker build -t lean-bridge-composer-replay - < scripts/containers/composer-replay.Dockerfile
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE="$(docker image inspect lean-bridge-composer-replay --format '{{.Id}}')"
node scripts/check-repaired-composer-inputs.mjs "$PRODUCT"
node scripts/rehearse-composer-install.mjs "$PRODUCT" callables "$scratch/php-control.json"
```

The rehearsal uses an **earlier** verified Composer ZIP. It checks the installer and earns no repaired-release credit. To reproduce the [independent six-suite receipt](native-php-corpus-hosted.json), replay each original upload from the [successful repaired Composer job](https://github.com/seanmorris/lean-bridge/actions/runs/48976964458/job/150640560559) into a fresh output path:

```sh
node scripts/replay-successor-php-native.mjs 48976964458 150640560559 "$PRODUCT" \
  php-callables "$scratch/php-callables.json" --repair
```

After collecting all six `php-<suite>.json` files in that directory, run `node scripts/assemble-successor-native-php.mjs "$scratch" "$scratch/native-php-corpus.json" --repair` to count distinct cases. Replaying weak and strict PHP or moving an installation does not count the same case twice.

All twelve component archives matched the earlier release. Installed and relocated applications reproduced the outputs and loaded library hashes of the independently restored older archives. The repaired release now has evidence for all 270 distinct cases in this corpus.

## Nested records on Python, Ruby and Rust

Test four packages on each host: the ordinary and reviewed author routes, each with the full API and a result-only API. Each client asks its package manager for `nestedcheckedrecords` version `1.0.0`, prints the same projected field values before and after moving the application, and checks a value wider than a machine integer. A separate Rust program imports all eleven input functions: it must compile for a full package and fail with the missing-import diagnostic for a result-only package. A different compiler failure does not pass.

To exercise these clients against an authenticated **historical** upload without building Lean, supply CPython 3.11.18 and 3.12.16, Ruby 3.3.12 and Rust/Cargo 1.90.0 as for the recursive replay. Pick one route and API mode:

```sh
node scripts/rehearse-nested-portable-installs.mjs "$PRODUCT" reviewed result-only \
  "$scratch/nested-reviewed-result-only-control.json"
```

That command validates the clients, not the repaired package. The [repaired nested-record job](https://github.com/seanmorris/lean-bridge/actions/runs/48977392880/job/150641903880) built each selection twice. To reproduce the [independent installation receipt](portable-nested.json), reopen its four uploads:

```sh
node scripts/replay-candidate-portable-nested.mjs "$PRODUCT" 48977392880 150641903880 \
  "$scratch/nested-repaired.json" --repair-nested
```

The 16 independent installs cover CPython 3.11 and 3.12, MRI Ruby and Cargo. The 12 component archives matched the historical bytes, and independently running the repaired release established 30 distinct positions. The result-only packages earned no input coverage.

## PHP-Wasm in Node and Chromium

For the threaded Zend worker pair, the ordinary and reviewed workshop each run beside a separately compiled sidekick. The [reviewed interface](zend-worker-review.json) comes from the two [earlier reviewed releases](https://github.com/seanmorris/lean-bridge/actions/runs/48324889526/job/148377163382), not from a new ordinary build. The preflight reconstructs all three source trees before compiling the SDK. Run it from the repaired checkout using the verifier's script:

```sh
(cd "$PRODUCT" && node "$VERIFIER/scripts/run-candidate-zend-workers.mjs" --repair . --preflight)
```

The producer installs the author CLI and its task SDK, builds the three packages twice with caching off, and checks which CLI, author tree, SDK and package set each invocation used. Those checks alone do not establish what a downstream caller can do.

The [independent worker control](zend-worker-install-control.json) starts the downstream application with three npm dependencies: the two Lean components it calls and its chosen PHP interpreter. npm resolves their one shared Lean runtime. Composer resolves the two PHP APIs and their Brick Math dependency. The control exercises embedded PHP, Composer loading, Chromium and a callback failure on the installed application, moves it, and repeats all four checks. It uses the earlier release and does not count toward repaired coverage.

```sh
LEAN_BRIDGE_CHROMIUM=/usr/bin/chromium node scripts/replay-candidate-zend-workers.mjs \
  --install-control "$PHP_WASM_0_1_0_TARBALL" "$EARLIER_PRODUCT" "$scratch/zend-control.json"
```

The [repaired Zend worker job](https://github.com/seanmorris/lean-bridge/actions/runs/49036774655/job/150833393021) built the workshop, its reviewed counterpart and the sidekick twice. The [independent install receipt](zend-workers.json) covers **20 PHP-Wasm cases**. Both applications passed their embedded, Composer and Chromium calls, including callback failure and cleanup, before and after moving the installation. The repaired archives matched the earlier bytes. Reproduce using the repaired product checkout:

```sh
LEAN_BRIDGE_CHROMIUM=/usr/bin/chromium node scripts/replay-candidate-zend-workers.mjs \
  --repair 49036774655 150833393021 "$PHP_WASM_0_1_0_TARBALL" "$PRODUCT" "$scratch/zend-workers.json"
```

PHP-Wasm is a separate distribution from native Composer. Before building its runtime, check that the repaired checkout produces the original weak and strict PHP programs on both author routes for all six suites:

```sh
node scripts/check-repaired-php-wasm-inputs.mjs "$PRODUCT"
```

This checks the test and caller sources, including the embedded requests where the fixture uses request files. It does not execute the packages. Qualification requires two clean wasm32 builds, real calls in Node and Chromium, and a separate relocated install that requests only the public component and resolves its runtime and interpreter automatically.

For recursive callbacks, run `node scripts/replay-candidate-zend-recursive.mjs --repair "$PRODUCT" --preflight`. It reconstructs the two source trees from the repaired checkout and checks their reviewed interface, public callers and documentation against the [original recursive run](https://github.com/seanmorris/lean-bridge/actions/runs/48249962889/job/148117630959). Preflight is not an installed result. The repaired producer records four separate compiler calls; downstream qualification also requires independent npm and Composer installations and the unchanged Node and Chromium callers after relocation.

The [repaired job](https://github.com/seanmorris/lean-bridge/actions/runs/49039832605/job/150843319986) and [independent Node and Chromium installations](zend-recursive-installs.json) qualify **12 cases**: recursive parameters, results and both callback directions, plus nested-alias callback inputs and returns, on both author routes. Every client ran 1,130 checks, including 388 rejections. npm supplied the runtime transitively; Composer supplied the PHP dependency. The same applications ran after the original installation path was removed.

The [archive comparison](zend-recursive-package-delta.json) explains why the ZIP and tarball identities changed despite identical public behavior. On each route the PHP-header digest changed in the component manifest. Five other files carry the resulting component identity or manifest hash. All 22 runtime members, 62 other npm component members and 18 other Composer members are byte-identical, including the compiled extension. Reproduce the comparison with `node scripts/compare-recursive-zend-packages.mjs "$scratch/zend-delta.json"`.

To exercise the downstream installer with an earlier package, point it to the upstream `php-wasm@0.1.0` tarball and an empty output path. It verifies the interpreter tarball's integrity, compares the actual relocated PHP results with the original job, and labels the output as historical:

```sh
node scripts/check-successor-php-wasm-install.mjs --rehearse-repair aliases "$PRODUCT" \
  "$PHP_WASM_0_1_0_TARBALL" "$scratch/aliases-control.json"
```

The [repaired PHP-Wasm job](https://github.com/seanmorris/lean-bridge/actions/runs/48979317933/job/150648045627) and [independent install receipt](php-wasm-corpus-hosted.json) verify **270 distinct PHP-Wasm cases**. The API and component archives changed on both authoring routes in all six suites; the shared runtime and public results matched the earlier release. The relocated installs used only the component as a direct dependency. They exercised strict and weak PHP with both startup and lazy loading.

To reproduce the receipt, give the paired verifier a new output directory and at least 3 GiB of scratch space. It downloads each of the six ZIPs once, checks both original builds and runs the relocated installation from those same bytes. Its output separates changes to the delivered packages from changes to observable behavior.

```sh
node scripts/replay-repaired-php-wasm-pair.mjs --repair 48979317933 150648045627 \
  "$PRODUCT" "$PHP_WASM_0_1_0_TARBALL" "$scratch/repaired-php-wasm"
```

## Checked callbacks in C#, Java, Kotlin and native PHP

The `subtype` suite passes positive naturals through public callbacks and checks the enclosing return. The `fin` suite uses naturals with an upper bound. Each suite has two Lean authors, four unchanged consumer programs, and three distributions: Java and Kotlin share the same Maven artifact.

```sh
node scripts/run-candidate-managed-callback-fin.mjs "$PRODUCT" --preflight subtype --repair
node scripts/run-candidate-managed-callback-fin.mjs "$PRODUCT" --preflight fin --repair
```

Preflight compares the authors, executable consumer sources and parsed contracts with the earlier release. It does not build packages or run the acceptance calls. Each hosted qualification must build all three distributions twice and check the programs using those installed packages.

To test the independent installers on the earlier release, run one original package set at a time. Give each command a new output path. The NuGet client needs .NET 8 (`LEAN_BRIDGE_DOTNET`); Maven needs JDK 22, Kotlin 2.2 and the verified third-party Maven repository. The PHP verifier uses PHP 8.3.6 with Composer and FFI; an offline image can be selected by digest with `LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE`.

```sh
node scripts/rehearse-managed-refinement-installs.mjs "$EARLIER_PRODUCT" subtype ordinary nuget "$scratch/subtype-dotnet.json"
node scripts/rehearse-managed-refinement-installs.mjs "$EARLIER_PRODUCT" subtype ordinary maven "$scratch/subtype-jvm.json"
node scripts/rehearse-managed-refinement-installs.mjs "$EARLIER_PRODUCT" subtype ordinary php-native "$scratch/subtype-php.json"
```

The same commands accept `fin` and the `reviewed` route. Maven tests two public language clients; Composer repeats the PHP program in strict and weak modes. All three installers request only the component, then run the application from its relocated deployment. Historical results do not count toward the repaired release.

The [twelve historical install controls](managed-refinement-install-controls.json) cover all combinations above. The [repaired Subtype job](https://github.com/seanmorris/lean-bridge/actions/runs/48980126726/job/150650770423) passed. To reproduce its [independent verification of 24 installed cases](managed-callback-subtype.json), run:

```sh
node scripts/replay-candidate-managed-callback-fin.mjs "$PRODUCT" 48980126726 150650770423 \
  "$scratch/repaired-managed-subtype.json" subtype --repair
```

The verifier compares both independent builds, reinstalls the three named packages for each route, and checks the public results on all four hosts. It rejects a prior release's uploads even when that release's tests passed.

The [Fin callback run](https://github.com/seanmorris/lean-bridge/actions/runs/48981304640/job/150654582845) also passed. Its [independent receipt](managed-callback-fin.json) verifies 16 cases: bounded callback arguments and record fields on both routes across four hosts. Its Lean-produced closure return is not an example of a host supplying a bounded reply. To replay, use the same command with run `48981304640`, job `150654582845`, a new output path, and `fin --repair`.

### When the host returns an optional bounded number

Here the callback goes the other way: C#, Java, Kotlin or native PHP supplies an `Option (Fin n)` to Lean. The two original applications exercise eight valid outcomes and six invalid replies. Each invalid reply must prevent Lean's continuation from running, and the next valid call must still work.

The independent baseline installs resolve the component by package name: [NuGet](managed-option-fin-dotnet-install-control.json), [Maven for Java and Kotlin](managed-option-fin-jvm-install-control.json), and [Composer for weak and strict PHP](managed-option-fin-php-native-install-control.json). Each application runs before and after moving the installation. These baseline receipts alone do not qualify the repaired release.

The [repaired release job](https://github.com/seanmorris/lean-bridge/actions/runs/49079667680/job/150971579473) rebuilt each route twice. Independent [C#](managed-option-fin-dotnet-installs.json), [Java and Kotlin](managed-option-fin-jvm-installs.json), and [PHP](managed-option-fin-php-native-installs.json) installations reproduced both programs' results using the released packages. This qualifies eight host-to-Lean callback-result positions, not eight additional callback inputs.

Reconstruct the original handoffs from the pinned candidate checkout, using fresh output paths:

```sh
node scripts/replay-candidate-managed-option-fin.mjs "$ORIGINAL_CHECKOUT" "$RECEIPT" --stage "$STAGE"
node scripts/reinstall-managed-option-fin.mjs "$STAGE" "$GROUP" "$INSTALL_RECEIPT"
```

For the repaired producer, use `"$REPAIRED_CHECKOUT" "$RECEIPT" --repair 49079667680 150971579473 --stage "$STAGE"` as the replay script’s arguments, then run the same independent installer.

Choose `dotnet`, `jvm`, or `php-native` for the group. The independent clients use .NET SDK 8.0.424, JDK 22.0.2 and Kotlin 2.2.0, or PHP 8.3.6 with Composer. For JVM, supply the locked third-party Maven feed and the Java, javac, Maven and kotlinc tool paths. For PHP, set `LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE` to `sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3`.

## Installing the CPAN packages

The Perl worker fixture has two separately named modules, `LeanBridge::Workshop` and `LeanBridge::Peer`. The [reviewed Workshop contract](perl-worker-review.json) was recovered from both [original reviewed archives](https://github.com/seanmorris/lean-bridge/actions/runs/48318305631/job/148353640931). Reconstruct all three author trees and verify the public Perl callers before starting the four-ABI build:

```sh
node scripts/check-repaired-perl-worker-inputs.mjs "$PRODUCT"
```

The worker producer builds each author twice without caching, removes the author and build directories, and supplies only the archives and verified package metadata to the installer. It exercises prebuilt XS and XS-only compilation separately. A source preflight does not qualify either mode.

The separate stock CPAN consumer requests only `LeanBridge::Workshop` and `LeanBridge::Peer`. Their metadata must pull in one runtime, Future, IO::Async and its dependencies. The acceptance mirror serves unchanged archives in a network-isolated container. After removing the mirror and cache, it runs the three original callers, moves the application, and repeats both module load orders. It verifies the installed native payload and the XS operation independently. To rehearse one configuration with the earlier release:

```sh
node scripts/fetch-cpan-worker-dependencies.mjs "$scratch/upstream"
node scripts/stage-cpan-worker-applications.mjs "$EARLIER_PRODUCT" "$scratch/releases"
LEAN_BRIDGE_NATIVE_REPLAY_CPU=1 node scripts/reinstall-cpan-worker-application.mjs \
  "$scratch/releases" "$scratch/upstream" "$LEAN_BRIDGE_CPAN_TOOLCHAINS" \
  5.36.3-threaded prebuilt-only ordinary "$scratch/worker-install.json"
```

The third-party distributions' own test suites are skipped during installation. The acceptance checks run the actual application and error-policy tests against the installed modules. A rehearsal is not evidence for the repaired release.

The [repaired Perl job](https://github.com/seanmorris/lean-bridge/actions/runs/49037245110/job/150834927138) supplied the exact archives from six builds. Its [96 verified installation traces](perl-worker-producer.json) and the [16 separate stock CPAN applications](perl-worker-installs.json) establish **20 Perl cases**. Threaded and unthreaded Perl 5.36.3 and 5.38.2 each passed both author routes and both XS modes, before and after moving the install. The application ran the original object, callback, error, cancellation and cursor checks with one automatically resolved shared runtime. Repeating a case on another ABI does not count it twice.

For Tariff, each installation requests only `LeanBridge::TariffQuotes` from an offline CPAN mirror. Its package metadata selects the runtime. The installer runs the original field, host, incoming-callback and Ticket applications before and after moving the install. It tests threaded and unthreaded Perl 5.36.3 and 5.38.2, once with prebuilt XS and once compiling only the XS shim.

For owned records, the [earlier release control](perl-owned-record-control.json) contains 32 separate stock CPAN installations. Each application asks only for `LeanBridge::OwnedCheckedRecords`, then repeats the original caller after moving the installation. The full API exercises 202 checks, including callback recovery, reusable closures and transfer failures. The narrower, result-only API exercises nine. The control alone does not qualify the repaired release.

To reproduce these observations, point `EARLIER_CHECKOUT` at a clean checkout of `226b7fe8` and `PERL_PREFIXES` at the directory containing the four Perl toolchains. Use a fresh scratch directory on a filesystem with space for the hosted upload. The runner requires the pinned local Docker image, stock Debian `cpanm`, and GitHub access to read the original job and artifact. The application containers themselves have no network access.

```sh
scratch=$(mktemp -d)
export TMPDIR="$scratch"
node scripts/stage-perl-owned-records.mjs "$EARLIER_CHECKOUT" "$scratch/stage" --control
node scripts/reinstall-perl-owned-record-matrix.mjs "$scratch/stage" "$PERL_PREFIXES" "$scratch/runs" "$scratch/receipt.json"
```

On the repaired release, the [first build](https://github.com/seanmorris/lean-bridge/actions/runs/49051674374) and [second build](https://github.com/seanmorris/lean-bridge/actions/runs/49052147882) ran on separate runners. Their [first](perl-owned-record-first.json) and [second](perl-owned-record-second.json) receipts identify the same component and runtime archive bytes as the control on every route. The [32 fresh application installs](perl-owned-record-installs.json) selected those bytes by name and passed again after relocation. The prebuilt mode used the shipped XS library; fallback compiled only the XS glue. Neither mode rebuilt Lean.

These observations qualify **20 new Perl cases** across the two author routes: resource fields; checked-record parameters, results, fields and callback arguments/results; proof fields and callback arguments/results; and subtype fields. Four direct resource parameters/results already had separate evidence and are not counted again. A record containing a resource is not evidence that the callback accepts a resource directly. To repeat the repaired replay, use a checkout of `f3376a05` and replace `--control` with `first` or `second` in the staging command above.

The [hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/49024854729/job/150794872435) reproduced both releases and completed 32 installs. A separate consumer installed all 16 combinations and matched both hosted builds on every application result. The [verified receipt](perl-tariff.json) covers **24 Perl cases**: callbacks, closures and resources. It does not claim a separate case for each ABI or install mode.

```sh
export LEAN_BRIDGE_CPAN_TOOLCHAINS=/absolute/path/to/four-perl-prefixes
# Optional: a compatible, locally available Linux image for the independent consumer.
export LEAN_BRIDGE_TARIFF_REPLAY_IMAGE="$image"
node scripts/replay-candidate-perl-tariff.mjs --repair 49024854729 150794872435 \
  "$PRODUCT" "$scratch/perl-tariff.json"
```

The Perl application requests one module from an offline CPAN mirror. Stock `cpanm` must find its runtime dependency without the application naming it. Test both delivery modes: use the prebuilt XS module, or rebuild only the generated XS glue. Neither mode may rebuild the Lean payload.

The [four historical install controls](cpan-install-controls.json) exercise threaded and unthreaded Perl 5.36.3 and 5.38.2. They check the earlier packages against the same caller after moving its installed prefix. They do not qualify the repaired release.

The [repaired qualification](https://github.com/seanmorris/lean-bridge/actions/runs/48982489131/job/150658351825) built both releases on each Lean author route. All [48 independent installs](cpan-corpus-hosted.json) passed: three suites, two author routes, four Perl configurations and two delivery modes. They verify 256 payload positions and four distinct callable ownership positions. To replay run `48982489131`, job `150658351825`, set `LEAN_BRIDGE_CPAN_TOOLCHAINS` to the directory containing the four Perl installations. Use a host compatible with the shipped Linux payloads. If needed, set `LEAN_BRIDGE_PERL_RUNNER_JSON` to a JSON argument array for a compatible offline environment that mounts the package, verifier, scratch and toolchain directories at the same paths.

```sh
for suite in perl-callables perl-collections perl-structured-callables; do
  node scripts/replay-candidate-perl-callables.mjs --repair "$suite" "$RUN" "$JOB" \
    "$PRODUCT" "$scratch/$suite.json" || exit 1
done
node scripts/assemble-repaired-cpan-corpus.mjs --repair "$scratch" "$scratch/cpan-corpus-hosted.json"
```

Each replay compares the two original builds, independently installs the first build's archives for all 16 route/ABI/mode combinations, then compares the public results with the prior release. The combined receipt counts each public type position once, even when more than one suite exercises it.

The primitive callable client also passes a borrowed callback and invokes, closes and retries a returned closure. The verifier inspects those distinct exports in both built models and requires the same results from all relocated Perl installations. Those four positions are separate from the 256 payload positions.

## WIT/WASI SDK installations

**Recursive callbacks.** The [installer control](wit-recursive-install-control.json) reproduced the two archived SDKs from the earlier release. In an offline container, it compiled four public C applications per SDK, checked the C and C++ headers, and ran the clients before and after moving the SDK. It then put the other author's SDK at the original location and checked which six libraries the loader actually chose. The value client ran 8,546 checks per installation stage, the documentation example printed `branch(leaf(42))`, and the boundary client exercised six error cases. This control does not count as repaired-release coverage. To reproduce it, use an empty output path on a machine with the verifier's pinned stock Linux image:

```sh
node scripts/check-repaired-recursive-wit-upload.mjs --control "$scratch/earlier-recursive-wit.json"
```

The [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49031120733/job/150815101998) produced byte-identical SDKs and package receipts in two uncached builds per author. The [independent installs](wit-recursive-sdk.json) passed the same four public clients, library selections and boundary cases. These **12 installed positions** cover recursive arguments, returns and callbacks plus aliases at the callback boundary. They do not cover a recursive field inside a record. Omit `--control` in the command above and use a fresh output file to replay the repaired archives.

**Signatures and field types.** Eleven Wasmtime fixtures exercise 32 distinct positions, including closed generic signatures, fixed bounds, container fields, and callback arguments and replies. Their author and caller inputs can be checked without a build. The [closed-specialization installer control](wit-specialized-install-control.json) linked both original clients with stock pkg-config; each ran 2,021 checks before and after moving its SDK. To preflight the repaired sources and independently replay the earlier archives:

```sh
node scripts/qualify-successor-wit-specializations.mjs --repair "$PRODUCT" "$PRODUCT" --preflight specialized-wit
node scripts/check-repaired-wit-site-upload.mjs --control specialized-wit "$scratch/earlier-specialized-wit.json"
```

For fixed bounds, the [earlier installer control](wit-fixed-fin-install-control.json) runs two distinct programs against each SDK. The original caller checks 2,027 cases, including 1,013 rejected inputs. The boundary caller adds 14 checks, including a bound wider than 64 bits. Use `fixed-fin-wit` in place of `specialized-wit` above to repeat it.

The [alias-field installer control](wit-aliases-install-control.json) covers 27 aliases through 2,653 calls, including 43 rejections on each author route. The same caller and library selections survived relocation and replacement of the original SDK. To repeat the historical control, select `fields-wit-aliases`.

The [repaired alias-field job](https://github.com/seanmorris/lean-bridge/actions/runs/49035935201/job/150830672391) and [independent installed clients](wit-sites-aliases.json) reproduced those results in stock Wasmtime. This verifies two record-field positions, one for each author route.

The [list-field job](https://github.com/seanmorris/lean-bridge/actions/runs/49037797764/job/150836703339) and [independent Wasmtime installs](wit-sites-lists.json) verify two more positions: lists in record fields, on each author route. Each client exercised 19 primitive element types, made 2,651 calls, rejected 60 invalid calls, and kept its copied values after closing the session. The checks passed at the installed path, after relocation, and with another valid SDK occupying the old path.

The [variant-field job](https://github.com/seanmorris/lean-bridge/actions/runs/49038808566/job/150839998039) and [installed Wasmtime clients](wit-sites-variants.json) verify record fields containing variants on both routes. The client exercised 281 constructors, including a 257-case variant, and rejected 53 invalid calls in each installation stage.

The [Subtype job](https://github.com/seanmorris/lean-bridge/actions/runs/49039745289/job/150843038770) and [independent Wasmtime installs](wit-sites-subtype.json) verify direct Subtype arguments and results on both author routes. Each client ran 9,262 checks, including 1,042 rejections and 12 snapshot controls, at the installed path, after relocation, and with a different SDK at the original path. Callback and record-field positions are separate.

The [Subtype callback build](https://github.com/seanmorris/lean-bridge/actions/runs/49042907425/job/150853330339) and [installed Wasmtime callers](wit-sites-subtype-callback.json) qualify callback parameters and results on both author routes. Each caller passed 26 checks at installation, after moving the SDK, and with a different SDK at the old location. The [earlier installer control](wit-subtype-callback-install-control.json) exercises the same behavior.

The [repaired fixed-Fin build](https://github.com/seanmorris/lean-bridge/actions/runs/49032590342/job/150819863921) and its [independent installations](wit-sites-fixed-fin.json) reproduced both programs' results on both author routes. This qualifies **four direct parameter and result positions**. Callback inputs, callback replies and record fields require their own applications.

The [bounded record-field build](https://github.com/seanmorris/lean-bridge/actions/runs/49041338255/job/150848225559) and [fresh Wasmtime installs](wit-sites-fin-field.json) verify two field positions. Both author routes produced `fin-record-ok:2056` in all three installation stages, including after replacing the old SDK path.

The [bounded callback-input build](https://github.com/seanmorris/lean-bridge/actions/runs/49043546422/job/150855362286) and [installed Wasmtime results](wit-sites-fin-callback.json) reproduce the [original client control](wit-fin-callback-install-control.json): 18 checks per installation stage on each author route. This covers the two callback **parameter** positions; it does not cover bounded values returned by a callback.

Returning a bounded value from a callback is a separate [build](https://github.com/seanmorris/lean-bridge/actions/runs/49045005518/job/150860152209) and [installed application](wit-sites-fin-reply.json). The fresh ordinary and reviewed clients reproduced the [original reply sequence](wit-fin-reply-install-control.json) after moving the SDK and replacing its old path. That verifies the two callback result positions.

For [recursive fields](https://github.com/seanmorris/lean-bridge/actions/runs/49045573206/job/150862033497), both [repaired SDK installations](wit-sites-recursive-field.json) matched the [earlier control](wit-recursive-field-install-control.json). Each recovered a branch with two children and retained the leaf value 73 after relocation. This verifies one record-field position per author route.

The [specialization job](https://github.com/seanmorris/lean-bridge/actions/runs/49032078697/job/150818193626) produced both repaired SDKs in independent uncached builds. The [freshly linked applications](wit-sites-specialized.json) passed the same 2,021 checks, including attempting to call unavailable generic names. That qualifies **six signature positions**: generic, implicit, and instance arguments, each on the ordinary and reviewed route.

For Python, Ruby and Rust the install check requests `specialized` by name. The [ordinary](portable-specializations-ordinary-source-control.json) and [reviewed](portable-specializations-reviewed-ir-control.json) historical controls exercise the same component on CPython 3.11 and 3.12, MRI and Rust, both before and after relocation. Cargo must accept the specialized calls, reject four uninstantiated names, then accept the valid control again. Each interpreter runs 2,020 original checks and the Rust application runs 2,011; a separate program tests boundary values. Interpreter versions and repeat runs are controls, not additional signature positions.

The [portable](https://github.com/seanmorris/lean-bridge/actions/runs/49044226171) and [managed](https://github.com/seanmorris/lean-bridge/actions/runs/49044579584) build jobs retain a separate upload per author route. Each upload includes both real, uncached compiler results, the reviewed inputs where applicable, and the releases selected by the original callers. To reproduce the comparison with an earlier package, run the following for each author route (`ordinary-source` or `reviewed-ir`):

```sh
node scripts/rehearse-portable-specializations.mjs "$EARLIER_PRODUCT" "$route" "$scratch/control-$route.json" portable
node scripts/replay-candidate-native-specializations.mjs --repair "$PRODUCT" \
  49044226171 150857582056 "$scratch/repaired-portable.json" portable
```

The second command replays both routes; run it once. The [repaired portable applications](portable-specializations.json) selected the exact wheel, gem and crate by name, passed their original and boundary checks after relocation, and matched the historical controls. This verifies 18 signatures: generic, implicit and instance arguments for each language on each author route.

Select `managed` for Java, Kotlin and C#, with the JDK, Maven feed, Kotlin compiler and .NET SDK described in the ownership section. For that replay, use run `49044579584` and job `150858754178`. C# uses the ICU-equipped runtime image from the NuGet ownership controls. Set `LEAN_BRIDGE_SPECIALIZATION_NUGET_IMAGE` to an immutable, locally available image ID to select another compatible .NET execution environment.

The [repaired managed applications](managed-specializations.json) and the [ordinary](managed-specializations-ordinary-source-control.json) and [reviewed](managed-specializations-reviewed-ir-control.json) controls verified 18 more signatures. Each Maven application requested only the component by coordinate; each C# application used one NuGet package reference. The original and boundary programs both ran in an offline runtime-only deployment, before and after it moved. Their outputs distinguish the four unavailable generic names, a rejected negative natural number, and an accepted value wider than 128 bits.

The WIT consumer compiles a C application against the shipped Wasmtime SDK using `pkg-config`. At runtime, neither the Lean compiler nor the original source project is present. The check moves the executable and its SDK together, then installs the other author's SDK at the now-vacant path. At each location, the program must return the expected values and the loader must select all six libraries from the intended SDK.

Run the inexpensive input check before building. It reconstructs eight authors for four suites: primitive callbacks, structured callbacks, compound values, and collections.

```sh
node scripts/check-repaired-wit-inputs.mjs "$PRODUCT"
```

The structured caller uses resource names derived from the actual compiled binding model. Preflight checks its source templates; the build regenerates and checks the complete C program. The repaired qualification runs one suite at a time, with two independent, cache-disabled builds per suite.

The [independent historical controls](wit-sdk-install-controls.json) cover all four suites and both authors. The verifier sends only the two verified SDKs, the public callers and the checker to the standalone consumer. To use a compatible, network-disabled Docker toolchain, set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to its local image ID (full SHA-256). Otherwise the local system must provide the SDK's glibc floor, a C compiler, pkg-config, readelf, and Python 3.

```sh
node scripts/check-successor-wit-upload.mjs wit-callables "$scratch/wit-callables-control.json" --unified --rehearse
```

All four suites in the [repaired WIT run](https://github.com/seanmorris/lean-bridge/actions/runs/48984723247) passed. The [independent receipt](wit-sdk.json) verifies **264 distinct installed cases**. All eight SDK archives matched their earlier counterparts. Independent C clients produced the same results at all three locations, including when the old path held the other author's SDK.

To replay the four original uploads, run the check for each suite and combine the receipts. The verifier requires its first-attempt job, original job log, archive ID, size and digest.

```sh
for suite in wit-callables wit-structured-callables wit-compounds wit-collections; do
  node scripts/check-successor-wit-upload.mjs "$suite" "$scratch/$suite.json" --repair || exit 1
done
node scripts/assemble-repaired-wit-sdk.mjs --repair "$scratch" "$scratch/wit-sdk.json"
```


## Shop and Telemetry: executable Lean oracles

The two oracle applications below use a different set of packages from the C/C++ collections and compounds. See [the native value installs](#c-and-c-collections-and-compounds) for those SDKs.

Shop calculates prices; Telemetry processes readings. Each library has a Lean program that computes the expected answers independently of its downstream clients. The native qualification builds its C, C++, Python and Ruby packages together twice, then runs the public clients without a Lean compiler. C and C++ use both pkg-config and CMake. The two libraries exercise the same contracts on different inputs.

To check the inputs before reserving a runner, run the following for each library and authoring route. This reconstructs the author project and checks its source tree, public callers, Lean oracle inputs and case list. It does not count as an installed test:

```sh
for library in shop telemetry; do
  for route in ordinary-source reviewed-ir; do
    node scripts/check-repaired-native-oracle-inputs.mjs "$PRODUCT" "$library" "$route" || exit 1
  done
done
```


The [historical native install controls](native-oracle-controls.json) include eight clean C/C++ SDK installs. Every application passed using pkg-config and CMake, including after moving the install and putting libraries back at the old path. The C loader had to select all six libraries from the moved SDK; the C++ loader had to select all four. The verifier checks the returned values and errors against the original Lean-oracle results. These controls do not qualify the repaired release.

To repeat the controls, set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the local image ID for a compatible compiler container or run on a compatible host. A container gets the released SDK, original caller and its header; it runs without network access or a mounted checkout.

```sh
for library in shop telemetry; do
  for route in ordinary-source reviewed-ir; do
    node scripts/check-successor-native-oracle-upload.mjs "$library" "$route" \
      "$scratch/$library-$route-control.json" --rehearse-repair || exit 1
  done
done
node scripts/assemble-repaired-native-oracles.mjs --controls "$scratch" "$scratch/controls.json"
```

The [Python and Ruby install controls](scripted-oracle-install-controls.json) cover the same four uploads. Stock pip and RubyGems installed each component by name, from an offline feed. The applications ran before and after relocation on CPython 3.11.18, CPython 3.12.16, and MRI 3.3.12. Each ran 62 cases, including 20 expected input errors. To repeat them, set `LEAN_BRIDGE_COLLECTION_PYTHONS` to a JSON array of the two absolute Python paths, `LEAN_BRIDGE_RUBY` and `LEAN_BRIDGE_GEM` to their absolute paths. Use a host compatible with the Linux packages (glibc 2.38 or newer for the wheels). A compatible offline environment can be selected with `LEAN_BRIDGE_SCRIPTING_RUNNER_JSON` (a JSON argument array). In the loop above, use `--rehearse-scripting` and name each new file `$library-$route.json`; assemble with `--script-controls`.

For the repaired packages, use `--repair` for both commands with the native and scripting tools configured. Each producer upload contains all four languages. A position counts only when the installed applications for both Shop and Telemetry pass on the same authoring route. No historical rehearsal counts toward that total.

A finished job's archive can be reinstalled while the other jobs are still queued. The assembler checks the first-attempt run, all four job results and all four uploads again before writing a combined receipt. A single Shop or Telemetry job cannot qualify a position on its own.

All four jobs in the [repaired Shop and Telemetry run](https://github.com/seanmorris/lean-bridge/actions/runs/48998778839) passed. The [paired install receipt](native-oracles.json) records 328 cases witnessed by both applications across C, C++, Python and Ruby. Of those, 312 had already passed on the repaired release. The **16 new cases** are Boolean, integer, natural-number and string record fields in Python and Ruby, on both authoring routes.

## Installing collection fields

The [NuGet collections run](https://github.com/seanmorris/lean-bridge/actions/runs/49001773476/job/150719971800) built both authoring routes twice. The [independent receipt](dotnet-collections.json) records a fresh restore by package name for each route. The verifier compared NuGet's selected archive with the original, removed the restore tree, then ran the public C# client before and after moving the deployment. It supplied only the application and the .NET 8.0.30 shared framework to an offline container; no SDK or author sources were present. Each execution made 3,364 calls, including 57 expected rejections. Of the 42 field cases, two array fields were already verified, leaving **40 new cases**.

Use a compatible, immutable Docker image with glibc 2.38 or later and ICU. Set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to its local SHA-256 image ID and `LEAN_BRIDGE_DOTNET` to the .NET 8.0.424 executable. From the verifier checkout:

```sh
node scripts/rehearse-collection-install.mjs dotnet "$scratch/dotnet-control.json"
node scripts/replay-successor-collection-fields.mjs --repair dotnet 49001773476 150719971800 \
  "$PRODUCT" "$scratch/dotnet-collections.json"
```

The first command verifies the [earlier packages as controls](dotnet-collections-control.json). Only the second can establish results for the repaired release.

The other hosts use the same two commands with the corresponding host name and original run and job IDs. Their controls deliberately exercise package-manager behavior that the original hosted suite alone does not establish:

| Host | Verified install |
| --- | --- |
| [Rust](rust-collections-control.json) | Cargo 1.90.0 resolves only `collections-api=1.0.0` as the client's direct dependency in a closed registry. Its lockfile identifies the component and every transitive dependency by checksum. After removing the registry and build tree, both the original consumer and the documentation example run before and after relocation. |
| [Ruby](ruby-collections-control.json) | RubyGems installs `collections-api=1.0.0` by name. The original MRI 3.3.12 application identifies the four loaded libraries inside the selected gem and checks the same public results again from the moved installation. |
| [Python](python-collections-control.json) | pip installs `collections-api==1.0.0` by name. Python 3.11.18 is tested twice, with `typing_extensions` 4.6.0 and 4.16.0; Python 3.12.16 selects no backport. All three configurations reproduce the full hosted output before and after moving the virtual environment. |

Set `LEAN_BRIDGE_CARGO` and `LEAN_BRIDGE_RUSTC` to the Rust toolchain executables. Python and Ruby use the interpreter settings described in [Shop and Telemetry](#shop-and-telemetry-executable-lean-oracles), including the offline typing wheels. Supply a fresh output path for each command.

The [repaired Cargo run](https://github.com/seanmorris/lean-bridge/actions/runs/49002523842/job/150722383406) passed on its first attempt. The [independent registry replay](rust-collections.json) verified both crates and their dependency checksums. Each invocation of the original Rust client made 3,274 calls with 12 expected rejections; the documentation example printed the original input array and the record value `42` from each location. The two crates establish **40 new Rust field cases** beyond the two already-verified array fields. To repeat this check, use host `rust`, run `49002523842`, and job `150722383406`.

The [repaired RubyGems run](https://github.com/seanmorris/lean-bridge/actions/runs/49003388604/job/150725174503) passed on its first attempt. The [independent gem installs](ruby-collections.json) reproduced 3,225 calls and 118 expected rejections for each route before and after relocation. They add **32 new Ruby field cases**; the Boolean, integer, natural-number, string and array fields already had evidence on both routes. Use host `ruby`, run `49003388604`, and job `150725174503` to repeat the check.

The [repaired Python run](https://github.com/seanmorris/lean-bridge/actions/runs/49003981595/job/150727085929) also passed. The [independent pip installs](python-collections.json) reproduced 3,225 calls and 119 expected rejections before and after relocation for each author route. Both supported backport versions on Python 3.11 and the no-backport install on Python 3.12 produced the same results. That adds **32 Python field cases** after excluding the same ten previously verified fields.

## C and C++ collections and compounds

The [eight native installer controls](native-value-install-controls.json) used the exact collections and compounds SDKs built for the earlier release. For each suite and author route, the C11 and C++20 applications compiled and linked with the unmodified pkg-config flags and CMake package configuration. Each executable ran after moving the SDK and again with the old prefix reoccupied. The loader still selected the libraries from the moved SDK. Collections also reported the paths from the running application. The verifier resolves those paths before comparing operation counts.

To repeat the controls, use the compatible compiler host or the offline `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` described above. These controls do not count as repaired installations.

```sh
for suite in collections compounds; do
  node scripts/check-successor-native-values-upload.mjs "$suite" "$scratch/$suite.json" --rehearse-repair || exit 1
done
node scripts/assemble-repaired-native-values.mjs --controls "$scratch" "$scratch/native-value-controls.json"
```

The [repaired producer](https://github.com/seanmorris/lean-bridge/commit/62c094a27838126e24627b35b3dd2b269e7f3fae) preflights the two authored source trees and original public callers, then builds each release twice with caching off. After the two hosted suites pass, use fresh output paths and `--repair` in place of `--rehearse-repair` and `--controls`. Only installed positions with the original values, error cases, and loader behavior qualify.

The [collections](https://github.com/seanmorris/lean-bridge/actions/runs/48995072508/job/150698209271) and [compounds](https://github.com/seanmorris/lean-bridge/actions/runs/48995072508/job/150698209482) jobs passed. The [independent replay](native-values.json) installed eight SDKs and linked each caller with both pkg-config and CMake. Collections covered 84 positions and compounds covered 40. Four array fields occur in both suites, leaving 120 distinct positions. Earlier repaired-release installs had already covered 24 option, result and tuple parameters and returns. This replay therefore adds **96 cases** to the matrix.

## C and C++ nested records

The [alias-field build](https://github.com/seanmorris/lean-bridge/actions/runs/49031425941/job/150816095642) and its [independent installed clients](native-sites-aliases.json) cover aliases inside records. On each author route, the C client passed 720 checks and C++ passed 366; both still used the moved libraries when a working SDK occupied the original path. These are four field positions, separate from aliases passed through callbacks.

The [list-field build](https://github.com/seanmorris/lean-bridge/actions/runs/49032377902/job/150819166704) and [installed clients](native-sites-lists.json) verify list-valued record fields in C and C++ on both author routes. The original C and C++ programs completed 31,077 and 30,942 checks respectively. Independent pkg-config and CMake installations reproduced the original results after relocation, including with another SDK at the original path. This adds four field positions; it does not count callback arguments or results.

The [C/C++ nested-record job](https://github.com/seanmorris/lean-bridge/actions/runs/49026836366/job/150801243375) produced four SDKs from two uncached builds on each author route. A [separate stock installation](native-sites-nested-records.json) linked each original caller with pkg-config and CMake, moved the SDK, and reoccupied the old prefix. Both executables still loaded the moved libraries. On each route the C caller passed 3,369 checks and the C++ caller passed 3,884. This qualifies **20 installed positions**: checked-record parameters, returns and fields, fixed-bound fields and proof-erased fields in C and C++. To repeat, use the independent Linux image described below and a new output file:

```sh
node scripts/check-repaired-native-site-upload.mjs nested-records 49026836366 150801243375 "$scratch/nested-records.json"
```

## C and C++ closed specializations

The [specialization job](https://github.com/seanmorris/lean-bridge/actions/runs/49028087530/job/150805299381) built C and C++ SDKs for three kinds of closed signatures: generic, implicit-argument and instance-argument. In the [independent install](native-sites-specializations.json), the C program ran 2,016 checks and C++ ran 2,011 per author route. Each compiler also refused four unsupported names and compiled a valid caller afterward. The public results and the libraries selected after relocation match both hosted builds. This adds **12 installed positions**.

## C and C++ scalar Subtypes

The [scalar Subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/49029205600/job/150808893170) qualifies direct parameters and returns on both author routes in C and C++. The [four independent SDK installs](native-sites-subtype-scalar.json) passed 4,049 checks in each C application and 4,047 in each C++ application, with the moved SDK selected even after reoccupying its old prefix. These **eight positions** do not cover a Subtype inside a record.

For a Subtype **inside a record**, the [field build](https://github.com/seanmorris/lean-bridge/actions/runs/49030371040/job/150812672540) and its [independent installations](native-sites-subtype-field.json) passed 3,714 C checks and 1,314 C++ checks on each author route. These are four field positions, separate from the eight scalar Subtype positions above.

## Fixed bounds in C and C++

The [fixed-Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/49030089952/job/150811768312) covers bounded natural numbers as direct arguments and return values. The [independent install](native-sites-fixed-fin.json) exercised both the C and C++ SDKs from each author route, including after moving the installation and putting another SDK at the old location. These eight cases do not include callbacks or record fields.

The separate [callback-input run](https://github.com/seanmorris/lean-bridge/actions/runs/49034543396/job/150826167252) and [installed SDK receipt](native-sites-fin-callback-input.json) verify bounded numbers passed *to* C and C++ callbacks. On both author routes the C program passed 266 checks and the C++ program passed 260, including after relocation. These four argument positions do not establish what the callback may return.

The [callback-result run](https://github.com/seanmorris/lean-bridge/actions/runs/49038449393/job/150838815283) and [four independent C and C++ installs](native-sites-fin-callback-reply.json) cover the return direction. The public clients accepted valid and absent replies, rejected out-of-bound values without running the continuation, and recovered for the next call. Both author routes passed after relocation.

The [recursive-field build](https://github.com/seanmorris/lean-bridge/actions/runs/49041969703/job/150850276960) and [C and C++ installs](native-sites-recursive-field.json) verify a record containing a recursive tree on both author routes. Both clients exercised a leaf and an empty branch, rejected a negative nested natural without changing the output, recovered on the next call, and checked ownership of the children. These are four field positions, separate from recursive function or callback arguments.

## Borrowed callbacks and returned closures

The [direct-call receipt](direct-callable-sites.json) verifies two different operations: passing a callback borrowed for the duration of a call, and receiving an owned closure that the consumer can invoke and dispose. The eleven consumer profiles cover JavaScript and TypeScript in Node, browser JavaScript, React, browser workers, C#, Java, Kotlin, Rust, Ruby and Python. Both Lean author routes are exercised. The public callers and results match the earlier release, including a strict TypeScript client compiled and run again after installation by name.

To reproduce the 44 cases, start with an empty scratch directory. This reopens six existing repaired-release uploads one at a time. It does not rebuild the Lean packages or schedule another CI run.

```sh
for key in npm-corpus jvm-corpus cargo-corpus nuget-corpus pypi-corpus rubygems-corpus; do
  node scripts/replay-successor-direct-call-sites.mjs --repair "$key" "$PRODUCT" "$scratch/$key.json" || exit 1
done
node scripts/assemble-successor-direct-call-sites.mjs --repair "$scratch" "$scratch/direct-callable-sites.json"
```


## Application functions in the installed C, C++ and Wasmtime SDKs

**C and C++ package checks.** The native installer also supports nested checked records, closed specializations, subtypes in arguments and record fields, aliases, lists, fixed Fin values, Fin callback arguments and replies, and recursive record fields. Each suite has an ordinary Lean project, a reviewed project, and a public application in each language. Preflight checks those inputs without compiling. The hosted run builds the projects twice without caching. The independent installer consumes the uploaded packages with no Lean checkout in its compiler container.

```sh
node scripts/qualify-successor-native-nested.mjs "$PRODUCT" --preflight nested-records --repair
# Use an immutable downstream toolchain image and a new output filename.
LEAN_BRIDGE_NATIVE_REPLAY_IMAGE="$image" node scripts/check-repaired-native-site-upload.mjs \
  nested-records "$run" "$job" "$scratch/nested-records.json"
```

For an installer-only control, replace `nested-records "$run" "$job"` with `--control nested-records`. This runs the earlier archives and cannot qualify the current candidate.

**Recursive C and C++ values.** The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49023388464/job/150790099865) reproduced four SDKs from ordinary and reviewed sources. The [independent offline installations](native-recursive-sdk.json) compiled the same public callers with pkg-config and CMake. C ran 10,207 checks and C++ ran 14,073 per caller execution, including recursive arguments, results and callbacks. After moving each installation, the applications selected the moved libraries even when the old path contained another copy. These installations qualify 24 recursive and alias positions, not a recursive record field.

```sh
# Use an immutable downstream Linux image with node, cc, c++, cmake, pkg-config and readelf.
LEAN_BRIDGE_NATIVE_REPLAY_IMAGE="$image" node scripts/check-successor-recursive-sdk-upload.mjs \
  --repair "$scratch/recursive-native-sdk.json"
```

The repaired product contains the original native function application test and its public C and C++ callers. The verifier checks the producer, schema, fixture and installation helper identities, then regenerates both Lean author trees before building. To run that preflight without invoking the compiler:

```sh
node scripts/qualify-successor-native-functions.mjs --repair "$PRODUCT" --preflight
```

The hosted test builds each of the six SDKs twice with caching disabled. The stock applications forward functions, recover from a failed call, exchange two distinct Tickets and release their ownership. Both CMake and pkg-config binaries must produce the same output after moving the SDK and after placing another SDK at its former location.

Two sets of downstream callers reuse the same SDKs. The [application controls](native-functions-install-controls.json) build the original public applications with both stock discovery methods. The [field controls](native-tariff-field-controls.json) compile a different caller that uses functions stored in Tariff fields. Across the earlier SDKs its 12 trials reproduced the hosted output, library selection, loader search paths and error recovery. The executable digests may differ between the hosted and independent compilers; each executable must remain unchanged through its own relocation. These historical controls do not qualify a repaired package.

The [repaired native job](https://github.com/seanmorris/lean-bridge/actions/runs/49011708355/job/150752315640) passed. Each route reproduced the earlier SDK archive and runtime bytes on all three hosts. The [independently installed function callers](native-functions.json) qualify 30 distinct higher-order function and Ticket callback positions. To repeat the checks, run both verifiers under a compatible offline native consumer image:

```sh
node scripts/check-successor-native-functions-upload.mjs --repair "$RUN" "$JOB" "$scratch/native-functions.json"
node scripts/reinstall-native-tariff-fields.mjs --repair "$scratch/native-functions.json" "$scratch/native-tariff-fields.json"
```

The [repaired Tariff field receipt](native-tariff-fields.json) qualifies 30 additional positions. For both independent builds, a separate consumer installed each of the six SDKs and linked the field caller with CMake and pkg-config. The same binaries still found the intended libraries and produced the expected output after moving the SDK and after putting a different SDK at its old path. Repeating a build, linker or move does not add positions.

## Recursive C# values and nested aliases

The [C# job](https://github.com/seanmorris/lean-bridge/actions/runs/49049728309/job/150875617735) builds the ordinary and reviewed Lean projects twice with caching disabled. Its original application exercises recursive inputs, outputs and callbacks, distinguishes a nested alias from its plain counterpart, and compiles ten invalid C# programs to check that the installed DLL rejects them. A recursive field is a different case; this batch does not cover it.

The independent consumer requests only `Lean.Structured` version 1.0.0 from an offline NuGet feed. It checks the resolved assembly and four native libraries, removes the project and package cache, then runs the deployed application in an SDK-free container before and after moving it. The [historical installer control](nuget-recursive-install-control.json) recorded 15 recursive public checks, five cold-start checks and 274,237 acyclic checks at each location on each route. It does not count as current-product evidence.

```sh
node scripts/replay-candidate-dotnet-recursive.mjs "$PRODUCT" "$scratch/nuget-recursive.json" --repair
```

Set `LEAN_BRIDGE_DOTNET` to the .NET 8.0.424 host and `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the pinned runtime image used by the control. To reproduce the historical control, select the `226b7fe8` checkout, pass `--control` instead, and use a fresh output file.

The [current NuGet installations](nuget-recursive-installs.json) reproduced the exact package archive and assembly for each author route. The same public, cold-start and acyclic checks passed after relocation. This qualifies **12 cases**: four recursive positions and two nested-alias callback positions on each route.

## Recursive Java and Kotlin callbacks

The separate recursive Maven job builds the original ordinary and reviewed authors twice at distinct paths on the repaired product. Run its fixture checks from that product checkout:

```sh
for route in ordinary reviewed; do
  node "$VERIFIER/scripts/run-candidate-jvm-recursive.mjs" --repair "$PWD" "$route" --preflight || exit 1
done
```

The repaired job authenticates the third-party Maven feed before building. The downstream application names only the published component. The recursive and nested-alias positions need installed caller evidence; preflight and matching author builds do not count them.

The independent installer resolves the component in an empty Maven project, compiles the original Java and Kotlin clients against that classpath, and checks the source locations of rejected recursive calls. Only the class files, resolved JARs and a `java.base` runtime enter the offline execution container. It runs the guide, the recursive caller and the structured-value program, moves the application, and runs all three again. To rehearse the installer against the historical archives, use the pinned JDK, Kotlin compiler and Maven feed described above:

```sh
node scripts/replay-candidate-jvm-recursive.mjs --install-control "$EARLIER_PRODUCT" "$scratch/jvm-control.json"
```

The [repaired Java/Kotlin build](https://github.com/seanmorris/lean-bridge/actions/runs/49041337721/job/150848223931) and [independent Maven installs](jvm-recursive-installs.json) verify **24 cases**: 16 recursive function and callback positions, and eight nested-alias callback positions. The JAR and POM from each route matched its historical counterpart byte-for-byte. In a JRE without a compiler, the original Java client passed 661 recursive checks and the Kotlin client passed 658, both before and after relocation. Their structured-value suites also reproduced 257,978 and 177,270 checks respectively. Both compilers rejected the invalid alias callback at its original source location.

```sh
node scripts/replay-candidate-jvm-recursive.mjs --install-repaired \
  f52e24c246538d4bb70c0d1b602bf8166332c32e 49041337721 150848223931 \
  "$PRODUCT" "$scratch/jvm-repaired.json"
```

## Nested checked records in Java and Kotlin

All four packages identify themselves as `org.leanbridge:nestedcheckedrecords:1.0.0`, but each combination of author route and API mode has a different JAR. Use a fresh Maven repository for each one. The full API accepts, returns and nests checked records; the result-only API verifies that a caller can read a checked value without exposing its proof.

The [four historical build controls](nested-maven-build-controls/) were recovered from the [original Java/Kotlin run](https://github.com/seanmorris/lean-bridge/actions/runs/48065594161/job/147474663349). They retain the exact compiler inputs and JAR/POM identities, both caller hashes and their output. Run these from the verifier checkout:

```sh
node scripts/collect-nested-maven-controls.mjs "$EMPTY_RECEIPT_DIR"
node scripts/check-nested-maven-authors.mjs "$REPAIRED_CHECKOUT"
```

The repaired author preflight matched all four source trees and all eight callers. It does not credit an installed case. The repaired CI lane builds each selection twice with caching disabled, checks the packages and both compiled clients, and retains the two build observations beside their installed, relocated and source-free results.

For the independent install, supply the pinned Java 22, Kotlin 2.2.0 and Maven tools, the 460-file third-party Maven feed and the compiler-free JRE container used by the other JVM replays. A single command checks both languages on one route:

```sh
node scripts/reinstall-nested-maven.mjs --control "$ORIGINAL_PRODUCT" "$EMPTY_RECEIPT_DIR" ordinary-full
```

The [eight historical Maven installs](nested-maven-stock-controls.json) resolved only the application coordinate and exercised the original Java and Kotlin callers before and after relocation. The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49090057693/job/151004311467) passed and retained four separate uploads. Use `--repair "$REPAIRED_CHECKOUT" "$EMPTY_RECEIPT_DIR" ordinary-full 49090057693 151004311467` for a repaired route. Once all four complete, run `node scripts/archive-stock-nested-maven.mjs --repair "$EMPTY_RECEIPT_DIR" "$NEW_RECEIPT"` to compare the two sets of applications.

The [repaired installations](nested-maven-stock-installs.json) reproduced the historical callers’ outputs with only the published coordinate in each consumer POM. Across Java and Kotlin and both author routes, the callers verify four properties: a checked record works as an argument, return value and nested field, and the proof field is erased. These add 16 distinct cases. The four bounded-number fields in the same packages were already verified and do not count again.

The verifier reopens the exact JAR and POM, checks the public constructors with `javap`, and checks the recorded Java and Kotlin programs and field observations. The installer then resolves the component separately for Java and Kotlin, compiles the unchanged callers against that classpath, removes their sources, and executes each in the isolated JRE before and after moving the application. Append `--inspect-only` to examine the hosted evidence without claiming a fresh install.

## Java and Kotlin host workers

The repaired Maven producer runs the original offline-installed CLI and the original Java and Kotlin clients twice. Each pass builds three packages: the ordinary author project, a reviewed version of the same public API, and a second component with different behavior. It records the six CLI responses' cache policies, source and output directories, and the receipts found at those output paths. The comparison requires twelve distinct directories and the original reviewed API fingerprint. A rejected reviewed API must still fail without producing a package. To preflight the 22 pinned CLI, fixture and caller inputs, run `node scripts/run-candidate-jvm-workers.mjs --repair "$PRODUCT" --preflight`. Preflight does not qualify any worker position.

The [JVM build receipt](jvm-worker-builds.json) authenticates [all four uploads](https://github.com/seanmorris/lean-bridge/actions/runs/49015229304/job/150763652839). Both passes reproduced the original ordinary, reviewed and peer JARs and POMs, public interfaces, native library identities and hosted consumer results. To repeat the independent application, use `node scripts/run-candidate-jvm-worker-delivery.mjs --repair "$PRODUCT" "$scratch/installs.json" "$scratch/jvm-worker-builds.json"`. The application resolves its published coordinates offline and copies the resolved graph before removing its Maven cache and source project. It runs the same compiled classes before and after moving the deployment.

The [cursor interface check](jvm-worker-cursor-interfaces.json) reopens the ordinary and reviewed JARs and examines the Java publisher, Kotlin flow and their Lean open/next/close operations. Run `node scripts/inspect-repaired-jvm-worker-cursors.mjs "$PRODUCT" "$scratch/cursors.json"` to repeat it. Checking these declarations alone does not establish that an installed client observed an item, an error, cancellation or end-of-stream.

The [independent repaired installations](jvm-worker-installs.json) add 40 positions across Java and Kotlin: 16 host-object positions, 20 effect, error, task and cancellation signatures, and four async-iterator signatures. Each author route used two fresh Maven installs. The four programs reproduced the [historical control](jvm-worker-install-controls.json) on the resolved packages, including after moving the application to a standalone JRE. The iterator cases use the separately inspected JAR interfaces above and the clients’ observed values, exhaustion, error and cancellation behavior.

## Managed ownership

The WIT/WASI ownership lane has two independent consumers: a CMake application and a pkg-config application. The [historical controls](owned-wit-install-controls.json) exercised both against the four ordinary/reviewed, full/result-only SDKs. Each full caller ran 928 checks; each result-only caller ran 14. After relocation the loader selected all six libraries from the moved SDK, even when the original location was occupied again.

To rerun these installations, set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the immutable C toolchain image recorded in the receipt. Use a new output path for each run:

```sh
node scripts/reinstall-owned-wit.mjs --controls "$scratch/wit-controls.json"
node scripts/reinstall-owned-wit.mjs --repair "$scratch/wit-repaired.json"
```

The repaired command requires the [pinned hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/49020360161/job/150780266718) to finish successfully. It authenticates both cache-disabled builds and their original uploads before installing the four SDKs. The controls alone do not qualify the repair.

The [repaired ownership installs](owned-wit.json) qualify 24 WIT/WASI positions. All four SDK archives reproduced the historical bytes. The independent CMake and pkg-config applications returned the expected results and loaded only the six package libraries after relocation. A resource inside a callback record counts as a field, not a direct resource-typed callback argument.

**WIT objects, effects and cancellation.** The [producer](https://github.com/seanmorris/lean-bridge/actions/runs/49022532526/job/150787347364) built five SDKs twice with caching disabled: ordinary and reviewed Workshop, ordinary and reviewed Meters, and a separately authored Gauge. The [independent replay](wit-objects.json) reconstructed all five archives byte for byte, installed them, and moved them before running guest programs against their public interfaces. The guests distinguished equal-valued objects, recovered from a rejected callback, checked errors and cancellation, and used a retained Meters field from Gauge in both package orders. These calls qualify 22 additional WIT/WASI positions.

```sh
node scripts/check-successor-wit-object-upload.mjs --repair "$PRODUCT" "$scratch/wit-objects.json"
```

The separate managed ownership producer uses the original .NET, JVM and native PHP clients. Each ecosystem builds its full and result-only packages from both ordinary and reviewed projects, twice. The observer checks the original compiler arguments, turns caching off, and records the resulting source tree, binding, archive receipt and real output directory. Run `node scripts/run-candidate-managed-owned-checks.mjs --repair "$PRODUCT" --preflight` to verify all 12 author selections. These producer checks do not qualify a managed package until its own upload and installations are verified.

For JVM ownership, the independent application asks Maven for either `org.leanbridge:owned-checked-records:1.0.0` or its `-result-only` variant. The application POM does not name Kotlin libraries or supply native libraries. Use the JDK, Kotlin compiler and locked third-party Maven feed listed under the Java/Kotlin corpus. The two modes accept different products and authenticated parent receipts:

```sh
node scripts/reinstall-managed-owned-maven.mjs --controls "$EARLIER_PRODUCT" \
  docs/evidence/candidate-226b7fe8/owned-maven.json "$scratch/earlier-ownership.json"
node scripts/replay-candidate-managed-owned-checks.mjs --repair jvm \
  49042264206 150851243255 "$scratch/repaired-ownership-builds.json"
node scripts/reinstall-managed-owned-maven.mjs --repair "$PRODUCT" \
  "$scratch/repaired-ownership-builds.json" "$scratch/repaired-ownership-installs.json"
```

The [historical Maven control](owned-maven-install-controls.json) passed all eight independent installations. On both routes the full Java caller passed 181 checks and the Kotlin caller 177; the result-only clients passed four each. All outputs repeated after relocation. This control does not count as a repaired release.

The [repaired Maven build](https://github.com/seanmorris/lean-bridge/actions/runs/49042264206/job/150851243255) reproduced the four [JAR/POM pairs](owned-maven.json). Eight [fresh Maven applications](owned-maven-installs.json) resolved the corresponding component by name and passed those same checks from both deployment paths. This verifies **20 Java and Kotlin ownership cases** across the two author routes.

Authenticate the [NuGet producer](https://github.com/seanmorris/lean-bridge/actions/runs/49016462448/job/150767670913) after it completes, then use its four packages as a downstream C# developer would. Choose a local x86-64 Linux image with glibc 2.38 or newer and ICU. The verifier supplies only the original application and .NET shared framework to the offline container.

```sh
export LEAN_BRIDGE_DOTNET=/absolute/path/to/dotnet
export LEAN_BRIDGE_NATIVE_REPLAY_IMAGE="$(docker image inspect --format '{{.Id}}' "$IMAGE_NAME")"
node scripts/replay-candidate-managed-owned-checks.mjs --repair dotnet \
  49016462448 150767670913 "$scratch/owned-nuget.json"
node scripts/reinstall-managed-owned-nuget.mjs --repair "$PRODUCT" \
  "$scratch/owned-nuget.json" "$scratch/owned-nuget-installs.json"
```

The replay checks the two cache-off builds and their four archive uploads against the original CI transcript. The installer then restores each exact package from an otherwise empty feed, compiles the original C# caller, removes the build directory and cache, and runs the moved deployment. The result-only package has a different public package ID from the full package but ships an assembly with the same name. The installer checks both identities.

The [historical NuGet control](owned-nuget-install-controls.json) passed all four routes. Each full C# client ran 190 checks and each result-only client ran four, both before and after relocation. The offline runtime contained the .NET 8.0.30 framework and five native libraries supplied by the selected package; no SDK or source checkout was available there. These control results do not count as repaired installs.

The [repaired builds](owned-nuget.json) and [independent C# clients](owned-nuget-installs.json) qualify 20 ownership positions. Every repaired nupkg matched its earlier package byte-for-byte. Both public package IDs resolved to their correct variants; the five native assets, public assembly and application output all matched before and after moving the deployment.

For native PHP, the [stock Composer controls](owned-composer-install-controls.json) install each package by name. The application requires only the owned-record package; Composer resolves its dependency on `brick/math`. The test removes the package archives, runs the weak and strict PHP callers, moves the application, and runs both callers again. It verifies every file in the embedded package receipt at both locations. The two full clients ran 180 checks per invocation; the two result-only clients ran four. These are historical controls, not evidence for the repaired release.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49019043863/job/150775996978) reproduced all four archives across two cache-disabled builds. The [verified build receipts](owned-composer.json) and [independent Composer installs](owned-composer-installs.json) qualify 20 native PHP positions. Both install locations matched the historical package, runtime, native library digests, and public results in both strictness modes.

To repeat the controls, set `PRODUCT` to the clean `226b7fe8` checkout and `LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE` to the immutable offline PHP 8.3.6/Composer image identified in the receipt. The output path must be new:

```sh
node scripts/reinstall-managed-owned-php.mjs --controls "$PRODUCT" \
  docs/evidence/candidate-226b7fe8/owned-native-php.json "$scratch/php-controls.json"
```

## C and C++ ownership

The [independent ownership controls](native-ownership-install-controls.json) compile the original C11 and C++20 clients on eight earlier SDKs: full and result-only APIs on the ordinary and reviewed author routes. Each client runs through pkg-config and CMake after installation, after moving its SDK, and with its former prefix occupied. The full C++ clients also run a cold sanitizer baseline and repeat the exercised call on the same binary. Run `node scripts/check-successor-ownership-upload.mjs --controls "$scratch/controls.json"` to reproduce those installations; substitute `--repair` to inspect and install the repaired upload. The two runs write different receipts.

The [repaired ownership job](https://github.com/seanmorris/lean-bridge/actions/runs/49013456387/job/150757961239) built each of the four author/API variants twice with caching disabled. All eight delivered SDKs and their runtime identities matched the earlier releases. The [independent repaired installations](native-ownership.json) qualify 28 distinct ownership positions. Both linkers ran 928 assertions on each full C API and 197 on each full C++ API; the smaller result-only clients ran 14 and 3 respectively.

## Tasks, cancellation and file IO in C and C++

The [Pulse job](https://github.com/seanmorris/lean-bridge/actions/runs/49047374737/job/150867930341) built the C and C++ task APIs. The [Journal job](https://github.com/seanmorris/lean-bridge/actions/runs/49047373014/job/150867925187) built their synchronous IO APIs. Each job compiled both author routes twice, without a build cache. The retained compiler calls identify the input configuration, source tree, binding, runtime and exact release archive.

Independent Linux consumers then compiled the original public programs with both pkg-config and CMake. They moved the installations without relinking and checked the libraries loaded even after a copy of the SDK was put back at its old path. [Pulse](native-pulse.json) verifies tasks, cancellation and demand-driven streams. [Journal](native-journal.json) verifies IO, typed errors and declared failures; a process exit code alone is insufficient, since the caller must also change its state file from `open` to `closed`. These receipts qualify 24 signatures across the two hosts and author routes.

To replay, set `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` to the recorded stock Linux image ID, then run:

```sh
node scripts/check-repaired-native-effects.mjs pulse "$scratch/native-pulse.json"
node scripts/check-repaired-native-effects.mjs journal "$scratch/native-journal.json"
```

## Nullable values in Python, Ruby and Perl

The repaired scripting producer checks the two original author trees and all 13 source inputs before building. Each route uses two distinct project and output directories with caching disabled. Consumers request the public package by name: pip on Python 3.11 and 3.12, RubyGems on Ruby 3.3, and CPAN on threaded and unthreaded Perl 5.36 and 5.38. Perl also checks both the prebuilt extension and XS-only fallback. The interpreter and install-mode repetitions exercise the same five nullable positions per route, not additional positions.

```sh
node scripts/run-candidate-scripting-host-null.mjs --repair "$PRODUCT" --preflight
```

The [ordinary](scripting-null-ordinary-control.json) and [reviewed](scripting-null-reviewed-control.json) historical controls each reinstall the public package and run the same 36 nullable assertions after moving it. They record the actual Python, Ruby and Perl package resolutions: in particular, a Perl application requested only the component and received its runtime as a dependency. The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49012648639/job/150755356199) retained separate ordinary and reviewed uploads. A successful hosted build alone does not qualify those installations.

The [repaired scripting receipt](scripting-host-null.json) adds 30 cases: five public nullable positions on each of two author routes across Python, Ruby and Perl. All 22 clean installs ran the original 36 assertions before and after relocation. Both wheels, both gems, both CPAN components and the common CPAN runtime matched their earlier archive bytes. The repetitions across interpreter versions, threading configurations and XS installation modes are required checks, not additional matrix cases.

## Nullable values in C, C++, Rust and WIT/WASI

The systems HostNull check uses one Lean fixture and four downstream applications on each author route. The original callers distinguish a missing optional value from an explicit null, including inside a record and across callbacks. C, C++ and WIT applications use the published package's discovery files. The Rust application requests only `host-null-demo = "=1.0.0"` and resolves its dependency graph through an offline Cargo registry.

The [historical Cargo controls](systems-null-cargo-controls.json) reproduce both earlier crates. They run the original Rust caller and distinguish absent, null, zero and `u32::MAX` before and after relocation, with the registry and sources removed. They do not qualify the repaired release.

```sh
node scripts/rehearse-systems-null-cargo.mjs "$scratch/host-null-cargo-controls.json"
node scripts/run-candidate-systems-host-null.mjs "$PRODUCT" --preflight --repair
```

The repair workflow rebuilds both routes twice with caching disabled. Each installed application runs from two locations; the verifier also rebuilds stock CMake consumers and checks which shared libraries the relocated executables select. The additional Cargo check runs the same named installs and nested-null boundaries on the repaired crates.

The [repaired systems job](https://github.com/seanmorris/lean-bridge/actions/runs/49008877410/job/150742921383) passed. An [independent replay](systems-host-null.json) authenticated both route archives and the deployment report, then installed the Rust crates by name and repeated the null and boundary checks. Together these qualify 40 distinct positions: five nullable cases on each of four hosts, on both author routes. Reproduce the replay with `node scripts/check-successor-host-null-upload.mjs --repair "$PRODUCT" "$scratch/systems-host-null.json"`.

## Nullable values in Java, Kotlin and C#

The original applications distinguish a missing option from an explicit host null in parameters, results, record fields and both sides of a callback. Each author route (ordinary Lean source or reviewed binding IR) must produce identical releases in two independent builds with caching disabled.

The [Maven job](https://github.com/seanmorris/lean-bridge/actions/runs/49046022092/job/150863507331) builds packages for Java and Kotlin; the [NuGet job](https://github.com/seanmorris/lean-bridge/actions/runs/49046610218/job/150865429842) builds the C# package. Replaying these jobs requires a checkout of the exact repaired product, the pinned downstream toolchains, and the offline runtime images. For Maven, seed the dependency repository with `scripts/seed-candidate-jvm-maven.mjs` and set `LEAN_BRIDGE_HOST_NULL_MAVEN_SEED` to its directory. For NuGet, use the ICU-equipped runtime image and .NET SDK 8.0.424. Run each replay from the verifier checkout with a new output path:

```sh
node scripts/replay-candidate-managed-host-null.mjs --repair jvm "$PRODUCT" --execute "$scratch/jvm-host-null.json" 49046022092 150863507331
node scripts/replay-candidate-managed-host-null.mjs --repair dotnet "$PRODUCT" --execute "$scratch/dotnet-host-null.json" 49046610218 150865429842
```

The replay checks the uploaded bytes against the hosted build, installs the package by coordinate or package name, and executes the application offline before and after moving it. Both JVM clients also check that the public API loaded from the resolved Maven path. A hosted success alone does not qualify a matrix case.

The [Java/Kotlin receipt](jvm-host-null.json) and [C# receipt](dotnet-host-null.json) qualify 30 cases: five positions × two author routes × three languages. Each caller passed 22 checks at both locations. Java and Kotlin also accepted 0 and the maximum UInt32, refused the two out-of-range values, then recovered. The cross-language comparison matched all four native libraries inside the installed JAR and NuGet package on each author route.

The [native HostNull comparison](../../../scripts/lib/repaired-native-null-parity.mjs) also matches the four shared library hashes in the JAR and NuGet package against the C, C++, Rust, WIT/WASI and PHP CLI packages on both author routes. It checks the libraries selected by each CMake client at build, installation and relocation. The WIT/WASI client also loads two Wasmtime libraries. The scripting receipt and both CPAN packages must name the same native runtime. The comparison uses the original Lean project hashes where recorded and checks the reviewed binding input across the managed and scripting hosts. It adds no coverage positions. PHP-Wasm has a separate runtime.

## Nullable values in PHP CLI and PHP-Wasm

The [PHP qualification job](https://github.com/seanmorris/lean-bridge/actions/runs/49048156323/job/150870493332) exercises the original weak and strict PHP callers. A 64-bit PHP CLI and a 32-bit PHP-Wasm interpreter represent integers differently; each must still distinguish an absent option from an explicit null. The wasm32 acceptance also checks startup and lazy loading and execution in Chromium. Each profile builds the source and reviewed authors twice with caching disabled.

The independent CLI consumer requests only `host-null-demo/api` from Composer, runs the original callers, then moves the installation and runs them again. The embedded consumer requests only `host-null-demo-wasm` from npm. It checks the transitive runtime and interpreter packages before running the moved application under Node. For replay, set `LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE` to the stock PHP 8.3.6/Composer image ID and `LEAN_BRIDGE_NULL_PHP_ENGINE` to the original `php-wasm@0.1.0` npm tarball. The installer verifies its SHA-512 integrity.

```sh
node scripts/replay-candidate-php-host-null.mjs "$PRODUCT" php-native "$scratch/php-native-null.json" --repair
node scripts/replay-candidate-php-host-null.mjs "$PRODUCT" php-wasm "$scratch/php-wasm-null.json" --repair
```

Use `--control` with the original `226b7fe8` checkout to exercise the same installers on the historical releases. The [PHP CLI control](php-native-null-control.json) recorded 215 checks per lexical caller; the [PHP-Wasm control](php-wasm-null-control.json) recorded 214 and verified the resolved npm package graph. A control or a completed build alone does not qualify the repaired packages.

The [CLI installs](php-native-null.json) and [PHP-Wasm installs](php-wasm-null.json) qualify **20 cases**: parameters, results, fields and both callback directions on each author route and profile. Each caller matched its historical results. The [Wasm package comparison](php-wasm-null-package-delta.json) checks every archive member. Only the PHP-header digest in the component manifest changed, along with five files that embed the component identity. All 22 runtime files and the compiled extension were byte-identical on both routes. Reproduce the comparison with `node scripts/compare-recursive-zend-packages.mjs "$scratch/php-null-delta.json" --php-null`.

## Direct Fin parameters and results in Python, Ruby and Rust

The portable callback checks exercise two different contracts. In `language-fin`, Lean passes an argument with a known bound to a downstream callback. In `option-fin`, the downstream callback returns an optional bounded value to Lean. The [historical ordinary-argument control](portable-fin-argument-ordinary-stock-control.json) records fresh installs on CPython 3.11 and 3.12, MRI and Rust, before and after relocation. A passing argument does not qualify a callback result. Neither callback suite counts toward direct parameters or direct results.

To reproduce a stock callback application run, choose a suite and an author route (`ordinary` or `reviewed`). Use a distinct output file for each release:

```sh
node scripts/reinstall-stock-portable-fin.mjs --control "$SUITE" "$ROUTE" "$RECEIPTS/$SUITE-$ROUTE-control.json"
node scripts/reinstall-stock-portable-fin.mjs --repair "$SUITE" "$ROUTE" "$RECEIPTS/$SUITE-$ROUTE-repair.json" "$RUN" "$JOB"
```

After all eight route receipts exist, `node scripts/qualify-stock-portable-fin.mjs "$RECEIPTS" "$NEW_INDEX"` reconstructs the two original build records from the package and caller data on each route and matches the repaired comparisons to the hosted job log.

The [repaired index](portable-bounded-callback-installs.json) qualifies **12 callback positions**: bounded arguments and optional bounded replies for Python, Ruby and Rust, on both author routes. Each stock package manager installs the public component by name, resolves the exact package, and reproduces its caller before and after relocation. These callback positions are distinct from direct Fin parameters and results.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49095244506/job/151020640734) passed both suites. The [original upload records](portable-bounded-callback-uploads.json) identify the two published CI archives and the ordinary/reviewed comparison hashes emitted immediately before each upload. Downstream replays use `RUN=49095244506` and `JOB=151020640734`; the independent installs are a separate gate.

`NativeFin` exposes seven functions. The installed clients check an empty bound (`Fin 0`), a single legal value (`Fin 1`), and values near a bound of 2⁷⁰. They also check a function whose *result* is bounded even though its argument is not. Each stock package manager requests `native-fin` by name. The same calls must pass after the installation moves.

The [eight installer controls](portable-direct-fin-install-controls.json) reproduce the original [portable Fin receipt](../candidate-226b7fe8/portable-direct-fin.json) on both routes. Set `PRODUCT` to the repaired checkout and use an empty scratch directory. These are historical controls; they do not qualify the repaired release.

```sh
for route in ordinary-source reviewed-ir; do
  node scripts/rehearse-repaired-portable-direct-fin.mjs "$PRODUCT" "$route" "$scratch/$route.json" || exit 1
done
node scripts/assemble-portable-fin-install-controls.mjs "$scratch" "$scratch/controls.json"
```

The repaired producer builds both author routes twice with the compilation cache disabled and retains both handoffs. Each build runs the public applications on CPython 3.11.18 and 3.12.16, Ruby 3.3.12, and Rust 1.90.0. Cargo compiles the downstream applications, not Lean or its runtime. The wheel, gem and crate are installed from a closed local feed; nothing is published.

The [repaired direct Fin job](https://github.com/seanmorris/lean-bridge/actions/runs/49007677496/job/150739016453) and [independent installations](portable-direct-fin.json) qualify **12 cases**: a bounded argument and a bounded result in three languages, on both author routes. The six package archives and their dependency closures matched the earlier releases. Use the job IDs to repeat the public installs:

```sh
node scripts/replay-candidate-portable-direct-fin.mjs --repair "$PRODUCT" "$RUN" "$JOB" "$scratch/portable-direct-fin.json"
```

## npm iterators and host-object fields

Pulls opens an iterator, reads values and closes it, including after an error. Gauge passes an application-owned object through a record field to a separately installed Inspector package. The caller requires a real object of the declared class: a lookalike must fail, and a later valid value must succeed.

The [historical install controls](npm-sync-gap-install-controls.json) install the public component names, never the runtime by name or tarball. Gauge requests both components because the application uses both; npm resolves one runtime for them. JavaScript and compiled strict TypeScript call each author route’s installed package (both builds must produce identical archives) before and after a move. The separate bundled app runs its page, React and worker callers in Chromium, Firefox and WebKit. Historical controls do not count toward the repaired product.

```sh
for module in Pulls Gauge; do
  node scripts/run-candidate-npm-gap-clients.mjs "$PRODUCT" "$module" "$scratch/$module-control.json" --rehearse-named || exit 1
  node scripts/run-candidate-npm-gap-clients.mjs "$PRODUCT" "$module" "$scratch/$module-browser-control.json" --rehearse-named-browsers || exit 1
done
node scripts/assemble-npm-sync-gap-controls.mjs "$scratch" "$scratch/controls.json"
```

The [first attempt](https://github.com/seanmorris/lean-bridge/actions/runs/48989918412/job/150681854777) forced an unsupported isolated build backend and produced no packages. The [replacement producer](https://github.com/seanmorris/lean-bridge/actions/runs/48993220268/job/150692326387) passed with the pinned author SDK and caching off. Its [independent installs](npm-sync-gaps.json) verify 20 previously unwitnessed cases: ten synchronous iterator signatures and ten host-object fields across the five npm hosts and two author routes. To replay its original uploads, use an empty scratch directory:

```sh
for module in Pulls Gauge; do
  node scripts/replay-repaired-npm-sync-gap.mjs "$module" 48993220268 150692326387 \
    "$PRODUCT" "$scratch/${module,,}.json" || exit 1
done
node scripts/assemble-repaired-npm-sync-gaps.mjs "$scratch" "$scratch/npm-sync-gaps.json"
```

The replay authenticates the original upload and build logs, checks both independent builds, and repeats the installed JavaScript, TypeScript, page, React and worker calls. It requires the original browser engines to have run in CI and those same three engines to run independently.

A [second set of installed callers](pulls-failures.json) verifies 20 separate cases: declared errors and EIO signatures across the same five hosts and two author routes. All four Pulls builds reject an invalid argument before it has an effect, distinguish an error opening the iterator from an error reading it, and accept a valid call afterward. A separate diagnostic Wasm trap retires the runtime; subsequent calls cannot resume it. These checks cover synchronous calls, not asynchronous iterators. To repeat them against the same hosted upload:

```sh
node scripts/replay-repaired-pulls-failures.mjs --repair "$PRODUCT" "$scratch/pulls-failures.json"
```

### Asynchronous iterator demand

The threaded Workshop fixture exports `open_cursor`. The callback fixture uses the same npm package name but does not export that method. The cursor tests request two values in one turn: the first request stays pending and the second is refused, not queued. Returning the cursor cancels that pending request and waits for cleanup. A separate live cursor must still deliver its original host object, and each finalizer must run exactly once.

The [historical controls](async-cursor-install-controls.json) install all four original handoffs by package name and run JavaScript, strict TypeScript, a page, a mounted React component, and a module worker. They repeat the consumer calls after moving the application; the browser site runs at two locations in Chromium, Firefox, and WebKit. They do not qualify the repaired release. Reproduce them with the pinned consumer tools in `$PRODUCT` and a new output path:

```sh
node scripts/run-installed-cursor-pressure.mjs --historical "$PRODUCT" "$scratch/cursor-controls.json"
```

For the repaired build, use producer `99587f34e01694c6e6ea6b597db2f8e3622f6c7e`. After its first hosted attempt passes, run the following against its run and job IDs. It authenticates the four original builds and the logged observations, then installs each package again. No Lean rebuild is involved in the replay.

```sh
node scripts/replay-repaired-cursor-pressure.mjs "$RUN_ID" "$JOB_ID" "$PRODUCT" "$scratch/repaired-cursor.json"
```

The [repaired cursor job](https://github.com/seanmorris/lean-bridge/actions/runs/49004820021/job/150729804464) and [independent installs](async-cursor.json) qualify **ten asynchronous iterator signatures**. All four releases matched across the five hosts, including the refusal of a second pull before the first settles. These are not synchronous iterator or callback cases.

## Managed Ticket and function exchange

The original public applications pass functions and Ticket values through installed Maven, NuGet and Composer packages. For both author routes, the [historical install controls](managed-ticket-install-controls.json) record the dependency graph selected by each package manager and both executions of the field callers in Java, Kotlin, C# and PHP. Each application requests only its component. Maven resolves Kotlin and annotations; Composer resolves Brick Math. The NuGet component embeds its native payload.

Use a Linux x86-64 consumer with glibc 2.38 or newer, the pinned Java 22, Kotlin, .NET 8 and PHP toolchains, and the closed Maven seed. An older loader can reject the packaged GMP library even when NuGet restore and C# compilation both pass. To repeat the controls, use a new output path:

```sh
node scripts/rehearse-managed-ticket-installs.mjs "$PRODUCT" "$scratch/managed-ticket-controls.json"
```

These installs use the earlier archives. The repaired producer builds the same two Lean source trees twice, retains their fresh packages, and runs the original exchange programs as well as the field callers. Only verified output from those repaired archives can advance the 96 corresponding matrix cases.

Use producer `94ddcb535b0a78f91572040fb821bfa4eea50d0a`. After CI succeeds, replay its seven original uploads. The verifier checks the original job log, pairs both authors with their published archives and consumer reports, and validates the package graphs, ownership results and relocated output:

```sh
node scripts/replay-candidate-managed-exchange.mjs --repair "$RUN_ID" "$JOB_ID" "$PRODUCT" "$scratch/managed-ticket.json"
```

The [repaired managed job](https://github.com/seanmorris/lean-bridge/actions/runs/48998777130/job/150710213395) and its [verified receipt](managed-exchange.json) qualify **96 cases**. Java and Kotlin consume the Maven package, C# consumes the NuGet package, and PHP consumes the Composer package. Two fresh builds agreed on each author route. All six released packages and their dependency graphs match the local control installations. The repaired job's public programs produced the same values and lease outcomes, including after moving the applications.

## Portable Ticket ownership and callable fields

The corresponding portable build uses a wheel, gem and crate for each of the same two Lean author routes. The `candidate-portable-exchange.yml` repair job builds each release twice, runs the Python, Ruby and Rust exchange programs, and runs their record-field programs against the original packages from that job. The verifier loads the package and Cargo vendor readers during preflight. A green build on its own does not qualify an installation.

To audit the eight original uploads from producer `b75fd7f20228e5e5e72edced3a2f0579bca2142d`, run this command after the entire job succeeds. It checks each exchange and field report against the same release, interpreter and Cargo dependencies before comparing the relocated results:

```sh
node scripts/replay-candidate-managed-exchange.mjs --repair "$RUN_ID" "$JOB_ID" \
  "$PRODUCT" "$scratch/portable-ticket.json" --portable
```

The [historical named installs](portable-ticket-install-controls.json) verified both Python floors, RubyGems and Cargo on both routes. Each application requests only `tariff-quotes`. The Rust check compiles the original Ticket and field programs plus their ownership observer, removes the registry and sources, and executes all three binaries twice. The Python and Ruby checks run each original caller with its ownership observer in a fresh interpreter.

Use the tools configured for the portable collections checks. If the build host's glibc is too old for the archives, set `LEAN_BRIDGE_SCRIPTING_RUNNER_JSON` to the compatible consumer runner; it also runs the already-compiled Rust executables. The checker does not supply replacement shared libraries to the application.

```sh
node scripts/replay-portable-ticket-installs.mjs --controls "$PRODUCT" "$scratch/old-portable-installs.json"
node scripts/replay-portable-ticket-installs.mjs --repair "$PRODUCT" \
  "$scratch/portable-installs.json" "$scratch/portable-ticket.json"
```

The [portable CI job](https://github.com/seanmorris/lean-bridge/actions/runs/49005766242/job/150732849838) produced six release archives. Both clean builds on each route agreed. The [eight verified uploads](portable-ticket-hosted.json) and [independent named installs](portable-ticket-installs.json) establish **72 distinct cases: 54 exchange cases and 18 additional record-field cases**. Both Python versions, Ruby and Rust reproduced the same public results before and after relocation. The wheel, gem, crate and dependency archive bytes also matched their counterparts from the earlier release.

## npm Ticket ownership and callable fields

The [npm Ticket and Tariff producer](https://github.com/seanmorris/lean-bridge/commit/78c4b504c90faadbcc1af50bb1d4864c943c1b1a) checks three uses of a function: passing a Ticket and a callable across the language boundary, calling a function stored in a Lean record, and supplying an application function for Lean to call. Applications request only the component; npm resolves the runtime. The React app also requests React and React DOM.

The [historical install controls](npm-exchange-install-controls.json) reproduce eight public caller transcripts from six earlier handoffs. All eight matched the original values, dependencies, assets and browser versions. To repeat a control before running the repaired build, use `node scripts/rehearse-npm-exchange-installs.mjs ticket "$PRODUCT" "$scratch/ticket.json"`; substitute `tariff` or `application-callbacks` for the other suites. These earlier packages do not qualify the repair.

After the repaired job succeeds, use its run and job IDs. Each replay installs the original package from each author route and checks Node, strict TypeScript, browser page, React and worker outcomes before and after relocation. It compares the independent browser executions with the hosted values in Chromium, Firefox and WebKit. Use the Playwright browser installation for the version in the product lockfile.

```sh
for suite in ticket tariff application-callbacks; do
  node scripts/replay-successor-npm-exchange.mjs --repair "$suite" "$RUN_ID" "$JOB_ID" \
    "$PRODUCT" "$scratch/$suite.json" || exit 1
done
node scripts/assemble-npm-exchange-installs.mjs --repair "$scratch" "$scratch/npm-exchanges.json"
```

To start a suite's independent install while its siblings are building, pass `--after-upload` before `--repair` once that suite's upload step is green. Only the replay starts early. The verifier removes the expanded packages and waits for the terminal job, all three expected uploads, and the original log events before writing its receipt.

The [repaired exchange job](https://github.com/seanmorris/lean-bridge/actions/runs/49000746039/job/150716655605) and the [independent installs](npm-exchanges.json) establish **120 distinct cases**: 50 for Ticket exchanges, 40 for Tariff, and 30 for application callbacks. Both author routes produced the same public results as the earlier release in all five npm hosts. These counts do not include the separate Ticket record-field check below.

The Ticket exchange also exports a record whose `primary` field holds a nominal Ticket. Its [separate install control](npm-ticket-field-install-controls.json) round-trips zero and a 131-bit serial number, rejects a lookalike and a released lease, and checks recovery and final owner count. Direct Ticket arguments are not evidence for a Ticket stored in a record. The field check reuses both existing releases and needs no new compilation:

```sh
node scripts/replay-installed-ticket-field.mjs --controls "$PRODUCT" "$scratch/old-ticket-field.json"
node scripts/replay-installed-ticket-field.mjs --repair "$PRODUCT" "$scratch/ticket-field.json" "$scratch/ticket.json"
```

The [repaired field installations](npm-ticket-field.json) qualify ten previously unverified cases, separate from the 120 exchanges. Both author routes recovered the original 131-bit serial after rejecting a lookalike and a released Ticket, and ended with no outstanding owners. To reproduce the check, use the second command with the original repaired Ticket receipt.

## npm nested records and proof erasure

The [record producer](https://github.com/seanmorris/lean-bridge/commit/99251dcaef9181c09b100582b63faa5684f32021) builds a full record API and a result-only API from each author route. The result-only package does not establish that an application can *pass* a record. A separate package checks that two proof arguments disappear from the callable ABI while the value argument remains.

The [repaired job](https://github.com/seanmorris/lean-bridge/actions/runs/49004822731/job/150729815292) passed. For proof erasure, both repaired routes reproduced the earlier component archive and runtime identities byte for byte. [Fresh installations](npm-direct-proof.json) exercised the public package on five hosts and qualified 20 distinct positions. The [independent nested-record installs](npm-nested-records.json) qualified another 50 positions across Node JavaScript, Node TypeScript, browser JavaScript, React and workers. All four ordinary/reviewed, full/result-only packages matched the earlier delivery identities. Chromium, Firefox and WebKit exercised the installed browser clients, including WASM load failure and recovery.

To check the released packages independently, set `PRODUCT` to the clean repaired checkout and use the run and job IDs from the producer. Run each suite against a fresh output path:

```sh
for suite in nested-records direct-proof; do
  node scripts/replay-successor-npm-records.mjs --repair "$suite" "$RUN_ID" "$JOB_ID" \
    "$PRODUCT" "$scratch/$suite.json" || exit 1
done
```

Each replay installs the original packages by name for JavaScript, TypeScript, browser pages, workers and React. The verifier checks public results, resolved dependencies and relocation against the hosted executions. Node and browser versions are recorded on each run. To exercise the verifier on the earlier release without earning repaired coverage, use `--repair-controls`, run `48952548856`, and job `150562959123`.

The [direct-proof control](npm-direct-proof-install-control.json) and [nested-record control](npm-nested-records-install-control.json) reproduced the earlier client transcripts on every author route. They do not qualify the repaired packages. Vite, TypeScript and Playwright must be available at the versions in the product lockfile; the browser builders check the tool installation as well as the isolated consumer dependencies.

The independent browser driver reads the page, worker and React applications and the Vite build script from the frozen checkout. It checks those bytes against the selected Git revision and checks its Playwright packages against that revision's lockfile. Both initial execution and a requested rerun have up to 60 seconds to complete. A rerun must produce a new result that passes the same assertions; a timeout does not produce a receipt.

## Perl direct Fin arguments and results

The repaired scalar Fin producer uses the scoped `ci/vo1224-repaired-perl-direct-fin/` tag. Both author routes build twice without a compiler cache. Each build retains the compiler's actual project/output identities, configuration, model, receipt, native runtime and separate CPAN component/runtime archives.

The original scalar caller and the wide-boundary program execute on Perl 5.36.3 and 5.38.2, each threaded and unthreaded, using both prebuilt-only installation and generated XS-only fallback. Every application runs again after relocation. These repeated ABI and install-mode checks qualify four mathematical sites in total, not one site per execution.

Check both author trees without compiling from the repaired checkout:

```sh
LEAN_BRIDGE_REPAIRED_PERL_SIGNATURES=1 node "$VERIFIER/scripts/run-candidate-perl-direct-fin.mjs" "$PWD" --preflight direct-fin
```

The repaired source fingerprint retains the original Lean program and public callers. It permits only the approved installation-helper and pkg-config support changes. Qualification still requires authenticated hosted artifacts and independent installs of the exact two CPAN distributions.

The independent installer requests only `LeanBridge::NativeFin`; stock cpanm resolves `LeanBridge::Runtime` from the closed feed. It transfers no author checkout or Lean compiler into the consumer. Set `PERL_PREFIXES` to the directory containing all four pinned Perl prefixes and use the same offline consumer image as the other CPAN checks:

```sh
export LEAN_BRIDGE_NATIVE_REPLAY_IMAGE=sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6
node scripts/reinstall-perl-direct-fin.mjs --control "$EARLIER_PRODUCT" "$PERL_PREFIXES" "$scratch/fin-control.json"
node scripts/reinstall-perl-direct-fin.mjs --repair "$PRODUCT" "$PERL_PREFIXES" "$scratch/fin-installs.json"
```

Each one-ABI consumer checks both XS installation modes; the collector requires all four ABIs on both author routes before accepting a receipt. An isolated successful ABI chunk cannot qualify a case by itself.

The [independent historical scalar-Fin control](perl-direct-fin-control.json) passes all four ABIs and both installation modes on both author routes. Stock cpanm resolves the component and runtime by module name, and both the original and boundary programs pass after relocation. These earlier archives validate the installer but do not qualify the repaired release.

The [repaired scalar-Fin CPAN producer](https://github.com/seanmorris/lean-bridge/actions/runs/49205956774/job/151374252947) passed. The [independent repaired installations](perl-direct-fin-installs.json) qualify four sites, a direct parameter and result on each author route. Both programs pass every ABI/mode combination before and after relocation. The original program performs 2,024 checks per execution; the boundary program exercises the wide bound, rejection and recovery. Both compiler captures and the installed trace chains retain their distinct native-runtime and CPAN-binding-runtime identities.

## PHP-Wasm Fin and Subtype callback build inputs

The [eight-build producer](https://github.com/seanmorris/lean-bridge/actions/runs/49414383896/job/152097957955) completed successfully. The retained [original compiler packet](zend-callback-compilers-control.json) and [repaired compiler packet](zend-callback-compilers-repair.json) contain the complete actual models and compiler records, not inferred signatures. Staging reauthenticates the original producer and independent replay, their raw installed records, both cold handoffs for every author, all three archives and every generated PHP file. Repaired records also preserve the full native metadata/inventory, actual compiler return and forwarded dependency snapshot. Sixteen distinct source/output roots are required across the eight repaired builds.

`scripts/stage-zend-callbacks.mjs --control "$EARLIER_PRODUCT" "$scratch/control"` and `--repair "$PRODUCT" "$scratch/repair"` retain these exact handoffs without compiling. Run the verifier script from the corresponding clean immutable checkout. The complete compiler packets are retained once; later execution receipts refer to their independently pinned identities. Historical program observations are explicitly labeled as expectations. They are never inserted into a compiler-only capture as invented hosted executions.

Fresh stock consumers request only the public npm component name and Composer API name. Declared dependencies supply the shared runtime and Brick Math. The unchanged original and boundary programs each run in all twelve Node/Chromium, embedded/Composer/bundled, startup/lazy and weak/strict contexts, then repeat after physically relocating the installation. Feed and package-manager home directories are removed before execution. Node applications must exit successfully with empty stderr; loaded wasm libraries, served browser bytes, lockfiles and exact package identities must match.

Three completed local original controls are retained under `tests/fixtures/repaired-zend-callbacks/stock-controls/`. The [bounded continuation workflow](../../../.github/workflows/stock-zend-callbacks.yml) requalifies those records without relabeling them as hosted runs and installs only the five missing authors. It authenticates existing release uploads; it does not install a Lean compiler, Emscripten SDK or build a runtime. Each completed suite is collected before the next, and available evidence is uploaded even on failure. Compiler success and partial stock controls do not admit installed cases. Complete acceptance can qualify only six Fin callback/Tile-field positions and four Subtype callback positions. Direct Subtype inputs/results, other object/recursive fields and resource callbacks remain separate contracts.

The [continuation](https://github.com/seanmorris/lean-bridge/actions/runs/49421118392/job/152121490024) completed successfully. Its [authenticated verification](zend-callback-verification.json), [Fin/Tile installations](zend-callback-fin-installs.json) and [Subtype callback installations](zend-callback-subtype-installs.json) qualify exactly those ten positions. Across both products and authors, eight fresh installations run both unchanged programs in twelve contexts at both physical placements: 384 program/context executions. The three local controls and five hosted installations remain explicitly distinguished. Independent intake reopens all sixteen original/repaired cold handoffs, recomputes archive checksums and npm/Composer integrities, checks every compiled inventory entry and joins the actual models, metadata, runtime libraries and complete package-set inventories to the observed programs. Package-set inventories include the three archive files themselves as well as their extracted payloads; omitting those archive entries is a verifier error, not package corruption.

`node scripts/accept-stock-zend-callbacks.mjs <new-directory>` reauthenticates the successful first attempt, ordered suite results and original upload, checks the complete retained 64-test preflight, reopens every handoff and independently requalifies both complete installed suites before writing these receipts. Raw verification SHA-256: `c27b33b15e6c9f28188f940e675440f5ff74a551f78c64b00c56d07f53e0b2fd`. Raw Fin/Tile receipt: `3d2961c6c566decf893dfc2f628cbd817eccaa01171ae30f8fdcf1f0113873a9`; Subtype callbacks: `2de928a1cda76ba0c2fdbf9fbcf5efd262bedaceb2d1031fc2cb07de10436633`. Repeated builds, interpreter contexts and relocation do not add matrix positions.

These source packages retain both callback directions, their checked Nat refinements and the nominal `Tile.digit : Fin 5` field. They are separate from direct scalar Fin calls and from the application-owned record workload. Both ordinary and independently reviewed authors use the unchanged original public and boundary programs. The repaired checkout reproduces all original source, configuration, tree, review and dependency-snapshot identities before any compiler runs.

From either immutable checkout, `node /path/to/verifier/scripts/inspect-zend-callback-inputs.mjs "$PWD"` emits the actual complete source inventories and four source/dependency captures without compilation. The canonical repaired inspection fixture has SHA-256 `f93a5f1790052ae788865ed07df33d37417f7367eebac3dd37e8ee7d27f65215`.

From the immutable repaired checkout, run `node /path/to/verifier/scripts/run-repaired-zend-callback-builds.mjs "$PWD" --preflight`. The [scoped hosted producer](../../../.github/workflows/repaired-zend-callbacks.yml) compiles both full authors twice for each suite, caches disabled, with the actual Lake snapshot object passed into every compiler invocation. It requires sixteen disjoint source/output roots. Full actual model, metadata, component inventory, returned manifest, shared-runtime manifest, package-set report and exact npm/Composer handoffs are retained before later acceptance checks or private cleanup. The shared runtime must match the original callback workload's `36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242` identity; the ownership workload's different runtime is not interchangeable. No component is reused from the earlier release.

Compiler success alone grants no installed cases. Separate original/repaired stock installs must still check component-only npm resolution, Composer API and math resolution, both unchanged programs in all twelve Node/Chromium, weak/strict, startup/lazy and embedded/Composer arrangements, loading phases and physical relocation. Fin callbacks and Tile fields account for six positions; directional Subtype callbacks account for four. Repeated compiler builds or browser executions add no extra positions.

## PHP-Wasm direct Subtype arguments and results

The scalar Subtype workload is separate from directional callbacks. Its complete twelve-export API includes different checked and normalizing constructors, copied containers, aliases and a closed specialization. Both original author routes and the unchanged public and boundary callers remain intact. Original and repaired inspections reproduce all nineteen source inputs, the independent review, both configurations and both real dependency snapshots. Preflight runs no compiler and grants no installed credit.

From either immutable checkout, `node /path/to/verifier/scripts/inspect-zend-subtype-inputs.mjs "$PWD"` emits the actual source/dependency inspection. From the repaired checkout, `node /path/to/verifier/scripts/run-repaired-zend-subtype-builds.mjs "$PWD" --preflight` checks the pinned originals. The [scoped producer](../../../.github/workflows/repaired-zend-subtype.yml) builds both full authors twice with caches disabled, the actual Lake snapshot objects forwarded and eight disjoint source/output roots. It retains complete actual models, metadata, inventories, returned manifests, runtime/package receipts and both exact three-archive handoffs before validation and private cleanup. Available failed-build diagnostics survive as well.

This producer qualifies compiler behavior only. Four direct parameter/result sites still require independent source-free, component-name-only npm and Composer installs, all twelve execution modes, original boundary behavior, exact provider identities and physical relocation. Callback, resource and other record-field positions are not inferred from this scalar API.

The [four-build producer](https://github.com/seanmorris/lean-bridge/actions/runs/49422190222/job/152125220559) completed successfully. The [complete original compiler packet](zend-subtype-compilers-control.json) and [repaired compiler packet](zend-subtype-compilers-repair.json) preserve the full actual models and both cold handoffs for each author. Staging reauthenticates the original producer and independent replay, reconstructs the full independent twelve-export contract, compares every generated PHP file and independently reopens all eight handoffs. Closed archive inventories include the archive files as well as the extracted payloads. Actual metadata, library bytes, npm/Composer checksums and source/configuration/dependency identities remain bound to the complete compiler records; a selected list of hand-written signatures is insufficient.

From the matching clean immutable checkout, stage with `node /path/to/verifier/scripts/stage-zend-subtype.mjs --control "$EARLIER_PRODUCT" "$scratch/control"` or `--repair "$PRODUCT" "$scratch/repair"`. Fresh consumers use `node /path/to/verifier/scripts/run-stock-zend-subtype.mjs --control "$EARLIER_PRODUCT" "$scratch/control" <ordinary-source-or-reviewed-ir> "$ENGINE_ARCHIVE" <new-result.json>`; repaired consumers use `--repair`, `$PRODUCT` and `$scratch/repair`. Set `CHROMIUM_PATH` to the available Chromium executable and select a temporary directory with at least 2 GiB free. Stock npm requests only the public component, its declared runtime dependency is automatic, and Composer resolves the public API and Brick Math. Both unchanged programs run in twelve Node/Chromium configurations before and after physical relocation, with empty Node stderr, exact served bytes, loaded libraries and dependency locks. Compiler capture and execution expectations are kept separate.

The [complete independent installations](zend-subtype-installs.json) passed for both original and repaired authors. Four fresh installs execute both unchanged programs in twelve contexts before and after relocation: 192 program/context executions. The public caller retains all twenty-four original checks across the complete twelve-export API, including checked versus normalizing constructors and projected results; its separate boundary program checks refusal and recovery. The collector reauthenticates both terminal producer attempts and the original independent replay, reopens all eight cold handoffs and every actual archive/native inventory/model, then requalifies the four stock results before writing acceptance. Reproduce collection with `node scripts/collect-stock-zend-subtype.mjs "$scratch" <new-installs.json>`. Raw SHA-256: `f8a4867e2ea603d04eae1fcc8a8687bfc78981839003314df4f88d08ef8c14b8`. Exactly `php-wasm/subtype/{ordinary-source,reviewed-ir}/{parameter,result}` enter the ledger. Neither the other exported constructors nor repeated builds or interpreter contexts create additional cases.

## PHP-Wasm recursive field author inputs

The remaining `Envelope.tree` field uses the complete eighteen-export recursive project, not a reduced tree-only fixture. `node /path/to/verifier/scripts/inspect-zend-envelope-inputs.mjs "$PWD"` checks either clean immutable SDK checkout and emits its actual source, independent review, author trees/configurations and real Lake snapshots without compiling. Both inspections reproduce the original eighteen-export review, generated source, thirteen frozen inputs and the exact public PHP caller/driver. The two original wasm32 word-bound substitutions and `reviewed.binding-ir.json` filename are preserved. The canonical repaired inspection is `tests/fixtures/repaired-zend-envelope/inputs.json`, SHA-256 `746448014c7a43708ef4ef01a85c01d8e1d2ef4b88c050a87716313e04391845`.

This is source-only preparation, not new compiler or installed acceptance. Preserve all sixteen original Node/Chromium, embedded/Composer, startup/lazy and weak/strict execution contexts for the field workload. The accepted original Envelope runtime is `36241aa79aea5270c22a19cbcd68212eb0edd5a76cbeaa5f6d33d1335ee87242`; unrelated local experimental builds are not evidence for a different runtime selection. Gauge uses a separate standalone cross-component profile, so neither that package nor the resource callback workload may be replaced by a narrower scalar install harness.

From the immutable repaired checkout, `node /path/to/verifier/scripts/run-repaired-zend-envelope-builds.mjs "$PWD" --preflight` reconstructs both complete original authors and checks their actual source/configuration/dependency captures without compiling. The [scoped hosted producer](../../../.github/workflows/repaired-zend-envelope.yml) performs four real uncached builds with the actual Lake objects forwarded, eight disjoint private source/output roots and the exact original review filename. It retains complete real compiler/model/native metadata, actual returned manifests and both exact package handoffs before validation or cleanup, including available diagnostics on failure. This remains compiler-only evidence; source-free original/repaired installs in all sixteen original contexts still qualify separately.

Before scheduling compilation, `node /path/to/verifier/scripts/audit-original-zend-envelope-models.mjs "$PWD" <new-audit.json>` reauthenticates the original producer and checks all four retained original cold models against the full proposed checker. The [retained audit](zend-envelope-original-model-audit.json), SHA-256 `f24f26a5f08cea9b1ab2f1711a734f67cca650707a7005dc713974a62a7bdef1`, passes all four actual models, metadata identities, field/symbol links and runtime identities. It does not qualify new installed cells or execute code from the upload.

## PHP-Wasm direct Fin arguments and results

The separate `candidate-zend-direct-fin.yml` producer accepts the scoped `ci/vo1224-repaired-zend-direct-fin/` tag for the repaired release. It checks direct `Fin` parameters and results, not value-dependent signatures or refined callbacks. Each route uses two uncached compilations; the capture binds the actual compiler return to the reviewed author snapshot, configuration, binding model, runtime, receipt and all three package roles. Its two original programs run in all 12 Node and Chromium modes.

Check the repaired inputs from the immutable repaired checkout before starting a producer:

```sh
node "$VERIFIER/scripts/run-candidate-zend-direct-fin.mjs" "$PWD" --preflight direct-fin --repair
```

The preflight also checks both independently captured Lake snapshots. No direct-Fin cases qualify until the hosted artifacts are authenticated and the exact archives pass independent named installations.

The independent direct-Fin installer reuses the signature installer's npm/Composer resolution, Vite bundling, loading-phase checks and relocation checks. It preserves the original direct-Fin report and its separate boundary report. To run the earlier control or the repaired release, supply the authenticated engine archive and locked Chromium as described in the signature instructions:

```sh
node scripts/reinstall-zend-direct-fin.mjs --control "$EARLIER_PRODUCT" "$ENGINE_ARCHIVE" "$scratch/direct-control.json"
node scripts/reinstall-zend-direct-fin.mjs --repair "$PRODUCT" "$ENGINE_ARCHIVE" "$scratch/direct-installs.json"
```

The [independent historical direct-Fin control](zend-direct-fin-control.json) passes both original releases and both programs in all 12 execution modes before and after relocation. It checks the stock installer but does not qualify the repaired compiler.

The [repaired direct-Fin producer](https://github.com/seanmorris/lean-bridge/actions/runs/49204722654/job/151370202382) passed. The [independent repaired installations](zend-direct-fin-installs.json) qualify four cases: a direct parameter and a direct result on each author route. Each original program performs 2,028 checks per execution; its boundary companion checks the wide bound and recovery. Both programs pass all 12 execution modes after relocation, with the expected library-loading phases and exact npm/Composer dependency closure.

## Native PHP direct Fin arguments and results

The [native PHP producer](https://github.com/seanmorris/lean-bridge/actions/runs/49200761117/job/151357527353) passed both independent builds on each author route. The [independent installed receipt](php-direct-fin-installs.json) qualifies four cases: direct `Fin` parameters and results on ordinary and reviewed routes. The co-produced C archive supplies no additional PHP cases.

Each clean application requests only `lean-bridge-fixtures/native-fin`; Composer resolves its pinned Brick Math dependency. The original caller completes 2,028 checks. A second program checks the large bound and returns `direct-fin: 7 0 1180591620717411303423 slot:14`. Both run in weak and strict PHP before and after relocation. The verifier authenticates the compiler captures, both hosted uploads and the exact installed ZIP and shared libraries.

To reproduce the repaired install in the pinned offline PHP 8.3 consumer image:

```sh
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
node scripts/reinstall-native-php-direct-fin.mjs --repair "$scratch/php-direct-fin-installs.json"
```

Use `--control` instead of `--repair` to exercise the earlier release without qualifying repaired cases. The earlier control passed both routes and both programs before the repaired installer ran.

## Portable recursive record fields

The `recursive` suite in `repaired-portable-packets.yml` checks `Recursive.Envelope.tree` through the public `envelope` operation, separately from direct tree parameters and results. It builds both author routes twice, with compiler caching disabled, and installs the wheel by name on Python 3.11 and 3.12, the gem through RubyGems, and the crate through Cargo. Both valid and boundary programs run again after relocation. The Rust check must reject the two specific ill-typed `tree` assignments, not merely fail to compile.

The recursive compiler capture records the actual project and output paths, target list, configuration, review, source tree, binding model, receipt and archives. All eight path identities must be distinct. Before uploading, the checker reopens both complete handoffs and verifies the captures against the receipts and installed observations. Historical alias and variant receipts retain their original format.

To check the author inputs without compiling, run the verifier from the immutable repaired checkout:

```sh
node "$VERIFIER/scripts/run-candidate-portable-direct-fin.mjs" "$PWD" --preflight --packet-recursive --repair
```

This preflight does not qualify installed cases. Qualification requires a successful scoped producer, authentication of both uploads, and independent named installations of the exact release archives.

The [recursive-field producer](https://github.com/seanmorris/lean-bridge/actions/runs/49202312857/job/151362494283) passed all four cold builds. The [independent historical controls](packet-recursive-control.json) verify both original releases on the two Python floors, Ruby and Rust, before and after relocation. Python 3.11 receives the checksummed `typing_extensions` wheel from the authenticated upload through an isolated offline wheelhouse; Python 3.12 does not require it.

To stage the repaired releases for an independent consumer:

```sh
node scripts/stage-repaired-portable-packets.mjs "$PRODUCT" recursive \
  5ed1a3549ceabf3422beaf747862d618db2cfa6c 49202312857 151362494283 "$WORK/repaired"
```

Set the pinned Python, Ruby and Rust tool paths as described in the portable signature instructions above. Run `scripts/reinstall-portable-packet.mjs` once per author route and host, then use `scripts/collect-portable-packet-installs.mjs` with `recursive` and `--repair` to validate their observations. Its optional final path retains the authenticated producer alongside the installed receipt. Use `scripts/stage-original-portable-packets.mjs "$EARLIER_PRODUCT" recursive "$WORK/control"` and `--control` to repeat the historical checks without qualifying the repaired release.

The [authenticated repaired builds](packet-recursive-producer.json) reproduce the original wheel, gem, crate, model and archive identities on both routes. The [independent repaired applications](packet-recursive-installs.json) pass all four runtime floors, relocation and the specific Rust negative checks. These receipts qualify six recursive record-field cases; they do not count the separate direct tree parameters or results again.

## Maven direct Subtype parameters

The [scalar build](https://github.com/seanmorris/lean-bridge/actions/runs/49198402044/job/151349836768) compiled `StructuralSubtypes.scalar` twice per author route. An independent installer resolved each exact JAR and POM by coordinate and compiled four applications per route: the original and boundary callers in Java and Kotlin. Each original reported 4,119 checks, including 1,042 rejections. Each boundary caller passed a 131-bit natural, rejected zero through `checkedPositive`, and recovered on input one. All four ran again after moving the application and its JRE.

To reproduce the [installed receipt](maven-direct-subtype-installs.json), use JDK 22.0.2, Kotlin 2.2.0, Maven 3.8.7 and the pinned 460-file Maven seed. Set `LEAN_BRIDGE_JAVA`, `LEAN_BRIDGE_JAVAC`, `LEAN_BRIDGE_KOTLINC`, `LEAN_BRIDGE_MAVEN` and `LEAN_BRIDGE_PACKET_MAVEN_FEED` to those tools and seed, then run:

```sh
node scripts/reinstall-jvm-direct-subtype.mjs "$PRODUCT" "$scratch/maven-direct-subtype-installs.json"
```

The original Java fixture returns its own generic varargs array. Only that original source, identified by digest on either route, disables the `varargs` warning. All other Java warnings remain fatal, including every warning in the independent boundary caller.

## npm signatures and nullable values

The last direct Subtype argument check uses `StructuralSubtypes.scalar`. Its argument is a Lean positive natural number, not a record containing one. The [corrected structural npm producer](https://github.com/seanmorris/lean-bridge/actions/runs/49024476092/job/150793643841) checks both author routes against the emitted compiler plan and bundle manifest, then exercises the original public applications. The first attempt stopped in the verifier and supplied no evidence. To independently verify the corrected run:

```sh
# Set PLAYWRIGHT_BROWSERS_PATH if the locked browsers are installed in a shared cache.
node scripts/reinstall-repaired-structural-npm.mjs "$PRODUCT" --preflight
node scripts/reinstall-repaired-structural-npm.mjs "$PRODUCT" "$scratch/structural-npm.json"
```

The replay checks the parameter's refinement in the packaged binding IR, installs the component by name, and runs the JavaScript, strict TypeScript, page, worker and React clients. The typed client sends a 101-bit natural, checks that zero is rejected, and successfully calls the same component again. No coverage is inferred from a projection of a Subtype result or from a refined field inside a record.

The [independent structural npm installs](structural-npm.json) passed. The ordinary and reviewed applications each performed 3,028 checks including 1,020 rejections in Node. The browser applications passed on Chromium, Firefox and WebKit, including worker restarts and React remounts. These **10 positions** finish all five npm profiles on the repaired release.

The five signature suites distinguish a host null from a nested optional value, an omitted parameter from an explicit argument, a bound determined by another argument from a fixed bound, and a closed generic specialization from a generic API. A separate callback suite checks bounded arguments and replies.

The producer builds the locked engine and shared Wasm runtime once for all five suites. The application installs the component by name; npm brings in the shared runtime. The qualification checks strict TypeScript and plain JavaScript plus page, React and worker calls in Chromium, Firefox and WebKit. The independent replay reinstalls the two Node clients and verifies each retained browser's actual execution, assets and recovery phases.

The [ten historical install controls](npm-signature-install-controls.json) passed on both author routes in every suite. To run an earlier package through the independent installer without qualifying the new product:

```sh
node scripts/rehearse-repaired-npm-signatures.mjs "$PRODUCT" host-null "$scratch/host-null.json"
```

All five suites passed in the [repaired npm signatures job](https://github.com/seanmorris/lean-bridge/actions/runs/48986969136/job/150672569161). The [independent replays](npm-signatures.json) qualify 140 positions across both author routes. To reproduce them, set `RUN=48986969136` and `JOB=150672569161`. Each command writes a new file and checks both routes.

```sh
for suite in host-null optional-parameter direct-dependent fin-callbacks specializations; do
  node scripts/replay-successor-npm-signature.mjs --repair "$suite" "$RUN" "$JOB" \
    "$PRODUCT" "$scratch/$suite.json" || exit 1
done
node scripts/assemble-successor-npm-signatures.mjs --repair "$scratch" "$scratch/npm-signatures.json"
```

## Native PHP synchronous iterators

The [repaired iterator build](https://github.com/seanmorris/lean-bridge/actions/runs/49217018676/job/151409704549) compiles PHP's resource-free Dials contract twice on each author route. It passes the captured Lake snapshot into the native compiler and checks the actual return, source/configuration identities, elaboration, manifest and package receipt. The two cold builds use distinct source and output directories. Their Composer ZIPs match each other and the original release bytes.

The [historical control](php-dials-control.json) and [repaired installs](php-dials-installs.json) independently install `example/dials` by name with stock Composer. Composer resolves `brick/math`; the runtime is embedded. Only the ZIPs, unchanged callers and fixed verifier enter the offline container. Neither a Lean checkout nor a compiler is available there.

Each application executes the original iteration and shutdown programs and the independent boundary program, then physically moves and repeats all three. They check exhaustion, empty and unit-valued streams, early and explicit close, factory and step errors, recovery, process-exit finalizers and protection against entering a parent's cursor after a fork. Dynamic-linker traces identify all three loaded libraries under the installed component, before and after relocation.

These receipts qualify **two native PHP iterator signature cases**, one per author route. Effects, repeated builds, programs and locations are not additional matrix cases. To reproduce them, use the stock offline PHP 8.3.6 consumer image pinned by `composerSignatureImage` and a compatible Docker host:

```sh
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
# Run each command from its selected immutable product checkout.
node /path/to/verifier/scripts/reinstall-php-dials.mjs --control "$EARLIER_PRODUCT" "$scratch/php-dials-control.json"
node /path/to/verifier/scripts/reinstall-php-dials.mjs --repair "$PRODUCT" "$scratch/php-dials-installs.json"
```

## Station application objects in PHP and Ruby record fields

The [repaired Station build](https://github.com/seanmorris/lean-bridge/actions/runs/49218783187/job/151415315992) compiles both hosts from ordinary Lean sources and independently frozen reviewed IR. Each host/author pair uses two disjoint source and output directories, with caching disabled and the actual Lake snapshot passed to the compiler. All eight compiler captures satisfy the original source, configuration, elaboration, manifest and archive identities.

The [historical control](station-control.json) and [repaired installations](station-installs.json) independently execute each original caller on stock hosts, then physically move each application and repeat it. Composer installs `lean-bridge/workshop` by name and resolves Brick Math. RubyGems installs the exact local `workshop` gem, which has no dependencies. Both packages embed their native runtime. The offline consumers receive no author project or Lean compiler.

The PHP caller checks both original object identities, Unicode and a large natural, rejection before either borrowed record is read, preservation of the original exception, recovery, independent clones, captured fields and final release. Its oversized result also checks cleanup after partial lowering. The Ruby caller checks original identities, both borrowed records, checked inputs, the original exception, recovery, aliases and lifetime across garbage collection. Both consumers check the complete installed file inventory and identify all four loaded libraries under that package before and after relocation.

These receipts qualify **four host-object field cases**: PHP and Ruby on both author routes. The two fields, eight builds and repeated executions do not multiply that count. To repeat the independent checks, provide the pinned stock PHP image and a dedicated Ruby 3.3.12 installation:

```sh
export LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE=sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3
export LEAN_BRIDGE_RUBY=/absolute/path/to/ruby-3.3.12/bin/ruby
export LEAN_BRIDGE_GEM=/absolute/path/to/ruby-3.3.12/bin/gem
# Run each command from its selected immutable product checkout.
node /path/to/verifier/scripts/reinstall-station-fields.mjs --control "$EARLIER_PRODUCT" "$scratch/station-control.json"
node /path/to/verifier/scripts/reinstall-station-fields.mjs --repair "$PRODUCT" "$scratch/station-installs.json"
```

The control command optionally accepts a final directory containing the authenticated `php-original.zip` and `ruby-original.zip` uploads. It still checks the original run, job, ordered logs, upload metadata and ZIP digests. Without that argument it downloads the same originals.

## Portable Claim resource fields

This check concerns `OwnedCheckedRecords.Claim.holder`, a field containing a resource. The callable fields in the separate Tariff package do not qualify it. The [repaired field workflow](../../../.github/workflows/repaired-portable-owned-fields.yml) builds full and result-only APIs on both author routes and executes the original Python, Ruby and Rust programs. One pass uses Python 3.11.18 and the other 3.12.16.

The original project has no Lake lock. This reproduction preserves that compiler path: it checks the actual source/configuration/compiler identities and rejects an invented Lake dependency record. A recording delegate replaces only the test's compiler import, disables caching and captures each real model, native receipt, package manifest and archive identity before the test removes its source and build directory. After checking both builds, it retains one copy of each identical release archive and a closed Cargo dependency feed.

Independent acceptance is a separate step. `scripts/stage-portable-owner-control.mjs` authenticates a historical route, reopens all three packages from both builds and retains its first handoff. Supply `LEAN_BRIDGE_OWNED_FIELD_VENDOR` and `LEAN_BRIDGE_OWNED_FIELD_WHEEL` to include the exact Cargo dependency archive and Python support wheel checked by the historical report. For example:

```sh
# Run the staging command from the earlier immutable product checkout.
node /path/to/verifier/scripts/stage-portable-owner-control.mjs "$EARLIER_PRODUCT" ordinary-full "$scratch/control-ordinary-full"
# Select the dedicated, pinned downstream tools, then replay one host.
node /path/to/verifier/scripts/reinstall-portable-owner-host.mjs "$scratch/control-ordinary-full" python ordinary-full "$scratch/python-control.json"
```

The replay transfers only the selected release, original caller, verification code, stock language tools and closed dependencies to an offline guest. It resolves the component by public name and runs the same program before and after moving the installation. Rust may compile its normal downstream application; neither the Lean source nor the Lean compiler enters the guest. Historical controls and a green producer alone add no repaired-release cases. The six resource-field cases remain pending until the repaired uploads pass independent replay.

The [independent historical controls](portable-owner-controls.json) pass all four API modes on both Python floors, Ruby and Rust: 16 fresh installations, each exercised before and after relocation. They preserve the original caller bytes, public-name package selections, Python's conditional support-wheel resolution and Cargo's closed registry. They test the replay harness, not the repaired product. Collect them with `node scripts/collect-portable-owner-controls.mjs "$scratch" "$scratch/controls.json"` after staging and replaying every route and host.

Once the repaired producer is successful, `scripts/stage-portable-owner-repaired.mjs` authenticates its original uploads, checks all eight compiler captures and the closed package namespace, and prepares one route for the same offline replay. A running or failed producer cannot satisfy that gate.

Stage each repaired route as `$scratch/<route>-repair`, then save each stock host replay as `$scratch/<route>-repair-<host>.json`. After all four routes and all three hosts finish, collect them with `node scripts/collect-portable-owner-installs.mjs "$scratch" "$scratch/installs.json"`. The collector checks the eight real compiler captures, 16 distinct source/output roots, full and result-only APIs, every Python floor, original public callers and the historical stock results. Rust caller executable hashes are checked separately for each deployment; only those two build-path-dependent binaries may differ between independent compilations. Package contents, runtime and caller identities, dependency resolution, locks and observations must agree. Collection alone does not add matrix cases: final acceptance also pins the actual original upload identities and completed raw receipt.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49221485344/job/151423892221) passed both cold builds. The [authenticated control](portable-owner-hosted.json) binds all five original uploads, their digests, the ordered job log and the compiler-capture comparison. The [completed independent installs](portable-owner-installs.json) pass all 16 stock installations and agree with the historical controls on package bytes and public results. SHA-256: `06b8a35989173e3bbf96c5625c726053fd80ab6bf2a4f6492a7c08c3b7c93841`.

The release ledger admits six resource-field cases: `Claim.holder` on Python, Ruby and Rust, through ordinary-source and reviewed-IR authors. Full and result-only APIs, both Python floors, clean builds and relocations are required evidence, not extra matrix cases. Grant's subtype fields were already covered and receive no additional credit here.

## Rust synchronous iterators

Rust Dials uses two crates: the component and its content-addressed shared runtime. A consumer requests only `dials = "=1.0.0"`; Cargo selects the exact runtime dependency with its async feature disabled. Both original crate pairs have been authenticated and reopened, including regeneration of the component adapters, native loader and shared-runtime sources. Rust's own original and boundary callers remain unchanged.

`scripts/run-repaired-rust-dials.mjs` prepares both original author selections from the repaired checkout, forwards their real Lake snapshots, disables compiler caches and captures the actual native IO build outputs. The [hosted run](https://github.com/seanmorris/lean-bridge/actions/runs/49232294067/job/151458799688) passed all four cold compiler invocations and retained the exact locked third-party Cargo closure with both crate pairs. Preparing that closure fetches and vendors the pinned sources; it does not compile Rust or Lean.

The [fresh stock controls](rust-dials-control.json) and [repaired Cargo installs](rust-dials-installs.json) each request only `dials` by name, resolve the original checksum-bearing component/runtime graph offline and compile the unchanged downstream Rust callers. After source and registry removal, both binaries run at the installed path and again after relocation, with compiler and package-manager access disabled. The callers verify normal, early and exhausted iteration, factory and step failures, unit-valued pulls, error recovery, wrong-thread refusal, non-`Send`/non-`Sync` cursor types and deterministic drop cleanup. Every run also checks that native asset and loader-registry files are cleaned up on normal exit.

The raw repaired receipt SHA-256 is `2da273914ead1a652a859e93fea9ca08c5ca723f05ed52ee6d09394d456c51fd`. The ledger admits only `rust/iterator/ordinary-source/signature` and `rust/iterator/reviewed-ir/signature`. The shared runtime, three effect protocols, clean builds, two callers and two placements are required evidence, not additional cases. Only the two independently compiled caller executable hashes may differ across fresh stock builds; package archives, runtime selection, source, registry checksums, lock and public results must match.

To repeat the checks, use `node scripts/stage-rust-dials-original.mjs "$EARLIER_PRODUCT" <route> "$scratch/<route>-control"` from the original checkout, or `node scripts/stage-rust-dials-repaired.mjs "$PRODUCT" <route> "$scratch/<route>-repair"` from the repaired checkout. Select Rust 1.90.0 through `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO`. Prepare an original-control dependency feed with `node scripts/prepare-rust-dials-registry.mjs "$PRODUCT" "$scratch/registry"`; repaired stages already contain the authenticated `registry` directory. Run `node scripts/reinstall-rust-dials.mjs <stage> <registry-directory> <new-stock-receipt.json>` for each route. The collectors `scripts/collect-rust-dials-control.mjs` and `scripts/collect-rust-dials-installs.mjs` take the scratch root and a new aggregate receipt path. They expect stock outputs named `stock-<route>.json` and `stock-<route>-repair.json`. No Lean or native-runtime compilation occurs locally.

## Stock Rust runtime diagnostic audit

A successful exit and matching stdout do not rule out a shutdown diagnostic on stderr. The three standalone Rust application runners now capture both complete streams and require empty stderr before accepting their public results. Cargo, archive extraction and version-tool diagnostics remain separate; this rule applies to the installed applications. Inspection of the actual original and boundary programs found no successful-path stderr or caught-panic reporting contract to suppress.

The [guarded replay audit](rust-stderr-audit.json) retains twelve fresh stock receipts: both original and repaired releases on both author routes for Dials, Journal and the Gauge/Inspector pair. Every exact-archive installation passed both physical placements with its original public programs, package graph, rejection and cleanup checks. The complete accepted results agree; only the separately checked downstream binary hashes and Pair compiler-diagnostic hashes may reflect temporary build paths. This audit adds no matrix cases and does not claim to finish the wider process-boundary inventory.

To reproduce, rerun the existing `reinstall-rust-dials.mjs`, `reinstall-rust-journal.mjs` and `reinstall-rust-pair.mjs` commands below under the guarded workers, keeping original and repaired outputs separate. Name each result `<family>-<route>-<control-or-repair>.json` in a new directory, then run `node scripts/collect-stock-rust-stderr-audit.mjs <directory> <new-audit.json>`. Collection pins the actual worker/transfer/guard source bytes, requalifies each full stock receipt against its exact accepted archive metadata and compares the complete contracts. Raw audit SHA-256: `b0540495b689ce9cb05bac95a49a3e675baf4a68861bbda3a404c59da93866d0`.

## Rust direct synchronous IO

Journal's six direct functions exercise `BaseIO` state, filesystem `IO`, throwing `EIO` and returned `Except` data. They are separate from the Dials iterator contract. The [original Rust acceptance](../candidate-226b7fe8/journal-rust.json) retains two byte-identical cold builds for each author route. `scripts/stage-rust-journal-original.mjs` authenticates that original job and upload, replays both builds and reopens the complete component/runtime archives, including regeneration of the public adapters and native loader.

Fresh offline Cargo controls request only `journal-rs = "=1.0.0"`. Cargo supplies its exact shared runtime with no async feature or reactor. The unchanged original program checks direct calls, pre-initialization boundary refusal, repeated typed errors, recovery, wrong-thread use and rejection after fork. An independent caller adds UInt32 wraparound, both returned and thrown `Result` tags, embedded-NUL/Unicode payloads, failed reads and writes, size limits and side-effect checks. Both binaries run after removal of the source and registry, then run again after physical relocation with tool paths disabled.

The [repaired Journal build](https://github.com/seanmorris/lean-bridge/actions/runs/49241778967/job/151489789744) passed all four cold compiler invocations. Each used the original source/configuration tree and actual Lake snapshot with caches disabled; eight distinct source/output roots produced matching archives. Both uploads retain their two-crate release, first/second captures and the checksum-locked dependency closure.

The [historical stock controls](rust-journal-control.json) and [independent repaired installs](rust-journal-installs.json) pass both programs at both placements for each author route. The repaired receipt SHA-256 is `4cd0ae44fcaf9c45790b1bfd71732bdcc83aa24113c35937c0ce43cc092c2d81`. Archive bytes, full payload inventories, public adapters, runtime identity/selection, dependency checksums, lock and observations agree with the historical controls. Only the two separately checked downstream executable hashes may differ between independent compilations.

These receipts qualify only `rust/io/ordinary-source/signature` and `rust/io/reviewed-ir/signature`. The six functions, returned and thrown error variants, repeated builds, callers and placements do not multiply the case count. Iterator signatures were qualified separately.

Run `node /path/to/verifier/scripts/run-repaired-rust-journal.mjs "$PRODUCT" --preflight` from the repaired checkout to check inputs without compiling Lean. From the earlier checkout, run `node /path/to/verifier/scripts/stage-rust-journal-original.mjs "$EARLIER_PRODUCT" "$scratch/control"` to recover both historical routes. Select Rust 1.90.0 with `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO`, then run `node scripts/reinstall-rust-journal.mjs "$scratch/control/<route>" <verified-sync-registry> <new-output.json>` per route. The verified registry is the same synchronous dependency closure used by the Dials replay, prepared with `scripts/prepare-rust-dials-registry.mjs`. Only downstream Rust code is compiled locally; the Lean/native-runtime builds run on CI.

For repaired releases, run `node /path/to/verifier/scripts/stage-rust-journal-repaired.mjs "$PRODUCT" <route> "$scratch/<route>-repair"` from the repaired checkout. Each staged directory includes its authenticated `registry` feed. Save the stock replays as `$scratch/stock-<route>.json` for controls and `$scratch/stock-<route>-repair.json` for repaired releases; the control collector also expects the verified feed at `$scratch/registry`. `scripts/collect-rust-journal-control.mjs` and `scripts/collect-rust-journal-installs.mjs` each take that scratch root and a new aggregate receipt path. The installed-case reader rejects missing author routes or placements, stale source/review/metadata, runtime wiring, enabled async features, changed dependencies and reused compiler roots.

## Rust application objects in Gauge record fields

Gauge's `Pair` holds two application-owned meters, copied bytes and a large natural. A separate Inspector package can retain the final meter after the Gauge binding closes. The [original acceptance](../candidate-226b7fe8/rust-pair-fields.json) exercises both component load orders, original `Rc` and error identity, independent data copies, captured fields, rejection before borrowed fields are read, rollback after partial lowering and final-owner release. Cargo also rejects a `Pair` belonging to a different host binding.

`scripts/stage-rust-pair-control.mjs` authenticates and reopens both original cold builds of all three author selections: ordinary Gauge, independently reviewed Gauge and Inspector. The independent stock replay declares only `workshop` and `inspector` by package name; Cargo supplies one exact shared runtime with `host-objects` enabled and async delivery disabled. The original Rust caller is compiled unchanged, the foreign-owner program must fail, and the corrected source is built again. After source and registry removal, both load orders run before and after physical relocation with tool paths disabled.

The [repaired Gauge/Inspector build](https://github.com/seanmorris/lean-bridge/actions/runs/49247569199/job/151509227966) passed six cold compiler invocations, using all three actual Lake snapshots and twelve distinct source/output roots. The reordered review used another fresh source/snapshot and two new roots. It failed with `host-export-contract-mismatch` and issued no release, rather than failing because its snapshot was stale. Both successful builds retained the exact original package bytes, public adapters, native ownership domain and shared-runtime identity.

The [historical stock controls](rust-pair-control.json) and [independent repaired installs](rust-pair-installs.json) pass both Gauge/Inspector combinations. Each resolves the two application packages by public name and runs both load orders before and after physical relocation. The repaired receipt SHA-256 is `85bbd2f5da61421ce0a06214255d448514c54f4eff19249c20afb2c69365bae9`. These receipts qualify only `rust/host-object/ordinary-source/field` and `rust/host-object/reviewed-ir/field`; the two meter fields, Inspector package, six builds, load orders and placements are required checks, not extra cases.

Only the separately checked downstream executable and actual compiler-diagnostic hashes may differ across fresh stock builds because of private build paths. Archive bytes, complete payload inventories, public adapters, runtime selection, dependency checksums, Cargo lock and observed public results must agree. Normal exit must remove native loader asset and registry files.

Preflight from the immutable repaired checkout with `node /path/to/verifier/scripts/run-repaired-rust-pair.mjs "$PRODUCT" --preflight`. Stage the original controls from the earlier checkout with `node /path/to/verifier/scripts/stage-rust-pair-control.mjs "$EARLIER_PRODUCT" "$scratch/control"`. With Rust 1.90.0 selected through `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO`, run `node scripts/reinstall-rust-pair.mjs <stage-root> <ordinary-or-reviewed> <verified-sync-registry> <new-output.json>`. The replay uses the same locked synchronous registry closure as Journal and Dials. No Lean or native runtime is compiled locally.

Stage repaired releases from the immutable repaired checkout with `node /path/to/verifier/scripts/stage-rust-pair-repaired.mjs "$PRODUCT" "$scratch/repair"`. This authenticates all three original uploads and retains their complete capture records plus the verified feed at `$scratch/repair/registry`. Save historical stock results as `$scratch/stock-<route>-control.json`, and repaired stock results as `$scratch/stock-<route>-repair.json`, for `ordinary` and `reviewed`. Collect historical controls with `node scripts/collect-rust-pair-control.mjs "$scratch" <verified-sync-registry> <new-control.json>` and repaired acceptance with `node scripts/collect-rust-pair-installs.mjs "$scratch" <new-installs.json>`. The repaired collector compares against the committed independently executed control.

## Ruby synchronous iterators

Ruby's remaining two cases are synchronous iterator signatures, not asynchronous streams. The original Dials package exposes `BaseIO`, `EIO` and `IO` pull protocols. Its unchanged callers check normal and early iteration, empty and exhausted cursors, factory and step errors, unit-valued pulls, recovery, wrong-thread use, GC cleanup and process-shutdown cleanup.

`scripts/stage-ruby-dials-original.mjs` authenticates both original uploads, reopens both independently built gems per author route and regenerates every Ruby adapter from the archived compiler metadata. It retains one exact handoff and the original callers for an independent stock RubyGems install. `scripts/run-repaired-ruby-dials.mjs` prepares the same author selections from the repaired product with the independently archived review, forwards the real Lake snapshot, disables compiler caches and captures the actual return and files before removing the source and output. The scoped hosted workflow builds each author route twice; it does not by itself qualify an installed consumer.

Preflight without compiling Lean:

```sh
node /path/to/verifier/scripts/run-repaired-ruby-dials.mjs "$PRODUCT" --preflight
```

Run from the immutable product checkout. Matrix credit still requires authenticated repaired uploads and the independent installed positive, negative, boundary, lifecycle and relocation checks.

The [repaired hosted builds](https://github.com/seanmorris/lean-bridge/actions/runs/49228886685/job/151447854194) passed all four compiler invocations. Each used the actual source snapshot and independent review with caches disabled; eight distinct source/output roots produced matching package bytes. The [fresh stock controls](ruby-dials-control.json) and [repaired installs](ruby-dials-installs.json) each resolve both exact `dials` gems by name with stock RubyGems, then run the unchanged original and boundary callers before and after moving the deployment. Every installed payload file is checked, and loader traces confirm that both callers use all three shipped native providers. The Lean compiler and author checkout are absent from the offline, unprivileged consumer.

The raw repaired acceptance SHA-256 is `3ec73aacd8e5f65d10474887584a203bab7040346b503ba90c0645d7dd565912`. The ledger admits only `ruby/iterator/ordinary-source/signature` and `ruby/iterator/reviewed-ir/signature`. The three effect protocols, two builds, two callers and two placements are required checks, not additional matrix cases.

To reproduce, authenticate and stage each original route with `node scripts/stage-ruby-dials-original.mjs "$EARLIER_PRODUCT" <route> "$scratch/<route>-control"`, running from the original checkout. Stage the repaired routes from the immutable repaired checkout with `node scripts/stage-ruby-dials-repaired.mjs "$PRODUCT" <route> "$scratch/<route>-repair"`. Select the Ruby 3.3.12 interpreter and its Gem executable through `LEAN_BRIDGE_RUBY` and `LEAN_BRIDGE_GEM`. For each staged directory, run `node scripts/reinstall-ruby-dials.mjs <stage> <new-output.json>`. Name the control outputs `$scratch/stock-<route>.json` and repaired outputs `$scratch/stock-<route>-repair.json`; collect them with `node scripts/collect-ruby-dials-control.mjs` and `node scripts/collect-ruby-dials-installs.mjs`, each taking the scratch root and a new receipt path. The replay needs the pinned local image and does not rebuild Lean.

## Python direct synchronous IO

Journal's Python wheels expose six direct functions: pure `echo`, stateful `BaseIO` counters, filesystem `IO`, throwing `EIO`, and returned `Except` data. Both CPython 3.11.18 and 3.12.16 are required. A consumer asks pip for only `lean-journal==1.0.0`. Given both ABI wheels and the shared runtime wheel, pip selects the matching component and pulls the exact runtime dependency automatically. Installation is offline and prebuilt-only; the consumer does not compile Lean or native code.

The [original stock controls](python-journal-control.json) authenticate both successful Python lanes inside their shared producer job, whose overall failure came from an unrelated lane. They reopen both original cold builds on each ABI and regenerate the public Python facade, type declarations and component identity. The controls run the unchanged original caller plus an independent boundary caller before and after physically moving the installation. They check all installed files and pip's rewritten RECORDs, loaded component/runtime providers, UInt32 boundaries and wrapping, EIO error payloads versus returned Result values, IO failures, NUL/Unicode round trips, invalid-surrogate refusal, wrong-thread refusal, recovery, fork safety and absence of an async reactor. The raw control SHA-256 is `04026e5c017009469b60f53be72ea248f94f01ede5e28934f1db0e579865e4a3`.

The stock guest includes an independently pinned CPython executable and its matching `libpython`. Its interpreter-library search path contains only the Python installation's `lib` directory; no Lean or component library path is supplied. The observer confirms that all three shipped native providers come from the installed wheel payload and that the loaded Python library matches the interpreter floor. The package source, author checkout and wheel feed are absent when the callers execute, and tool access is disabled.

The [repaired producer workflow](../../../.github/workflows/repaired-python-journal.yml) requires eight cold builds: two author routes, two ABIs and two independent passes. Each invocation forwards its actual source/Lake snapshot, disables caches and captures the actual compiler return and generated files before removing its private roots. Sixteen distinct source/output roots are required. Preparing inputs or completing the historical controls adds no repaired matrix credit; admission also requires authenticated repaired uploads and independent installed replays on both ABIs.

Preflight from the immutable repaired checkout with `node /path/to/verifier/scripts/run-repaired-python-journal.mjs "$PRODUCT" --preflight`. Stage historical controls from the earlier checkout with `node /path/to/verifier/scripts/stage-python-journal-control.mjs "$EARLIER_PRODUCT" "$scratch/control"`. Set `LEAN_BRIDGE_COLLECTION_PYTHONS` to a JSON array containing the two pinned stock interpreter paths, in 3.11/3.12 order. Run `node scripts/reinstall-python-journal.mjs "$scratch/control" <ordinary-or-reviewed> "$scratch/stock-<route>-control.json"` for each route, then collect with `node /path/to/verifier/scripts/collect-python-journal-control.mjs "$EARLIER_PRODUCT" "$scratch" <new-control.json>` from the earlier checkout. The replay uses the pinned offline guest image and one low-priority CPU.

The scoped [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49255274121) runs independently of later acceptance-tool commits. After it succeeds, stage all four authenticated uploads with `node /path/to/verifier/scripts/stage-python-journal-repaired.mjs "$PRODUCT" "$scratch/repair"` from the immutable repaired checkout. Replay each route with `node scripts/reinstall-python-journal.mjs "$scratch/repair" <ordinary-or-reviewed> "$scratch/stock-<route>-repair.json"`. Collect with `node scripts/collect-python-journal-installs.mjs "$scratch" <new-installs.json>`. The collector reauthenticates the original job and uploads, checks all eight compiler captures and both independent stock applications, and compares them against the committed historical control. Its completed raw receipt must still be pinned by the release ledger before either repaired signature is counted.

The producer passed all eight cold builds. All four authenticated uploads reproduce the original wheel bytes, complete inventories, generated interfaces, source/snapshot identities and runtime dependency. The [independent repaired installs](python-journal-installs.json) pass the original and boundary callers on both interpreter floors at both physical placements. Their raw SHA-256 is `a36afb5a1a19007366a3ae8cc15b8d1415d54f5dba687cda9a1b13e273661680`. The release ledger admits exactly `python/io/ordinary-source/signature` and `python/io/reviewed-ir/signature`; the two ABIs, repeated cold builds, six calls and placements are required evidence, not additional cases.

The diagnostic audit replays both original and repaired author routes with complete stderr capture, including interpreter shutdown. All four fresh stock receipts match the committed acceptance byte-for-byte. Unexpected stderr is fatal even after exit status zero. The single allowed diagnostic is CPython 3.12's exact multithreaded-fork deprecation notice from line 79 of the unchanged original caller's deliberate PID-guard test. Its program path and actual spawned PID must match; the same notice on another line, caller or interpreter, a duplicate notice, or any appended shutdown error fails. No Python warning filter or stderr redirection suppresses diagnostics. The shared default runner used by the other Python stock callers still requires empty stderr.

## Python synchronous iterators

Python uses its own Counting fixture, not the Dials API used by other language examples. Its three immediate pull protocols cover `BaseIO`, `EIO` and filesystem `IO`, including Unit-valued items. The unchanged original callers check lazy factories, normal/early/exhausted iteration, factory and pull failures, idempotent close, owning-thread affinity, cross-thread destruction, seven finalizers, normal process shutdown and fork safety. A separate boundary caller checks rejection of invalid Nat arguments on the first pull, a 131-bit argument, typed factory/pull failures and recovery. None uses an event loop.

The [fresh original controls](python-counting-control.json) authenticate all five original uploads and reopen all eight original wheel handoffs. Both author routes pass fresh stock pip installs on CPython 3.11.18 and 3.12.16, before and after physical relocation. Pip requests only `lean-counting==1.0.0` and selects the correct ABI wheel and exact shared runtime automatically, offline and prebuilt-only. The complete installed namespace and rewritten RECORDs are checked, as are all three loaded native providers, the pinned host libpython, finalizer files and original stdout. The original control SHA-256 is `ee90d4b3610b30f63592498a74adea1ea7701255668bcc6c7428748dad91d76e`.

The [repaired workflow](../../../.github/workflows/repaired-python-counting.yml) requires eight cold builds and sixteen distinct source/output roots, with caches disabled and each actual Lake snapshot forwarded to the compiler. Both reviewed ABI builds also exercise the original compiled protocol checks: a Task-returning step must be refused as non-immediate, the filesystem finalizer must require its capability grant, and a stale reviewed pull protocol must be rejected. Historical controls and producer preflight do not grant repaired matrix credit; admission also requires authenticated uploads and independent installed replays on both ABIs.

Run producer preflight from the immutable repaired checkout with `node /path/to/verifier/scripts/run-repaired-python-counting.mjs "$PRODUCT" --preflight`. Stage historical controls from the earlier checkout with `node /path/to/verifier/scripts/stage-python-counting-control.mjs "$EARLIER_PRODUCT" "$scratch/control"`. Select the two pinned stock interpreters using `LEAN_BRIDGE_COLLECTION_PYTHONS` as a JSON array in 3.11/3.12 order. Replay each route using `node scripts/reinstall-python-counting.mjs "$scratch/control" <ordinary-or-reviewed> "$scratch/stock-<route>-control.json"`. Collect from the earlier checkout with `node /path/to/verifier/scripts/collect-python-counting-control.mjs "$EARLIER_PRODUCT" "$scratch" <new-control.json>`. Local checks use one low-priority CPU; Lean/native compilation runs only on CI.

The scoped [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49260629031) runs independently of later acceptance-tool commits. Once successful, stage its four uploads from the immutable repaired checkout using `node /path/to/verifier/scripts/stage-python-counting-repaired.mjs "$PRODUCT" "$scratch/repair"`. This validates all eight real compiler captures and the compiled protocol refusals before retaining a deduplicated wheel feed. Replay both author routes using `node scripts/reinstall-python-counting.mjs "$scratch/repair" <ordinary-or-reviewed> "$scratch/stock-<route>-repair.json"`, then collect with `node scripts/collect-python-counting-installs.mjs "$scratch" <new-installs.json>`. The collector independently reauthenticates the hosted job and compares the complete installed observations with the original stock controls. Matrix admission separately pins the completed raw receipt and original hosted upload identities.

The hosted producer passed all eight builds and the compiled protocol checks on both ABI floors. All four uploads reproduce the original wheel bytes and source-derived interfaces. The [independent repaired installs](python-counting-installs.json) pass all three callers on both interpreters at both placements, with the same dependency resolution, payloads, counters, finalizer markers and outputs as the original controls. Original and repaired replays also pass the stricter successful-exit stderr check: Python can otherwise report an ignored shutdown exception while returning exit status zero. The completed receipts remain byte-identical under that guard. Raw repaired SHA-256: `e0c9d5c558c1e00ad5ba5e8c837d3de029fd1729a745d28e46268b549134f17d`.

The ledger admits only `python/iterator/ordinary-source/signature` and `python/iterator/reviewed-ir/signature`. The three effect protocols, eight cold builds, both ABIs, compiled refusal checks, subprocesses and relocations are requirements for those two cases, not additional cases.

## Python objects in Rack fields

Python's `Workshop.Rack` contains the application's original `Box` objects in `primary` and `backup`, with a copied UInt32 `offset` between them. This is a separate API from Rust's Gauge/Inspector example. Its independent reviewed interface changes the explanatory text, not the compiler-owned field layout or borrow/lease rules.

The [original stock controls](python-rack-control.json) authenticate all five original uploads and both cold builds on CPython 3.11.18 and 3.12.16. They independently regenerate the complete host-bound Python facade, stubs, record classes, imported `Box.read` contract and component identity. Fresh offline pip installations ask only for `lean-meter==2.0.1`; pip chooses the matching ABI and exact shared runtime automatically. No Lean source or compiler enters the stock consumer.

Both original author routes pass before and after physical relocation. The unchanged original caller verifies object identity, aliases, immutable fields, validation before host callbacks, the original exception instance, explicit disposal and final-owner release. The boundary caller adds UInt32 wrapping, invalid scalar and callback-result types, failed late-field conversion rollback, recovery, and release of retained objects after the binding scope ends. All installed files and rewritten RECORDs are checked, as are mapped native providers, matching host libpython and clean stdout/stderr. Raw original control SHA-256: `082281df43e770ada4c88f7d1aef8100e85048a6fbf0845cff9f2b6ca9b9b1f9`.

The [repaired producer](../../../.github/workflows/repaired-python-rack.yml) requires eight cold builds with actual source/Lake snapshots and disabled caches. It also attempts a reordered-field review on each ABI with a newly captured source and dependency snapshot; rejection must be the semantic contract mismatch, not a stale-snapshot error, and no release may be produced. All ten compiler invocations need distinct source and output directories: twenty roots in total. Historical controls and preflight do not grant repaired matrix credit; the new wheels still require authenticated uploads and independent installed replay on both ABIs.

From the immutable repaired checkout, preflight with `node /path/to/verifier/scripts/run-repaired-python-rack.mjs "$PRODUCT" --preflight`. Stage historical controls from the earlier checkout using `node /path/to/verifier/scripts/stage-python-rack-control.mjs "$EARLIER_PRODUCT" "$scratch/control"`. Set `LEAN_BRIDGE_COLLECTION_PYTHONS` to the pinned interpreter paths as a JSON array in 3.11/3.12 order. For each route, run `node scripts/reinstall-python-rack.mjs "$scratch/control" <ordinary-or-reviewed> "$scratch/stock-<route>-control.json"`. Collect from the earlier checkout with `node /path/to/verifier/scripts/collect-python-rack-control.mjs "$EARLIER_PRODUCT" "$scratch" <new-control.json>`. Local checks stay on one low-priority CPU; Lean/native compilation runs on CI.

The scoped [repaired build](https://github.com/seanmorris/lean-bridge/actions/runs/49267159697/job/151575799147) passed all eight cold builds and both fresh reordered-review refusals. All four uploads reproduce the original wheels, complete payload inventories, generated interfaces, imported nominal identity, source/Lake snapshots and exact shared-runtime dependency. Each rejected review failed with `host-export-contract-mismatch`, issued no release, and used its own new source/snapshot rather than a stale snapshot. Twenty distinct source/output roots were checked.

The [independent repaired installs](python-rack-installs.json) pass both callers on both Python versions at both placements. Dependency selection, installed payloads and RECORDs, loaded providers, original object/exception identity, wrapping, conversion rollback and final-owner release agree with the original controls. Runtime callers reject successful-exit stderr as well as nonzero exit, so ignored shutdown exceptions cannot silently pass. The raw repaired receipt SHA-256 is `9e3e747400dc9857e99988a26ddaa8f1b76eb2cb296aceade0057871eef4f175`.

To reproduce repaired acceptance, stage the four authenticated uploads from the immutable repaired checkout with `node /path/to/verifier/scripts/stage-python-rack-repaired.mjs "$PRODUCT" "$scratch/repair"`. Replay both routes using `node scripts/reinstall-python-rack.mjs "$scratch/repair" <ordinary-or-reviewed> "$scratch/stock-<route>-repair.json"`, then collect with `node scripts/collect-python-rack-installs.mjs "$scratch" <new-installs.json>`. Collection reauthenticates the original hosted job and uploads and checks the actual ten compiler invocations against the independent stock controls. Ledger admission separately pins the completed raw receipt and hosted provenance.

These receipts qualify only `python/host-object/ordinary-source/field` and `python/host-object/reviewed-ir/field`. The two identity-bearing fields, two ABI floors, repeated builds, rejected reviews, callers and placements are requirements for those two cases, not additional cases.

## Python nominal Subtype parameters

The final Python input cases use the full `NominalPrimitiveSubtypes` package: nineteen primitive bases, per-use A/B constructors, nested records, options, arrays, variants, aliases and Fin bounds. Its constructor-free result-only projection cannot qualify an input case. The unchanged original caller checks 1,225 conditions and 283 expected refusals per execution; the historical report explicitly does not claim a separate constructor/source entry probe.

`scripts/stage-python-nominal-control.mjs` authenticates the [original dispatch](https://github.com/seanmorris/lean-bridge/actions/runs/47818393102/job/146626324478), its terminal first attempt and original upload. It independently checks the full original records for both author routes, including both clean builds, both Python floors, physical relocation, complete archive inventories and regeneration of the Python interface. It retains each full wheel and the original caller for fresh stock controls. The independently authored review is restored unchanged from those authenticated records. These checks do not add repaired matrix credit.

The [scoped repaired producer](../../../.github/workflows/repaired-python-nominal.yml) builds each full author route twice with disabled caches and distinct source/output roots. It preserves the original lock-absent invocation; it does not manufacture a dependency lock or Lake snapshot. Each wheel is Python-version-neutral (`py3-none`) and contains its runtime, so four compiler invocations suffice. Independent installed acceptance still requires fresh pip applications on both Python 3.11 and 3.12, negative/boundary checks and relocation. Consumers require no Lean compiler, adapter or manual runtime setup.

From the earlier immutable checkout, stage original controls with `node /path/to/verifier/scripts/stage-python-nominal-control.mjs "$EARLIER_PRODUCT" "$scratch/control"`. From the repaired checkout, run `node /path/to/verifier/scripts/run-repaired-python-nominal.mjs "$PRODUCT" --preflight` without compiling Lean. Compilation itself runs only in the hosted workflow. Producer completion alone does not qualify either installed parameter case.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49271309068/job/151589993392) passed all four actual cold builds, using eight distinct source/output roots. Both authenticated uploads reproduce the complete original wheels, original compiled models, public interfaces, source identities and embedded runtime. The [fresh original controls](python-nominal-control.json) and [repaired installs](python-nominal-installs.json) each pass the unchanged 1,225-check/283-refusal caller plus the independent boundary caller on CPython 3.11.18 and 3.12.16, at both physical placements. Pip requests only `nominalprimitivesubtypes==1.0.0`, offline and prebuilt-only, with no dependency or runtime request.

The boundary caller checks twenty scalar type/range refusals, a failed nominal constructor, the 16 MiB conversion budget, recovery, frozen copied records and input alias isolation. It also distinguishes constructor A's stricter input policy from the Subtype predicate itself: A rejects the 131-bit even Nat, while B accepts it and adds two. The copied-value ctypes profile does not load `libpython` into the statically linked stock executables. Observations verify the actual `/proc/self/exe` digest, absence of mapped `libpython`, and all four shipped native providers. No Lean/component library search path is supplied. All runtime callers reject unexpected stderr, including shutdown errors with exit status zero.

The compact receipts retain complete archive/installed inventories and the byte identities of the full compiled metadata. The collector reopens the actual full models and wheels and reauthenticates the original hosted run before writing either receipt; its comparison hashes bind all actual compiler captures. It does not replace model verification with hand-written signatures. Raw original control SHA-256: `b7a3d75c32d3c62cc5c95bd4ab7614a07dcc83b20a65c1403ca1b68b1c92e434`. Raw repaired SHA-256: `3ffce2f288faa13599064c3b4b9e635eb58c4a6488c0f9feee90872eda7ea8e2`.

To reproduce, select the two pinned Python executables with `LEAN_BRIDGE_COLLECTION_PYTHONS` in 3.11/3.12 order. Run `node scripts/reinstall-python-nominal.mjs "$scratch/control" <ordinary-or-reviewed> "$scratch/stock-<route>-control.json"` for both original routes. Collect with `node scripts/collect-python-nominal.mjs --control "$scratch" <new-control.json>`. Stage repaired uploads from the immutable repaired checkout with `node /path/to/verifier/scripts/stage-python-nominal-repaired.mjs "$PRODUCT" "$scratch/repair"`; replay both routes with the same reinstall command using `repair` and `stock-<route>-repair.json`, then collect with `node scripts/collect-python-nominal.mjs --repair "$scratch" <new-installs.json>`. Independent installs use the pinned offline, unprivileged image and one low-priority CPU; no Lean or native compilation runs locally.

The ledger admits only `python/subtype/ordinary-source/parameter` and `python/subtype/reviewed-ir/parameter`. Primitive bases, nested sites, interpreter floors, checks, builds and placements do not multiply these two cases. These receipts do not claim a separate Lean constructor/source entry trace.

## Perl checked callbacks: bounded fields and positive results

The remaining callback cases use two different public APIs. `ReviewedCallbacks` passes bounded values to the host, accepts bounded arguments through leased closures and checks `Tile.digit : Fin 5`. Its Lean-produced bounded result does not qualify a host-produced callback reply. `CallbackSubtypes` checks positive values in both callback directions and the enclosing exported result. Across both author routes these cover four Fin cases and six Subtype cases, not one case per ABI or install mode.

`scripts/stage-perl-checked-original.mjs` authenticates the original [Fin run](https://github.com/seanmorris/lean-bridge/actions/runs/48264298767/job/148165677273) or [Subtype run](https://github.com/seanmorris/lean-bridge/actions/runs/48261845236/job/148157415192), all five uploads and the ordered runner records. It checks both original cold builds, terminal TAP, complete component/runtime distributions and every original four-ABI installation trace before retaining an exact handoff for fresh stock consumers. The independently authored reviews are restored unchanged from those authenticated records. The current generator reproduces the public XS and Perl facade in all four original author/suite packages.

The [scoped repaired producer](../../../.github/workflows/repaired-perl-checked.yml) builds both suites and both author routes twice. Each invocation disables caches, uses a distinct source/output pair, preserves the original lock-absent invocation and compiles XS for all four pinned version/threading combinations. It captures the actual returned manifest, written models/receipts, selected interpreters and complete release bytes. Eight cold builds and sixteen source/output roots are required. Installed qualification remains separate: both prebuilt XS and XS-only fallback, automatic runtime resolution and source-free relocated public callers must still pass on every ABI before the ledger admits any case.

From the original checkout, stage each suite with `node /path/to/verifier/scripts/stage-perl-checked-original.mjs "$EARLIER_PRODUCT" <fin-or-subtype> "$scratch/<suite>-control"`. From the repaired checkout, preflight with `node /path/to/verifier/scripts/run-repaired-perl-checked.mjs "$PRODUCT" --preflight`. Preflight does not compile Lean and does not qualify an installed consumer. Lean/native-core compilation runs only on the scoped hosted workflow.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49277390264/job/151611004054) passed all eight cold builds. `scripts/stage-perl-checked-repaired.mjs` authenticates the terminal first attempt, ordered build logs, four upload events, both captures per group, actual full models and all archive bytes. It retains five unique archives for the four release groups, using hard links for repeated runtime payloads. Run it from the immutable repaired checkout as `node /path/to/verifier/scripts/stage-perl-checked-repaired.mjs "$PRODUCT" "$scratch/repaired"`.

`scripts/reinstall-perl-checked.mjs` tests one suite/author on all four actual interpreters, first with prepared XS and then with XS-only fallback. Stock `cpanm` requests only the component module; its declared dependency supplies the exact shared runtime. The guest has no network, Lean compiler, author tree, credentials or custom runtime search path. The unchanged original caller and an additional boundary caller run before and after physically moving the installation. Both processes must produce the expected results with empty stderr; the observer checks the actual interpreter, both loaded Perl modules and all five loaded XS/native Lean providers against the installed inventory. Perl's legitimate architecture-specific module directories are resolved from that inventory rather than assumed. Both complete install receipts and traces are independently requalified; fallback can compile only the shipped XS shims, never Lean or runtime code.

Use `node scripts/reinstall-perl-checked.mjs --control "$EARLIER_PRODUCT" "$scratch/<suite>-control/<route>" /absolute/path/to/perl-prefixes <suite> <route> "$scratch/<suite>-<route>-control-stock.json"` for each `fin`/`subtype` and `ordinary`/`reviewed` combination. Use `--repair`, `$PRODUCT`, `$scratch/repaired/<suite>-<route>` and a `-repair-stock.json` output for repaired installations. The pinned offline image is selected through `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE`; `LEAN_BRIDGE_NATIVE_REPLAY_CPU=3` keeps downstream compilation on one low-priority CPU. Per-ABI raw results survive aggregate validation errors in `<output>.parts`; only a completed final receipt qualifies. After every group passes, collect with `node scripts/collect-perl-checked.mjs --control "$scratch" "$scratch/perl-checked-control.json"`, then `--repair` and a new repaired receipt path. Collection reauthenticates hosted records and reopens full actual compiled models and exact archives before retaining their identities and complete installation traces.

The completed [original controls](perl-checked-control.json) and [repaired installations](perl-checked-installs.json) each pass all thirty-two suite/author/ABI/mode installations. Every installation runs the unchanged original caller and the independent boundary caller at both physical placements. The Fin boundary caller checks 131-bit Nat payloads, both ends of bounded inputs, nested fields, type/range refusals, callback-entry prevention, original exception identity, recovery and idempotent close. The positive-Subtype caller additionally distinguishes rejected recovery values from invalid host replies and checks nested positive results. Actual interpreter, facade and all five loaded native providers match the installed bytes. Complete closed inventories permit only the traced package payloads, their receipts and stock cpanm bookkeeping; an extra adapter is rejected even if its reported inventory digest is updated. Empty shipped files must retain the empty-file digest.

Raw original-control SHA-256: `6039bbde5f87eb8df5d33551d37799fbc8d5386fb11d8081b8a0bc6d1a408701`. Raw repaired-install SHA-256: `a86a591f554df00550f8d3ff1682e8adcc5754a1bd7eceba69038df364977582`. The receipts preserve all compiler invocation fields, complete-model identities, original archive/installed inventories, raw install receipts, traces, resolver transcripts and in-process observations. Only four Fin field/callback-parameter cases and six Subtype callback-parameter/callback-result/export-result cases enter the ledger. Four interpreter variants, both XS modes, eight compiler builds and repeated placements do not multiply those ten cases. Fin callback results and direct Subtype parameters remain separate contracts.

## Perl synchronous iterator signatures

The Dials package retains all four synchronous protocols: scalar sequences, checked iteration, nullable Unit steps and leased Ticket values with resource-bearing typed step errors. The unchanged original caller tests normal exhaustion, early close, finalization, fork/thread guards, original exception identity and the leased error payload's final owner. The separate original observer distinguishes a Unit value from EOF, factory failure from step failure, and successful recovery without loading an asynchronous framework.

`scripts/stage-perl-cursor-original.mjs` reauthenticates the original [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48444268342/job/148803659754), both build uploads, its complete ordered control traces and the [independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48446891892/job/148812771634). Every original install row must match the independent acceptance receipt by hash. From the immutable original checkout, run `node /path/to/verifier/scripts/stage-perl-cursor-original.mjs "$EARLIER_PRODUCT" "$scratch/control"`. Both full actual compiled APIs, native binding/elaboration records, dependency snapshots and exact distribution pairs survive staging. Their generated contract fixture is pinned to SHA-256 `c662fb69dc0d28266e177c25cfe978e3d5f3e387b8cdc3e10c33078cdb1f0903`.

The [scoped repaired producer](../../../.github/workflows/repaired-perl-cursor.yml) requires both full authors twice on all four explicitly selected Perl ABIs, caches disabled and eight distinct source/output roots. It forwards each actual original dependency snapshot into the compiler. From the immutable repaired checkout, `node /path/to/verifier/scripts/run-repaired-perl-cursor.mjs "$PRODUCT" --preflight` checks the actual source inventory, independent review, author trees and snapshots without compilation. Lean/native compilation runs only on the hosted workflow. Full written compiler files, returned manifests and exact packages are checked before private cleanup; diagnostic archives are retained on a later acceptance failure. Compiler success alone grants neither installed iterator case: independent stock cpanm resolution, both XS modes, unchanged public programs, actual providers and physical relocation remain required.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49406942346/job/152071531549) passed all four full builds. From the immutable repaired checkout, stage its authenticated terminal first attempt, original upload events, all four complete compiler captures and exact package pairs with `node /path/to/verifier/scripts/stage-perl-cursor-repaired.mjs "$PRODUCT" "$scratch/repair"`. Both original public APIs and all component/runtime archive bytes reproduce. No reduced interface or hand-built model substitutes for the actual compiled native binding.

For each author route, run `node scripts/reinstall-perl-cursor.mjs --control "$EARLIER_PRODUCT" "$scratch/control" /absolute/path/to/perl-prefixes <route> "$scratch/<route>-control-stock.json"`. Use `--repair`, `$PRODUCT`, `$scratch/repair` and a new repaired output for repaired installations. Stock cpanm requests only `LeanBridge::Dials`; the exact runtime is an automatic dependency. Every ABI and XS mode runs the unchanged iterate, fork and shutdown programs plus the original boundary observer, before and after physically moving the installation. A fresh finalization marker and fresh provider sidecar are required for every process. Unexpected application stderr fails immediately. The preload observes the actual interpreter, all loaded LeanBridge modules and all six mapped native/XS providers without changing the public entry point. Runtime traces use the frozen SDK; component traces independently qualify the exact archived loader's single XS-digest substitution. Full installed inventories, actual install receipts, resolver records and per-ABI raw observations survive validation failures. Keep local downstream XS work on one low-priority CPU with `LEAN_BRIDGE_NATIVE_REPLAY_CPU=3` and select the pinned offline image through `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE`.

The [original controls](perl-cursor-control.json) passed all sixteen fresh installations across both complete authors, four ABIs and both XS modes. The three original lifecycle modes and the separate boundary program execute at both placements, including post-exit finalization, typed error/lease identity, recovery and actual native-provider checks. Recollect with `node scripts/collect-perl-cursor.mjs --control "$scratch" "$scratch/perl-cursor-control.json"`. The collector reauthenticates the original terminal producer and independent replay, reopens complete actual metadata and package pairs, and requalifies all stock observations before writing acceptance. Raw original-control SHA-256: `dc32c96cc3becbe4229e6603766607f7fc576d7fbaf24ef33d6c6faba6e7c8bd`. These controls grant no repaired-release case credit.

The [repaired installations](perl-cursor-installs.json) completed the same full stock matrix: thirty-two fresh original/repaired installations and 256 public-program executions. Both complete compiled authors reproduce the original APIs, native metadata and exact archives. Collect repaired acceptance with `node scripts/collect-perl-cursor.mjs --repair "$scratch" "$scratch/perl-cursor-installs.json"`; the collector reauthenticates the repaired terminal first attempt and original upload events, reopens every complete actual package pair and capture, and requalifies the original controls and all repaired stock observations. Raw repaired-install SHA-256: `cbc9cf17ede45ba70ff25701b6be3068aa46d177af6f1d2117edc305f60d7b55`. Exactly `perl/iterator/ordinary-source/signature` and `perl/iterator/reviewed-ir/signature` enter the ledger. Four protocols, eight exports, leased error payloads, four ABI variants, delivery modes and repeated builds/placements add no extra cases.

## Perl application-owned host-record fields

This pair uses Gauge's real `Pair` records and the independently compiled Inspector peer. The `lead` and `spare` fields preserve imported application-object identity; copied bytes and large integers remain independent values. Both unchanged application programs exercise both import orders, exception instance identity, partial-result rollback, invalid-input refusal before a host call and the cross-package final owner. Copied-value records and the task-worker profile cannot substitute for this host-record contract.

`scripts/stage-perl-pair-original.mjs` authenticates the original [producer](https://github.com/seanmorris/lean-bridge/actions/runs/48435582984/job/148773395475), all three original uploads, both cold build sets and all thirty-two original ABI/mode traces. It also reauthenticates the [independent hosted replay](https://github.com/seanmorris/lean-bridge/actions/runs/48439067326/job/148785579103) and its exact receipt. All three complete public APIs, compiled elaboration/native binding records and generated host payloads are reopened; the runtime is stored once alongside the three distinct component archives. From the immutable original checkout, run `node /path/to/verifier/scripts/stage-perl-pair-original.mjs "$EARLIER_PRODUCT" "$scratch/control"`.

The [scoped repaired producer](../../../.github/workflows/repaired-perl-pair.yml) requires six cold builds: ordinary Gauge, independently reviewed Gauge and Inspector, each twice on all four explicitly selected real Perl ABIs. It forwards the actual captured Lake snapshots into every compiler call and disables caches. A seventh invocation reverses the reviewed record fields, captures its new source/dependency snapshot and must fail with the semantic contract mismatch, not a stale-snapshot error. Fourteen distinct source/output roots are required. Complete compiler files, manifests and exact archives survive acceptance failures; an unexpected successful negative build retains its actual package handoff before cleanup.

From the immutable repaired checkout, `node /path/to/verifier/scripts/run-repaired-perl-pair.mjs "$PRODUCT" --preflight` checks all original author trees, source inputs, dependency snapshots and reordered-review inputs without Lean/native compilation. Actual compilation runs only on the scoped hosted workflow. Compiler success alone does not qualify either field position: clean stock installations must still prove automatic shared-runtime resolution, both XS delivery modes, both unchanged programs/import orders and physical relocation on every ABI.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49303661098/job/151702276505) passed all six cold builds and the fresh-snapshot semantic refusal. Every complete API, elaboration record, native binding and exact package archive reproduces the original release. Stage its authenticated uploads from the immutable repaired checkout with `node /path/to/verifier/scripts/stage-perl-pair-repaired.mjs "$PRODUCT" "$scratch/repair"`.

For each primary author (`ordinary-source` and `reviewed-ir`), run `node scripts/reinstall-perl-pair.mjs --control "$EARLIER_PRODUCT" "$scratch/control" /absolute/path/to/perl-prefixes <route> "$scratch/<route>-control-stock.json"`. Use `--repair`, `$PRODUCT`, `$scratch/repair` and a new repaired output for the corresponding repaired installation. Stock cpanm requests only `LeanBridge::Gauge` and `LeanBridge::Inspector`; their declared dependencies resolve one shared runtime automatically. Both XS delivery modes run both unchanged programs in both import orders before and after physically relocating the application. The original prefix must be absent. A read-only preload records the actual interpreter, all loaded LeanBridge Perl modules and all seven mapped XS/native libraries. Every application process must finish with empty stderr. Select the pinned offline image through `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE` and restrict local downstream XS compilation with `LEAN_BRIDGE_NATIVE_REPLAY_CPU=3`.

The [original controls](perl-pair-control.json) and [repaired installations](perl-pair-installs.json) passed all thirty-two fresh installations across both products, both primary authors, all four real ABIs and both XS modes: 256 unchanged public-program executions. Runtime traces come from the frozen SDK; the independent host-record verifier attributes each component's sealed loader to the exact single XS-digest substitution and checks every other installed payload byte. Full actual install receipts, closed inventories, resolver transcripts, loaded providers and raw per-ABI observations are retained. Extra adapters fail even with an updated inventory digest.

Collect again with `node scripts/collect-perl-pair.mjs --control "$scratch" "$scratch/perl-pair-control.json"`, followed by `--repair` and a new repaired receipt path. Collection reauthenticates the original producer and independent replay, or the repaired terminal first attempt and original upload events, then reopens all actual packages/full metadata and requalifies the stock executions before writing acceptance. Raw original-control SHA-256: `c144450cdbe4cb190146c82181c6a2226d78bfeffef2e0b39bfaa6c8eee5c351`. Raw repaired-install SHA-256: `6b5742f80ff81ec127c2dd9b4ab48553bcd7a558dab92a5ef968a21ec8426c41`. Exactly `perl/host-object/ordinary-source/field` and `perl/host-object/reviewed-ir/field` enter the ledger. Inspector, repeated compiler builds, interpreter variants, delivery modes, import orders and physical placements add no extra matrix cases.

## Perl recursive Envelope fields

The recursive-field pair preserves the original eighteen-export `LeanBridge::Recursive` package and its independently authored review. The original caller covers copied scalar/recursive values, mutually recursive types, wide constructors, alias isolation, conversion budgets and process/thread guards. The boundary program checks an empty tree, twelve nested branches, a rejected cycle and successful recovery.

Authenticate the original independent replay with `node scripts/accept-candidate-perl-envelope.mjs --inspect`. From the immutable original checkout, stage both exact original package pairs with `node /path/to/verifier/scripts/stage-perl-envelope-original.mjs "$EARLIER_PRODUCT" /path/to/verifier/docs/evidence/candidate-226b7fe8/perl-recursive-envelope.json "$scratch/control"`. The stager reauthenticates both producer uploads, both original cold builds, every ABI/mode trace and the complete actual models and generated PM/XS before retaining the handoffs.

The [scoped repaired producer](../../../.github/workflows/repaired-perl-envelope.yml) builds both full authors twice on all four actual Perl ABIs, with caches disabled and eight unique source/output roots. From the immutable repaired checkout, `node /path/to/verifier/scripts/run-repaired-perl-envelope.mjs "$PRODUCT" --preflight` checks the complete source recipe, independent review and original author trees without compilation. Actual Lean/native compilation is hosted only. Full models, returned manifests, interpreter probes and exact archives are captured before cleanup; available diagnostics are uploaded on failure. Producer success alone does not qualify either installed field case.

For each original author, run `node scripts/reinstall-perl-envelope.mjs --control "$EARLIER_PRODUCT" "$scratch/control/<route>" /absolute/path/to/perl-prefixes <route> "$scratch/<route>-control-stock.json"`. Repaired handoffs are staged from the immutable repaired checkout with `node /path/to/verifier/scripts/stage-perl-envelope-repaired.mjs "$PRODUCT" "$scratch/repair"`; use `--repair`, `$PRODUCT`, `$scratch/repair/<route>` and a new repaired output for their stock installations. Select the pinned offline image through `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE`, and keep local downstream XS compilation on one low-priority CPU with `LEAN_BRIDGE_NATIVE_REPLAY_CPU=3`.

Stock cpanm requests only `LeanBridge::Recursive`; its package dependency supplies the exact runtime. Every ABI and XS mode executes both unchanged public programs, with the unchanged setup, before and after physical relocation. Unexpected stderr is fatal. A read-only preload observes the actual interpreter, both loaded Perl modules and all five native/XS providers without wrapping the original programs. Boundary-reported module paths must match those actual providers before becoming prefix-relative in retained outcomes. Every raw installation receipt, trace, resolver record and complete installed inventory is independently requalified; extra adapters are forbidden. Per-ABI records survive aggregate-validation failures. The collector requires fresh original and repaired consumer acceptance before either recursive field enters the matrix ledger.

The [complete original controls](perl-envelope-control.json) passed all sixteen fresh installations: both authors, four real Perl ABIs and both XS modes, each running both programs before and after relocation. `node scripts/collect-perl-envelope.mjs --control "$scratch" "$scratch/perl-envelope-control.json"` reauthenticates the terminal original producer and independent hosted replay, reopens both full package pairs and checks the actual metadata and stock traces before writing the receipt. Raw original-control SHA-256: `e59743298d905772cc1ae3df9601f985bb169ca040f52ed70913ac058ff72b83`. Mutation tests reject lost checks, cycle acceptance, failed recovery, a changed setup, foreign boundary/provider paths, a rebuilt native payload, manual runtime requests and self-consistent extra adapters. These original controls do not qualify repaired release cases.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49295379444/job/151673249825) passed all four cold builds. Its authenticated captures preserve eight distinct source/output roots, every explicit interpreter selection, full actual models/native components/manifests and both exact package pairs. All original archive bytes and generated public interfaces reproduce. The [repaired installations](perl-envelope-installs.json) complete the same stock matrix as the original controls: thirty-two independent installations across both products, both authors, all four ABIs and both XS modes. Both unchanged public programs execute before and after physical relocation, with successful cycle rejection/recovery, process/thread guards, actual provider identities, empty stderr and complete raw installation/dependency traces.

After both repaired stock routes finish, run `node scripts/collect-perl-envelope.mjs --repair "$scratch" "$scratch/perl-envelope-installs.json"`. It reauthenticates the successful hosted attempt and original upload events, reopens every actual full package/model, checks both cold captures and all independent stock traces, and requalifies the original controls before writing acceptance. Raw repaired-install SHA-256: `38ac18602e0b21ac2eb36a51815852a010546f60bf0ccf8a720dbc403c9a3db3`. Exactly `perl/recursive/ordinary-source/field` and `perl/recursive/reviewed-ir/field` enter the ledger. Eighteen exports, interpreter variants, delivery modes, cold builds and repeated placements do not multiply these two cases.

## Perl direct Subtype parameters

This pair uses `LeanBridge::StructuralSubtypes`, not `CallbackSubtypes`. Its full twelve-export API includes copied arrays/Lists/options, product/Except values, a UInt8 refinement, wide Fin values, aliases with different normalization constructors and a closed generic instance. The unchanged public caller performs 4,119 checks, including 1,042 refusals and six conversion-snapshot controls. A separate original boundary program checks a 131-bit positive Nat, exact `checkedPositive` rejection of zero and recovery. These receipts qualify only the ordinary/reviewed direct parameter positions; the other exports and repeated ABI/build checks do not create additional matrix credit.

First authenticate the [original independent replay](https://github.com/seanmorris/lean-bridge/actions/runs/48389530432/job/148609182919) using `node scripts/accept-candidate-direct-subtype.mjs perl "$scratch/original-acceptance.json"`. Its raw receipt SHA-256 is `bdb477554302968e7fb930f595729a7a227d9c88898bc9cf2d13cf5611e6b81b`. From the immutable original checkout, run `node /path/to/verifier/scripts/stage-perl-direct-subtype-original.mjs "$EARLIER_PRODUCT" "$scratch/original-acceptance.json" "$scratch/control"`. The stager authenticates both [original producer uploads](https://github.com/seanmorris/lean-bridge/actions/runs/48385662783/job/148595323639), both cold builds and every original ABI/mode trace. It independently regenerates the actual shipped XS/PM with the current generator, then retains exact component/runtime archives, full actual models/native components/configurations and the unchanged independently authored review. No compiler runs during this verification.

The [scoped repaired producer](../../../.github/workflows/repaired-perl-direct-subtype.yml) builds both full authors twice, with caches disabled and eight distinct source/output roots. Every invocation explicitly selects all four real version/threading combinations and binds their actual identities to both distributions' compiled ABI variants. It preserves the original lock-absent invocation and captures the actual compiler return, written full metadata and exact archive pair before cleanup. Completed data and first-pass packages are retained before acceptance checks; failed validation cannot silently discard the diagnostic evidence or qualify an installed case. The workflow uploads available diagnostics even on failure, while admission still requires a terminal successful run and complete matching captures.

From the immutable repaired checkout, preflight with `node /path/to/verifier/scripts/run-repaired-perl-direct-subtype.mjs "$PRODUCT" --preflight`. The full source inventory, original review and both author-tree hashes are checked without compiling Lean. Lean/native-core compilation runs only in the hosted workflow. Compiler success alone does not admit either parameter case: fresh component-name-only CPAN installs, both XS modes, all four ABIs, complete trace/provider checks, original/boundary callers and physical relocation must also pass independently.

The [scoped producer](https://github.com/seanmorris/lean-bridge/actions/runs/49288281581/job/151648691811) passed all four cold builds. Stage its authenticated original uploads from the repaired checkout with `node /path/to/verifier/scripts/stage-perl-direct-subtype-repaired.mjs "$PRODUCT" "$scratch/repair"`. All actual full models, native components, manifests, independent source/constructor choices and both package pairs reproduce the originals; eight distinct source/output roots and every explicit interpreter selection are rechecked before retaining the handoffs.

Run each original route with `node scripts/reinstall-perl-direct-subtype.mjs --control "$EARLIER_PRODUCT" "$scratch/control/<route>" /absolute/path/to/perl-prefixes <route> "$scratch/<route>-control-stock.json"`. For repaired routes use `--repair`, `$PRODUCT`, `$scratch/repair/<route>` and a new `-repair-stock.json` output. Select the pinned offline image with `LEAN_BRIDGE_NATIVE_REPLAY_IMAGE`, and keep downstream XS-only compilation on one low-priority CPU with `LEAN_BRIDGE_NATIVE_REPLAY_CPU=3`. Stock cpanm requests only the component; the exact runtime dependency is automatic. Original and boundary stdout, complete raw install traces/inventories and actual loaded interpreter/facade/native providers are checked before and after relocation. Unexpected stderr is fatal, and extra installed adapters are forbidden.

The original full caller deliberately uses `unless (caller)` so its checker can also support independent unit controls. Provider observation therefore uses a source-pinned preload and an `END` block, leaving the original program as Perl's main entry point. Requiring the file would skip its public checks; no substitute API or rewritten caller is allowed. Exact stdout and the original 4,119-check/1,042-refusal totals remain mandatory. After both routes pass, collect the independently reauthenticated controls with `node scripts/collect-perl-direct-subtype.mjs --control "$scratch" "$scratch/perl-direct-subtype-control.json"`, then repaired acceptance with `--repair` and a new repaired output.

The [completed original controls](perl-direct-subtype-control.json) and [repaired installations](perl-direct-subtype-installs.json) pass all thirty-two independent installations across both products, both authors, all four actual ABIs and both XS modes. Every installation executes both original programs before and after physical relocation, verifies the actual running interpreter and all five native/XS providers, and independently requalifies both raw install receipts/traces and the complete closed installed namespace. Invalid values, constructor refusals, alias normalization, recovery, primitive snapshots and large Nat/Fin boundaries retain the original behavior. No Lean compiler or hand-written adapter is present, and runtime resolution remains automatic.

Both receipts retain the full actual compiled models, native components, configurations and independent reviews alongside the complete archive/installed inventories and stock observations. The repaired receipt also retains each actual returned manifest and all four cold invocation captures; collectors reauthenticate the original runner logs/uploads and reopen every actual package before writing acceptance. Raw original-control SHA-256: `6087d68b3ab707315aa598dd254efdcf57ddf9c393c8bc3d7e4ba7b22496e8fe`. Raw repaired-install SHA-256: `8b5e83ea6e29beb11bf250d0734a60adc51cc3ce044b9644e11761fb6bd53130`. Only `perl/subtype/ordinary-source/parameter` and `perl/subtype/reviewed-ir/parameter` enter the ledger; neither callback positions nor another result position are inferred from this acceptance.

## PHP-Wasm recursive Envelope field

The [repaired compiler job](https://github.com/seanmorris/lean-bridge/actions/runs/49428695658/job/152147818470) passed four complete uncached builds. Both author routes retain the original eighteen-export recursive API, wasm32 word-width substitutions and independent review. [Original compiler evidence](zend-envelope-compilers-control.json) preserves actual historical models, build summaries and named-install observations. [Repaired compiler evidence](zend-envelope-compilers-repair.json) additionally preserves actual compiler returns, full written metadata, real Lake snapshots and eight disjoint author/output roots. No historical compiler return or cache settings are invented.

From each immutable SDK checkout, run `node /path/to/verifier/scripts/stage-zend-envelope.mjs --control "$EARLIER_PRODUCT" "$scratch/control"`, or `--repair "$PRODUCT" "$scratch/repair"`. Staging authenticates terminal first-attempt jobs, ordered logs and upload events, then reopens every closed package archive and regenerates the generated PHP interfaces without compiling Lean. This compiler-only evidence does not grant installed matrix credit.

Run each fresh author with `node /path/to/verifier/scripts/run-stock-zend-envelope.mjs --control "$EARLIER_PRODUCT" "$scratch/control" <ordinary-source-or-reviewed-ir> /absolute/path/to/php-wasm-0.1.0.tgz "$scratch/<ordinary-or-reviewed>-control.json"`. For repaired authors, select `--repair`, `$PRODUCT`, `$scratch/repair` and a `-repair.json` output. Set `TMPDIR` to a disposable directory with at least 2 GiB free and `CHROMIUM_PATH` to the installed browser executable when its location differs from Playwright's default. Only the component is requested from npm; the exact runtime and genuine interpreter peer resolve automatically. Composer installs the named API and Brick Math. Feeds and package-manager homes are removed before application execution.

The unchanged original PHP application, JavaScript driver and Node frontend run in all sixteen combinations of strictness, embedded/Composer loading, startup/lazy loading and Node/Chromium, before and after physical relocation. The driver rejects PHP errors and incorrect library loading. The observer additionally requires empty Node stderr, successful local browser requests, no browser diagnostics, exact served library bytes and unchanged installed files. Each browser call has a bounded deadline and a fresh page; no source compilation runs locally. Collect all four authors with `node scripts/collect-stock-zend-envelope.mjs "$scratch" "$EARLIER_PRODUCT" "$PRODUCT" "$scratch/zend-envelope-installs.json"`. Collection reauthenticates both producers and reopens all eight cold handoffs before writing installed acceptance.

The [completed installed receipt](zend-envelope-installs.json) passes all four fresh author/product installations and all 128 public execution contexts. Raw SHA-256: `cb9bb2b85f3caa36375a7ea697198fb99ce50679f48065e25d06d204c762e74a`. Original generated interfaces, full native metadata, exact npm/Composer providers, real interpreter files, both loading modes and both physical placements are independently requalified. Only `php-wasm/recursive/ordinary-source/field` and `php-wasm/recursive/reviewed-ir/field` enter the ledger. The eighteen exports, cold builds, browser modes and repeated placements do not multiply these two cases or qualify Gauge fields or Ticket callbacks.

## PHP-Wasm resource callbacks: full Ticket author

The four resource callback cases use `Owned.exchangeTicket`: its host callback borrows the input Ticket for the call and returns an independently leased Ticket. The unchanged application checks serials at zero and the wasm32 UInt32 maximum, recovery after a thrown application exception, original exception identity, unchanged input/fallback resources and explicit cleanup. Both complete ten-export authors must survive; the scalar or recursive Envelope APIs cannot substitute for this owned-resource contract.

The [original author and model preaudit](zend-ticket-original-model-audit.json) authenticates the original hosted upload and all four exact handoffs. It compares every project file and checks all four complete actual schema-seven compiler models against the same independently reviewed schema-four owned API. Effects retain set semantics as in Lean Bridge's owned-source reconciler; their ordering is not a different contract. Source/configuration/Lake captures are retained under [the Ticket fixtures](../../../tests/fixtures/repaired-zend-ticket/). This inspection compiles nothing and adds no installed cases.

The [scoped repaired workflow](../../../.github/workflows/repaired-zend-ticket.yml) builds each full author twice with caches disabled, forwards the actual Lake dependency objects and requires eight distinct source/output identities. Complete compiler JSON, actual returns and exact handoffs are retained before validation and cleanup; failure diagnostics remain available. Preflight with `node /path/to/verifier/scripts/run-repaired-zend-ticket-builds.mjs "$PRODUCT" --preflight` from the immutable repaired checkout. Lean and native/runtime compilation remain hosted-only. Independent source-free public-name npm/Composer installations, the original PHP/JavaScript programs, all sixteen Node/Chromium contexts and both physical placements are still required before any of these four cases enters the ledger.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49442946479/job/152196753850) passed all four cold builds. [Original compiler packets](zend-ticket-compilers-control.json) retain full actual historical compiler documents, original build summaries and named-install observations. [Repaired compiler packets](zend-ticket-compilers-repair.json) additionally retain actual compiler returns and both distinct cold invocations for each author. Their complete public models, generated PHP code and shared runtime agree with the originals. The fresh PHP-header identity differs, and that difference flows into component receipts and package hashes; the evidence preserves it rather than asserting that every archive matches its historical counterpart.

Stage from each selected immutable SDK with `node /path/to/verifier/scripts/stage-zend-ticket.mjs --control "$EARLIER_PRODUCT" "$scratch/control"` or `--repair "$PRODUCT" "$scratch/repair"`. Staging authenticates terminal first-attempt logs and upload events, reopens every archive, compares the original project files and regenerates all owned Zend source files from actual compiler metadata. No Lean or native compiler is invoked locally.

Run each fresh author with `node /path/to/verifier/scripts/run-stock-zend-ticket.mjs --control "$EARLIER_PRODUCT" "$scratch/control" <ordinary-or-reviewed> /absolute/path/to/php-wasm-0.1.0.tgz "$scratch/<author>-control.json"`. Repaired authors use `--repair`, `$PRODUCT`, `$scratch/repair` and a `-repair.json` output. Set `TMPDIR` to a disposable directory with at least 2 GiB free and `CHROMIUM_PATH` to the installed browser executable when needed. Only the component is requested from npm; the exact Lean runtime dependency and genuine interpreter peer resolve automatically. Composer installs the named API and Brick Math. Feeds and package-manager homes are removed before execution.

The unchanged PHP client, JavaScript driver and Node frontend run every strict/weak, embedded/Composer, startup/lazy and Node/Chromium combination before and after physical relocation. Each raw outer process exit/stdout/stderr and browser observation is preserved in `<output>.parts` before validation, along with the unaccepted final candidate. The original PHP driver independently rejects nonzero PHP status and error output. The observer rejects browser diagnostics, nonlocal or failed requests, substituted wasm providers and changes to the closed installed namespace, including extra adapters with self-consistently updated inventory hashes. Collect with `node scripts/collect-stock-zend-ticket.mjs "$scratch" "$EARLIER_PRODUCT" "$PRODUCT" "$scratch/zend-ticket-installs.json"`; collection reauthenticates both producers, reopens all eight cold handoffs and reads all 132 raw event/candidate files before granting any installed credit.

The [accepted installed receipt](zend-ticket-installs.json), SHA-256 `1b730cbff8fc3604936634116a9536560f2dcff33b42fc366c6978beb8b4fad8`, passes all four fresh applications and all 128 actual public contexts. Exactly the callback-parameter and callback-result resource positions on `ordinary-source` and `reviewed-ir` enter the ledger. The ten exports, boundary values, repeated cold builds and placements are required checks, not extra cases. This completes the installed case inventory; the process-harness audit, requirements/documentation review, sequential snapshot checklist and final aggregate hosted CI remain separate completion gates.

## Standalone PHP-Wasm Gauge fields

Gauge uses `php-wasm-zend-host-io-v1`, not the copied-value profile. Both full sixteen-export Workshop/Gauge authors and the independent eleven-export Sidekick must be preserved. The original application checks aliased host-object fields, invalid-argument rejection before host entry, recovery, lifetime after closing the source, wide sibling values and cross-component mutation of the same PHP object.

The [original model preaudit](zend-gauge-original-model-audit.json) authenticates all six original cold handoffs and reconciles their complete public interfaces, actual compiler metadata, native build identities and private ABIs against the original source, independent review and dependency snapshots. Its raw SHA-256 is `e63075b1549b79c0733592b9ed59ee08b9f65238841a300f8560de6ef51d29a6`. It is compiler preparation, not repaired installed acceptance. Both actual SDK inspections produce identical author trees, configurations, generated project files and snapshots; only their SDK code-tree identities differ.

The [scoped repaired workflow](../../../.github/workflows/repaired-zend-gauge.yml) prepares the pinned standalone runtime once and builds all three full authors twice with caches disabled. Twelve distinct actual author/output identities, forwarded Lake snapshot objects, actual compiler returns, full written manifests and exact handoffs are required. Available package bytes and failure diagnostics survive validation failure. Preflight from the immutable repaired checkout with `node /path/to/verifier/scripts/run-repaired-zend-gauge-builds.mjs "$PRODUCT" --preflight`; this captures sources without compiling Lean. Compilation is restricted to the fresh hosted checkout. Gauge record interfaces use the schema-four host-public hash; the peer retains schema three. Raw compiler package/dependency ordering is checked separately from the normalized receipt ordering. Fresh source-free component-name installs and unchanged public callers remain necessary before either field case can enter the ledger.

The [repaired producer](https://github.com/seanmorris/lean-bridge/actions/runs/49436185164/job/152173639559) passed all six cold builds. [Original compiler packets](zend-gauge-compilers-control.json) and [repaired compiler packets](zend-gauge-compilers-repair.json) retain the complete actual interfaces, native build evidence, archive inventories and independent peer. The two products reproduce identical public interfaces and exact release archives; the new compiler captures remain distinct genuine invocations. Stage from the selected immutable SDK with `node /path/to/verifier/scripts/stage-zend-gauge.mjs --control "$EARLIER_PRODUCT" "$scratch/control"` or `--repair "$PRODUCT" "$scratch/repair"`. Staging regenerates the full PHP interfaces and runtime file set from the trusted selected SDK and checks every archive member without compiling Lean.

Run each author with `node /path/to/verifier/scripts/run-stock-zend-gauge.mjs --control "$EARLIER_PRODUCT" "$scratch/control" <ordinary-or-reviewed> /absolute/path/to/php-wasm-0.1.0.tgz "$scratch/<author>-control.json"`; repaired installs use `--repair`, `$PRODUCT`, `$scratch/repair` and `-repair.json`. Set `TMPDIR` to a disposable directory with at least 2 GiB free and `CHROMIUM_PATH` to the actual browser when needed. Both public components and the genuine interpreter are ordinary direct application dependencies; npm selects Lean's shared runtime transitively. Composer installs both named APIs and Brick Math. The application contains no external interpreter symlink or compiler, and its feeds/homes are removed before execution. Original PHP, Node and browser driver bytes are unchanged.

Both Node and Chromium exercise embedded and Composer loading before and after physical relocation. The runner preserves every raw observation and its unaccepted candidate in `<output>.parts` before validating it. Collection checks actual outer process exit/stdout/stderr separately from PHP status/error output, browser diagnostics, loopback requests, exact served wasm providers and the closed installed namespace. Unexpected adapters are rejected even when their inventory digest is self-consistently updated. Collect with `node scripts/collect-stock-zend-gauge.mjs "$scratch" "$EARLIER_PRODUCT" "$PRODUCT" "$scratch/zend-gauge-installs.json"`; it reauthenticates both producers and reopens all twelve cold handoffs and every raw execution file.

The [accepted installed receipt](zend-gauge-installs.json), SHA-256 `9eb9d2e19ff175e2dd3fe0732f48c5d9255a67d694550861f7b413226be33cce`, completes four fresh stock applications and 32 public execution contexts. Exactly `php-wasm/host-object/ordinary-source/field` and `php-wasm/host-object/reviewed-ir/field` enter the ledger. The peer, sixteen-export API, loading modes, repeated builds and placements do not multiply these two cases. Ticket resource callback acceptance is recorded [separately](#php-wasm-resource-callbacks-full-ticket-author).

## Process-harness completion audit

The [audit checklist](process-harness-audit.md) tracks application exit status, shutdown diagnostics, worker transfer and browser observations separately from compiler/package-manager output. All installed cases are present, but this wider audit remains a closure gate. The first [guarded WIT tranche](wit-process-audit.json) retains ten fresh original/repaired records across all four basic SDK suites and the recursive SDK, with both author routes and all three physical deployment states. Full observations match the accepted records exactly; no additional matrix cases are claimed. The checklist contains source pins, reproduction commands and the remaining boundaries.

The [guarded Perl worker tranche](perl-worker-process-audit.json) retains all 32 fresh original/repaired worker-pair applications across four ABIs, both XS modes, both author routes, load orders and placements. Two further complete file captures classify real cpanm metadata nondeterminism separately from unchanged package payloads and public results. Exact source bytes, all fresh records, both raw metadata captures and their checked differences are retained. The checklist explains the directory-snapshot distinction and remaining audit work; this tranche adds no matrix credit.
