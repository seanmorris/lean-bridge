# Complete cross-language authoring

A type can work as a function argument but fail inside a record or a callback.
The [type inventory](../type-surface.v1.json) tracks 48 source forms across
17 consumer profiles. It separates packages built from ordinary Lean exports
from those built with a reviewed interface.

For each applicable position, check analysis, generation, compilation,
packaging and execution from an installed archive. For proof-only values,
check that the compiler erases the proof and preserves any runtime constraint.

## Stages

| Stage | What to verify |
| --- | --- |
| Inventory | Distinguish a type the compiler recognizes from one an installed client can use. |
| Author configuration | Apply the same export choices across npm and native builds. Reject unsupported choices. |
| Dependencies | Pin external dependencies, hash local files and reject changes before building. |
| Compilation | Compile unrelated Lean projects once per compatible toolchain and ABI. |
| Scalar values | Preserve integer widths, arbitrary precision, text, bytes, characters and floating-point behavior. |
| Structured values | Preserve arrays, lists, tuples, records, aliases, variants, recursive copies, and both branches of `Option` and `Except`. |
| Generic and checked values | Resolve concrete type arguments, instances, refinements, defaults and nulls. Check runtime constraints after proof erasure. |
| Identity and callbacks | Test ownership, mutation, reentry, disposal and identity across components. |
| Effects and asynchronous work | Verify the order of effects, error delivery, cancellation, iteration and cleanup. |
| Packages | Install the exact archives identified by each receipt. Check both local and signed formats. |
| Documentation | Run examples against the packages they describe. Check latency and throughput on the target platforms. |

For identity, effects and async, use the installed consumer records:

- [Resources, objects, and functions](../evidence/host-worker-qualification-20261125.md#installed-coverage-after-the-november-26-replays):
  680 positions across the 17 profiles on both authoring routes. The
  [ownership review](../evidence/host-lifetime-acceptance-20261127.md)
  distinguishes moves, shared owners, independent retains, and borrowed results.
- [Effects and failures](../evidence/effect-failure-crosswalk-20261126.md):
  102 signatures. Synchronous IO returns directly, not through a future. A returned error value,
  a declared failure, an exception from a callback, and a terminal fault have
  different observable outcomes.
- [Tasks, cancellation, and iteration](../evidence/async-delivery-crosswalk-20261125.md):
  136 signatures. The records identify the event loop or polling interface,
  how demand starts a read, who finalizes a canceled cursor and what happens
  to a late result.

Each result applies to the packages named in its record. Repeat the checks
with the exact archives selected for a release.

Installed examples cover arrays, lists, products, `Option`, `Except`, copied
records, aliases and variants across all seventeen consumer profiles. The
[structured-types record](../evidence/structured-types-20260921.md) links the
ordinary-source and independently reviewed package checks.
[Recursive npm values](../evidence/npm-recursive-20260922.md) also pass installed
checks in Node, TypeScript, browser pages, React and workers.
[Recursive copied packages](../lean/export-decisions.md#start-with-the-runnable-npm-shapes)
now pass installed checks on both source paths across all seventeen profiles.
Synchronous callbacks and returned closures accept acyclic copied payloads in
every profile. npm, [C/C++](../evidence/native-recursive-callables-20260925.md),
[Python](../evidence/python-recursive-callables-20260925.md),
[Rust](../evidence/rust-recursive-callables-20260925.md),
[Ruby](../evidence/ruby-recursive-callables-20260925.md),
[Perl](../evidence/perl-recursive-callables-20260925.md),
[C#](../evidence/dotnet-recursive-callables-20260926.md),
[Java/Kotlin](../evidence/jvm-recursive-callables-20260926.md),
[native PHP](../evidence/php-recursive-callables-20260926.md),
[PHP-Wasm](../evidence/php-wasm-recursive-callables-20260926.md) and
[WIT/WASI](../evidence/wit-recursive-callables-20260926.md) also accept
recursive callback payloads, completing all seventeen consumer profiles.
For records containing resources, check [ownership and cleanup](../concepts/ownership.md) separately.

Host objects travel in the opposite direction from Lean-owned resources: Lean
calls methods implemented by a consumer's class. [Python host imports](../publish/pypi.md#call-python-objects-from-lean)
run in installed wheels. [Ruby host imports](../publish/rubygems.md#call-ruby-objects-from-lean)
run in installed gems: two independent Lean components can call methods on the
same Ruby instance without exposing a native handle. The [compiler check](../evidence/ruby-host-imports-20261124.md)
checks which constructor, property, and method each Lean function actually reaches.
For an application-owned class in another runtime, see the
[Maven](../publish/maven.md#import-an-application-owned-jvm-class),
[NuGet](../publish/nuget.md#import-an-application-owned-c-class) and
[CPAN](../publish/cpan.md#call-a-perl-object-from-lean) examples.
The [JavaScript host-object integration check](../evidence/javascript-host-imports-20261124.md)
runs two separately compiled Lean components against the same JavaScript object
and verifies that they receive the same native wrapper in WebAssembly.
The separate installed npm check runs the generated adapter in Node and
Chromium with Workshop and Peer sharing one runtime.

Prepared [C/C++ packages](../evidence/native-compounds-20260920.md),
[Python wheels](../evidence/python-compounds-20260920.md),
[Rust crates](../evidence/rust-compounds-20260920.md),
[NuGet packages](../evidence/dotnet-compounds-20260920.md),
[Maven packages](../evidence/jvm-compounds-20260920.md),
[RubyGems](../evidence/ruby-compounds-20260920.md),
[CPAN packages](../evidence/perl-compounds-20260920.md),
[native Composer packages](../evidence/php-native-compounds-20260920.md) and
[PHP-Wasm packages](../evidence/php-wasm-compounds-20260920.md) also compile options,
results and binary products on both source paths.

- Python uses explicit `Some`,
`Ok`, and `Err` wrappers.
- Rust uses its standard `Option`, `Result`, and tuples,
with an outer `Result` for bridge failures.
- C# uses generated `Option<T>` and
`Result<T, E>` value types and native binary tuples; bridge failures throw
exceptions.
- Java and Kotlin share generated sealed `Option<T>` and
`Result<T, E>` types and a `Pair<A, B>` record, with boxed primitive payloads.
- Ruby uses `nil` or `Some`, `Ok` or `Err`, and two-element arrays. Branch wrappers
are frozen `Data` classes with pattern matching; nested mutable payloads are copied.
- Perl uses `undef` or `Some`, `Ok` or `Err`, and two-element array references.
Its mutable branch objects preserve presence even when the payload is `undef`.
- Native PHP and PHP-Wasm use `null` or `Some`, `Ok` or `Err`, and two-element arrays;
final readonly branch wrappers retain present `null` payloads.
These adapters preserve Unit and nested options.
- WIT/WASI uses native option, result, and tuple types, retaining explicit presence and binary nesting.

All seventeen consumer profiles now have installed checks for this Option/Except/Prod round.

Lists have a distinct `constructor:list` in the shared compiler and Binding IR.
The five npm profiles have installed checks on both source paths, using ordinary
host arrays and typed Lean sequence conversions. Lists retain order and nest with
the existing copied types.

- [C/C++ packages](../evidence/native-lists-20260920.md)
also have installed List checks on both paths, using typed C spans and owned
C++ vectors.
- [Python wheels](../evidence/python-lists-20260920.md) accept exact
lists or tuples and return owned tuples on both paths.
- [Rust crates](../evidence/rust-lists-20260920.md) borrow slices and return owned
vectors on both paths.
- [C# packages](../evidence/dotnet-lists-20260920.md) use
owned typed arrays on both paths.
- [Java and Kotlin](../evidence/jvm-lists-20260920.md)
use primitive or reference arrays from the same prepared Maven JAR on both paths.
- [Ruby gems](../evidence/ruby-lists-20260921.md) use copied Arrays on both paths.
- [Perl packages](../evidence/perl-lists-20260921.md) use plain array references on
both paths, with installed checks on all four pinned Perl ABIs.
- [Native PHP packages](../evidence/php-native-lists-20260921.md) use consecutive-key
arrays on both paths, with weak and strict callers checked separately.
- [PHP-Wasm packages](../evidence/php-wasm-lists-20260921.md) use consecutive-key
arrays with 32-bit PHP integer mappings in Node and Chromium on both paths.
- [WIT/WASI packages](../evidence/wit-lists-20260921.md) use canonical lists through
the packaged Wasmtime host on both paths.

The [structured type checks](../evidence/structured-types-20260921.md)
distinguish compiler and transport tests from calls through installed packages.
For example, validation rejects a cycle of aliases even if the cycle passes
through a container. The package still needs a test that constructs and
reads a valid value through the generated API.

## Portable type identity

An experimental Linux build verifies recursive applications, selected
dictionaries, and live Views on both authoring routes. When preparing
a release with the current compiler, continue to
[name generic structure applications with an alias](../lean/existing-package.md#name-instantiations-of-generic-structures).
The [Ticket and YAML examples](../concepts/ownership.md#borrow-a-child-view)
supply their own View adapters.

### Why a name or a layout can be insufficient

Suppose `NatChain` names `Chain Nat` and its tail has type
`Option (Chain Nat)`. The tail refers to the same concrete application
without spelling `NatChain`. The current extractor can reject that tail.
The design gives the compiler a way to recognize the earlier application
while preserving the author's public name.

A phantom argument poses the opposite problem. In the research example,
`Phantom Tree` stores only a count. Changing `Tree` to another type leaves
the bytes unchanged, but changes the application the author reviewed.
A `Box Tree` stores a tree, so a copy must visit that field.

In a Lean 4.37.1 experiment, the native and component extractors each
accepted 9 of 23 signatures. Of those 9, 6 passed review against fresh
compiler output. The reviewer rejected `Box Tree`, `Entries Tree`, and
`Phantom Tree` on reaching the recursive `Tree` argument in each type.
A later graph checker handled 18 of the 23 declarations. A separate
installed corpus exercises 26 declarations on both authoring routes.

### What the experimental compiler verifies

1. **Type identity.** The compiler identifies an application by the
   declaration and its origin, resolved universes, and ordered arguments.
   It verifies supported value arguments and authorized instances before
   following the fields. A repeated application links back to its original
   entry. `Chain String` and `Chain Nat` have different keys.
2. **Finite recursion.** The checker tracks stored fields, parent records,
   and type arguments separately. It checks every reachable constructor
   and propagates constraints around a cycle until they stabilize. Missing
   targets, hidden refinements, ambiguous parents, and recursion that can
   generate unboundedly many applications all fail verification. Host
   values must still be finite.
3. **Public names.** When two aliases name the same application, the
   compiler preserves both. An unnamed application gets a stable default
   name that the author can override after verification. The compiler checks
   for collisions after each target language applies its spelling rules.
   An extra import cannot silently change a published name.
4. **Reviewed interfaces.** Both build paths recompute the graph from Lean.
   The reviewer compares selected names, arguments, erased proofs, and
   checked constructors at each use. A disagreement stops the build and
   identifies the first field or argument path that differs.

### What a caller could request

| Choice | Required check |
| --- | --- |
| Dictionary operations | For `Std.HashMap String α`, the checker verifies the exact equality and hash instances. For `Entries α`, it verifies the authorized declaration, constructor, and `Array (String × α)` field at the selected path and direction. The package compares Unicode scalar sequences without normalization and rejects duplicate keys before insertion and on output. |
| Copy representation | The package preserves public records and wrapper fields. A more compact encoding needs a checked conversion in both directions, explicit agreement on layout and limits, and the same error and cleanup behavior. |
| Live access | Callers receive copies by default. For a View, the package checks the runtime, component, worker, owner, slot, generation, and type on every operation, including cache hits. An edit applies the selected Lean constructor before returning a new root. |

A record with one array field grants no dictionary operations on its own.
A plain array of pairs may repeat a key. YAML callers can still inspect
the original tagged values, complex keys, and document boundaries if a
conversion to a plain dictionary fails.

### Compatibility and evidence

The installer verifies the descriptor and receipt for the requested
capabilities. They bind the reviewed types, public names, representation,
and runtime. In the Linux tests, the same copy client ran before and after
the companion installation. The installer rejected substituted packages
before any altered code ran.

Depth counts each level the representation traverses. At the limit of 128,
installed Node and C callers accepted 63 successive single-child array
branches, 42 with a record around each array, or 31 with a wrapped array
of pairs. Those examples end in a natural-number leaf. An earlier
JavaScript codec test ended with an empty variant and reached 64, 42
and 32 branches respectively. Only the JavaScript codec ran a separate
test at a depth of 1,024 levels. Raising the production limit requires separate
checks of generated code, host stacks, output growth, recovery, and cleanup.

### Experimental packages

On Linux x86-64, the experimental packages support copied trees, selected
dictionary operations, and live [View objects](../concepts/ownership.md#view-objects).
Installed examples exercised all three features across 17 profiles using
both ordinary exports and reviewed interfaces. These results cover the
examples below. Applications still need to check memory use, recovery
and performance with their own data.

| Client | What the experiment checked |
| --- | --- |
| Node.js and TypeScript | The original copy calls still work when the View library loads first. Strict TypeScript catches invalid uses before execution. |
| [Browser, React and workers](../concepts/ownership.md#browser-view-sessions) | Chromium, Firefox and WebKit ran the installed package. Remounting a component discards late replies. A new worker uses a new session. |
| [C, C++ and Rust](../concepts/ownership.md#native-view-lifetimes) | Copies and Views share a single Lean runtime in either library load order. |
| [Python](../concepts/ownership.md#python-view-sessions) | In CPython 3.11 and 3.12, a retained child outlives its parent. An exception during a visit releases the temporary borrow. |
| [Ruby](../concepts/ownership.md#ruby-view-sessions) and [Perl](../concepts/ownership.md#perl-view-sessions) | The Ruby gem keeps the libraries loaded through shutdown. The Perl adapter releases the borrow even when the callback calls `exit`. |
| [.NET, Java and Kotlin](../concepts/ownership.md#managed-view-sessions) | After an exception in a callback, the client can read the View again or close it. |
| [Native PHP and PHP-Wasm](../concepts/ownership.md#php-view-sessions) | The native FFI client holds a temporary owner during callbacks. In PHP-Wasm, load the extensions before a visit and replace the instance after a fatal error. |
| [WIT/WASI](../concepts/ownership.md#wasmtime-sessions) | The Wasmtime host creates a fresh store for each call. A trap leaves the next store usable. This experiment uses local native Lean imports. |

## Shared configuration and Perl cutover

`lean-bridge.exports.json` holds language-neutral author intent. Module and export selection apply before host-language projection. Package-specific names and versions belong under canonical target keys. Machine paths and credentials stay outside source configuration.

The shared configuration supplies `modules`, `exports`, `specializations`, `contracts`, `resources`, `arities`, and target metadata validation. Source analysis and builds hash the configuration. npm and CPAN implement finite specialization within their existing type profiles; npm and native builds implement closure arities; CPAN also implements resources and its module/version settings. npm packaging and publication use the sealed settings while preserving the compiled Lean identity. Other configured target settings fail when their projection does not implement them.

[Export contracts](../lean/existing-package.md#declare-export-contracts) express ownership, lifetime, refinement, and boundary-effect requirements for specific exports. Lean checks those constraints against compiled signatures; the request identity, metadata validators, target re-extraction, and package model retain them. The selected profile must implement the declared contract. For example, a result borrowed from a parameter must expire with that parameter's owner. Declaring the borrow in configuration does not establish that behavior; the installed caller must exercise it.

The [contract acceptance record](../evidence/export-contracts-20260914.md) covers installed npm/CPAN packages, relocated builds, contract tampering, pre-link rejection, and unchanged source inputs.

Perl uses the [shared configuration](../lean/existing-package.md#configure-exports). Native compilation, generated XS, the shared runtime, CPAN archives, and supplied-XS installation remain in use.

Public analysis, ordinary npm builds, and native CPAN use fresh elaboration through the shared compiler report, including projects without a Lake lockfile. Explicit reviewed Binding IR keeps its compiler-free analysis path. [Reviewed builds](../lean/existing-package.md#compile-a-reviewed-contract) require explicit source modules and reconcile the contract with fresh metadata before generating adapters. Copied primitives, nested arrays and Lists, acyclic records, Option, Except, nested products, and synchronous primitive callables have installed checks across all seventeen consumer profiles, including PHP-Wasm and WIT/WASI. npm copied values and callables can share a component, including callbacks and returned functions with finite recursive payloads. Combined builds check the same reviewed input and source API across profiles. Native projections retain their compiler-checked C representations, resource selection, and closure arities. Source-configured builds also accept [named concrete specializations](../lean/existing-package.md#export-concrete-specializations) with compiler-resolved type arguments and instance dictionaries. Public analysis projects the npm copied-value shapes and synchronous callables with primitive or copied payloads.

## Shared semantic model and combined builds

The scalar and native adapters share a function that converts compiler metadata to Binding IR. Source declarations retain Lean names. The Perl adapter validates namespaces and applies snake case. Native representations stay in the native adapter model. Callback type identities describe their semantic signatures, without including native boxing or C layout.

The [combined npm/CPAN build](../publish/npm.md#build-npm-and-cpan-together) passes the same immutable Lake snapshot to both compiler profiles. It compares the resulting source API while retaining each profile's complete Binding IR, source positions, compiler evidence, and artifact hashes. Source/API identity includes contracts, specializations, and theorem references. It excludes source positions and producer hashes, which remain bound by the individual profile evidence.

The native adapter model is now version 2 because its canonical declaration names and semantic type identities changed. Binding IR remains version 3; native ABI 1 and scalar ABI 2 are unchanged. CPAN staging reconstructs the model from compiler metadata and rejects stale models. Existing Perl call names are unchanged.

The combined builder compiles each profile once and stages its archives privately. Source drift, mismatched APIs, failure, or cancellation prevents the final directory from appearing.

Ordinary builds accept npm, CPAN, C, C++, NuGet, Maven, RubyGems, WIT/WASI, PyPI, Cargo, and native PHP together when every selected profile admits the API. C/C++, C#, Java/Kotlin, Ruby, WIT, Python, Rust and native PHP support all 19 copied primitives, arrays and acyclic records in concrete, pure function signatures. These targets reuse the compiled native component; generated record accessors keep its object layout private.

C#, Java, Ruby, Python, Rust, and native PHP wrap the shared C adapter with private scoped conversions. NuGet and Maven contain compiled managed code; RubyGems and PyPI contain host-language sources and compiled native libraries without an extension build.

Arrays and acyclic copied records can also target npm when every selected profile admits the API. All seventeen consumer profiles support synchronous primitive callbacks and returned closures on ordinary-source and reviewed paths. Source-configured closure arities still require separate target builds.

C++ supplies pinned Boost cpp_int values, typed callbacks and move-only closure ownership. Configured native identity resources still require CPAN-only builds.

The [ordinary WIT adapter](../evidence/native-wit-20260914.md) generates a native import interface, canonical-ABI forwarding component, and public function interface. Its Wasmtime embedding library converts copied values through the same C adapter and automatically loads the shared Lean runtime. Canonical scratch memory resets after successful calls; trapped stores are replaced before reuse. The prepared archive includes the pinned Wasmtime C API and dependency licenses. It requires the packaged native host rather than an arbitrary WASI command runner. Other profile/type gaps and the shared corpus (1217) remain open.

The [ordinary Python adapter](../evidence/native-python-20260915.md) generates source-named functions, type stubs, and frozen dataclasses in deterministic platform wheels. Consumers use exact Python integers and owned copied values. A synchronized in-memory loader verifies bundled library hashes and shares one compatible runtime across independently installed wheels. No shared installed file is owned by multiple distributions.

The [ordinary Rust adapter](../evidence/native-rust-20260915.md) generates borrowed inputs, owned results, exact big integers, and private RAII conversions. Checked crates embed compiled libraries in downstream binaries. A locked process registry coordinates compatible independently generated crates; temporary library files are removed after loading. Cargo compiles the generated Rust, not Lean or a C extension. Wider type coverage and the shared corpus remain open under the stages above.

The [ordinary native PHP adapter](../evidence/native-php-copied-20260915.md) produces self-contained Composer ZIPs with checked PHP functions, readonly records, and exact wide integers. Installed packages use FFI to load verified libraries into one process runtime. It covers PHP NTS CLI; server SAPIs remain open.

The [ordinary PHP-Wasm CLI](../evidence/php-wasm-cli-20260915.md) compiles copied primitives, arrays and acyclic records into a separate wasm32 Zend adapter. `--target php-wasm` produces npm runtime/component archives and a companion Composer ZIP. Combined builds share one captured API across JavaScript-Wasm, native and PHP-Wasm profiles, compare compiler-derived meanings, and expose every package atomically. Installed checks cover bundled files, Composer autoloading, and Vite asset URLs, with [startup and lazy loading](../evidence/php-wasm-lazy-20260915.md) in Node and Chromium. These builds include the generic package-set receipt described below.

The [shared-model acceptance record](../evidence/shared-model-multi-profile-20260914.md) covers relocated builds, both installed languages, failed-build cleanup, and existing native/npm regressions.

## Locked dependency milestones

The offline snapshotter reads the package list in `lake-manifest.json`, including inherited entries. It verifies cached Git files against full pinned commits and hashes local package files, native sources, and data. Snapshot identities survive relocation. Capture leaves projects and locks unchanged; writing uses the captured bytes in a new staging directory outside the input projects.

The [snapshot contract](../../schema/lake-dependency-snapshot.schema.json) records the root lock, selected toolchain, package sources, executable modes, and file hashes. The snapshotter rejects changed Git inputs, symlinks, submodules, missing declared files, package overrides, and mismatched toolchains. It neither fetches dependencies nor runs Lake configuration, Git filters, or package hooks.

The native/CPAN builder now uses a version-2 snapshot that also captures the root project's files. A shared Lean/Lake resolver evaluates captured configurations in private staging and resolves the selected modules through Lake and Lean's import parser. The native compiler builds the resolved pure-Lean dependency closure from source, then checks exports through fresh interfaces. Receipts bind the snapshot, resolution, compiler, Lake library, and interface hashes. Two unrelated projects produce identical receipts and CPAN archives after relocation, and their installed Perl APIs run correctly. See the [native dependency milestone evidence](../evidence/lake-native-workspace-20260911.md).

The npm/WASM engine now accepts transported snapshots against the digest in its build plan. Planning requires Node and Git, without a host Lean compiler. The engine uses the same Lake resolver, compiles the captured dependency closure, and binds its resolved order and fresh interface hashes into the target-C manifest. The linker checks that evidence before invoking Emscripten. Bundles retain the captured source closure. Two unrelated projects produce identical npm archives from relocated inputs and run through installed JavaScript APIs after their original source paths become unavailable. The publication dry run transfers the snapshot into both clean root checkouts and rejects dependency drift before authorizing the candidate. See the [npm dependency milestone evidence](../evidence/lake-wasm-workspace-20260911.md).

Root package and library `srcDir` layouts now work with explicit module selection. Host planning records a unique provisional source path for each selected module; Lake must confirm that exact ownership during compilation. Both package formats, nested modules, relocated installed npm/CPAN packages, and publication dry runs have [custom-layout acceptance evidence](../evidence/lake-root-layouts-20260911.md).

Lake `input_file` C sources referenced by `moreLinkObjs` now compile for native and WASM profiles. Resolution binds each input to its owning package and captured source. The compiler reports its complete include closure, including system headers; the builder checks source, header, compiler, and object identities before releasing output. Relocated npm/CPAN builds and their installed consumers have [C-input acceptance evidence](../evidence/lake-c-inputs-20260911.md). The existing implementation checker still rejects unreviewed foreign calls.

The internal `lean-text-v1` generator runner compiles captured tool modules and calls a checked Lean function with declared text inputs and literal arguments. Lake selects prerequisite recipes and resolves their tool imports without invoking custom target bodies. The runner writes the exact named outputs into private staging and records compiler-prefix, interface, input, and output hashes. See the [prerequisite milestone](../evidence/lake-generator-prerequisites-20260912.md) for selection and execution checks.

The [generated-workspace milestone](../evidence/lake-generated-workspace-20260912.md) stages those outputs beside the captured sources without changing the original snapshot identity. A second Lake pass resolves generated imports and binds every module and C input to its captured or generated origin. New prerequisites introduced by generated imports fail. Separate receipts retain the generator and output identities.

Ordinary npm and CPAN builds now consume those generated sources. The bounded `lake-generated-sources.json` handoff carries exact output text and separate receipts through compilation, linking, bundle inventories, and package archives. Its reader verifies captured recipes and source origins before restoring files. The [generated-package acceptance record](../evidence/lake-generated-packages-20260912.md) covers installed public APIs, relocation, transport tampering, and publication dry runs.

Generated public entry modules now use compiler-free root intent, checked against declared root-owned recipes and Lake's actual module ownership. npm uses a source-only engine request, obtains supported component signatures from fresh Lean metadata inside the engine, and checks them again during target compilation. CPAN selects its public roots from the freshly compiled closure. The [generated-entry milestone](../evidence/lake-generated-entries-20260912.md) records the source-intent and elaboration contracts separately from the original capture.

Captured public modules in locked npm projects now use the same compiler-owned path. Source intent carries no signatures; the engine discovers names and types before making the Binding IR or adapters, then checks fresh target interfaces again before linking. Native CPAN discovery also uses Lean instead of scanned declaration names. Alias, notation, inferred-result, relocation, and rejected-signature cases are covered by the [ordinary-entry milestone](../evidence/lake-elaborated-entries-20260913.md).

Locked npm builds now use version 2 of the [rich compiler report](elaborated-export-metadata.md). It records elaborated binders, structural runtime types, documentation, UTF-16 source ranges, visibility, returned effects, and direct theorem references. Binding IR uses the structural types. Interface identities include private/server sidecars, and target compilation must reproduce the complete report. The [rich metadata evidence](../evidence/elaborated-export-metadata-20260913.md) covers unsupported selections, namespace collisions, extractor faults, and sidecar drift.

Arbitrary hooks, prebuilt native libraries, and additional compiler/linker options remain unsupported. Reviewed foreign implementations still need compiler and adapter support; export contracts cannot authorize them. `analyze` invokes the pinned engine for captured and generated sources; dependency-free projects need no lockfile. Ordinary npm and native CPAN builds use the same compiler report with their separate scalar and native projections. These milestones keep the current primitive npm and native CPAN types without advancing type/profile cells or completing the full extractor plan.

## Package and consumer requirements

Generate packages for npm, PyPI, Cargo, C/C++, NuGet, Maven, RubyGems, CPAN, native PHP, PHP-Wasm, and WIT/WASI. Nix remains a delivery channel. Use native publishing tools and signed binary-cache recipes; do not add registry-upload adapters as part of this plan.

Use exact host integers and ecosystem numeric libraries. Preserve Unit, missing/default arguments, host null, Option branches, Except payload order, runtime widths, ownership, and effect semantics. Generate conversions, runtime loading, callbacks, and cleanup. Applications call named public APIs without writing bridge dispatch or marshalling code.

Compile Lean once per compatible profile. Package assembly cannot invoke compilers, and consumer installation cannot compile Lean or rebuild its runtime. Perl may compile supplied XS; ordinary downstream-language compilation remains supported. Include runtime dependencies, licenses, notices, source identities, and provenance in prepared outputs.

Ordinary npm, native, PHP-Wasm, and combined builds now include ecosystem-neutral local package-set receipts. The [Node-only verifier](../consume/receive-package.md#verify-a-local-package-set) checks archive hashes, sidecars, declared package identities, exact in-set dependencies, and per-profile runtime agreement. It retains npm and signed formats and reports unsigned local consistency separately from authenticated provenance. It does not inspect archive-internal metadata or replace installed-consumer acceptance.

The [package-set acceptance record](../evidence/package-set-verification-20260915.md) covers relocated receipts across all ordinary target ecosystems, installed CLI verification, mixed-profile name collisions, and unchanged PHP-Wasm archive bytes.

## Evidence and closure

Run positive, negative, and boundary cases against exact installed archives from at least two unrelated ordinary Lean projects, including nested modules and locked dependency imports. Test recursive limits, checked refinements, stale handles, cancellation races, and cleanup after failure. Verify independent components share one compatible runtime.

Compare isolated relocated builds, reject stale interfaces and corrupted artifacts, and retain reviewed latency and throughput thresholds. Measure warm paired calls separately from startup, build, and loading. Shard CI by profile and require the aggregate gate.

Keep the two documentation workflows: build and publish a Lean package; install and use a published package. Cover every target, keep PHP consolidated, retain package-manager guidance and bookmarks, and execute named example files against candidate archives. Site/toolchain maintenance belongs under Contributing.

Record the commands, archive hashes, coverage, failures and known limitations in the [evidence index](../evidence/README.md). Follow the [production release procedure](../contributing/production-release.md) before publishing a package.

For the standalone Perl resource and callback checks, dispatch **Perl native packages**
with `suite=standalone-resources` on the branch under review:

```sh
gh workflow run perl-consumer.yml --ref BRANCH -f suite=standalone-resources
```

One runner builds the shared runtime and three components, then installs the same archives
on threaded and unthreaded Perl 5.36.3 and 5.38.2. The probes call the ordinary-source and
reviewed components from relocated installs with no compiler on the consumer path. The
artifact includes the original archives, package receipts, probe sources, and all 24 TAP
transcripts. These 400 assertions cover standalone resource identity, callback borrows,
leases, and returned closures; they do not establish host-object or async support.
The [four-ABI Perl evidence](../evidence/standalone-perl-resources-20261122.md)
includes the original hosted ZIP and the verified result.

To retain a successful run, use its run ID, the exact producer commit, and a new
directory. Keep that commit in the local checkout. The first command checks the
GitHub run and job, downloads the original ZIP, and checks its GitHub SHA-256. The
second rechecks the saved evidence without contacting GitHub. Both compare all
probes with the producer's tracked sources, validate the package receipts and
check every TAP transcript.

```sh
node scripts/verify-perl-resource-run.mjs RUN_ID PRODUCER_SHA /absolute/evidence
node scripts/verify-perl-resource-run.mjs --offline RUN_ID PRODUCER_SHA /absolute/evidence
```
