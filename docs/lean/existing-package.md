# Adapt an existing Lean library

Start with a Lake project that already builds. Choose the functions an application needs, check their types against the target backend, and package that public API. Supported ordinary declarations need no Lean Bridge annotation.

If your project already builds, [choose the public API](#choose-the-application-api), [configure exports](#configure-exports), then [pick a package target](#choose-downstream-languages). For an API with constraints, start with [bounded integers](#export-bounded-integers), [proof fields](#export-a-record-with-proof-fields) or [checked Subtypes](#export-a-checked-subtype).

## Check the source project

Keep the library's source and proof history. Work on a branch, inspect `lean-toolchain`, and use the compiler selected by the project to run its existing build and tests. The current bridge builders require Lean 4.37.1; a library pinned to another version needs a checked migration before packaging.

Review the library's public declarations, imported modules, and dependency versions. The [target guide](../publishing.md#choose-the-package-ecosystem) identifies the build input each backend currently accepts. Both [npm/WASM](../publish/npm.md#build-with-locked-lake-dependencies) and [native/CPAN](../publish/cpan.md#build-with-locked-lake-dependencies) builds accept locked Lean dependencies, including relative local packages and cached Git checkouts at full commit pins. They also compile [declared C inputs](#declare-c-link-inputs) and [generated Lean/C sources](#generate-lean-and-c-sources). Prebuilt native libraries and reviewed foreign-function contracts remain part of the [cross-language authoring work](../architecture/cross-language-authoring.md#stages).

## Choose the application API

Identify the operations and types the downstream application will call. Decide which values are copied, which retain identity, which inputs have constraints, and how callers receive errors and asynchronous results. [Export decisions](export-decisions.md) describes those choices and links every consumer language's conversion table.

Inspect source declarations without rewriting the project:

```sh
lean-bridge analyze --project /path/to/library --json --progress none
```

Read `proposedExports`, diagnostics, and adapter questions. The command uses the pinned Nix or Docker engine to compile fresh Lean interfaces, resolve aliases and inferred types, and extract the selected public API. Unsupported declarations retain their compiler types and source positions in the report. Resolve them with export selection or a supported Lean wrapper.

Analysis leaves the original checkout unchanged. A dependency-free Lake project needs no lockfile; dependencies and configured [generators](#generate-the-public-entry-module) require a reviewed `lake-manifest.json`. The engine runs declared generators against captured inputs before analyzing generated public modules. It does not build consumer adapters or packages.

For a schema-3 reviewed Binding IR, `analyze` validates the document without invoking Lean and reports `existing-validated`. A schema-4 ownership review goes through fresh compilation and is compared with the source API, including resource identities, field order, callback signatures, and lifetimes. Ordinary `ownedAggregates` configuration uses that same compiler-backed ownership projection. Missing backends and compiler errors never fall back to source-scanned signatures.

Prefer a small host-facing API with explicit input and result types. If you add wrapper functions, keep their behavior connected to the existing implementation and check the relevant theorems again. Do not erase a precondition merely to fit a host type. The [first component](first-component.md) is a complete supported npm example you can inspect as an existing library without recreating its files.

### Export direct proof arguments

Lean Bridge authenticates direct proof-only binders, record fields and
synchronous callback positions from elaborated Lean metadata, then omits their
runtime slots. A downstream caller never supplies a proof, null, Unit or a
placeholder. Public signatures remain proof-free while theorem identities and
assumptions remain in assurance metadata.

A declaration whose runtime result is itself a proof is refused. Erasure also
does not remove runtime data or validation: a `Fin`, `Subtype`, checked
record or dependent payload still uses its checked host contract. The
[complete hosted direct proof-erasure archive](../evidence/direct-proof-erasure-hosted-20261030/index.json)
replays installed ordinary-source and independently reviewed packages across
all seventeen consumer profiles, both author routes and all six direct
positions.

## Configure exports

Add optional `lean-bridge.exports.json` at the project root. This example selects one function from the `Selections` module:

```json
{
  "schemaVersion": 1,
  "modules": ["Selections"],
  "exports": ["First.bump"]
}
```

Replace those names with your library's module and fully qualified declarations. Omit `exports` to discover the public functions in the selected modules; omit `modules` to inspect all local modules. An empty selection, unknown name, or export outside the selected modules is an error. Unselected declarations remain visible in source discovery without contributing export collisions or adapter questions.

Analysis and ordinary builds read the same selection and include the configuration in the source identity. `arities` selects the number of arguments an export receives before returning a callable value; npm and native builds support it. `resources` selects identity-bearing Lean types; `ownedAggregates` supplies the explicit policy for containers that retain them. Target-specific package settings live under `targets`, using package target names such as `npm`, `pypi`, `cargo`, or `cpan`. A backend rejects a configured setting it does not implement; declaring a target does not select it for a build.

Ordinary npm builds send source and module selection to the engine without host-authored types or adapters. Lean resolves notation, type aliases, and inferred return types. Automatic discovery excludes private and protected declarations, type aliases, projections, and compiler-generated helpers. Explicitly selected unsupported declarations fail. The resulting bundle records `metadata/lake-entry-exports.json`; target compilation must reproduce that metadata before linking.

Native CPAN uses the same [compiler report](../architecture/elaborated-export-metadata.md) with its native type projection. Its prepared package includes `metadata.json` with documentation, source locations, resolved native types, and theorem references. The native receipt binds that report to the compiled library. Public `analyze` also uses the native type metadata when `ownedAggregates` is selected, and returns a schema-4 Binding IR for owned values and synchronous callbacks. This metadata profile describes compiler types; it does not select a binary architecture or package target.

The npm builder accepts shared module/export selection, `arities`, `specializations`, `hostProjections`, `contracts`, `generators`, `targets.npm.name`, and `targets.npm.version`. The CPAN projection also accepts `resources`, `arities`, `targets.cpan.module`, and `targets.cpan.version`. [Ordinary C/C++ builds](../publish/c.md#build-an-ordinary-lean-project) accept the shared configuration for pure copied primitive signatures and use `targets.c.name`/`version` and `targets.cpp.name`/`version`. C-only builds do not require CPAN settings or Perl tools. [PHP-Wasm](../publish/php.md#build-an-ordinary-php-wasm-package) separates `targets.php-wasm.npm.name`/`version` from `targets.php-wasm.composer.name`/`version`. Repeat `--target` to combine supported targets from one captured source tree, with one compilation per ABI. The [staged implementation](../architecture/cross-language-authoring.md) tracks the remaining type-family decisions. A reviewed Binding IR owns its export decisions; only `modules`, exact `hostProjections`, package metadata, generators, and target settings can accompany it.

If the package uses native tasks, pull iterators, host imports, or standalone synchronous IO,
[declare the OS access its Lean code needs](export-decisions.md#declare-native-os-access).
For standalone IO, specify `nativeEffects: []` if no OS access is needed. Use
ordinary `exports` for those functions; there is nothing to await. For Java
and Kotlin, [publish synchronous IO in a Maven package](../publish/maven.md#export-synchronous-io).
For a Component Model consumer, [publish synchronous IO with a native Wasmtime host](../publish/wit-wasi.md#export-synchronous-io).

### Select an explicit host-null projection

`hostProjections` authorizes an exact Lean wrapper and its two constructors; it
does not infer nullability from a name or from `Option`. Each entry has `name`,
`nullConstructor`, and `valueConstructor`, all fully qualified Lean names. The
array contains at most 32 entries.

```json
{
  "schemaVersion": 1,
  "modules": ["NullableApi"],
  "exports": ["NullableApi.echo"],
  "hostProjections": [{
    "name": "NullableApi.HostNull",
    "nullConstructor": "NullableApi.HostNull.null",
    "valueConstructor": "NullableApi.HostNull.value"
  }],
  "targets": {
    "php-wasm": {
      "npm": { "name": "nullable-api-wasm", "version": "1.0.0" },
      "composer": { "name": "nullable-api/wasm", "version": "1.0.0" }
    }
  }
}
```

The wrapper must be unary and generic. The null constructor takes no payload;
the value constructor takes exactly the wrapper's type argument. Compiler-backed
analysis authenticates those declarations and every selected use before any
adapter is emitted. Source-only discovery rejects the selection because it
cannot authenticate constructors.

Keep this field when building an independently reviewed Binding IR. The review
describes `host-null` in the public type graph, while the configuration supplies
the exact Lean names that fresh compilation must reproduce. Do not copy the
constructor names into ordinary Option metadata. See [Choose an export
shape](export-decisions.md#select-an-explicit-host-null-wrapper) for semantics,
the [profile conversion tables](../reference/types.md#full-type-surface) for
every generated carrier, and the [PHP guide](../php.md#explicit-host-null) for
its nested-null consumer example.

### Compile a reviewed contract

Keep exactly one `.binding-ir.json` file in the source project. Schema 3 covers copied values, synchronous callables, and standalone native resources; schema 4 adds explicit ownership inside aggregates. Select the source entry modules in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Shop.Pricing"],
  "targets": {
    "pypi": { "name": "shop-pricing", "version": "1.0.0" }
  }
}
```

```sh
lean-bridge build --project . --target pypi --output ./build/reviewed-release
```

The review selects exact Lean declarations through `source.declaration` and `lean:<declaration>` IDs. A finite specialization instead uses `lean:<specialization-name>` and keeps the generic declaration in `source.declaration`. Lake resolves the selected modules and their dependencies; a declaration's namespace does not determine its source module. Lean compiles fresh interfaces, and the builder compares the review with the resulting API before generating adapters. Component identity, declaration names, parameter and result types, nominal record identities, field order, ownership, effects, and failure behavior must agree.

For a standalone resource in a CPAN build, name the Lean type in the review. For example, `Workshop.Counter` has type ID `lean:Workshop.Counter`, kind `resource`, representation `identity`, and resource kind ID `resource:Workshop.Counter`. A function borrows the handle for the call; a returned handle is a lease with an explicit lifetime. Do not repeat `resources` in the export configuration. The native builder sends the reviewed names to Lean and checks the resulting signatures. A resource inside a record or collection needs an ownership-aware contract, not a copied field.

Direct arguments and results of synchronous callables can likewise name the resource. In a reviewed callback signature, use a call-scoped borrow for a resource argument and an explicit lease for a resource result. For a host callback with no same-type argument to use during failure cleanup, the [Perl API takes a typed recovery object](../consume/perl.md#ownership-and-failures). Returning a Lean closure does not impose that requirement on its caller.

For a schema-3 finite specialization, put the closed choice in the declaration's `source.extensions["lean-lang.org/specialization"]`:

```json
{
  "name": "Shop.keepText",
  "declaration": "Shop.keep",
  "types": ["String"],
  "application": "(@_root_.Shop.keep.{0} (@_root_.String))"
}
```

This example describes `Shop.keep {α : Type} (value : α) : α` with `α` fixed to `String`. The declaration ID is `lean:Shop.keepText`; its parameter and result use the concrete string type. Use the application that fresh Lean elaboration produces for that source and toolchain. The compiler receives only the public name, source declaration and closed type names. The builder compares the expected application, including resolved instances, against fresh metadata; it never executes application text from the review. Changing a valid type choice changes the API, so the concrete signature and authenticated review must agree with that choice.

The same [name and count rules](#export-concrete-specializations) apply as for ordinary configuration. Keep `specializations` out of the accompanying configuration: the review owns those decisions. The [installed reviewed-specialization checks](../evidence/reviewed-specializations-20261008/receipt.json) cover ten specializations and one ordinary export in C, C++ and npm with strict TypeScript. Each run reproduces the archives in two author roots, removes the author files and installs offline. The separate [checked Subtype archive](../evidence/reviewed-subtype-20261008/receipt.json) covers twelve reviewed exports in C, C++, and npm with strict TypeScript, including two specializations of one generic with different constructors and a zero-argument refined result.

For an alias of a closed generic record, put its origin in the record type's `source.extensions["lean-lang.org/instantiation"]`:

```json
{
  "structure": "Shop.Box",
  "arguments": [{ "kind": "primitive", "name": "nat" }]
}
```

This describes `abbrev NatBox := Box Nat` when `Shop.Box` is a generic structure. Keep the record's identity as `lean:Shop.NatBox` and describe its concrete fields. The builder compares the origin, argument order, field types, and alias identity with fresh Lean metadata. The origin does not select a compilation or supply executable Lean text. A review can combine these records with finite function specializations.

Each origin has one to sixteen closed arguments, with nesting at most 32. Arguments may be copied primitives, containers or named aliases, records, and variants from the review. This admission rejects recursive origins, resources, callbacks, and refinements reachable from the arguments or record fields. Phantom arguments still participate in validation even when no field uses them. See the [independent review and acceptance tests](../../tests/reviewed-instantiations.test.mjs) for direct records, namespaced aliases, and specialized exports.

Native targets and PHP-Wasm accept reviewed pure copied primitives, arrays, and immutable records. Native targets include C, C++, .NET, Java/Kotlin, Perl, native PHP, Python, Ruby, Rust, and WIT/WASI. All targets support nineteen primitives, including `Char`, `USize`, and `ISize`. Platform integers use the compiled target's width: 32 bits for npm/PHP-Wasm and 64 bits for native/WIT packages. Native and PHP-Wasm also support these primitives in copied arrays and record fields; npm, C, C++, Python, Rust, C#, Java, Kotlin, Ruby, Perl, native PHP, PHP-Wasm and WIT/WASI also support nested arrays, acyclic copied records, tagged Option/Except values, and nested binary products. npm, C, C++, Python, Rust, C#, Java, Kotlin, Ruby, Perl, native PHP, PHP-Wasm and WIT/WASI also support `List` on both source paths. Documentation and argument names may differ from the compiler's defaults and are retained in the generated Binding IR. Host export names must match.

All seventeen consumer profiles also compile reviewed synchronous callbacks and returned Lean closures whose arguments and result use these nineteen primitives. The callback contract must specify repeated invocation (`many`), same-agent re-entry, deferred self-disposal, value delivery, and the native callback failure policy. Host callbacks are borrowed for the call; returned closures carry explicit leases. The review's outer parameter count determines the arity of an export returning a closure. Do not duplicate that decision in the configuration. The compiler checks both the outer export and the remaining callable signature before linking. See the installed checks for [npm](../evidence/npm-callables-20260919.md), [C++](../evidence/cpp-callables-20260919.md), [C](../evidence/c-callables-20260918.md), [Perl](../evidence/perl-callables-20260918.md), [Python](../evidence/python-callables-20260918.md), [Ruby](../evidence/ruby-callables-20260919.md) and [Rust](../evidence/rust-callables-20260919.md).

Targets `c`, `cpp`, `cargo`, `pypi`, `rubygems`, `nuget`, `maven`, `cpan`, `php-native`, `php-wasm`, and `wit-wasi` also compile structured callback and closure payloads: arrays, Lists, options, results, products, acyclic records, variants and transparent aliases.

- [C](../publish/c.md#export-callbacks-and-closures) uses typed views and cleanup functions; [C++](../publish/cpp.md#export-copied-callback-payloads) and [Rust](../publish/cargo.md#structured-callback-values) use owned value types and scoped cleanup.
- [Python](../publish/pypi.md#structured-callback-values) uses owned tuples and generated value classes, with precise callback and closure annotations.
- [Ruby](../publish/rubygems.md#structured-callback-values) uses copied Arrays and generated frozen value classes, with blocks or callable objects.
- [C#](../publish/nuget.md#structured-callback-values) uses typed arrays, records, `Option`/`Result` values, and `Func` delegates.
- [Java and Kotlin](../publish/maven.md#structured-callback-values) use typed functional interfaces and their own copied value classes, with `AutoCloseable` returned closures.
- [Perl](../publish/cpan.md#export-structured-callbacks) uses CODE references, plain array references, and generated constructor classes, with copied callback values and closable returned functions.

Host callbacks remain call-scoped borrows and returned closures remain explicit leases. npm accepts those copied payloads and finite recursive values, with plain objects and arrays plus generated TypeScript types. Native PHP, PHP-Wasm, and WIT/WASI also accept these acyclic copied payloads. All seventeen profiles also accept finite recursive callback values, including [WIT/WASI](../publish/wit-wasi.md#export-recursive-callbacks).

Schema-3 reviewed builds reject resources and callbacks inside copied containers. Resource-containing values require a schema-4 contract and an ownership-aware target. Both versions accept compiler-authenticated optional copied parameters whose typed defaults reconcile with fresh Lean metadata. These copied and ownership profiles reject asynchronous operations, author-supplied compiler evidence and assurance claims. Do not combine a review with `exports`, `resources`, `ownedAggregates`, `arities`, `specializations` or `contracts` in the configuration.

A task release is a separate profile. Select actual Lean `Task` factories with `taskExports`; add `taskIOErrors` only for an outer `Except IO.Error` that should reject the task. A task can retain a unary `α → IO β` callback over copied scalars on [C's main-thread polling loop](../publish/c.md#export-a-callback-taking-task), [C++'s main-thread dispatcher](../publish/cpp.md#export-a-callback-taking-task), [Rust's owning executor](../publish/cargo.md#export-a-callback-taking-task), or [Python's owning event loop](../publish/pypi.md#let-a-lean-task-call-python). The usual borrowed, synchronous callback profile is unchanged.

For a [native PHP worker callback](../publish/php.md#export-a-task-that-calls-php),
declare the callable in the task's Lean signature. The generated Composer package
dispatches requests on PHP's event loop and preserves the identity of a PHP
exception when Lean propagates it.

Independently built Python IO and asyncio wheels can also
[share a Lean-owned resource](../publish/pypi.md#export-a-shared-lean-resource)
as a direct input, output, typed error, or stream item. Use `hostImports`
instead when Lean needs to call an object supplied by
[Python](../publish/pypi.md#call-python-objects-from-lean),
[Ruby](../publish/rubygems.md#call-ruby-objects-from-lean),
[Java/Kotlin](../publish/maven.md#import-an-application-owned-jvm-class),
[C#](../publish/nuget.md#import-an-application-owned-c-class),
[Perl](../publish/cpan.md#call-a-perl-object-from-lean), or
[JavaScript](../publish/npm.md#export-functions-that-call-javascript-objects).

The [Maven task profile](../publish/maven.md#export-tasks-and-streams) turns
selected Lean tasks into Java `CompletableFuture` or Kotlin suspend functions.
Select a cursor protocol for Java `Flow.Publisher` or Kotlin `Flow`.
An explicit unary `α → IO β` task parameter lets Lean [call back into
Java or Kotlin](../publish/maven.md#export-a-retained-task-callback) with copied scalar values.
Consumption requires neither a Lean compiler nor a manual scheduler.

The [NuGet task profile](../publish/nuget.md#export-tasks-and-pull-streams)
turns actual Lean tasks into C# `Task` or `Task<T>` and pull protocols into
`IAsyncEnumerable<T>`. Independent NuGet packages share the application's
owner loop. Task factories can also [retain C# delegates over copied
scalars](../publish/nuget.md#export-a-callback-taking-task). Select a common
Lean heap type in both packages to [share resources across IO, tasks, streams, and typed errors](../publish/nuget.md#export-a-shared-lean-resource).

The [Ruby task profile](../publish/rubygems.md#export-a-task-or-pull-stream)
delivers copied results or [explicit resource leases](../publish/rubygems.md#export-a-shared-lean-resource) to a waiting fiber and exposes pull streams as
`Enumerable`. A task can [retain Ruby blocks or callable objects](../publish/rubygems.md#export-a-callback-taking-task)
over copied scalars. In standalone task
packages, list any direct functions alongside the task factories in `exports`.
Only the selected task declarations go in `taskExports`. A neighboring
pure, `BaseIO`, or synchronous `IO` function returns directly.

### Export optional parameters

Lean Bridge retains a Lean-declared default in Binding IR while keeping the
compiled function ABI full-arity. Generated packages expose omission through
the target's idiomatic public surface: a default argument or overload where the
language supports one, otherwise a generated omission function or macro. An
omitted argument selects the authenticated default. Supplying that same value
explicitly remains an ordinary supplied value.

Omission never means null, Unit or `Option.none`. Those values keep their own
host representations and validation paths. The [complete hosted
optional-parameter archive](../evidence/optional-parameter-hosted-20261029/index.json)
replays ordinary-source and independently reviewed installed packages across
all seventeen consumer profiles. It covers copied parameters only; optional
results, fields, callbacks, resources and asynchronous operations remain
separate contracts.

Use the same source project for npm or PHP-Wasm, with the target coordinates from the [npm](../publish/npm.md) and [PHP](../publish/php.md) guides. For an API admitted by all three profiles:

```sh
lean-bridge build --project . --target npm --target php-native --target php-wasm \
  --output ./build/reviewed-multi-release
```

The builder compiles once per ABI, checks that each profile used the same reviewed input and source API, and creates the output directory only after every target succeeds. The combined API can use supported copied values or synchronous callables with finite copied payloads. npm containers and callables can share a component. Options, results, products, Lists, concrete copied aliases and non-recursive tagged variants can target npm, C, C++, Python, Rust, C#, Java, Kotlin, Ruby, Perl, native PHP, PHP-Wasm and WIT/WASI. The builder does not silently omit reviewed declarations. Source-configured closure arities still require separate target builds.

Recursive copied values have installed acceptance across all seventeen consumer
profiles. [Recursive-value coverage](export-decisions.md#start-with-the-runnable-npm-shapes) and the
[type conversion tables](../reference/types.md) distinguish copied inputs,
results, and fields from recursive callback payloads. Both groups have installed
checks across npm, C, C++, Python, Rust, Ruby, Perl, C#, Java, Kotlin, native PHP,
PHP-Wasm, and WIT/WASI.

Native and PHP-Wasm models and compilation receipts retain the review's raw file, source hash, and semantic hash alongside fresh compiler evidence. npm retains the review in its source-intent request and `metadata/lake-entry-exports.json`; target compilation must reproduce that report, and packaging repeats the source/contract checks. Package receipts bind these artifacts through their recorded hashes. A signature disagreement returns `reviewed-ir-source-mismatch`; an unsupported review decision returns `reviewed-ir-build-unsupported`. Unsupported source types retain the target's compiler diagnostics. None produces a release. Compiler-free `analyze` validates the document only; it does not establish source agreement.

### Describe the downstream packages

Add a shared `package` object for the library's description, authors, homepage, and repository. Ordinary npm, native, and PHP-Wasm builds all use it. The [package metadata guide](../publishing.md#declare-package-metadata) lists the fields and their mapping to each ecosystem. Keep target names and versions under `targets`; descriptive metadata does not select build targets or replace export decisions.

### Export concrete specializations

For npm and every native target, select concrete versions of a generic function without adding wrappers to the Lean library. Given this definition in `Library.lean`:

```lean
universe u
def Library.echo {α : Type u} (value : α) : α := value
```

Configure the exported names and their type arguments in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Library"],
  "exports": ["Library.echoNat", "Library.echoText"],
  "specializations": [
    { "name": "Library.echoNat", "declaration": "Library.echo", "types": ["Nat"] },
    { "name": "Library.echoText", "declaration": "Library.echo", "types": ["String"] }
  ]
}
```

Lean checks each application and the build compiles two concrete functions. The generated TypeScript API is:

```ts
export declare function echoNat(arg0: bigint): bigint;
export declare function echoText(arg0: string): string;
```

Use the usual `analyze`, `build --target npm`, and `publish --target npm --dry-run` commands. Consumers call the named functions from the installed package; they supply no Lean type arguments. The runtime remains an automatic npm dependency.

For Perl, use `build --target cpan`. The generated functions are `echo_nat` and `echo_text` in your configured `targets.cpan.module`. Consumers pass the usual [Perl values](../consume/perl.md#type-conversions), including `Math::BigInt` for `Nat`; they supply no type arguments. See the [CPAN specialization example](../publish/cpan.md#export-a-specialized-closure).

The other native targets name the concrete functions in their usual style: `library_echo_nat` in C, `lean_bridge::library::echo_nat` in C++, `echo_nat` in Python, Rust and Ruby, `Api.EchoNat` in C#, `Api.echoNat` in Java and Kotlin, `LeanLibrary\echo_nat` in native PHP, and `echo-nat` in WIT. Each package exposes only the concrete names; the open declaration is absent. The [installed checks](../evidence/native-specializations-20261006.md) cover implicit type arguments, explicit type arguments, Lean-selected instance dictionaries, and alias type arguments including an alias of `Array UInt32`, for these targets. A type argument that instantiates a generic variant is rejected for native targets with the `unsupported-native-type` diagnostic naming the specialization; define a concrete variant instead. A type argument that instantiates a generic structure, such as `Pair UInt32 String`, is rejected with the same diagnostic when nothing names it; name it with an abbrev and it becomes an alias-named record, as [described below](#name-instantiations-of-generic-structures).

Each entry needs a new fully qualified `name`, an existing public `declaration` in the selected modules, and one to eight `types`. Types are closed Lean constant names, including aliases, in leading parameter order. Expressions such as `Array UInt32` are not configuration syntax; define a named Lean alias for a constructed type. Lean resolves universe levels and any instance binders immediately following that type prefix. Remaining arguments and results must fit the selected profile: [supported copied types for npm](export-decisions.md#start-with-the-runnable-npm-shapes), or the existing [native Perl types](../consume/perl.md#type-conversions) for CPAN. Native `resources` still identifies source types. Native `arities` uses the new specialization name and counts runtime arguments after type and instance arguments have been resolved.

The file accepts at most 128 specializations. Names cannot duplicate each other, shadow existing declarations, or refer to another specialization. When `exports` is present, include every configured specialization name. Without `exports`, discovery includes the concrete names and omits their unspecialized source functions; other public functions still need supported signatures.

Missing instances, unresolved types, unsupported dependent runtime inputs, effects and admitted implementations stop the build. Analysis loads Lean's built-in class and instance indexes without executing package initializers. The metadata retains the exact compiler application, original declaration, documentation and theorem references. Target compilation must reproduce that metadata before linking. Public `analyze` accepts the shapes listed under [types understood by source analysis](export-decisions.md#types-understood-by-source-analysis). Specialization emits separately named concrete functions, without generic host-language overload dispatch.

### Export a direct value-dependent Fin parameter

Lean Bridge supports the direct copied form where an explicit `Fin` parameter
is indexed by an earlier explicit `Nat` parameter:

```lean
def mirror (bound : Nat) (value : Fin bound) : Nat :=
  bound - 1 - value.val
```

Export the declaration normally. The host API takes two values in that
profile's ordinary `Nat` representation; callers do not supply a proof. The
generated adapter decodes both live arguments and rejects `value >= bound`
before constructing `Fin bound` or entering `mirror`. A changing bound is
therefore checked on every call rather than frozen into package metadata.

An independently reviewed Binding IR records the second parameter as a
`fin-parameter` dependency on the first. Fresh Lean metadata must reproduce
that exact relation. A missing, later, non-`Nat`, forged or otherwise altered
dependency stops analysis or reconciliation.

The [complete hosted dependent-signature archive](../evidence/dependent-signatures-hosted-20261028/index.json)
replays this form across all seventeen consumer profiles and both author
routes, including zero, endpoint, changing and huge bounds, rejection without
caller mutation, and recovery. This contract does not admit dependent results,
fields, callbacks, owned values, arbitrary index expressions or open dependent
structures.

### Name instantiations of generic structures

A generic structure such as `structure Pair (α β : Type)` or a universe-polymorphic `structure Box (α : Type u)` can appear in an export only through a transparent alias that fixes every argument:

```lean
abbrev NatBox := Box Nat
abbrev WordPair := Pair String Nat
abbrev Boxes := List NatBox

def bump (value : NatBox) : NatBox := ⟨value.value + 1, value.count + 1⟩
```

The alias is the record's name in every host: npm declares `interface NatBox`, C declares `library_nat_box`, C++ declares `struct NatBox`. Lean instantiates each field's type and the constructor at the alias's arguments and universes. `Box Nat` and `Box String` under two aliases have different fields. Two aliases of the same application, such as `NatBox` and `NatBoxAgain`, keep separate names and the same layout. Host assignability follows the host language: TypeScript interfaces with the same fields are interchangeable. The Binding IR records each alias's origin as the `lean-lang.org/instantiation` extension, including the structure and resolved arguments.

An application that is not named by an alias, in a signature or as an argument of another instantiation (`Box (Box Nat)` needs an alias for the inner box), stops the build with `name this instantiation of a generic structure with an abbrev`. Fields whose runtime type depends on a value, propositions as arguments, and arguments that carry a resource, a callback, or a refinement anywhere inside them (`Box (Fin 10)`, `Tag (Option (Fin 10))`, or a record whose field is refined) are rejected at the source. [Inherited records](#export-inherited-records) preserve parent subobjects. [Checked records](#export-a-record-with-proof-fields) have a separate constructor-checked mapping for erased proof fields and closed `Nat` indices. An argument that no field carries (a phantom parameter) is admitted: the package still carries the nominal type it names, reachable only through the instantiation. Generic variants still require a [specialization](#export-concrete-specializations), and refined fields inside an instantiated record follow the [refinement matrix](#refinement-support-by-target).

A name on the outer record can still leave an unnamed application inside
it. For example, if `NatChain` names `Chain Nat`, a tail of type
`Option (Chain Nat)` refers back to the application without the alias.
The current extractor can reject that tail. An experimental implementation
of the [recursive type design](../architecture/cross-language-authoring.md#portable-type-identity)
recognizes repeated applications and keeps their public aliases. Continue
to provide explicit names when building packages with the released tools.

The [installed checks](../evidence/generic-record-specializations-20261007.md) cover Node/TypeScript, C, C++, Python 3.11 and 3.12, Rust, Ruby, C#, Java, Kotlin, native PHP, WIT/WASI, and all four pinned Perl ABIs. They exercise direct record exports and nine configured specializations over record aliases, separate namespaces, lists and options.

The [native Array supplement](../evidence/generic-record-array-rollout-20261009.md) adds `Box (Array Nat)`, `Array NatBox`, and `Box (Array NatBox)` on all eleven native profiles. Give each structure application its own alias, such as `ArrayBox` and `RowBox`; the array alias `BoxRow` keeps its distinct identity. These installed consumers retain all earlier direct exports and nine specializations, and exercise empty arrays, invalid members, and recovery. Both Python floors and all four pinned Perl ABIs passed locally. Hosted acceptance is tracked separately from these glibc 2.36 runs.

The newer [hosted npm acceptance](../evidence/generic-record-npm-hosted-20261008/receipt.json)
also verifies that consumers need neither the Lean project nor its build staging:
the harness deletes both before offline installation and runs Node on a Node-only
PATH. Direct exports pass 1010 checks; the nine configured functions pass 1019.
Strict TypeScript checks the installed declarations with `skipLibCheck` disabled.
Both author builds produce identical component and runtime archives. These
ordinary-source Node results replace the older npm run's retained-input isolation
claim; the original reports remain available. The record fixture binds an implicit
type argument and does not exercise an instance dictionary.

The [browser run](../evidence/generic-record-browser-20261008/receipt.json) also covers Array-valued fields, the nine specializations, and separate namespaces in Chromium, Firefox and WebKit. Each page, React production/strict and worker execution performs 1025 checks and 1023 rejection checks. The harness verifies the installed descriptor, served Wasm hashes, React cleanup, worker shutdown, and recovery after a failed asset request. It removes author/build files before installation and serves only the bundled deployment. [PHP-Wasm direct-record checks](../evidence/php-wasm-generic-records-20261007/receipt.json) are separate: those twelve executions do not include configured function specializations or Array-valued fields. Reviewed generic-record signatures remain unmeasured by these runs.

### Export inherited records

Lean Bridge keeps Lean's constructor and projection layout for copied inherited records. A parent subobject becomes a nested field, not a set of flattened host fields. Lean decides the layout when parents overlap; the bridge checks that the constructor accepts the projected field types in that order.

For a generic parent, give its closed instantiation one alias in the compiled source closure:

```lean
namespace Library

structure Base (α : Type) where
  value : α

structure Child (α : Type) extends Base α where
  count : Nat

abbrev NatBase := Base Nat
abbrev NatChild := Child Nat

def increment (child : NatChild) : NatChild :=
  { child with value := child.value + 1 }

end Library
```

The `NatChild` boundary shape has `toBase : NatBase` and `count : Nat`. In JavaScript, its input is `{ toBase: { value: 4n }, count: 2n }`. Both aliases retain their own generic-structure origin in the Binding IR; a phantom type argument remains part of that origin even when no field stores it.

Parent discovery considers public, safe, universe-free aliases in the project's compiled modules and imported captured dependencies. It excludes unimported modules. No matching alias, or several aliases for the same parent, produces a source diagnostic. A field whose type explicitly names an alias needs no discovery and keeps that identity even when another equal alias exists.

The compiler builds the parent-alias index once per request when needed, with a limit of 65,536 declarations. Exceeding that limit refuses declarations that need discovery; unrelated exports remain available. Value-dependent runtime fields and recursive generic records remain unsupported. Proof-bearing inherited records use the separate [checked-record mapping](#export-a-record-with-proof-fields); its installed acceptance covers the exact checked inheritance contract described there, not arbitrary combinations of inheritance and refinements. The [source checks](../../tests/generic-inheritance.test.mjs) cover parent aliases, universe instances, imported dependencies, ambiguity, and the discovery limit; [plain inheritance checks](../../tests/inherited-records.test.mjs) also cover overlapping parents and a checked `Fin` field inside a parent.

The [installed inheritance evidence](../evidence/inherited-records-20261008/receipt.json)
covers ordinary-source C/C++ and Node packages with those nested parent fields.
The generic fixture checks three direct exports over six closed aliases, including
universe and phantom arguments. C performs 2011 checks, C++ 2007, and Node 1005 checks
plus 1006 rejections; the installed declarations also pass strict TypeScript.
Separate plain-inheritance C/C++ packages each pass 2010 checks for single, multiple,
multilevel and overlapping parents, including a parent `Fin 10` field. The packages
reproduce across two builds and install offline after author/build deletion.
These runs do not establish browser or reviewed inheritance, other native hosts,
or configured generic function specializations over inherited records.

### Name a rejected input

The [interval example](../../integrations/guarantees/intervals/Intervals.lean) rejects an interval when its upper endpoint is smaller than its lower endpoint. A form can highlight the upper endpoint if it knows which field to mark.

Add a definition named after the checked constructor, followed by `.rejection`:

```lean
def make.rejection : String × String := ("interval.reversed", "hi")
```

The first string is a stable code for the application. The second names a public input to `make`. Use two string literals. You can’t name an erased proof such as `ordered`. Reserve codes beginning with `validation.` for Lean Bridge.

This label applies to **every** `none` from that constructor. If several checks can fail, choose a code that describes them all or leave out the definition. New npm builds report `validation.rejected` for an unlabeled checked record. The label is the author’s explanation, not a theorem about why the check failed.

[Handle a rejected interval in JavaScript](../javascript-typescript.md#find-the-rejected-field).

### Connect a theorem to an export

Start with the [interval bug](../concepts/dependent-types.md#the-constructor-keeps-both-endpoints). Checking the endpoints and measuring the width are two different jobs. A theorem about one does not establish that the other works.

In the [worked example](../../integrations/guarantees/intervals/Intervals.lean), the author first defines what a correct measurement means. If the lower endpoint is 3 and the upper endpoint is 10, adding the width to 3 should give 10. Lean writes “for every interval” as `∀ i`.

```lean
def MeasuresDistance (measure : Interval → Nat) : Prop :=
  ∀ i, i.lo + measure i = i.hi

theorem distance : MeasuresDistance width := by
  intro i
  exact Nat.add_sub_of_le i.ordered
```

`MeasuresDistance` is a **specification**: a statement about a function. Read `Interval → Nat` as “takes an interval and returns a natural number.” The `Prop` at the end means the definition states something we can prove.

The theorem `distance` says that `width` meets this specification. Here’s how to read its proof:

1. `intro i` picks an arbitrary interval. We don’t get to choose convenient endpoints.
2. `i.ordered` gives us the fact that the lower endpoint is at most the upper one.
3. `Nat.add_sub_of_le` uses that fact to show that adding the difference back to the lower endpoint gives the upper one. For our example, that’s `3 + (10 - 3) = 10`. The word `exact` tells Lean that this is precisely what we needed to show.

Add `claims` to the export’s contract. Here are two selections from the [complete configuration](../../integrations/guarantees/intervals/lean-bridge.exports.json):

```json
{
  "claims": [
    { "theorem": "Intervals.distance", "specification": "Intervals.MeasuresDistance" },
    { "theorem": "Intervals.keeps", "specification": "Intervals.KeepsEndpoints", "parameter": 0 }
  ]
}
```

The first selection names the operation. The second uses `parameter: 0` to select the checked constructor for the first argument, `Intervals.make`. That proof says the constructor preserves the supplied endpoints. It says nothing about subtraction.

Use a public Lean definition that takes the function as its argument and returns a proposition. State the theorem as that definition applied to the selected function. Put any assumptions inside the proposition. For a specialization, apply the specification to that exact specialization. The extractor rejects a theorem about another implementation, a mere mention of the function, and a proof that uses `sorry`.

For a reviewed API, put selections in the declaration’s `lean-lang.org/claim-selection` source extension. Copy each `evidenceSha256` from the corresponding `lean-lang.org/checked-claims` record in the compiler-generated Binding IR. The reviewer pins the evidence, not a handwritten explanation. A changed statement or source requires a new review.

### Name the arguments in an npm package

The npm generator uses Lean’s runtime binders for function signatures in JavaScript and TypeScript. A reviewed API supplies its own names. To change the public spelling for an ordinary export without renaming a Lean binder, add `parameterNames` to that export’s contract. For example, `def query (p : Prepared) (action : UInt32)` can appear as `query(policy, action)`:

```json
{
  "contracts": {
    "Policy.query": { "parameterNames": ["policy", null] }
  }
}
```

List one entry per runtime input, including a receiver. Omit erased proofs and type arguments fixed by specialization. Use `null` to keep a binder. Explicit names must be distinct, start with an ASCII letter or underscore, and contain only ASCII letters, digits, and underscores. The limit is 128 characters per name.

Anonymous inputs fall back to `arg0`, `arg1`, and so on. The generator escapes punctuation and non-ASCII characters, prefixes reserved names with an underscore, and resolves collisions with suffixes such as `_2`. Check the generated `index.d.ts` before publishing.

JavaScript calls are positional. When upgrading from a package with indexed names, regenerate declarations and update examples. Keep lifetime anchors positional in the export configuration. For languages with named arguments, changing a public parameter name can break calls. Compare installed signatures and migrate keyword callers before replacing a package.

To check two installed npm versions from a Lean Bridge checkout, run:

```sh
node scripts/compare-npm-signatures.mjs previous/index.d.ts candidate/index.d.ts
```

The command reads the declarations without loading either package. It prints each changed exported function’s previous and current argument names in order. A nonzero exit status flags a difference or an unreadable declaration file. Review types, methods, and ownership rules separately.

### Migrate named arguments

If a caller spells out an argument name, renaming it can break the call even when the type stays the same. For example, the PHP addition example used to take `$arg0` and `$arg1`. The new names are `$left` and `$right`. In a call, change `add(arg0: $a, arg1: $b)` to `add(left: $a, right: $b)`. The positional call `add($a, $b)` works with either signature.

Here are the names in the [installed examples](../../integrations/guarantees/consumers/README.md). The ordinary and reviewed packages are alternatives, not successive releases. A reviewed API can choose different public names.

| Example and argument | Ordinary | Reviewed |
| --- | --- | --- |
| Interval passed to `width` in PHP, Python, and Kotlin, or `Width` in C# | `value` | `interval` |
| Borrowed ticket passed to `retain_ticket` in Python or `RetainTicket` in C# | `ticket` | `owner0` |
| Ticket passed to `transfer_ticket` in the PHP borrowing example or `transferTicket` in Kotlin | `value` | `owner0` |
| Ticket passed to the transfer example’s `retain_ticket`, `retainTicket`, or `RetainTicket` | `ticket` | `arg0` |
| Callback passed to `call_host` in PHP or `callHost` in Kotlin | `callback` | `handler` |

For example, switch from `width(value=span)` to `width(interval=span)` in Python. In Kotlin, use `Api.width(interval = span)`. The field names `lo` and `hi` stay the same. The Java, JavaScript, TypeScript, C, C++, Perl, Ruby, and Rust examples pass arguments by position. Check their order and ownership rules even when no call needs renaming.

### Declare export contracts

Use `contracts` to require specific ownership, lifetimes, refinement policies, or boundary effects. Each key names an exact exported declaration or configured specialization. Lean checks the decisions against the compiled signature and the selected adapter. A mismatch stops the build before linking.

For the `Library.echo` definition above, this configuration requires a copied `UInt32` argument and result:

```json
{
  "schemaVersion": 1,
  "modules": ["Library"],
  "exports": ["Library.echoWord"],
  "specializations": [
    { "name": "Library.echoWord", "declaration": "Library.echo", "types": ["UInt32"] }
  ],
  "contracts": {
    "Library.echoWord": {
      "parameters": [{ "ownership": "copy", "lifetime": null }],
      "result": { "ownership": "copy", "lifetime": null, "refinement": "reject" },
      "effects": []
    }
  }
}
```

Each contract needs at least one of `claims`, `parameterNames`, `parameters`, `result`, `effects`, or `receiver`. Omitted decisions keep the adapter's existing rules. If supplied, `parameters` covers every runtime argument in order, including a selected receiver, after specialization and configured closure arity. The file accepts at most 128 contracts. When `exports` is present, every contract key must appear there; otherwise it must name an export discovered by Lean.

| Value at the boundary | Supported ownership and lifetime |
| --- | --- |
| npm primitive arguments and results | `"copy"`, `null` |
| CPAN primitive values, copied arrays, and copied records | `"copy"`, `null` |
| CPAN resource argument; any supported callback argument | `"borrow"`, `{ "scope": "call", "anchor": null }` |
| CPAN resource result; any supported Lean closure result | `"lease"`, `{ "scope": "explicit", "anchor": null }` |

npm leases use `dispose()` or `Symbol.dispose`. Perl, Python, and Ruby leases use the generated object's lifetime and `close` operation; Python supports `with` blocks; Ruby supports `with { |closure| ... }`. Rust uses thread-confined `LeanClosure` values with `Drop` and `close`; C uses explicit `_dispose` functions. A call-scoped borrow does not let Lean retain a host callback after the call. See the closure examples for [C](../publish/c.md#export-callbacks-and-closures), [CPAN](../publish/cpan.md#export-a-specialized-closure), [PyPI](../publish/pypi.md#export-callbacks-and-closures), [RubyGems](../publish/rubygems.md#export-callbacks-and-closures) and [Cargo](../consume/rust.md#callbacks-and-returned-lean-closures).

`effects` must match the adapter's boundary effects: `[]` for the current scalar and native APIs without callback arguments, or `["host-call", "fails"]` when an argument is a callback. Order does not matter. These labels describe the host-call protocol, not memory allocation inside Lean or a proof that arbitrary function bodies are pure. In a pure copied package, returned `IO`, `EIO`, `Task`, and other unsupported actions still fail signature checking.

`refinement: "reject"` refuses refined values, including refinements nested inside containers, records, variants, aliases, recursive types, and callback signatures. It never erases a `Fin` bound or `Subtype` predicate.

### Export bounded integers

Ordinary-source npm packages support `Fin n` as a parameter or result, including inside `Array`, `List`, `Option`, pairs, `Except`, copied record and variant fields, container aliases, and finite recursive values. The bound must reduce to a closed natural-number literal. No constructor setting is needed: Lean Bridge reads the bound from Lean and generates the checks.

```lean
namespace Library

def reverseDigits (values : Array (Fin 10)) : Array (Fin 10) := values.reverse

end Library
```

The installed JavaScript package accepts `bigint` values:

```js
import { reverseDigits } from "my-library";

console.log(reverseDigits([0n, 9n])); // [9n, 0n]
reverseDigits([10n]); // Throws: each value must be below 10.
```

Generated JavaScript checks every constrained element. Compiled Lean checks again before constructing proof-carrying values or calling the source function; invalid input leaves the runtime usable. Empty arrays and lists of `Fin 0`, and `Option.none`, are valid even though no individual `Fin 0` value exists. Bounds larger than a machine word remain exact.

For a record containing a bounded value and a container alias:

```lean
abbrev Digits := Array (Fin 10)

structure Packet where
  digit : Fin 10
  digits : Digits

def echoPacket (value : Packet) : Packet := value
```

The consumer passes `{ digit: 9n, digits: [0n, 9n] }`. Every constrained field is checked, including fields reached through aliases and recursive constructors. A record with a `Fin 0` field has no valid value, but `Option.none` of that record is valid. The adapter never fabricates a default inhabitant.

Synchronous callbacks and returned closures also preserve `Fin` bounds, including bounds in copied fields, aliases, and nested containers:

```lean
def transformDigit (f : Fin 10 → Fin 10) (value : Fin 10) : Fin 10 := f value
```

The JavaScript consumer calls `transformDigit(value => (value + 1n) % 10n, 9n)`. A reply of `10n` fails the bound check. The compiled adapter checks replies independently of the JavaScript wrapper, and later valid calls still work. Returned closures check their arguments and keep their usual `dispose()` lifecycle. Nominal `Fin` values and callbacks can share one component.

Callback recovery must have a valid Lean result while the call unwinds. Positive `Fin` bounds provide zero; empty arrays and lists, absent options, and inhabited variant branches can provide recovery values without constructing their elements. A callback or returned-closure result with no finite recovery value, such as bare `Fin 0` or a record requiring `Fin 0`, is rejected at build time. `Option (Fin 0)` and `Array (Fin 0)` results are accepted, but only absent or empty values can cross the boundary. The callback error is reported to the caller, not returned as a successful fallback value.

Ordinary-source npm callback packages have installed checks in Node and in Chromium, Firefox and WebKit pages, React effects and dedicated workers. Directional `Subtype` constraints inside callback signatures require the target-specific recovery and constructor support described [below](#refinement-support-by-target). Every native target supports the checked host-reply and returned-closure directions; the [table below](#refinement-support-by-target) records the installed acceptance.

#### Bounded integers in native packages

Ordinary-source native packages support `Fin n` as a top-level parameter or result, including through transparent aliases. The bound must reduce to a closed natural-number literal, and bounds wider than a machine word stay exact:

```lean
namespace Library

abbrev Slot := Fin 300

def mirror (value : Fin 10) : Fin 10 := ⟨9 - value.val, by omega⟩
def twice (value : Slot) : Nat := value.val * 2

end Library
```

Each target passes these values in the type it uses for `Nat`. An argument at or above its bound fails the call, and the error message names the parameter and bound, for example `arg0 is not below its Fin 10 bound`. Exported parameters are named `arg0`, `arg1` and so on.

| Target | Value type | Argument at or above the bound |
| --- | --- | --- |
| `c` | GMP `mpz_t` | `INVALID_ARGUMENT` status |
| `cpp` | `boost::multiprecision::cpp_int` | `Error` with the `INVALID_ARGUMENT` status |
| `cargo` | `BigUint` | `Err(Error::Native { code: 1, .. })` |
| `pypi` | `int` | `LeanBridgeError` with status 1 |
| `rubygems` | `Integer` | `RangeError` |
| `nuget` | `System.Numerics.BigInteger` | `ArgumentException` |
| `maven` | `java.math.BigInteger` | `IllegalArgumentException` |
| `php-native` | `Brick\Math\BigInteger` | `LeanBridgeError` with code 1 |
| `wit-wasi` | `list<u32>` limbs | Wasmtime call error |
| `cpan` | `Math::BigInt` | `die` with the message |

Each package checks the bound before it calls Lean, and outputs and caller data are left unchanged. The compiled Lean adapter checks each bound again before it constructs `Fin`, so code that calls the exported adapter symbol directly cannot skip the check. Every input to a `Fin 0` parameter is rejected, and later valid calls still work. A negative value keeps the target's existing `Nat` error. Generated API documentation and package READMEs state each bound, except C and C++ headers.

Installed checks cover [C and C++](../evidence/native-fin-20261005.md) and [Rust, Ruby, .NET, Java, Kotlin, native PHP and WIT/WASI](../evidence/native-fin-hosts-20261006.md). [Python wheels](../evidence/python-refinements-20261007/receipt.json) have installed scalar checks on Python 3.11 and 3.12, plus container and checked Subtype consumer checks.

`Fin` is also checked inside `Array`, `List`, and `Option` at parameters and results, including nested combinations such as `Array (Option (Fin 10))` and aliases such as `abbrev Digits := Array (Fin 10)`. The bundled adapter checks every present element before Lean is called. An empty array or `none` is valid even for `Fin 0`. Generated documentation writes element bounds as `arg0[*] < 10` and present option values as `arg0? < 10`.

CPAN's XS checks use typed accessors and name the failing element, for example `arg0[2]? is not below its Fin 10 bound`. [Four-ABI CPAN acceptance](../evidence/perl-refinements-20261009.md) covers ordinary-source and reviewed container packages on Perl 5.36.3 and 5.38.2, threaded and unthreaded. Each complete consumer passes before and after the installed package tree moves, with author sources removed and no compiler or network access. [Separate scalar checks](../evidence/perl-scalar-20261009.md) cover top-level `Fin` on the same four configurations, including installed-tree relocation and entry counts for `mirror`, `impossible` and `label`.

[Hosted Python/Rust container checks](../evidence/python-rust-container-dispatch-20261009/receipt.json) count `mirrorAll` and `orDefault` source and adapter entries in each installed host process, for ordinary-source and reviewed-IR packages. Invalid public calls enter neither; raw invalid calls enter only the adapter; valid calls enter both. The counters cover these two exports, not products, fields, callbacks or `Subtype`. Both selected jobs succeeded, with source-free offline installation and two-root reproducibility; the parent workflow was cancelled. Python retains its glibc 2.38 wheel floor. The [retained CI artifacts](../evidence/python-rust-container-dispatch-20261009/artifact-membership.json) authenticate the reports. These checks do not claim a full installed-tree move.

Native packages have ordinary-source and reviewed installed checks for pairs, `Except`, arrays of those shapes, and plain record/variant fields in [C/C++](../evidence/native-fin-records-20261007/receipt.json), [Python and Ruby](../evidence/fin-python-ruby-20261008/receipt-v2.json), [Rust](../evidence/fin-rust-20261008/receipt-v2.json) and [.NET](../evidence/fin-dotnet-hosted-20261008/receipt.json). The C/C++ [product](../evidence/native-fin-products-20261007/receipt.json) and [Array-of-product](../evidence/native-fin-product-arrays-20261007/receipt.json) receipts record the separate structural runs. [WIT/WASI](../evidence/fin-wit-records-20261008/receipt.json) has installed record/variant checks, including records and variants inside arrays, lists, options, pairs and `Except`. The [hosted matrix](../evidence/fin-native-hosted-20261010/receipt.json) adds direct WIT products, Java/Kotlin, native PHP, and CPAN on both source routes. Refined generic and recursive native types remain rejected. C/C++ callback directions and PHP-Wasm combinations are listed below.

### Export a record with proof fields

A caller can supply two endpoints without supplying a proof. You choose the Lean constructor that checks their order before your function runs. [See the same interval from JavaScript](../concepts/dependent-types.md).

The checked-record mapping has [installed acceptance](../evidence/checked-records-20261008/receipt.json) for ordinary-source and reviewed C/C++ and Node JavaScript packages, with strict TypeScript declaration checks. Separate ordinary-source result-only packages also pass. The [fixture](../../tests/fixtures/onboarding/checked-records/CheckedRecords.lean) and [checks](../../tests/checked-records.test.mjs) cover records whose proofs constrain their payload fields:

```lean
namespace CheckedRecords

structure Interval where
  lo : Nat
  hi : Nat
  ordered : lo ≤ hi

def mkInterval (lo hi : Nat) : Option Interval :=
  if h : lo ≤ hi then some ⟨lo, hi, h⟩ else none

def width (value : Interval) : Nat := value.hi - value.lo

end CheckedRecords
```

Select a checked constructor at each input site in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["CheckedRecords"],
  "exports": ["CheckedRecords.width"],
  "contracts": {
    "CheckedRecords.width": {
      "parameters": [{
        "ownership": "copy",
        "lifetime": null,
        "refinement": { "constructor": "CheckedRecords.mkInterval" }
      }],
      "result": { "ownership": "copy", "lifetime": null }
    }
  }
}
```

The constructor must take the payload fields by their exact names, order and types, then return `Option` of the exact record. Lean checks its safety and selected-module dependencies. A constructor can normalize accepted values. Selecting different constructors for two parameters of the same record changes each parameter's behavior.

The host passes only payload fields, such as `{ lo: 3n, hi: 10n }` in JavaScript. The private adapter receives a typed payload mirror without the `ordered` proof. It calls `mkInterval` before calling `width`; `none` rejects the call. It never constructs an unchecked `Interval` or supplies a substitute proof. Native public validation and the adapter each own a fresh conversion. A Lean-produced result already has its proofs, so the adapter returns only its payload and needs no constructor selection at that result site.

Closed value indices use aliases such as `abbrev Triple := Sized 3`, where `Sized` stores `data : Array Nat` and a proof `data.size = n`. A checked constructor takes `data` and returns `Option Triple`. The host record has only `data`; the index `3` remains in authenticated type metadata. A package can export only `Nat → Triple` without having a checked input anywhere.

The compiler and reviewed contract admit three canonical index kinds: an unbounded `Nat`, `Bool`, and `String`. They are serialized as unsigned decimal, `true`/`false`, and exact Unicode-scalar text respectively; zero, the empty string, and supplementary characters are valid. Lean reduces a closed expression before recording it, so `1 + 2` and `decide (1 < 2)` become `3` and `true`. Open or opaque values are rejected. `Int`, `Char`, fixed-width or platform-width integers, `Fin`, functions, proofs, instances, and other index types require a separately reviewed representation and are not inferred from a host value. The [complete hosted value-index matrix](../evidence/checked-record-value-index-matrix-promotion-20261020.md) exercises all three closed forms at top-level copied checked-record parameter and result sites in all 17 consumer profiles, through ordinary Lean source and reviewed Binding IR, with separate full and result-only packages.

For a reviewed API, record erased proof names in the type's `lean-lang.org/erased-proofs` extension, and select `{ "kind": "checked-record", "constructor": "CheckedRecords.mkInterval" }` in the declaration's parameter refinement. A closed index appears in `lean-lang.org/instantiation` as `{ "kind": "value", "type": { "kind": "primitive", "name": "nat" }, "value": "3" }`, with `name` and `value` changed to `bool` plus `true`/`false`, or `string` plus the exact text. The [independent review fixture](../../tests/helpers/checked-record-fixture.mjs) shows the complete forms. Fresh Lean must reproduce the payload layout, erased names, index kind and value, and selected constructor. Changing or omitting an instantiation constraint fails reconciliation. Configuration contracts cannot override a review.

The cross-target baseline requires a nonempty, closed copied payload at a top-level parameter or result. Every consumer profile additionally accepts the exact archived nested copied forms described below; those archives do not establish unlisted shapes. [Installed Python checks](../evidence/checked-record-python-hosts-20261010.md) pass on Python 3.11 and 3.12 for ordinary-source, reviewed, and separate result-only packages. Each selection reproduces two author builds, removes the author roots before offline installation, and replays the caller after relocating the installation. These local runs use glibc 2.36 and do not measure Lean entry counts.

[Installed Ruby, Java, and Kotlin checks](../evidence/checked-record-ruby-jvm-20261010.md) also pass all four source/result-only routes, using the same two-root reproduction, author removal, and relocated replay. Their receipts bind the RubyGems load paths and JVM classpaths to the installed packages. Kotlin callers use the generated Kotlin API. These local runs also use glibc 2.36 without entry-count measurements.

[Installed Rust, .NET, native PHP, and WIT/WASI checks](../evidence/checked-record-remaining-hosts-20261010.md) pass the same four source/result-only routes, with two reproduced author builds, offline installation and relocated replay. Native PHP runs in weak and strict modes. These local runs use glibc 2.36 without entry-count measurements. The archive also retains the earlier PHP setup failure caused by a missing extension in the selected local PHP tool.

[Installed Perl checks](../evidence/checked-record-perl-installed-20261011.md) pass all four source/result-only routes on Perl 5.36.3 and 5.38.2, each threaded and unthreaded. Both prebuilt-only and generated-XS installation modes pass after author/build removal, with two-root reproduction and unchanged relocated replay. Perl callers use generated record objects containing `Math::BigInt` values and array references, without proof fields. These local runs use glibc 2.36 without entry-count measurements. See the [Perl example](../consume/perl.md#checked-records).

[Installed browser checks](../evidence/checked-record-browser-promotion-20261011.md) pass all four ordinary/reviewed full and result-only routes. They cover Node and strict TypeScript, plus Chromium, Firefox and WebKit pages, React production/Strict Mode and workers. Two author roots reproduce the packages before source removal and offline installation; the installed Node tree relocates and unchanged callers run again. Browser bundles run without author/build sources or external network access. The callers check complete input snapshots, rejection/recovery, normalization, and exact wide-integer results.

The [hosted value-index promotion](../evidence/checked-record-value-index-browser-promotion-20261019.md) adds closed `Bool`, `String`, and `Nat` indices to those top-level npm/browser cells. Its full ordinary-source and reviewed-IR packages accept checked parameters and return proof-free results; its standalone result-only packages contain the same result producers without checked-input metadata. The retained fixture covers both booleans, `"ab"`, the empty string, `"λ🌱"`, zero, and `340282366920938463463374607431768211457`. Noncanonical spellings, malformed Unicode scalar text, changed kinds, and omitted or changed instantiation metadata fail before publication. The dedicated workflow reruns all four routes on its weekly default-branch slot or manual dispatch. This evidence does not promote checked-record fields, callbacks, owned positions, open indices, or another host.

The [nested npm/browser archive](../evidence/nested-checked-record-browser-20261016/index.json) adds a `Packet` whose payload contains `digit : Fin 10` and `word : Subtype`, with independent constructors selected for the record and nested subtype at each site. Full packages execute direct and repeated parameters, `Array`, `List`, `Option`, products, both `Except` branches, `Holder.packet`, and the active `Choice.packet.value` field. Separate result-only packages project `Array Packet` and `Option Packet` without input-constructor metadata. Both author routes reproduce complete component/runtime archives and pass source-free offline installation, relocated JavaScript and strict TypeScript, and page, React, and worker execution in Chromium, Firefox and WebKit. Rejected graphs remain unchanged and later valid calls recover. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-browser.yml) rebuilds all four selections.

The [nested C/C++ archive](../evidence/nested-checked-record-native-20261016/index.json) runs the same four author/API selections through independent C11/GMP and C++20 packages. It covers direct and repeated parameters, `Array`, `List`, `Option`, products, both `Except` branches, `Holder.packet`, the active `Choice.packet.value` field, and constructor-free `Array Packet` and `Option Packet` results. Two author roots reproduce every complete package before source-free offline installation and unchanged replay after physical relocation. Rejected graphs preserve all caller inputs and the initialized C output, then a valid call proves recovery. These local runs used Linux x64/glibc 2.36. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-native.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [nested .NET archive](../evidence/nested-checked-record-dotnet-20261016/index.json) covers those copied positions through generated C# records, typed arrays, and `Result` values in the same four author/API selections. Each selected `Packet`, `Fin 10` digit and checked `Nat` subtype word constructor runs at its exact input site; Lean-produced results expose only their `BigInteger` payloads. Two author roots reproduce the complete NuGet package before source-free offline restore, installed-tree relocation, and a final execution without consumer sources. These local runs used .NET SDK 8.0.424, shared framework 8.0.30 and Linux x64/glibc 2.36. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-dotnet.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [nested Java/Kotlin archive](../evidence/nested-checked-record-jvm-20261016/index.json) covers the same positions through generated Java records and Kotlin classes in all four author/API selections. Java and Kotlin callers compile against the retained full and result-only surfaces. Compiler probes also check Kotlin function references, exact Unit classes, and result nullability. Two author roots reproduce the complete Maven package before source-free offline installation, relocation, and final execution without consumer sources. These local runs used JDK 22.0.2, Kotlin 2.2.0 and Linux x64/glibc 2.36. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-jvm.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [nested Perl archive](../evidence/nested-checked-record-perl-20261016/index.json) covers those positions through generated blessed `Packet`, `Holder`, and `Choice::Packet` classes in all four author/API selections. Each selected `Packet`, `Fin 10` digit, and checked `Nat` subtype word constructor runs at its exact input site; Lean-produced results expose only `Math::BigInt` payloads. Two author roots reproduce the complete CPAN component and runtime archives before author removal, offline prebuilt/build-XS installation, and unchanged replay after moving each installed tree. The sixteen installed executions per selection cover threaded and unthreaded Perl 5.36.3 and 5.38.2 on Linux x64/glibc 2.36. The [dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-perl.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [nested Ruby archive](../evidence/nested-checked-record-ruby-20261016/index.json) covers those positions through generated frozen `Packet`, `Holder`, and `Choice::Packet` classes in all four author/API selections. Each selected `Packet`, `Fin 10` digit, and checked `Nat` subtype word constructor runs at its exact input site; Lean-produced results expose only `Integer` payloads. Two author roots reproduce the complete native gem before author removal, offline installation, and unchanged replay after moving each installed tree. The two installed executions per selection use MRI 3.3.12 on Linux x64/glibc 2.36. The [dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-ruby.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [nested WIT/WASI archive](../evidence/nested-checked-record-wit-20261016/index.json) covers those positions through Component Model `Packet` and `Holder` records and the packet case of a `Choice` variant in all four author/API selections. Each selected `Packet`, `Fin 10` digit, and checked `Nat` subtype word constructor runs at its exact input site; digits and words use canonical little-endian `list<u32>` limbs. Two author roots reproduce the complete component archive before author removal and offline installation. One public C caller is compiled and its source removed before unchanged compiler-free execution against the installed and relocated trees through Wasmtime 42.0.1 on Linux x64/glibc 2.36. The component requires its packaged native Lean host rather than running as a standalone WASI command. The [dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-wit.yml) rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

[Installed PHP-Wasm checks](../evidence/checked-record-php-wasm-promotion-20261011.md) pass all four ordinary/reviewed full and result-only routes. Each runs in twelve Node/Chromium configurations on wasm32 PHP 8.4.1, covering embedded/Composer installation, startup/lazy loading and weak/strict callers. Two-root reproduction, source-free offline installation and relocated replay pass. Generated records contain `Brick\Math\BigInteger` payloads and consecutive-key arrays, without proofs. See the [PHP-Wasm checked-record guide](../php.md#checked-records-in-php-wasm).

The [nested PHP-Wasm archive](../evidence/nested-checked-record-php-wasm-20261016/index.json) covers those positions through generated `Packet`, `Holder`, and `ChoicePacket` classes in all four author/API selections. Each selected `Packet`, `Fin 10` digit and checked `Nat` subtype word constructor runs at its exact input site; digits and words use `Brick\Math\BigInteger`. Two author roots reproduce the complete Composer API, npm component and npm shared-runtime archives before author and build removal, offline installation and physical relocation. Unchanged weak and strict callers run in eight Node and four Chromium startup/lazy contexts on wasm32 PHP 8.4.1, Node 22.23.2 and Chromium 152.0.7977.75. Consumer PHP source remains required at runtime. The [dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-php-wasm.yml) rebuilds all four selections on Ubuntu 24.04.

The [nested Rust archive](../evidence/nested-checked-record-rust-20261016/index.json) covers those positions through generated `Packet` and `Holder` structs and the `Choice::Packet` variant in all four author/API selections. Each selected `Packet`, `Fin 10` digit and checked `Nat` subtype word constructor runs at its exact input site; digits and words use `num_bigint::BigUint`. Two author roots reproduce complete Cargo crates before author removal, offline installation from vendored dependencies, and physical relocation. The unchanged compiled caller runs from the installed tree, after relocation and again after every consumer source is removed on Rust and Cargo 1.90.0 with Linux x64/glibc 2.36 and a 2.36 package floor. The [dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-rust.yml) owns the pending Ubuntu 24.04/glibc 2.38 floor check.

Nested support is established only for the archived acyclic `Packet`, `Holder`, `Choice`, and listed copied-container forms in npm, C/C++, .NET, Java, Kotlin, Perl, [native PHP](../evidence/nested-checked-record-php-20261016/index.json), [Python](../evidence/nested-checked-record-python-20261016/index.json), [Ruby](../evidence/nested-checked-record-ruby-20261016/index.json), [WIT/WASI](../evidence/nested-checked-record-wit-20261016/index.json), [PHP-Wasm](../evidence/nested-checked-record-php-wasm-20261016/index.json) and [Rust](../evidence/nested-checked-record-rust-20261016/index.json). npm uses private ABI 8 for its proof-free carriers.

#### Checked inherited records

[Installed inherited checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md) covers the exact acyclic `Span → Ticket → Stamped` chain in all seventeen consumer profiles. Keep every parent as its named nested subobject. At each public input site, select the outer record constructor and mirror the parent hierarchy under `refinement.fields`, selecting each checked parent and refined payload constructor independently. The adapter applies those constructors in dependency order, then the outer constructor; a rejection preserves the caller's complete value, and a later valid call can recover. Repeated parameters may select different constructor trees. Lean-produced `Ticket` and `Stamped` results carry their own proofs, so result-only packages project the same proof-free payload hierarchy without input-constructor metadata. The [ordinary configuration fixture](../../tests/helpers/inherited-checked-record-fixture.mjs) and [Lean fixture](../../tests/fixtures/onboarding/inherited-checked-records/InheritedCheckedRecords.lean) show the complete contract.

That inherited-record acceptance does not establish generic checked records, value-carrying receiver-dependent inherited fields, other index kinds, open value-dependent or zero-payload records, callbacks or owned positions. Recursive checked records use the separate finite-graph contract below.

#### Export a finite recursive checked-record graph

The [installed recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) covers a self-recursive `Packet` and a mutually recursive `Envelope`/`Step` record-and-variant pair across all seventeen consumer profiles and both author routes. Keep every recursive nominal definition and transparent alias in the reviewed graph. Select the checked constructor independently at each public input site, retain closed `Fin` bounds and checked nested fields, and generate a proof-free host carrier only after the complete finite graph has been validated. Lean-produced results project the same graph without input-constructor metadata.

The accepted packages retain `Array` and `Option` carriers, active branches, rejection without caller mutation, later-call recovery, source-free offline installation and relocation where each host permits them. This contract does not establish arbitrary recursive graph shapes, generic recursive records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned positions, retained object identity, or cyclic host-object inputs.

#### Export a proof-only checked record

A proof-only record is a real nominal value, not `Unit`, null, or absence. Declare the structure in `Type`, provide a nullary checked constructor such as `def mkWitness : Option Witness`, and select that constructor at each public input site. The host receives an empty carrier; a record with a `Unit` field keeps that field. Lean-produced results need no input constructor.

The [hosted C/C++ zero-payload archive](../evidence/zero-payload-checked-record-native-20261021.md) validates proof-only `Witness`, Unit-bearing `Token`, plain empty `Marker`, options, arrays, and variant branches through ordinary and reviewed full/result-only packages. C uses a single non-semantic byte to give the nominal structure legal storage; C++ uses an empty structure. Neither carrier contains a proof.

The [hosted Java/Kotlin zero-payload archive](../evidence/zero-payload-checked-record-jvm-20261021.md) validates the same four package routes through independently compiled JVM callers. Java emits a zero-component record and Kotlin a zero-property class. Both remain non-null nominal values; `Token` keeps its generated `Unit` member, and option presence, arrays, and variant branches stay distinct.

The [hosted .NET zero-payload archive](../evidence/zero-payload-checked-record-dotnet-20261021.md) validates the same boundary in all four NuGet routes. C# emits a nominal non-null zero-component record for `Witness`; `Token` keeps its generated `Unit` property, and `Marker`, option presence, arrays, and variant branches remain distinct.

The [hosted Rust zero-payload archive](../evidence/zero-payload-checked-record-rust-20261021.md) validates all four Cargo routes. Rust emits `Witness` as a nominal empty struct, distinct from `()`, absence, `Marker`, and `Token`; options, vectors, and active variant branches retain the empty carrier.

The [complete hosted zero-payload matrix](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) adds independently retained npm/browser, native PHP, Python, Ruby, Perl, WIT/WASI, and PHP-Wasm archives to those four lanes. Together, the eleven archives establish all four ordinary/reviewed full/result-only routes across all seventeen consumer profiles. This acceptance is exact: it covers the tested `Witness`, `Token`, `Marker`, `Option`, array, and `Mark` values only at copied parameter and result sites. It does not cover fields, callbacks, owned positions or other zero-payload shapes.

### Export a checked Subtype

For a `Subtype` input, provide a total Lean function that checks a host value and returns the exact subtype:

```lean
namespace Library

abbrev Small := { value : UInt32 // value < 10 }

def checkedSmall (value : UInt32) : Option Small :=
  if bound : value < 10 then some ⟨value, bound⟩ else none

def echoSmall (value : Small) : Small := value

end Library
```

Select the constructor at each input site. The result needs no constructor selection because Lean has already produced a checked value:

```json
{
  "schemaVersion": 1,
  "modules": ["Library"],
  "exports": ["Library.echoSmall"],
  "contracts": {
    "Library.echoSmall": {
      "parameters": [{
        "ownership": "copy",
        "lifetime": null,
        "refinement": { "constructor": "Library.checkedSmall" }
      }],
      "result": {
        "ownership": "copy",
        "lifetime": null
      },
      "effects": []
    }
  }
}
```

Lean Bridge verifies the fully qualified constructor instead of trusting its name. It must belong to a selected module, take one explicit value of the subtype's exact base type, and return `Option` of the exact subtype. Its selected-module dependencies cannot be unsafe, partial, foreign, or replaced with `implemented_by` code.

Copied results do not need an input constructor: Lean has already produced the proof-carrying value. Omit the result's `refinement` in an ordinary export contract, or omit `contracts` entirely for a result-only package with unrefined inputs. The adapter projects `.val`; it does not run a constructor on the output. Fresh [native](../evidence/subtype-result-20261011.md) and [component](../evidence/component-nominal-subtype-20261011.md) compiler checks cover primitive bases inside scalars, structural containers, aliases, and acyclic plain records and variants. The shared component compiler no longer requires a result constructor selection.

Ordinary-source npm packages accept top-level parameters and results over primitive bases, including heap-backed `Nat`, `Int`, `String`, and `ByteArray`. These exports can share a package with arrays, records, recursive values, callbacks, and returned closures. For example, an export may take a checked nonempty string alongside a callback; an empty string rejects before that callback runs.

JavaScript and TypeScript use the base type's normal representation. Compiled Lean calls the constructor before the exported function; `none` rejects the host call, while `some` supplies the proof-carrying value. A result is already a Lean subtype and is projected through `.val` at the generated boundary. Rejected inputs release decoded arguments and leave the runtime available for subsequent calls.

See the [per-language checks](../reference/types.md#subtype-evidence) for record fields. Callbacks have separate recovery rules. [Installed structural checks](../evidence/structural-subtype-promotion-20261011.md) cover both source routes across all seventeen profiles: `Array`, `List`, `Option`, products, `Except`, transparent aliases, mixed `Fin`, and one closed `List` specialization. See the [nested constructor-selection syntax](export-decisions.md#select-constructors-inside-containers).

The native targets `c`, `cpp`, `pypi`, `cargo`, `rubygems`, `nuget`, `maven`, `php-native`, and `wit-wasi` accept the same top-level primitive-base sites with the same constructor checks. The host passes the base value; the bundled adapter validates every argument's structure and every `Fin` bound first, then runs each checked constructor through an exported validator before the exported function runs, so a rejected value fails the call with the host's invalid-argument error naming the parameter and constructor, for example `arg0 was rejected by Library.checkedSmall`, and no caller data or output changes. A valid call runs the constructor twice (once in the validator, once in the adapter that builds the proof-carrying value) and the exported function once; the exported function receives the constructed value, so a normalizing constructor such as `fun value => some ⟨min value 100, _⟩` changes what it sees. Results are projected through `.val`.

Generated documentation names each input constructor, for example `arg0 checked by Library.checkedSmall`, and describes result projection separately. CPAN packages run the same exported validators from the generated XS, after every `Fin` bound and before the guarded adapter or the exported function, with the same message.

[Installed CPAN checks](../evidence/perl-refinements-20261009.md) cover ordinary-source `String`, `Nat`, `Int`, `ByteArray`, and `UInt32` subtypes on all four pinned Perl ABIs, including a full rerun after moving the installed tree. See also the [other native installed checks](../evidence/native-subtype-20261007.md).

Native and component metadata and reviewed APIs also admit primitive-base Subtypes in acyclic copied plain record and variant fields. Select constructors per export site, including different choices for two uses of the same record. Shared nominal types retain their identity and Fin bounds. See the [named-field selection example](export-decisions.md#select-constructors-in-native-records).

[Native source checks](../evidence/nominal-subtype-native-20261011.md) cover fresh ordinary/reviewed extraction and Lean/C/C++ compilation. [Component source checks](../evidence/component-nominal-subtype-20261011.md) cover public metadata admission, review reconciliation, and typed graph-carrier compilation. C, Perl, and JavaScript generators retain field and active-case validation. See the [nineteen-base checks](../reference/types.md#subtype-checks-across-nineteen-primitive-bases) for installed packages.

For installed record and variant examples, see [C and C++](../evidence/nominal-subtype-native-acceptance-20261011.md), [Node](../evidence/nominal-subtype-npm-acceptance-20261011.md), [browsers](../evidence/nominal-subtype-browser-promotion-20261014.md), [PHP-Wasm](../evidence/nominal-subtype-php-wasm-promotion-20261014.md) and [WIT/WASI](../evidence/nominal-subtype-wit-promotion-20261013.md).

[Recursive PHP-Wasm checks](../evidence/recursive-subtype-php-wasm-20261015.md)
extend constructor selection and shared nominal `Fin` bounds through recursive
variants, aliases, and `Array (Option ...)` carriers. The generated graph adapter
checks every reachable occurrence under the existing depth, visit, and byte
limits. It checks only active cases, reports the exact nested rejection path,
preserves shared caller values, and recovers on the next call. Recursive results
project their proof-backed base values without input constructors. Both ordinary
and independently reviewed packages compile with fresh Lean and run the full
twelve-arrangement Node and Chromium installed matrix after relocation.

Node's [nineteen-base nominal checks](../evidence/nominal-primitive-subtype-npm-20261014/index.json)
also cover `Unit`, `Bool`, unsigned and signed fixed-width integers, `Nat`,
`Int`, `Float32`, `Float`, `String`, `ByteArray`, `Char`, `USize`, and `ISize`
in copied record and variant fields. Ordinary and reviewed full/result-only
packages pass offline installation and relocated JavaScript/strict-TypeScript
replay. Fields retain their primitive's host representation; wasm32 machine
words remain 32-bit. Input constructors retain per-site normalization, and
copied results need no input constructor.

The [nineteen-base browser checks](../evidence/nominal-primitive-subtype-browser-20261014/index.json)
cover those same fields and constructor-free results in Chromium, Firefox and
WebKit pages, React production/Strict Mode and dedicated workers. Both author
routes and API modes install reproduced component/runtime archives offline.
Browser bundles run after installed sources are removed, with missing-asset
recovery, React remount and pending-unmount checks, and worker restart/disposal.
Browser payloads use the same JavaScript representations and wasm32 widths.

Python's [nineteen-base nominal checks](../evidence/nominal-primitive-subtype-python-20261014/index.json)
cover those same record and variant forms on CPython 3.11.16 and 3.12.14. Both
author routes and API modes reproduce complete wheels, install offline after
author removal, and replay after physical relocation on Linux x64/glibc 2.36.
Generated frozen dataclasses retain each primitive's Python representation,
with 64-bit native machine words.

The [nineteen-base C/C++ checks](../evidence/nominal-primitive-subtype-native-20261014/index.json)
cover the same fields on both author routes with independent C11/GMP and C++20
callers. Full and result-only packages reproduce from two author roots, install
offline after author removal and replay after relocation on Linux x64/glibc
2.36. Fields retain each primitive's public C or C++ type and 64-bit native
machine words. Full APIs check per-site normalization, active variants,
immutable inputs, C output preservation and recovery after rejection. Standalone
result-only packages omit input constructor selections. The
[nineteen-base Perl checks](../evidence/nominal-primitive-subtype-perl-20261015/index.json)
cover the same fields on both author routes through reproduced CPAN component
and runtime archives. All four pinned ABIs install them offline after author
removal as prebuilt-only and build-xs deliveries and replay after relocation on
Linux x64/glibc 2.36. Fields retain each primitive's Perl scalar, boolean, or
Math::BigInt representation and 64-bit native machine words. The other hosts
retain the Nat coverage listed above.

The [nineteen-base Ruby checks](../evidence/nominal-primitive-subtype-ruby-20261015/index.json)
cover the same record and variant fields on both author routes. Full and
standalone result-only APIs reproduce complete gems from two author roots,
install offline after author removal and replay after physical relocation on
MRI Ruby 3.3.12 and Linux x64/glibc 2.36. Generated frozen classes retain the
Ruby representation of every primitive base, including binary strings for
`ByteArray`, UTF-8 strings for text, and 64-bit machine words.

The [nineteen-base Rust checks](../evidence/nominal-primitive-subtype-rust-20261015/index.json)
cover the same record and variant fields on both author routes. Full and
standalone result-only APIs reproduce complete crates from two author roots,
install offline with fourteen authenticated dependencies after author removal,
replay after relocation and execute again after deleting all consumer sources.
Generated structs and enums retain the exact Rust representation of every
primitive base and use 64-bit machine words on Rust and Cargo 1.90.0 with Linux
x64/glibc 2.36.

The [nineteen-base C# checks](../evidence/nominal-primitive-subtype-dotnet-20261015/index.json)
cover the same record and variant fields on both author routes. Full and
standalone result-only APIs reproduce complete NuGet packages from two author
roots, install offline after author removal, replay after relocation and execute
again after deleting all consumer sources. Generated sealed records and cases
retain each primitive's C# representation and use 64-bit machine words on .NET
SDK 8.0.424 and shared framework 8.0.30 with Linux x64/glibc 2.36. Full APIs
also check per-site normalization, exact rejection paths, and recovery.

The [nineteen-base native PHP checks](../evidence/nominal-primitive-subtype-php-20261015/index.json)
cover the same record and variant fields, nested copied containers and
constructor-free results on both author routes. Full and standalone result-only
APIs reproduce complete Composer ZIPs from two author roots, install offline
after removing author and build roots, and run weak and strict callers before
and after relocation. Generated final readonly classes retain every primitive's
native PHP representation and 64-bit machine words on PHP 8.2.33 and Composer
2.5.5 with Linux x64/glibc 2.36. The full API checks per-site normalization,
active branches, mixed `Fin` guards, exact rejection paths, caller snapshots and
recovery. Consumer PHP source remains required at runtime.

The [nineteen-base PHP-Wasm checks](../evidence/nominal-primitive-subtype-php-wasm-20261015/index.json)
cover the same record and variant fields, nested copied containers and
constructor-free results on both author routes. Full and standalone result-only
APIs reproduce the Composer API, npm component and npm shared runtime from two
author roots, install offline after removing author and build roots, then run
twelve startup/lazy, weak/strict Node and Chromium contexts twice after
relocation. Generated final readonly classes retain every primitive's wasm32 PHP
representation and 32-bit machine words on PHP 8.4.1, Node 22.23.2 and Chromium
152.0.7977.75. The full API checks per-site normalization, active branches,
mixed `Fin` guards, exact rejection paths, caller snapshots and recovery.
Consumer PHP source remains required at runtime.

The [nineteen-base WIT checks](../evidence/nominal-primitive-subtype-wit-20261015/index.json)
cover the same record and variant fields, nested copied containers and
constructor-free results on both author routes. Full and standalone result-only
APIs reproduce the complete WIT archive from two author roots, install offline
after removing author and build roots, compile one public C caller once, remove
its source and tools, then execute it before and after relocation through
Wasmtime 42.0.1 and the packaged 64-bit native Lean host. Generated WIT records
and variants carry every primitive's wire representation: the `unit` enum,
`bool`, fixed-width integers, `list<u32>` Nat limbs, the signed Int limb record,
`f32`/`f64`, `string`, `list<u8>` bytes, `char`, and `u64`/`s64` machine words.
The full API checks per-site normalization, active branches, mixed `Fin` guards,
host-level shape and encoding refusals, exact rejection paths, caller snapshots
and recovery on Linux x64/glibc 2.36 with wasm-tools 1.245.1.

The [nineteen-base Java and Kotlin checks](../evidence/nominal-primitive-subtype-jvm-20261015/index.json)
cover the same fields and constructor-free results on both author routes. Full
and standalone result-only APIs reproduce the complete Maven package from two
author roots, install offline after author removal, and run Java and Kotlin
callers after relocation and again from a source-free deployment with JDK 22.0.2
and Kotlin 2.2.0. Generated records and sealed variant cases carry each
primitive's JVM value without proof fields: the generated `Unit` singleton,
booleans, fixed-width integers, `BigInteger` for `UInt64`, `Nat`, `Int` and
`USize`, floats, strings, bytes, and `Char` Unicode scalars with 64-bit machine
words. The full API checks per-site normalization, active branches, mixed `Fin`
guards, host conversion refusals, exact rejection paths, caller snapshots and
recovery on Linux x64/glibc 2.36.

In a schema-3 reviewed API, describe a `Subtype` with its primitive transport type and name its constructor in the declaration's `source.extensions["lean-lang.org/refinements"]`. For a checked `Nat` parameter returning an ordinary `Nat`:

```json
{
  "parameters": [{ "kind": "subtype", "constructor": "Library.checkedEven" }],
  "result": null
}
```

Keep `lean-bridge.exports.json` limited to modules and target package settings. The review supplies each constructor; configuration `contracts` cannot override it. Analysis, build and target recompilation retain the same selection, and fresh Lean checks the constructor and exported signature. A specialization uses its public export name, so two specializations of one generic can choose different constructors. Changing to another valid constructor is an API change, including when it normalizes accepted inputs. [Installed reviewed Subtype checks](../evidence/reviewed-subtype-20261008/receipt.json) cover C, C++, and Node JavaScript/strict TypeScript. [PHP-Wasm installed checks](../evidence/php-wasm-subtype-installed-20261010.md) also cover ordinary and reviewed packages in Node and Chromium. [Reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md) cover the remaining native targets and CPAN. [Reviewed browser checks](../evidence/reviewed-subtype-browser-promotion-20261010.md) cover pages, React and workers in Chromium, Firefox and WebKit.

For a constructor-free copied result, the reviewed refinement leaf is `{ "kind": "subtype", "constructor": null }`. Put it only in the declaration's result tree. An ordinary configuration omits the result selection instead; its constructor-selection syntax does not accept a null constructor. Moving the reviewed null marker into an input fails validation.

#### Refinement support by target

"Installed" records executed package consumers. "Generated; pending" means the compiler admits the shape but its installed acceptance is not recorded. "Native" means the targets that share the C-family adapter: `c`, `cpp`, `pypi`, `cargo`, `rubygems`, `nuget`, `maven`, `php-native`, and `wit-wasi`. PHP-Wasm's Fin support applies only to plain copied packages; its installed combinations are listed below the table.

| Site | npm (Node and browser) | Native | `cpan` | `php-wasm` | Reviewed Binding IR |
| --- | --- | --- | --- | --- | --- |
| `Fin n` parameter or result | Installed | Installed | Installed, both source routes on four ABIs | Installed, both source routes | Installed: npm, browser, native hosts, CPAN, and PHP-Wasm |
| `Fin n` inside `Array`, `List`, `Option` | Installed | Installed | Installed, both source routes on four ABIs | Installed, both source routes | Installed: npm, browser, native hosts, CPAN, and PHP-Wasm |
| `Fin n` inside pairs and `Except` | Installed | Installed | Installed, both source routes on four ABIs | Installed, both source routes | Installed: npm, browser, native hosts, CPAN, and PHP-Wasm |
| `Fin n` inside `Array` of pairs and `Except` | Generated; separate installed run pending | Installed | Installed, both source routes on four ABIs | Generated; pending | Native hosts and CPAN installed; npm and PHP-Wasm pending |
| `Fin n` in record or variant fields | Node, browser, React and workers installed, both source routes | Installed | Installed, both source routes on four ABIs | Installed, both source routes | Ordinary/reviewed installed across all seventeen profiles |
| `Fin n` in callbacks and closures | Node, TypeScript, Chromium, Firefox, WebKit, React and workers installed, both source routes | C/C++, Python, Ruby, Rust, .NET, Java, Kotlin, native PHP and WIT/WASI installed, both source routes | Installed, both source routes | Node and Chromium installed, both source routes | Ordinary/reviewed installed across all seventeen profiles |
| `Subtype` parameter or result over a primitive, with constructor selections | Installed | Installed | Installed, both source routes on four ABIs | Installed, both source routes | C/C++, Node, browser/React/worker, native hosts, CPAN and PHP-Wasm installed |
| `Subtype` inside `Array`, `List`, `Option`, products, or `Except`, with constructor selections | Installed, both source routes | Installed, both source routes | Installed, both source routes on four ABIs | Installed, both source routes | Installed across all seventeen profiles |
| `Subtype` in acyclic copied plain record or variant fields | Node, browser, React and worker installed | C/C++, Python, Ruby, Rust, C#, Java, Kotlin, native PHP and WIT/WASI installed | All four ABIs installed | Node and Chromium installed | All seventeen profiles ordinary/reviewed installed for the tested Nat fields |
| Lean-produced `Subtype` result without a constructor selection | Node, browser, React and worker installed | C/C++, Python, Ruby, Rust, C#, Java, Kotlin, native PHP and WIT/WASI installed | All four ABIs installed | Node and Chromium installed | All seventeen profiles ordinary/reviewed installed for the tested Nat outputs, including result-only packages |
| `Subtype` input without a checked constructor | Rejected at the source | Rejected at the source | Rejected | Rejected | Rejected |
| Directional `Subtype` inside callback signatures | Node, TypeScript, Chromium, Firefox, WebKit, React and workers installed, both source routes | C/C++, Python, Ruby, Rust, .NET, Java, Kotlin, native PHP and WIT/WASI installed, both source routes | Installed on both source routes, four ABIs and both install modes | Node and Chromium installed locally, both source routes | Ordinary/reviewed installed across all seventeen profiles; hosted in every non-PHP-Wasm profile and locally qualified in PHP-Wasm |
| `Subtype` inside a borrowed, retained or transferred acyclic owned record | Node, browser, React and worker installed, both source routes | C/C++, Python, Ruby, Rust, C#, Java, Kotlin, native PHP and WIT/WASI installed, both source routes | Installed, both source routes on four ABIs | Node and Chromium installed, both source routes | The [hosted owned-Subtype matrix](../evidence/owned-subtype-promotion-20261023.md) establishes ordinary/reviewed packages across all seventeen profiles for the tested acyclic owner: one selected `Nat` field in the sixteen non-PHP-Wasm profiles and the separately qualified selected `Int` field in PHP-Wasm; validation precedes transfer and rejection preserves caller ownership |
| `Subtype` field of the closed `GenericNat` alias of `GenericCarrier Nat` | Node, browser, React and worker installed, both source routes | C/C++, Python, Ruby, Rust, C#, Java, Kotlin, native PHP and WIT/WASI installed, both source routes | Installed, both source routes | Pending | The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence. |
| `Subtype` inside owned callbacks, recursive owned graphs or other generic record fields | Rejected | Rejected | Rejected | Rejected | Pending implementation and acceptance |
| Record with erased proof fields and a checked input constructor | Node, browser, React and worker installed for the archived nested fields/containers, both source routes | C/C++, Python, Rust, Ruby, .NET, Java, Kotlin, native PHP and WIT/WASI installed for the archived nested fields/containers, both source routes | Installed for the archived nested fields/containers, both source routes on four ABIs | Installed for the archived nested fields/containers in Node/Chromium, both source routes | All seventeen profiles have installed nested parameter/result/field checks for the archived acyclic forms; separately archived synchronous callback parameter/result checks cover all seventeen profiles on both source routes; the separately archived owned Booking/Window and Ticket/Claim forms are documented below; unarchived combinations remain separate |

Reviewed `Fin` signatures describe the erased `Nat` transport and exact bounds in `source.extensions["lean-lang.org/refinements"]`. Aliases, records, and variants keep their field constraints in `lean-lang.org/nominal-refinements`. Fresh Lean metadata must match every constraint, including nested bounds and parameter/result positions. A missing, invented, or changed bound fails with `reviewed-ir-source-mismatch`. Reviewed parameter names remain in host error messages.

[Node and browser entry checks](../evidence/wasm-fin-entry-20261009.md) exercise ordinary-source and reviewed scalar and container signatures. Unmodified packages have measured Wasm adapter entries; separately instrumented packages have Lean source markers. The 16 retained reports account for 440 context, engine and lifecycle-phase observations across Node, strict TypeScript, browser pages, React and workers. The source counts apply to the instrumented packages.

A reviewed callback puts its parameter/result refinements on the callback definition's `lean-lang.org/refinements` extension. Those refinements participate in its `Callback...` identity, just as they do in compiler output. Record and variant payloads retain their nominal field bounds. The review checks tree shape, direction, and exact constructor or bound without adding them to the compiler's export selection; reconciliation compares the fresh compiler contract. Empty decisions and unknown keys are rejected. A `Subtype` result from a host callback is a host-direction refinement; a `Subtype` argument to a returned Lean closure is a closure-direction refinement. Moving either selection to the opposite side fails reconciliation. Unrefined callback identities remain unchanged. [Fresh-Lean and installed reviewed Fin checks](../evidence/reviewed-callback-fin-20261008/receipt.json) cover C/C++ and Node JavaScript with strict TypeScript declarations. The directional Subtype acceptance adds ordinary and independently reviewed C, C++, and CPAN packages with exact selected constructors.

#### Reviewed package evidence

Installed reviewed scalar and container reports cover [C/C++](../evidence/reviewed-fin-20261007/receipt.json), [Python and Rust scalar](../evidence/reviewed-scalar-hosts-20261007/receipt.json), [managed/PHP/Ruby/WIT scalar](../evidence/reviewed-scalar-rollout-20261007/receipt.json), [the other native container hosts](../evidence/reviewed-fin-hosts-20261007/receipt.json), and CPAN [scalar](../evidence/reviewed-perl-scalar-20261007/receipt.json) and [containers](../evidence/reviewed-perl-containers-20261007/receipt.json). They record two-root reproduction, source-free consumers, and each local runtime floor. The structural and nominal-field receipts above add Python, Ruby, Rust, .NET and WIT/WASI coverage at their named sites.

[Reviewed Subtype acceptance](../evidence/reviewed-subtype-20261008/receipt.json) covers C/C++ and Node. The [PHP-Wasm Subtype archive](../evidence/php-wasm-subtype-installed-20261010/index.json) adds both source routes in Node and Chromium. The [reviewed native Subtype checks](../evidence/reviewed-subtype-native-promotion-20261010.md) add Python, Rust, .NET, Java, Kotlin, Ruby, native PHP, WIT/WASI, and Perl. They retain both Python runtime floors and all four Perl ABIs, with two-root reproduction, author removal, offline installation and installed-tree relocation. The [reviewed browser archive](../evidence/reviewed-subtype-browser-promotion-20261010.md) adds twelve engine/build configurations and 51 lifecycle observations, including React remounts, pending unmounts, worker restart, and missing-asset recovery. These earlier reports cover top-level primitive-base parameters and results.

The [structural Subtype archive](../evidence/structural-subtype-promotion-20261011.md) adds the container combinations listed above. For individual languages, see the [Subtype evidence](../reference/types.md#subtype-evidence). Directional callback Subtypes have separate acceptance and do not follow from scalar or container checks.

The separate [hosted nominal constructor/source-entry measurement](../evidence/nominal-subtype-entry-promotion-20261026.md) retains ordinary-source and reviewed-IR full and result-only instrumented packages. Native execution covers C and C++ after relocation at the glibc 2.38 release floor: full C records public, validator, selected-constructor, adapter and Lean-source entries, while C++ is explicitly executed without counters. Browser execution covers Node, strict TypeScript and twelve Chromium, Firefox and WebKit page, React and worker contexts per route and mode; full packages record entry observations and result-only packages record explicit nonmeasurement. These test probes leave all unmodified support observations unchanged.

Separate scalar measurements count actual Lean source and adapter entries in [native PHP](../evidence/php-fin-dispatch-20261008/receipt.json), [Ruby](../evidence/ruby-fin-dispatch-20261009/receipt.json), [.NET](../evidence/dotnet-fin-dispatch-20261009/receipt.json), [Java and Kotlin](../evidence/jvm-fin-dispatch-20261009/receipt.json) and [WIT/WASI](../evidence/wit-fin-dispatch-20261008/receipt.json). Each receipt names its runtime, instrumented calls and local platform. Matching bundled library bytes alone does not establish dispatch counts.

C/C++ execute closure inputs, Lean-produced results and arguments sent to host callbacks for `Fin` and selected `Subtype` values, including supported copied containers and mixed refined and unrefined arguments.

The [hosted synchronous callback Subtype matrix](../evidence/callback-subtype-promotion-20261022.md) extends the two selected-Subtype directions to all sixteen non-PHP-Wasm consumer profiles on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses a host callback argument or returned-closure result as its proof-erased base value. A base value produced by the host is checked by the selected Lean constructor when it is returned from a callback or passed into a returned Lean closure.

For a host callback result containing a selected Subtype, the host supplies one typed recovery value before the call: the C callback descriptor's `recovery` pointer, the generated `with_recovery(callback, value)` API in C++, Python, Ruby and Rust, `Runtime::Callback` in CPAN, or the corresponding generated typed wrapper in the other installed profiles. The public wrapper validates and copies recovery before Lean or the callback runs. Recovery exists only for Lean's failure path and is never successful output. Missing or invalid recovery prevents callback entry; rejection preserves caller values, and a later valid call succeeds.

The separate C/C++ `Fin` host-reply checks record first-error preservation and suppression of later callbacks. [PHP-Wasm callback Subtypes](../evidence/callback-subtype-php-wasm-local-qualification-20261022.md) have a separate local Node/Chromium qualification on both source routes. Nested callbacks, retained or asynchronous callbacks, arbitrary predicates, owned callback Subtypes, recursive or generic refined payloads, dispatch cost and peak memory remain separate work.

The [hosted callback checked-record matrix](../evidence/callback-checked-record-promotion-20261023.md) separately establishes synchronous proof-free checked records in all sixteen non-PHP-Wasm profiles on both source routes; PHP-Wasm callback positions have their own hosted archive; retained or asynchronous callbacks and owned checked records remain separate.

The Node R2 fixture additionally checks a host-produced `Fin 3` reply ([reviewed Fin receipt](../evidence/reviewed-callback-fin-20261008/npm-r2.json)). The reviewed Fin archive does not establish reviewed-browser execution, native host-produced replies, `Fin 0` or wider bounds.

[Hosted PHP-Wasm callback acceptance](../evidence/callback-refinements-php-wasm-promotion-20261023.md) covers the fixture's synchronous `Fin`, `Interval`, and `Weighted` callback arguments and replies and returned-closure inputs and results. Each ordinary-source and reviewed-IR route runs in twelve Node/Chromium arrangements. The Fin corpus executes 23 checks per arrangement and the checked-record corpus executes 30.

The [ordinary-source C/C++ installed run](../evidence/native-fin-callbacks-20261008/receipt.json) records 297 C checks and 283 C++ checks against source-free, offline installations, with byte-identical packages from two author roots. C dispatch counters distinguish the public lease entry, checked Lean adapter, and source body: a rejected public call enters the public function but not the adapter or source; a rejected direct adapter call enters the adapter but not the source. Valid and recovery calls advance the corresponding counters. C++ dispatch was not measured. This local run uses glibc 2.36; reviewed contracts, other native hosts, and release-floor acceptance remain separate.

The separate [ordinary C/C++ host-reply run](../evidence/native-fin-replies-20261008/receipt.json) executes 81 C checks and 74 C++ checks across sixteen exports, including fifteen checked host-reply exports. It covers rejection, recovery, first-error preservation, suppression, cleanup, and the allowed Fin-free failure shapes. Reviewed host replies and the other native hosts have later records; the [table above](#refinement-support-by-target) gives their status.

The [ordinary-source browser callback run](../evidence/browser-callback-fin-20261008/receipt.json) executes fourteen exports in Chromium, Firefox and WebKit pages, React production/strict effects, and dedicated workers. Each of the twelve contexts records 409 checks and 894 rejected calls. These cover host replies, returned closures, nested containers and nominal or recursive fields, including `Fin 0`, recovery after rejection, and closure disposal. The checks distinguish public JavaScript rejection from compiled-adapter rejection and verify the installed WebAssembly bytes served by the page. Author sources and build staging are removed before offline installation. This run does not measure dispatch or establish reviewed-browser or native host-reply acceptance.

The [ordinary PHP-Wasm Fin run](../evidence/php-wasm-fin-20261008/receipt.json) and [independently reviewed run](../evidence/reviewed-php-wasm-fin-20261008/receipt.json) cover pairs, active `Except` branches, and copied record/variant fields. Tested compositions include `List (Option (Fin 3 × Except (Fin 2) Nat))`, arrays and lists of refined records, optional variants, and products/results containing records and variants. They do not execute bare top-level Fin or direct Array/List/Option (Fin n) exports, and do not establish every possible container combination or a separate Array-of-products run.

Each complete fixture runs in twelve modes: eight Node embedded/Composer combinations and four Chromium bundled combinations, with startup/lazy loading and weak/strict PHP callers. The product fixture performs 2039 checks per execution and the record fixture 2053. Packages reproduce across two author roots and run after removal of source/build files. Fin 0 rejection, active-branch checks, caller immutability, and recovery remain in the callers.

The reviewed run also compiles the independent contracts with fresh Lean and rejects altered bounds. Both runs use Node 22.23.3, Chromium 154.0.8037.57 and PHP 8.4.1 on wasm32. Source dispatch is unmeasured.

The [direct PHP-Wasm Fin checks](../evidence/php-wasm-fin-direct-20261010/index.json) separately execute seven scalar exports with 2,028 checks and twelve direct/nested Array/List/Option exports with 14,089 checks per execution. Both ordinary-source and independently reviewed packages run in all twelve Node/Chromium configurations, totaling 48 executions. These runs use Node 22.23.2, Chromium 152.0.7977.75 and PHP 8.4.1 on wasm32. They include empty Array/List (Fin 0), absent/present Option (Fin 0), wide bounds, invalid element positions, input immutability and recovery. Six fresh-Lean cases reject altered or omitted bounds before package output. Dispatch remains unmeasured.

The [hosted native product and field matrix](../evidence/fin-native-hosted-20261010/receipt.json) supplies the table's native and CPAN pair, Except, Array-of-products, and nominal-field acceptance. Its 78 original reports cover all eleven native/Perl host profiles, both source routes, Python 3.11/3.12 and four Perl ABIs. The native runs do not establish PHP-Wasm acceptance.

The npm column distinguishes Node JavaScript and strict TypeScript from separately executed browser profiles. [Ordinary and reviewed Fin acceptance](../evidence/reviewed-fin-npm-20261007/receipt.json) also runs scalar and nested structural signatures in Chromium, Firefox and WebKit pages, React effects and dedicated workers. Browser record and variant fields with `Fin` bounds have installed checks on both source routes; the [type conversions table](../javascript-typescript.md#type-conversions) lists the positions. Top-level `Subtype` browser checks are in the earlier [browser acceptance](../evidence/npm-browser-refinements-20261007.md). The compiled npm adapter rejects an out-of-bound top-level `Fin` or a rejected `Subtype` before the typed wrapper or source runs; direct calls through the package-internal runtime cannot obtain a default value ([scalar Fin rejection](../evidence/npm-scalar-fin-rejection-20261007.md)).

Native source rejections name the declaration in `native-elaboration-unsupported`. Readers without a checked adapter reject refined metadata with `native-refinements-unsupported`.

PHP-Wasm's [installed Subtype checks](../evidence/php-wasm-subtype-installed-20261010.md) cover ordinary and reviewed top-level parameters and results: twelve exports, twelve Node/Chromium configurations per route, and 2,024 checks per execution. Constructors and adapters compile with fresh Lean. Those unmodified prepared packages do not contain runtime entry counters.

[Hosted entry probes](../evidence/php-wasm-entry-hosted-20261025/index.json) cover 30 ordinary/reviewed routes in 27 retained artifacts, plus the aggregate verifier artifact, at producer `a003269808c43a2a3a509a23c8a8ab8def07b610`. The archive checker reconstructs the original artifacts and sources and reruns all thirty route verifiers. The 24 copied, owned and indexed routes count validator, constructor, adapter and Lean-source entries; six callback routes record callback control totals for Fin, selected Subtype and checked-record families. These separate instrumented fixture packages leave unmodified prepared packages and their supported types unchanged. The [promotion workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/php-wasm-refinement-entry-promotion.yml) defines the complete matrix.

PHP-Wasm accepts the listed structural containers, acyclic nominal fields, [finite recursive copied graphs](../evidence/recursive-subtype-php-wasm-20261015.md), and the tested [acyclic owned record](../evidence/owned-subtype-php-wasm-local-qualification-20261022.md). The owned-record checks preserve exact constructor choices, reject an invalid transferred value before moving its resources, exercise explicit and fallback cleanup, and recover on later requests across both source routes.

Synchronous Fin, selected Subtype and checked-record callbacks use the separately documented installed-package paths. Retained/asynchronous refined callbacks and recursive owned graphs remain rejected. A consumer that does not declare checked support cannot read a verified refined component (`native-refinements-unavailable`).

Python's [installed CI reports](../evidence/python-refinements-20261007/receipt.json) cover scalar and container `Fin`, top-level checked `Subtype`, and finite function specializations. Local acceptance does not establish a hosted CI result for a later revision.

C, C++, Rust, Python, Ruby, C#, Java, Kotlin and Perl packages support [explicit input transfers](../publish/c.md#transfer-input-ownership) for resource-containing values and returned Lean closures. [Native PHP and PHP-Wasm](../php.md#consuming-inputs), [JavaScript/TypeScript](../javascript-typescript.md#consuming-inputs) and [WIT/WASI](../consume/wit-wasi.md#consuming-inputs) also consume checked resource leases. Ordinary configuration and reviewed APIs preserve those decisions through compiler analysis.

C, C++, Rust, Python, Ruby, C#, Java, Kotlin, Perl, native PHP, PHP-Wasm, JavaScript/TypeScript and WIT/WASI packages accept [function results anchored to an input owner](../publish/c.md#anchor-a-result-to-an-input). Use `"ownership": "borrow"` with a `"parameter"` lifetime and an anchor such as `"arg0"`. The anchor must be an existing non-copied, non-transferred input.

C, C++, Rust, Python, Ruby, C#, Java, Kotlin, Perl, native PHP, PHP-Wasm, JavaScript/TypeScript and WIT/WASI builds also accept `"receiver": "method"` or `"receiver": "property"`, selecting
the first Lean runtime argument. It must be a declared resource or an owned
record or variant; a property takes no additional arguments. A receiver-bound
result uses `"scope": "receiver", "anchor": "receiver"`. Parameter anchors keep
their original runtime indices, so `"arg1"` names the argument after the
receiver.

See [the receiver configuration](../publish/c.md#export-methods-and-properties)
and the [C++](../publish/cpp.md#export-methods-and-properties),
[Rust](../publish/cargo.md#export-methods-and-properties),
[Python](../publish/pypi.md#export-methods-and-properties),
[Ruby](../publish/rubygems.md#export-methods-and-properties),
[C#](../publish/nuget.md#export-methods-and-properties),
[Java/Kotlin](../publish/maven.md#export-methods-and-properties),
[Perl](../publish/cpan.md#export-methods-and-properties),
[native PHP and PHP-Wasm](../publish/php.md#export-methods-and-properties) and
[JavaScript/TypeScript member APIs](../publish/npm.md#export-methods-and-properties).
WIT/WASI exposes [typed functions with the receiver first](../publish/wit-wasi.md#export-methods-and-properties), preserving the member kind, owner and original parameter anchors.

#### Anchor callback results

To borrow a callback result, set the lifetime in `callable.result`. The anchor
names an argument of the callback, not the outer function. Closing the original
argument owner expires the borrowed result. See the examples for
[C](../publish/c.md#anchor-a-callback-result-to-its-argument),
[C++](../publish/cpp.md#anchor-a-callback-result-to-its-argument),
[Rust](../publish/cargo.md#anchor-a-callback-result-to-an-argument) and
[JavaScript/TypeScript](../publish/npm.md#anchor-a-callback-result).

Python's [publisher guide](../publish/pypi.md#anchor-a-callback-result-to-its-argument)
shows the nested contract and its checked `Value[T]` consumer argument.
Ruby uses the same contract with a checked `Value`; its
[publisher guide](../publish/rubygems.md#anchor-a-callback-result-to-its-argument)
also describes thread exit and host reply conversion.
C# uses a checked `Value<T>` argument and typed `CallbackResult<T>` host replies;
see the [NuGet guide](../publish/nuget.md#anchor-a-callback-result-to-its-argument).
WIT/WASI uses an original result-owner argument and validates the anchor on both
sides of the Component Model call; see the
[WIT publisher guide](../publish/wit-wasi.md#anchor-a-callback-result-to-an-argument).

For whole-owner examples, see [Java and Kotlin](../publish/maven.md#anchor-a-callback-result),
[Perl](../consume/perl.md#callback-result-owners) and
[native PHP and PHP-Wasm](../php.md#callback-result-lifetimes).

A contract's `effects` must equal the effects its adapter implements. The labels `writes-resource`, `async` and `nondeterministic` are valid names, but no adapter implements them yet, so a contract that declares one is rejected.

Analysis and both builders bind contracts into the compiler request and source identity. Target compilation checks them again. Generated Binding IR records them under `lean-lang.org/export-contract` for inspection without adding proof claims. Public `analyze` accepts the shapes listed under [types understood by source analysis](export-decisions.md#types-understood-by-source-analysis); check a contract outside that list with a build for its consumer target.

### Select modules in a custom source directory

For a locked project with a custom Lake `srcDir`, put the Lean module name in `modules`. For example, a library with `srcDir = "lean-src"` and `lean-src/Shop/Api.lean` selects `"Shop.Api"`, not `"lean-src.Shop.Api"`. Package and library source directories can be combined, and directory names may contain spaces or hyphens. Keep source files inside the captured project.

Planning locates a unique file ending in the selected module's path without evaluating Lake. Multiple matching files are an error. During compilation, Lake must resolve that name to the exact selected file; a different owner or path stops the build. Other root files remain captured, but only the selected modules and their actual import closure compile. The [custom-layout acceptance tests](../evidence/lake-root-layouts-20260911.md) cover npm and CPAN builds.

### Declare C link inputs

In a locked project, declare a C translation unit as a Lake `input_file` and reference it from the owning library's `moreLinkObjs`. For example, these entries in `lakefile.toml` associate `native/support.c` with `MyLibrary`:

```toml
[[input_file]]
name = "bridge_support"
path = "native/support.c"

[[lean_lib]]
name = "MyLibrary"
moreLinkObjs = ["bridge_support"]
```

Use your existing library entry rather than adding a second one with the same name. Keep the C file and its project headers inside the captured package. A library can also reference an input owned by a direct declared dependency. The Lake resolver reads the input declaration without executing a custom build target.

The builder compiles each selected C file once per native or WASM profile. It asks the selected compiler for every included file, checks captured source hashes, and records the compiler, header, and object identities. It rechecks those inputs after compilation and linking. System and Lean headers must belong to the selected toolchain or runtime.

C source files may be captured inputs or outputs of a [declared text generator](#generate-lean-and-c-sources). `.o` files, static archives, `extern_lib` targets, and extra compiler/linker flags remain unsupported. Selected Lean calls to `@[extern]` or `@[implemented_by]` functions still fail the implementation-contract check; declaring a C input does not approve a foreign implementation. The [C-input acceptance record](../evidence/lake-c-inputs-20260911.md) separates compilation evidence from foreign-call support.

### Generate Lean and C sources

For locked npm and CPAN builds, declare a pure Lean text generator in `lean-bridge.exports.json`. Keep the generator's modules and input files in the captured package. List each output explicitly, using package-relative `.lean`, `.c`, or `.h` paths that do not already exist in the captured source tree:

```json
{
  "schemaVersion": 1,
  "modules": ["MyLibrary"],
  "exports": ["MyLibrary.value"],
  "generators": [{
    "name": "table",
    "profile": "lean-text-v1",
    "module": "TableGenerator",
    "declaration": "TableGenerator.generate",
    "inputs": [{ "name": "value", "path": "data/value.txt" }],
    "arguments": [],
    "outputs": [{ "name": "lean", "path": "generated/Generated.lean" }]
  }]
}
```

Define `tools/TableGenerator.lean` with this function signature. The input array contains the declared names and UTF-8 file contents; the second array contains the literal arguments. Return one named text value for each declared output:

```lean
def TableGenerator.generate (inputs : Array (String × String))
    (_args : Array String) : Except String (Array (String × String)) := do
  let some (_, raw) := inputs[0]? | .error "missing value"
  let value := raw.trimAscii.toString
  .ok #[("lean", s!"def Generated.value : UInt32 := {value}\n")]
```

For this example, put `17` in `data/value.txt`. Associate the recipe with a Lake target and select it from the application library's `needs`. These entries in `lakefile.lean` use a separate tool library so the generator does not depend on its own output:

```lean
import Lake
open Lake DSL
package example

target table _pkg : Unit := do
  pure (Job.pure ())

lean_lib TableGenerator where
  srcDir := "tools"
lean_lib Generated where
  srcDir := "generated"
lean_lib MyLibrary where
  needs := #[.packageTarget .anonymous `table]
```

Lean Bridge invokes the checked `TableGenerator.generate` function, not the custom target's build body. The placeholder target above supplies its name; retain your normal generation body if you also use the target with `lake build`. This example uses a captured `MyLibrary.lean` to expose the generated value:

```lean
import Generated
namespace MyLibrary
def value : UInt32 := Generated.value
end MyLibrary
```

Create and review the project's `lake-manifest.json` during normal Lake development, then use the usual npm or CPAN build command. The builder selects the required recipes, runs them in private staging, re-resolves generated imports, and compiles the resulting application. Unused recipes do not execute. A dependency-owned recipe must belong to the current package or a direct declared dependency. Generated C files still need an `input_file` and a `moreLinkObjs` reference; merely listing a C output does not select it for linking.

Recipes cannot supply shell commands, environment overrides, prebuilt interfaces, or arbitrary compiler flags. Tools must have captured modules and pure checked implementations. Generated imports cannot introduce another generator after selection. The generated-source JSON handoff is limited to 64 MiB; each output is also limited to 8 MiB, and each generator to 16 MiB total output.

The build records output bytes, generator receipts, source origins, and compiler identities separately from the original snapshot. npm bundles and CPAN distributions retain `lake-generated-sources.json`. Consumers install and call compiled code without running the generator. See the [installed-package acceptance record](../evidence/lake-generated-packages-20260912.md).

### Generate the public entry module

The generator can produce the selected API module itself. Keep `modules: ["MyLibrary"]` and `exports: ["MyLibrary.value"]` in the configuration above, but change the recipe's output path to `generated/MyLibrary.lean`. Emit its public declaration directly:

```lean
def TableGenerator.generate (inputs : Array (String × String))
    (_args : Array String) : Except String (Array (String × String)) := do
  let some (_, raw) := inputs[0]? | .error "missing value"
  let value := raw.trimAscii.toString
  .ok #[("lean", s!"def MyLibrary.value : UInt32 := {value}\n")]
```

Keep the package, target, and tool library from the previous example. Replace its two application libraries with:

```lean
lean_lib MyLibrary where
  srcDir := "generated"
  needs := #[.packageTarget .anonymous `table]
```

Do not supply a captured `MyLibrary.lean` or `generated/MyLibrary.lean` alongside this recipe. The selected module must have one source candidate and one root-owned producer. Lake confirms that the generated path belongs to the selected library. Captured and generated entry modules can share one `modules` selection.

Run the usual npm or CPAN build command. Omit `exports` if every public function in the selected modules should be exported. npm's host planner records only the original capture and module intent. The engine generates source, compiles fresh interfaces, and asks Lean for the declarations and their types before creating adapters. Type aliases and inferred result types resolve through Lean. npm accepts primitives, concrete copied aliases, nested arrays and Lists, copied records and variants, Option, Except, nested binary products, [bounded recursive copied values](../javascript-typescript.md#recursive-values) and synchronous callbacks with primitive or copied payloads. Copied containers and callables can share one component. CPAN retains its native signature checks.

The npm bundle includes `metadata/lake-entry-exports.json`. Its compilation plan binds that record's hash and the generated-source handoff. The record includes compiler-resolved structural types, binders, documentation, source ranges, and direct theorem references. Target compilation must reproduce it from fresh interfaces, including private/server sidecars, before linking. The original source snapshot remains unchanged. A supplied Binding IR cannot replace the generated API's compiler metadata. See the [generated-entry acceptance record](../evidence/lake-generated-entries-20260912.md) and [metadata contract](../architecture/elaborated-export-metadata.md).

### Choose an npm package name

Use [npm package settings](../publish/npm.md#choose-the-npm-name-and-version) to publish under a name or scope you own without renaming the Lean library. Omitted settings use the component's name and version. The build seals those choices with the source; changing them requires a new candidate.

### Configure native Perl exports

The [Perl target guide](../publish/cpan.md#build-an-ordinary-lean-project) contains a complete shared-configuration example. The native compiler checks freshly elaborated interfaces before generating XS. Public analysis accepts the npm copied-value shapes, synchronous primitive and structured callables, and configured closure arities. Resources also need `resources` and an explicit `ownedAggregates` policy; see [types understood by source analysis](export-decisions.md#types-understood-by-source-analysis).

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers all seventeen consumer profiles on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Select `mkWindow` at the consumed `Booking.window` site and `mkClaim` at each consumed `Claim` site. Mark resource-bearing records as owned, and choose borrowed or transferred parameters and leased results explicitly. The generated boundary checks `lo ≤ hi` and `quota ≤ holder.serial` before the input enters Lean or its ownership moves. Synchronous host replies and returned-closure inputs keep their own constructor selections. Lean-produced values project payloads without running input constructors.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Choose downstream languages

| Application language | Build and publish | Install and call |
| --- | --- | --- |
| JavaScript and TypeScript, including browsers, React, and workers | [npm](../publish/npm.md) | [JavaScript and TypeScript](../javascript-typescript.md) |
| Python | [PyPI](../publish/pypi.md) | [Python](../consume/python.md) |
| Rust | [Cargo](../publish/cargo.md) | [Rust](../consume/rust.md) |
| C | [C packages](../publish/c.md) | [C](../consume/c.md) |
| C++ | [C++ packages](../publish/cpp.md) | [C++](../consume/cpp.md) |
| C# / .NET | [NuGet](../publish/nuget.md) | [.NET](../consume/dotnet.md) |
| Java and Kotlin | [Maven](../publish/maven.md) | [Java](../consume/java.md), [Kotlin](../consume/kotlin.md) |
| Ruby | [RubyGems](../publish/rubygems.md) | [Ruby](../consume/ruby.md) |
| Perl | [CPAN](../publish/cpan.md) | [Perl](../consume/perl.md) |
| PHP, native and PHP-Wasm | [Composer and npm](../publish/php.md) | [PHP](../php.md) |
| WIT / WASI | [Component distribution](../publish/wit-wasi.md) | [WIT / WASI](../consume/wit-wasi.md) |

Use [signed Nix caches](../publish/nix.md) to distribute prepared packages and their dependency closures. Nix is a delivery channel, not another application language.

## Check proofs and package the library

Run the library's tests and [strict proof checks](proofs-and-assurance.md#check-the-theorem), then review and commit the source intended for the release. Keep proof checking separate from the analyzer's recorded theorem relationships.

Complete the [target-specific setup](setup.md) and follow [your target's build and publication guide](../publishing.md). Check the resulting package from a separate application using only its generated public API. A [local archive handoff](../publish/local-handoff.md) can test installation before any registry upload.

For multiple languages, check each target's accepted inputs and build path. A successful npm build does not produce a Python wheel or PHP extension. Give consumers the completed package, its version and platform requirements, and the matching [installation guide](../consume.md).
