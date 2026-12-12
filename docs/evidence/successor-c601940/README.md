# Installed release evidence for c601940

The [scripting HostNull receipt](scripting-host-null-hosted.json) verifies **30 installed cases**: nullable inputs, results, record fields, callback arguments and callback results on both author routes in Python, Ruby and Perl. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48948444665/job/150549721612) used two Python versions, MRI Ruby, and both Perl XS installation modes on four interpreter configurations. Each application requested only its public component. The same callers passed after relocation.

Replay the two original uploads with `node scripts/replay-candidate-scripting-host-null.mjs --successor 48948444665 150549721612 "$CLEAN_PRODUCT_CHECKOUT" new-scripting-null.json`. The reader checks which wheel pip selected, which gem RubyGems installed and whether cpanm resolved the Perl runtime as a dependency. The older direct-archive installs do not satisfy this gate.

For the .NET HostNull installer control, set `LEAN_BRIDGE_DOTNET` to the .NET 8 host and run `node scripts/run-candidate-managed-host-null.mjs --successor dotnet "$CLEAN_PRODUCT_CHECKOUT" --frozen-control`. It checks NuGet's exact package reference and archive SHA-512, deletes the private feed, restore cache and build project, and reruns the deployed application. The control uses a historical archive and does not add coverage.

The [.NET receipt](dotnet-host-null-hosted.json) adds ten nullable cases across the ordinary and reviewed routes. NuGet selected `HostNullDemo.Api/1.0.0` as the application's sole dependency. Both standalone deployments distinguish null from a tagged option and run the original 22 checks after relocation. The embedded Lean runtime identity matches the scripting releases, as does the reviewed interface.

To verify the [fixed-product .NET job](https://github.com/seanmorris/lean-bridge/actions/runs/48949811832/job/150554092581), run `node scripts/replay-candidate-managed-host-null.mjs --successor dotnet "$CLEAN_PRODUCT_CHECKOUT" --execute new-dotnet-null.json` with the same .NET host setting. The reader authenticates both uploads and four build reports, checks the nullable interface in each archive, and independently installs and runs both public packages.

The Java and Kotlin nullable installer control creates a separate Maven project for each language. Each application declares only `org.leanbridge:host-null-demo:1.0.0`; Maven resolves Kotlin's standard library and annotations from the component's POM. Each application runs the original 22 checks and a separate boundary probe, which checks 0, the largest UInt32, both adjacent invalid values, and recovery. After removing the build project and moving the deployment, the same applications run again and report which API class they loaded.

To reproduce this installer control, prepare the third-party cache and run the historical package. Use a fresh scratch directory for `SCRATCH`, JDK 22.0.2, Kotlin 2.2.0, and Maven. Set `LEAN_BRIDGE_JAVA`, `LEAN_BRIDGE_JAVAC`, `LEAN_BRIDGE_KOTLINC`, and `LEAN_BRIDGE_MAVEN` to their absolute executable paths. The control does not add fixed-product coverage.

```sh
node scripts/prepare-candidate-jvm-maven-feed.mjs "$SCRATCH/maven.tar.gz"
export LEAN_BRIDGE_HOST_NULL_MAVEN_SEED="$SCRATCH/seed"
node scripts/seed-candidate-jvm-maven.mjs "$SCRATCH/maven.tar.gz" "$LEAN_BRIDGE_HOST_NULL_MAVEN_SEED"
node scripts/run-candidate-managed-host-null.mjs --successor jvm "$CLEAN_PRODUCT_CHECKOUT" --frozen-control
```

For a completed fixed-product Maven run, use the same tool settings and cache. Set `RUN_ID` and `JOB_ID` to the original producer's GitHub Actions IDs:

```sh
node scripts/replay-candidate-managed-host-null.mjs --successor jvm "$CLEAN_PRODUCT_CHECKOUT" \
  --execute new-jvm-null.json "$RUN_ID" "$JOB_ID"
```

The reader authenticates both original uploads, reinstalls each release, and compares the Lean inputs and all four embedded native libraries against the separately verified NuGet packages.

The [Maven receipt](jvm-host-null-hosted.json) adds **20 installed cases**: five nullable positions each for Java and Kotlin on each of the two authoring routes. Both the [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48956531018/job/150575738463) and an independent offline reinstall ran the compiled consumers after relocation.

The [npm records job](https://github.com/seanmorris/lean-bridge/actions/runs/48952548856/job/150562959123) adds **70 installed cases** on this revision: [20 direct-proof cases](npm-direct-proof-hosted.json) and [50 nested-record cases](npm-nested-records-hosted.json). The five public npm hosts cover both authoring routes. Only the full nested package qualifies input checks, including the Fin field; the result-only packages do not claim an input. All releases used the runtime independently installed by the direct npm corpus.

The Workshop object control uses two different meters with the same initial reading. It checks that Lean returns the same object, that a callback can return the *other* meter, and that a foreign object is rejected without damaging the running component. Node and strict TypeScript run the public callers; the plain page, mounted React application and dedicated worker run in Chromium, Firefox and WebKit. The plain app requests only the component by name. React is declared only by the app that mounts it. Both run again after relocation, with no build tree.

Run `node scripts/run-successor-workshop-object-clients.mjs "$CLEAN_PRODUCT_CHECKOUT" --frozen-control` with the locked Node dependencies and three Playwright browsers installed. This diagnostic verifies both original author routes and both builds of each. It does not add successor coverage.

The [original Workshop job](https://github.com/seanmorris/lean-bridge/actions/runs/48957314597/job/150578223907) failed before emitting a component. For Workshop only, use the [repaired product checkout and separate receipt directory](../package-repair-f3376a0/README.md) for the commands below. These are not observations of c601940. To check the repaired run independently:

```sh
node scripts/replay-candidate-workshop-objects.mjs --successor "$CLEAN_PRODUCT_CHECKOUT" \
  "$RUN_ID" "$JOB_ID" new-workshop-objects.json
```

The reader checks each original archive against its author tree and the recorded build logs. It installs both packages again by component name, runs JS and emitted TypeScript before and after relocation, and compares each browser's recorded results and dependencies with the same release. These observations cover object arguments, results and the two callback directions; they do not cover object fields.

The separate Workshop task check **reuses those same releases**. Its callers cancel a task while its callback is pending, resolve the late reply, and then start a successful task. They check that the first task settles only once, the late reply is not inspected, and the second task returns the expected object. Unmounting the React component must cancel its pending task without another state update.

To run this consumer check against the historical controls, use `node scripts/run-successor-workshop-settlement.mjs "$CLEAN_PRODUCT_CHECKOUT" --frozen-control`. The fixed-product run instead takes the verified Workshop object receipt and an output path. It fetches the two original releases, checks both builds from each author, and needs only Node, the downstream TypeScript compiler, and the browser engines. The historical control never emits a release receipt.

After a successful fixed-product settlement job, verify it independently with:

```sh
node scripts/replay-successor-workshop-settlement.mjs "$VERIFIER_SHA" "$RUN_ID" "$JOB_ID" \
  "$CLEAN_PRODUCT_CHECKOUT" npm-workshop-objects-hosted.json new-workshop-settlements.json
```

This checks the archived job report against its terminal logs, then reopens the original packages one archive at a time. It recompiles the downstream TypeScript callers and compares their results, the public asynchronous interface, and the actual browser dependency graphs. The twenty possible cases are task and cancellation signatures only.

The npm field workflow qualifies five packages independently: `lists`, `compounds`, `aliases`, `variants` and `recursive`. It builds each package twice from both author routes. Fresh Node and TypeScript applications request the component by name and run again after relocation. Chromium, Firefox and WebKit exercise the same fields in a page, React and a dedicated worker. The workflow shares the toolchain build, but each suite has its own upload; a failure in one does not discard results from the others. A historical archive can exercise the verifier with `node scripts/run-successor-npm-field-clients.mjs "$CLEAN_PRODUCT_CHECKOUT" compounds --frozen-control`; that mode does not write or credit successor evidence.

Replay one suite with `node scripts/replay-successor-npm-fields.mjs SUITE 48947402605 150546354585 "$CLEAN_PRODUCT_CHECKOUT" new-fields.json`. The reader verifies the selected suite's steps, ZIP and original build reports. It reruns the installed Node and strict TypeScript callers, reconstructs the dependency graphs, and checks the recorded browser results against the original product tests.

All five uploads from the [collection job](https://github.com/seanmorris/lean-bridge/actions/runs/48947402605/job/150546354585) passed independent replay. The [compound record](npm-compounds-fields-hosted.json) exercises three members: an option, a result, and a tuple. Four other receipts each exercise one member: [nested lists](npm-lists-fields-hosted.json), [an alias](npm-aliases-fields-hosted.json), [a variant](npm-variants-fields-hosted.json), and [a recursive tree](npm-recursive-fields-hosted.json). Seven field contracts across two author routes and five hosts account for **70 installed cases**. All resolve the same shared runtime as the independently installed npm corpus.

The checked-callback workflow shares the engine build across two packages. Each public application requests its component by name. The Subtype caller tests a checked integer on both sides of a callback. The checked-record caller also tests proof erasure: a received interval and a returned interval expose exactly `lo` and `hi`, including when the program inspects non-enumerable and symbol keys. The original Lean constructor still rejects a reversed interval. A separate strict TypeScript program checks the same contract through the package declarations.

To exercise the installer on a historical package, run `node scripts/run-successor-npm-checked-clients.mjs "$CLEAN_PRODUCT_CHECKOUT" callback-checked-record --node-control`. Use `callback-subtype` for the checked integer. With the three pinned Playwright engines installed, set `LEAN_BRIDGE_TYPE_CORPUS_BROWSERS=chromium,firefox,webkit` and use `--browser-control` for page, React and worker observations as well. Neither control writes release evidence.

The [first callback job](https://github.com/seanmorris/lean-bridge/actions/runs/48951015520/job/150557986690) produced no evidence: its sparse checkout lacked source-history files imported when the tests registered. The callback workflow now restores only the 20 required JSON files from the exact product revision and checks that both original tests register before building the engine. This preflight does not run a callback or count as installed coverage.

The [checked-record receipt](npm-callback-checked-record-hosted.json) verifies 40 callback cases, including proof erasure, and the [subtype receipt](npm-callback-subtype-hosted.json) verifies 20. Both releases used the same runtime archive as the installed npm corpus. To reproduce either result from the [corrected callback job](https://github.com/seanmorris/lean-bridge/actions/runs/48953127641/job/150564799181), run `node scripts/replay-successor-npm-checked.mjs SUITE 48953127641 150564799181 "$CLEAN_PRODUCT_CHECKOUT" new-callback.json`. The reader authenticates the registration step and original upload, compares both builds, reinstalls the component by name, runs JavaScript and emitted TypeScript, and checks the page, React and worker observations in all three engines.

The nested-record check installs four selections of the same npm package: both author routes, each with either the full API or results only. Only a full API can demonstrate a rejected input. The separate direct-proof check calls a function whose two Lean proof arguments are absent from its public one-argument signature. To try the stock installer with historical archives, run `node scripts/run-successor-npm-record-clients.mjs "$CLEAN_PRODUCT_CHECKOUT" SUITE --node-control` with `nested-records` or `direct-proof`. These controls do not count as evidence for the fixed product.

To replay an upload from the [fixed-product record and proof job](https://github.com/seanmorris/lean-bridge/actions/runs/48952548856/job/150562959123) after it finishes, run `node scripts/replay-successor-npm-records.mjs SUITE 48952548856 150562959123 "$CLEAN_PRODUCT_CHECKOUT" new-record.json`. The replay checks the original product reports, reinstalls the packages, runs both Node clients again, and checks the recorded browser calls against the corresponding engine, variant, and API selection.

Both replay commands accept `--after-upload` before the suite name. Use it when that suite's qualification **and** upload steps have passed but a sibling is still running. The reader verifies the selected upload, replays the package, then releases the local ZIP and extraction. It writes no receipt until the terminal job log and final artifact list confirm the same bytes. If replay is interrupted, the original upload can be replayed normally.

The [npm signature receipt](npm-signatures-hosted.json) covers 140 positions in five suites: host nulls, optional arguments, a dependent bound, bounded callbacks and closed specializations. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48936617362) built the shared tools once and retained each suite separately. A plain application requests **only its component**. A React application also requests React and React DOM. The installer shuts down its temporary registry before the final offline install; neither the Lean runtime nor React's scheduler is a direct dependency of the application.

To check the installer against a previously verified package, run `node scripts/check-npm-signature-install-control.mjs /path/to/c601940 host-null`. Add `--with-browsers` and set `LEAN_BRIDGE_TYPE_CORPUS_BROWSERS=chromium,firefox,webkit` to run the original public calls in all three engines. These frozen controls do **not** count as successor installs.

The npm Ticket control uses a package-set handoff instead of a component receipt. Run `node scripts/check-npm-exchange-install-control.mjs /path/to/c601940 --with-browsers` with the checkout's pinned Playwright browsers installed. It runs the original Ticket and incoming-function programs in Node and strict TypeScript before and after moving the installation. It also builds two applications: a plain page and worker that request only the component, and a React application that adds React and React DOM. After removing the installations, it serves each site in Chromium, Firefox and WebKit, moves the site, and checks the results again. This control uses a previously verified package; it is not release evidence.

The [npm exchange job](https://github.com/seanmorris/lean-bridge/actions/runs/48944508993/job/150537061565) produced three independent receipts: [Ticket and incoming functions](npm-ticket-exchange-hosted.json) (50 positions), [Tariff functions](npm-tariff-exchange-hosted.json) (40), and [callbacks supplied by the application](npm-application-callbacks-exchange-hosted.json) (30). Both author routes ran in Node, strict TypeScript, a web page, React and a worker. Plain apps installed only the component by name; React apps also requested React and React DOM. npm resolved the Lean runtime in every case. The callers tested ownership, expiry and recovery before and after relocation.

Replay one upload with `node scripts/replay-successor-npm-exchange.mjs ticket 48944508993 150537061565 "$CLEAN_PRODUCT_CHECKOUT" new-ticket.json`. Substitute `tariff` or `application-callbacks` and a fresh output filename for the other two suites. The reader checks each suite's own qualification step and upload, reruns the Node and strict TypeScript calls, and compares all three hosted browser engines.

To replay one signature suite, run `node scripts/replay-successor-npm-signature.mjs host-null 48936617362 150511351631 "$CLEAN_PRODUCT_CHECKOUT" host-null.json`. The verifier authenticates that suite's upload, verifies both author routes and builds, installs by package name in fresh applications, runs the Node and emitted TypeScript callers, and checks the hosted page, React and worker observations. An optional final argument accepts an original ZIP only if its size and SHA-256 still match GitHub. To reconstruct the full receipt, repeat for `optional-parameter`, `direct-dependent`, `fin-callbacks` and `specializations` in the same directory, naming each output `SUITE.json`. Then run `node scripts/assemble-successor-npm-signatures.mjs RECEIPT_DIRECTORY new-bundle.json`.

The [managed field receipt](managed-payload-fields.json) verifies two named fields of the shipped `Structured.Payload`: Java, Kotlin, C# and Rust callers pass a Unicode string and a large natural number into Lean and compare the fields they receive back. Java and Kotlin also read the public array member `rows` and compare its contents. That is **20 field cases** across the two authoring routes. A string nested inside the array does not count as another field.

The [JVM](jvm-unit-restore.json) and [.NET](nuget-unit-restore.json) receipts check a different behavior: a borrowed callback actually receives the public `Unit` value. The application throws its own exception, checks that the same exception comes back, and calls the package successfully afterward. Java, Kotlin and C# do this before and after moving the installation. Those runs count as six callback-argument cases.

To reproduce, download the original artifacts from the [Maven](https://github.com/seanmorris/lean-bridge/actions/runs/48924466578), [NuGet](https://github.com/seanmorris/lean-bridge/actions/runs/48928262373) and [Cargo](https://github.com/seanmorris/lean-bridge/actions/runs/48928259196) jobs. Supply new output filenames:

```sh
node scripts/replay-candidate-payload-fields.mjs --successor "$PRODUCT_CHECKOUT" fields.json maven.zip nuget.zip cargo.zip
LEAN_BRIDGE_MAVEN="$MAVEN_HOME/bin/mvn" node scripts/replay-candidate-jvm-unit.mjs --successor maven.zip "$JAVA_HOME" "$KOTLIN_HOME" jvm.json
node scripts/replay-candidate-dotnet-unit.mjs --successor nuget.zip "$DOTNET_ROOT" nuget.json
```

The restore checks use the pinned Ubuntu container image, JDK 22.0.2, Kotlin 2.2.0, Maven 3.8.7 and .NET SDK 8.0.424. Before offline Maven resolution the verifier fetches only third-party tool and library files whose SHA-256 digests appear in the original run. The app's POM requests only the component. Neither restore rebuilds Lean.

The [Java/Kotlin field job](https://github.com/seanmorris/lean-bridge/actions/runs/48940267330/job/150523257933) built and installed collections, aliases and variants twice each. The [field receipt](jvm-fields-hosted.json) verifies 21 collection fields, an alias, a variant and a list on each host and author route: 96 positions, of which **84** were new. Each Maven application requested only its component. The relocated classpath contained the packaged JAR and the two resolved dependency JARs. Replay the seven original uploads with:

```sh
node scripts/replay-candidate-jvm-packet-fields.mjs --successor 48940267330 150523257933 "$PRODUCT_CHECKOUT" jvm-fields.json
```

Use a clean checkout of `c601940` and a new output filename. Sparse checkouts need `docs/consume`: the Java and Kotlin clients compile examples from those pages. The replay checks both authoring routes, the public calls and compiler refusals, the moved JAR and its resolved runtime dependencies. The verifier downloads one archive at a time.

[coverage.json](coverage.json) compares the successor to positions that were open on the frozen release, `226b7fe8`. Each position is identified by host, type, author route and use in the public API. Multiple compilers, installation modes or builds can verify the same position; the total counts it once.

To list exactly what still needs evidence, run this from the repository root:

```sh
node scripts/compare-unified-candidate-coverage.mjs docs/evidence/successor-c601940 --remaining
```

The command checks the published counts against their source receipts and writes JSON to stdout. It does not run a build or change a receipt.

- `remaining.deployment`: an installed call was observed on the frozen release, but there is no matching successor witness for the package's normal library resolution after relocation.
- `remaining.installed`: no successor receipt yet closes that specific missing installed call.
- `previousSources`: names of earlier tests associated with a position. Use them to locate callers; they do not verify the successor.
- `compilerRefusals`: separate proof-result cases. A compiler refusal is not a successful installed call.

This comparison does not qualify the entire release. The full gate also checks the rest of the required matrix, reproducible release archives, unsupported inputs, shared runtime identity and agreement across hosts.

The [Cargo receipt](cargo-corpus-hosted.json) covers 220 installed Rust positions. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48928259196) built the primitive callback, compound and structured callback crates twice on both authoring routes. The public callers ran offline and again without their sources. To check the original upload, run `node scripts/check-successor-system-corpus.mjs rust <clean-product-checkout> new-cargo.json`. The replay compares the crate contents, Cargo.lock, vendored checksums, public callers, negative diagnostics and both sets of reports.

The [NuGet receipt](nuget-corpus-hosted.json) covers 218 installed C# positions. The [.NET job](https://github.com/seanmorris/lean-bridge/actions/runs/48928262373) used SDK 8.0.424; the installed callers ran with runtime 8.0.30 after removing the sources. Replay with `node scripts/check-successor-system-corpus.mjs dotnet <clean-product-checkout> new-nuget.json` to verify the shipped assemblies, public calls, documented example and rejected programs. Unlike the Rust caller, the C# Unit callback does not inspect its argument, so those two author-route positions do not count.

The [Python wheel receipt](pypi-corpus-hosted.json) covers 220 positions exercised on both CPython 3.11 and 3.12. The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48929744331) built the primitive callback, compound and structured callback wheels twice from both authoring routes. Replay with `node scripts/check-successor-scripted-corpus.mjs python 48929744331 150488809134 new-python.json`.

The [Ruby gem receipt](rubygems-corpus-hosted.json) covers 220 positions exercised on MRI 3.3.12. The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48930025283) built the same three suites on both authoring routes. Replay with `node scripts/check-successor-scripted-corpus.mjs ruby 48930025283 150489737164 new-ruby.json`. Both receipts overlap with earlier installed calls; the full inventory counts a position only once.

The `Collections` qualification jobs for NuGet, Cargo, PyPI and RubyGems use one host per tag. They build the same ordinary and reviewed package twice; the second build must match the first before its redundant archive is omitted. After a hosted job succeeds, run `node scripts/replay-successor-collection-fields.mjs HOST RUN_ID JOB_ID "$CLEAN_PRODUCT_CHECKOUT" new-collections.json` with `dotnet`, `rust`, `python` or `ruby`. The checker requires the sole job and upload for that host and verifies both sets of reports, the public caller, the installed files and the package itself. Scheduling a job does not change the installed matrix.

The [NuGet collection receipt](dotnet-collections-hosted.json) verifies 21 public record fields, including an array and a nested record, on each authoring route. The application requested only `Lean.Collections`. Its C# caller made 3,364 calls on each route, including 57 rejected inputs. The [original job](https://github.com/seanmorris/lean-bridge/actions/runs/48940425462/job/150523784349) supplies both build reports and the packages for replay. Of the 42 field positions, six already had installed evidence; this adds **36**.

The [Cargo collection receipt](rust-collections-hosted.json) covers the same 21 fields on both routes. The [Rust job](https://github.com/seanmorris/lean-bridge/actions/runs/48941228622/job/150526426807) built twice and ran the installed public Rust caller with rustc 1.90.0. It recorded 3,274 calls and 12 rejected inputs per route. Six of the 42 positions had prior evidence, leaving **36 new installed Rust cases**.

The [Python collection receipt](python-collections-hosted.json) covers 21 fields on both routes. The [wheel job](https://github.com/seanmorris/lean-bridge/actions/runs/48944981060/job/150538538735) built twice and ran the installed caller on CPython 3.11.18 and 3.12.16. Each interpreter made 3,225 calls per route, including 119 rejected inputs. Ten of the 42 field positions had prior evidence, so this adds **32 new installed Python cases**.

The [Ruby collection receipt](ruby-collections-hosted.json) verifies those 21 fields on both author routes in MRI 3.3.12. The [RubyGems job](https://github.com/seanmorris/lean-bridge/actions/runs/48946210042/job/150542524454) built twice; each installed caller made 3,225 calls, including 118 rejected inputs. Ten positions already had evidence. The other **32** are new.

The [managed exchange job](https://github.com/seanmorris/lean-bridge/actions/runs/48942048030/job/150529091621) exercised Java, Kotlin, C# and native PHP against the same native component on each author route, packaged for Maven, NuGet and Composer. Its [receipt](managed-exchange-hosted.json) adds **96 installed cases**, 24 per host. The four public callers agreed on the returned values before and after relocation, including unsigned wraparound. They also tested callback expiry, retained closures, distinct Ticket identities, and recovery after a caller failure. Each host released its last lease at shutdown. Replay the seven original uploads with:

```sh
node scripts/replay-candidate-managed-exchange.mjs --successor 48942048030 150529091621 \
  "$CLEAN_PRODUCT_CHECKOUT" new-managed-exchange.json
```

The [Python, Ruby and Rust job](https://github.com/seanmorris/lean-bridge/actions/runs/48943098262/job/150532506763) finished both builds and all three exchange clients. Its next step failed to load a verifier helper, so the separate field callers never ran. The [exchange-only receipt](portable-exchange-base-hosted.json) records the failed job conclusion and only the **54 installed cases** from its seven successful uploads. It includes the two Python floors, Rust recovery and both author routes. To check those uploads, run:

```sh
node scripts/replay-candidate-managed-exchange.mjs --successor-exchange-only 48943098262 150532506763 \
  "$CLEAN_PRODUCT_CHECKOUT" new-portable-exchange.json --portable
```

The [field-only follow-up](https://github.com/seanmorris/lean-bridge/actions/runs/48945798964/job/150541211872) restored those same packages and Cargo dependencies by upload ID and SHA-256. It installed and moved each caller: the wheel on both Python versions, the Ruby gem and the Rust crate. Their [field receipt](portable-fields-hosted.json) agrees with the four managed callers before and after relocation. It adds **18 new cases**: a callback field, a closure argument and a closure result on both author routes in each of the three languages. The 54 cases above are counted only once. Replay with `node scripts/check-successor-portable-fields.mjs 48945798964 150541211872 new-portable-fields.json`.

The [native Composer receipt](native-php-corpus-hosted.json) covers 270 distinct positions. The [native PHP job](https://github.com/seanmorris/lean-bridge/actions/runs/48936612221) built six packages twice from both authoring routes. Each application requested only the component. Composer installed Brick Math as a dependency, and PHP loaded the embedded Lean runtime after relocation. Both strict and weak callers ran against those installed bytes. To reproduce:

```sh
mkdir native-php-replay
for suite in callables compounds structured-callables collections aliases variants; do
  node scripts/replay-successor-php-native.mjs 48936612221 150511335068 \
    "$CLEAN_PRODUCT_CHECKOUT" "php-$suite" "native-php-replay/php-$suite.json"
done
node scripts/assemble-successor-native-php.mjs native-php-replay native-php-replay/bundle.json
```

The [paired PHP-Wasm receipt](php-wasm-corpus-hosted.json) verifies 270 distinct installed positions in six suites. The [hosted producer](https://github.com/seanmorris/lean-bridge/actions/runs/48931390576) tests calls in Node and Chromium. Its test app requests the component, runtime and interpreter explicitly. The independent downstream application requests **only the component**. It ran the installed PHP caller 96 times after moving the application: six packages × two builds × two authoring routes × two loading modes × strict/weak PHP. Each result matched the corresponding hosted observation. To reproduce the entire bundle, run:

```sh
bash scripts/replay-successor-php-wasm-pair.sh \
  "$CLEAN_PRODUCT_CHECKOUT" "$PHP_WASM_0_1_0_TARBALL" new-php-wasm-evidence
```

To check a single downstream install, pick `aliases`, `variants`, `collections`, `compounds`, `callables` or `structured-callables`:

```sh
node scripts/check-successor-php-wasm-install.mjs --successor aliases \
  "$CLEAN_PRODUCT_CHECKOUT" "$PHP_WASM_0_1_0_TARBALL" new-alias-install.json
```

The checker requires the original six uploads and the upstream interpreter tarball pinned by the candidate. For each of two independent builds and both authoring routes, it shuts down the private feed, installs offline with lifecycle scripts disabled, moves the app and repeats the original embedded PHP calls in Node with no compiler on its path. The runtime and interpreter must resolve from the component's dependency and peer dependency. This check does not claim a second Chromium or Composer installation.

The [Perl corpus job](https://github.com/seanmorris/lean-bridge/actions/runs/48931496963) verified 256 distinct positions across [primitive callbacks](perl-callables-hosted.json), [collections](perl-collections-hosted.json) and [structured callbacks](perl-structured-callables-hosted.json). Each of the 96 installs asked stock `cpanm` for **only the component module**. It resolved the runtime from an isolated two-archive mirror. The original caller ran before and after relocation on threaded and unthreaded Perl 5.36.3 and 5.38.2, with prebuilt XS and with the XS-only build. Eight direct array/record positions passed in two suites; they count once. Replay a suite without rebuilding Lean:

```sh
node scripts/replay-candidate-perl-callables.mjs --successor perl-collections \
  48931496963 150494614176 "$CLEAN_PRODUCT_CHECKOUT" new-perl-collections.json
```

The [Perl Tariff job](https://github.com/seanmorris/lean-bridge/actions/runs/48946665337/job/150543995443) adds [24 installed Perl cases](perl-tariff-hosted.json). Stock `cpanm` installed the runtime when the app requested only `LeanBridge::TariffQuotes`. All 32 installations passed before and after moving: two builds, two author routes, four interpreter configurations and two XS delivery modes. The callers checked callable fields, Ticket identity, expiry and recovery after failures. Replay the three original uploads with `node scripts/replay-candidate-perl-tariff.mjs --successor 48946665337 150543995443 "$CLEAN_PRODUCT_CHECKOUT" new-perl-tariff.json`.

The [direct callable receipt](direct-callable-sites.json) verifies who owns the function, separately from the values passed through it. `callUInt32` borrows a host callback for one call. `makeUInt32` returns a Lean closure whose capture stays valid until disposal. The original JavaScript, browser, JVM, .NET, Rust, Python, Ruby and Perl callers exercise those two sites on both authoring routes. A separate strict TypeScript app resolves the component by name and checks capture, expiry, disposal and recovery before and after moving the installed app. To replay one parent, run `node scripts/replay-successor-direct-call-sites.mjs npm-corpus "$CLEAN_PRODUCT_CHECKOUT" new-npm-corpus.json`. For all 48 cases, repeat for `jvm-corpus`, `cargo-corpus`, `nuget-corpus`, `pypi-corpus`, `rubygems-corpus` and `perl-callables`, name each output `PARENT.json`, then run `node scripts/assemble-successor-direct-call-sites.mjs RECEIPT_DIRECTORY new-direct-sites.json`. Each replay removes its temporary ZIP; an optional final ZIP argument reuses an existing original without deleting it.

The [Perl Fin callback receipt](perl-fin-replies-hosted.json) records valid replies, bound failures and recovery on four Perl configurations. Its installer installed the runtime first. In the [downstream job](https://github.com/seanmorris/lean-bridge/actions/runs/48939843112), stock `cpanm` requested only `LeanBridge::FinReplies` and installed its runtime dependency. The [resolver receipt](perl-fin-by-name-hosted.json) matches 16 installations to both original builds: two author routes, four interpreter configurations and two XS installation modes. Each caller ran before and after relocation. Replay with `node scripts/check-successor-perl-fin-install.mjs 48939843112 150521856376 new-install-receipt.json`. This confirms automatic dependency resolution for the same two callback positions.

To inspect the **entire** inventory, use `--full-summary` instead of `--remaining`. Use `--full-worklist` for the individual matched positions, their successor receipts, and the old suite names for unmatched positions. These commands verify the dimensions of both inventories and count each observed call once. The Shop and Telemetry comparison counts only positions observed independently in both libraries.

The [compiler control](proof-refusal-control-hosted.json) verifies a different contract: both ordinary Lean source and a reviewed interface explicitly ask to export a proof as a runtime value. Fresh Lean reports `proof-only` on both, emits only the neighboring function and retains that function's theorem reference. This accounts for the 34 proof-result dispositions across 17 profiles; it adds **zero** installed calls. Replay with `node scripts/check-successor-proof-control.mjs proof-control-replay.json`.

The successor [live inventory audit](inventory-live-drift.json) found all six missing host classifications fixed. It hashed 2,661 live or ambiguous blobs (26,800,170 bytes) and found mismatching citations to 113 paths in 342 records. To reproduce, run `node scripts/audit-candidate-inventory.mjs --successor --live live-replay.json`. Exit status 1 means it found mismatches. This is a partial scan; it neither verifies every evidence file nor changes the digests. See the [frozen inventory diagnosis](../candidate-226b7fe8/inventory-diagnosis.md) for why a file with matching bytes at a different revision is not, by itself, proof of what a hosted job used.

The [npm receipt](npm-corpus-hosted.json) verifies 1,330 positions across five hosts. The [successor producer](https://github.com/seanmorris/lean-bridge/actions/runs/48923570644) builds the original callback and record packages twice on each author route. Replay its completed upload with `node scripts/check-successor-npm-corpus.mjs npm-replay.json`. The checker compares the exact archives, JavaScript callers, strict TypeScript, and the Chromium, Firefox and WebKit page, React and worker results. It then asks npm for **only the component**. A loopback registry seeds a fresh cache and shuts down before the offline installation. The component must bring in precisely the recorded runtime, and the emitted TypeScript caller must work after moving the installation. Add `--frozen-control` to exercise this checker on the earlier qualified upload; that mode never produces successor evidence.

The [Java/Kotlin receipt](jvm-corpus-hosted.json) verifies 432 installed positions from [the successful Maven job](https://github.com/seanmorris/lean-bridge/actions/runs/48924466578). Replay it with `node scripts/check-successor-jvm-corpus.mjs <clean-product-checkout> jvm-replay.json` and a new output filename. The verifier authenticates the original ZIP, checks each JAR and POM from both builds, and matches the compiled callers to the product source. A callback direction counts only when the caller observed it. For example, the Unit callback returns a value but the caller does not inspect its argument. Each build is removed from scratch space before the next is opened. With the frozen checkout and `--frozen-control`, the same verifier reproduces the [earlier structured-callback result](https://github.com/seanmorris/lean-bridge/actions/runs/48004411333); those 120 positions do not count toward successor coverage.

The [WIT object receipt](wit-objects-hosted.json) covers the last 22 installed WIT/WASI positions. Workshop checks Box identity through both callback providers, immediate errors, futures, streams and cancellation. Meters checks Box fields in records and loads the companion Gauge package in both orders. The [hosted job](https://github.com/seanmorris/lean-bridge/actions/runs/48926938082) built both applications twice with caches disabled. Run `node scripts/check-successor-wit-object-upload.mjs <clean-product-checkout> new-wit.json` with the pinned wasm-tools on PATH to reassemble the five uploaded archives and repeat the moved callers independently.

The [Shop and Telemetry job](https://github.com/seanmorris/lean-bridge/actions/runs/48869299929) installed wheels in fresh Python environments and gems into empty Ruby installations. The four [scripting receipts](scripted-oracle/) bind the embedded models and offline public calls to the Lean oracle. The [CPython 3.12.16 job](https://github.com/seanmorris/lean-bridge/actions/runs/48927832406) installed those same wheels without rebuilding, removed the installers, then called them before and after moving each environment. Its [receipt](python312-oracle-hosted.json) agrees with every 3.11.18 result, including the expected errors. Both interpreter versions and Ruby 3.3.12 witnessed 82 positions each. Replay one primary upload with `node scripts/check-successor-native-oracle-upload.mjs shop ordinary-source new-report.json --scripted-installs`, or replay the secondary upload with `node scripts/check-successor-python-oracle-upload.mjs new-python312.json`.

For the ownership-aware Wasmtime SDK, `scripts/qualify-successor-owned-wit.mjs <product-checkout> <new-output-directory>` runs four configurations: full and result-only, each from ordinary Lean source and reviewed binding IR. Each configuration gets two fresh cache-disabled builds. The unchanged C caller is linked through pkg-config and CMake, then executed after installation, after moving the SDK, and with the old install path occupied again. The verifier checks the actual paths and hashes of all six loaded libraries. Passing an optional third argument such as `ordinary-result-only` runs a single diagnostic; it does not produce a qualification receipt.

The recursive-callback Wasmtime SDK advertises pkg-config. Its installed test uses those flags unchanged. To check both author routes in a local run, use `node scripts/check-recursive-wit-deployment-report.mjs <path-to-wit-packages.json>`. This validates the four callers, the injected error cases, and library selection before and after moving the SDK. It does not substitute for a second build or an authenticated hosted upload.

The [proof-erasure receipt](native-proof-sdk-hosted.json) covers a proof parameter that disappears from the runtime signature. The installed C, C++ and Wasmtime clients call the remaining value parameter and reject attempts to supply the erased proof. The [dependent Fin receipt](native-dependent-hosted.json) covers a different behavior: the bound comes from an earlier argument of the *current* call. The clients reject a value at that bound and still accept valid calls afterward.

Both receipts distinguish release reproducibility from application relocation. Two cold builds must produce the same SDK archives. Each independently compiled application must keep its own executable bytes and load the moved SDK even when the old path is populated again. The applications do not have to be byte-identical to each other.

To replay the original uploads, from this branch with authenticated GitHub CLI access, pass a **new** output filename to each checker. Neither command executes a downloaded binary:

```sh
node scripts/check-successor-native-defaults-upload.mjs --proof proof-replay.json
node scripts/check-successor-dependent-sdks-upload.mjs fin-replay.json
```

The [Wasmtime specialization receipt](wit-specializations-hosted.json) covers closed generic, implicit and instance signatures. The original client calls the specialized exports, observes the selected Lean instance (its default is `37`), and checks that four unspecialized names are unavailable. Replay this receipt with `node scripts/check-successor-dependent-sdks-upload.mjs --specialized-wit wit-replay.json`.

The [fixed Fin receipt](native-fixed-fin-hosted.json) covers C and C++ parameters and results whose bound is part of the declaration. It verifies both author routes, using the original client and boundary cases before and after moving the installed SDK. Its eight positions do not include Wasmtime or callback arguments. Replay it with `node scripts/check-successor-native-nested-upload.mjs --fixed-fin fixed-fin-replay.json`.

The [Wasmtime fixed Fin receipt](wit-fixed-fin-hosted.json) covers four more direct parameter and result positions. One client checks 1,013 rejections; the other checks concrete results through a 70-bit bound. Both report the libraries they actually loaded before and after the SDK moved. Replay with `node scripts/check-successor-dependent-sdks-upload.mjs --fixed-fin-wit wit-fin-replay.json`.

The [Pulse receipt](native-pulse-hosted.json) covers task completion, cancellation and demand-driven async iteration. For both C and C++, the original application is linked through pkg-config and CMake, then run again after the SDK moves. It must still load the moved libraries when the original path contains a second copy. Replay with `node scripts/check-successor-native-nested-upload.mjs --pulse pulse-replay.json`.

The [Journal receipt](native-journal-hosted.json) covers synchronous IO and declared errors in C and C++. The clients distinguish an ordinary returned value from a thrown error carrying the same payload. Each execution starts with its own file containing `open` and must leave it containing `closed`. Replay with `node scripts/check-successor-native-nested-upload.mjs --journal journal-replay.json`.

The [Unit callback receipt](native-unit-hosted.json) reuses the previously verified C and C++ SDK archives. The dedicated C caller observes five canonical zero values, rejects nonzero inputs and recovers from a declared error. The C++ caller observes five `std::monostate` values and catches the original exception. Both run with pkg-config and CMake before and after relocation. Replay the observations with `node scripts/check-successor-native-nested-upload.mjs --unit unit-replay.json`. To check the parent SDK archives without compiling or executing an application, run `node scripts/qualify-successor-native-unit.mjs --check-archives`.

The [Workshop build receipt](workshop-build-hosted.json) identifies six SDKs: Workshop, independently reviewed Workshop, and Peer, each for C and C++. Every archive reproduced byte for byte from a second clean author root. The two packages retain their own metadata and licenses. Their public `include/` and `lib/` trees share one application prefix; if two files have the same path, they must have identical bytes.

The [deployment receipt](workshop-moves-hosted.json) covers a case a single package cannot test: an object returned by Workshop is used by Peer and survives its original owner's retirement. The C caller counts destructions; the C++ caller checks shared identity and catches the original exception. Both linkers use the SDKs' published metadata in both link orders. After the whole application moves, the unchanged executables initialize both components, one host domain and the two runtime libraries from the **new** prefix, even with another install at the old path. No loader search override is used.

To replay the original uploads into new files:

```sh
node scripts/check-successor-workshop-build.mjs workshop-build-replay.json
node scripts/check-successor-workshop-moves.mjs workshop-moves-replay.json
```

The installed Wasmtime [alias](wit-aliases-fields-hosted.json) and [list](wit-lists-fields-hosted.json) callers change `Packet.count` and `Packet.sequences` through public functions. Each receipt covers the ordinary and reviewed author routes. For each route, two clean builds produced identical archives. Each client ran before the SDK moved, after it moved, and with a copy of its libraries back at the old path. The recorded paths identify which copies it actually used.

Replay either original upload by passing `--fields-wit-aliases` or `--fields-wit-lists` and a new receipt filename to `node scripts/check-successor-dependent-sdks-upload.mjs`.

The [variant field receipt](wit-variants-fields-hosted.json) checks `Packet.current` inside the nested value passed to `echo-nested`. The original caller exercises 281 constructors and 257 wide cases. Both author routes passed on each of the three installed paths. Replay with `--fields-wit-variants` and a new receipt filename.

The [Subtype receipt](wit-subtype-hosted.json) checks both sides of `StructuralSubtypes.scalar`: the caller rejects zero at the parameter, receives a positive result for a wide input, and continues to own the copied result after the Wasmtime session closes. The [Fin field receipt](wit-fin-field-hosted.json) checks a different contract: `FinRecords.bump` accepts a tile with digit 4 and wraps it to 0, but rejects digit 5 without changing the caller's input or output slot.

Both clients run unchanged after the SDK moves. Each ordinary execution is repeated with loader diagnostics; the output must match, and all six SDK libraries must come from the current installation. The checker resolves type aliases in both the WIT text and the compiled component before comparing the underlying types. Replay with `--values-wit-subtype` or `--values-wit-fin-field` and a new receipt filename.

The [Subtype callback caller](wit-subtype-callback-hosted.json) tests both directions: Lean passes a checked value to the host, and the host returns a value that Lean checks. The [Fin callback caller](wit-fin-callback-hosted.json) receives every member of `Fin 5`. Its separate counter function is a closure **created by Lean**; invoking it does not test a host callback returning a bounded value. Only the input direction counts for Fin. Both receipts cover the ordinary-source and reviewed-IR routes. Replay each with `--values-wit-subtype-callback` or `--values-wit-fin-callback` and a new receipt filename.

The [Tariff receipt](native-tariff-fields-hosted.json) covers five uses in C, C++ and Wasmtime: a host callback in a record, a Lean closure in a record, a closure passed to an export, and closures passed into and returned from host callbacks. The callers use Lean-created quotes with bases 40 and 90, release the original record, and check each result after a callback failure. The distinct results distinguish the selected function from the recovery function or a stale choice.

The downstream job reused the [six original SDK archives](native-functions-hosted.json). It built each caller through pkg-config and CMake, moved the installation, and put a second SDK at the vacated path. Both unchanged binaries had to resolve every provider from the moved installation. All twelve trials and the original job log can be checked with `node scripts/check-successor-tariff-upload.mjs tariff-replay.json`.

Two native receipts distinguish which side produces a bounded value. The [input receipt](native-fin-callback-input-hosted.json) shows Lean passing each member of `Fin 5` to C and C++. The [reply receipt](native-fin-callback-reply-hosted.json) shows those hosts producing their own optional bounded results. A reply at the bound must fail before a second callback is invoked; a subsequent valid call must succeed. The callers also exercise an empty bound and one wider than 64 bits.

Replay these eight installed cases with `node scripts/check-successor-native-nested-upload.mjs --fin-callback-input input-replay.json` and `node scripts/check-successor-native-nested-upload.mjs --fin-callback-reply reply-replay.json`. Neither receipt counts Wasmtime.

The [Wasmtime reply receipt](wit-fin-reply-hosted.json) covers the other direction of the Wasmtime callback: the host produces optional results at three different bounds, including one wider than 64 bits. An invalid reply leaves the output unchanged; the same registration then succeeds with a valid value. Replay with `node scripts/check-successor-dependent-sdks-upload.mjs --values-wit-fin-reply wit-replies.json`.

The [Wasmtime recursive-field receipt](wit-recursive-field-hosted.json) checks `Envelope.tree`. The caller changes only that member, verifies a leaf and an empty branch, rejects an invalid tree tag, then receives a branch with two children. Its copy still contains the original leaf after the input changes and the session closes. Both the packaged WIT text and the compiled component must identify the field and its children as the same recursive tree type. Replay with `node scripts/check-successor-dependent-sdks-upload.mjs --values-wit-recursive-field wit-tree.json`.

The [C and C++ recursive-field receipt](native-recursive-field-hosted.json) covers the same `Envelope.tree` member through their public APIs. Both applications reject a negative `Nat` in a leaf nested inside a branch without overwriting the previous result. Both then accept a valid branch and can read its children after the input is gone. Replay with `node scripts/check-successor-native-nested-upload.mjs --recursive-field native-tree.json`.

The [C and C++ host-object field receipt](native-host-fields-hosted.json) exercises a pair of application-owned objects. The installed callers swap the pair, check the identity of each object, and keep a selected object alive through a closure. Both author routes produced identical SDK bytes across two independent builds. Replay with `node scripts/check-successor-native-host-upload.mjs host-fields gauge-replay.json`.

The [C worker](native-host-worker-c-hosted.json) and [C++ worker](native-host-worker-cpp-hosted.json) receipts cover the last eight previously missing installations. The host callback receives the same Box the application supplied and returns a Dial that the next callback recognizes by identity. Both stock linkers ran the original callers against two co-installed packages, in both link orders, before and after relocation. Replay with `node scripts/check-successor-native-host-upload.mjs host-worker-c c-worker.json` or `host-worker-cpp cpp-worker.json`.
