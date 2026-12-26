# Build and publish JavaScript and TypeScript packages

An ordinary Lean component uses `lean-bridge publish` to reproduce, sign, and upload its exact npm archive. Consumers install the component; npm resolves its shared runtime automatically.

For ordinary-source builds, declare the library's [description, authors, and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

## Build with locked Lake dependencies

For a package that exports Lean tasks or on-demand iterators, see [Build a threaded npm handoff](#build-a-threaded-npm-handoff). In Docker or Nix it compiles against a threaded SDK the engine builds with its own Emscripten; with `LEAN_BRIDGE_BUILD_BACKEND=host` it uses a pinned local author SDK.

Keep the project's reviewed `lake-manifest.json` and exact `lean-toolchain` in source control. Populate its dependency cache during normal Lean development before invoking the bridge. Git entries must identify full commits, and cached checkouts must match those pins without modified or untracked source files. Local path dependencies must be relative and available when you start the build.

Build the selected public API with the usual command:

```sh
lean-bridge build --project /path/to/library --target npm --output /path/to/new-build
```

The CLI uses Node and Git to capture the root project and locked dependencies without running Lean. It verifies cached Git objects and hashes local files. It neither fetches packages nor updates your lock.

A `publish --dry-run` takes that capture once, from your tree, and gives it to both of its clean builds. The dependency cache under `.lake` and path dependencies outside the repository do not have to be committed.

For copied values, the CLI passes the snapshot and selected modules to the [Docker or Nix engine](../lean/setup.md#select-the-build-backend). The engine uses its own Lean installation to resolve imports through Lake, compile fresh interfaces, and derive the public signatures before generating adapters and linking the Wasm component. The compiler resolves aliases, notation, and inferred result types.

Under `auto`, every npm build runs in Docker, or in native Nix when Docker is unavailable: [owned-value packages](#build-owned-value-npm-packages), [synchronous IO](#export-synchronous-lean-io), [host imports](#export-functions-that-call-javascript-objects), and [tasks and async iterators](#build-a-threaded-npm-handoff) included. The local author SDK runs only when you set `LEAN_BRIDGE_BUILD_BACKEND=host`, and `publish` refuses what it builds.

The build bundle includes captured sources under `bundle/lake/`. Its component and compilation plans record `source.lakeSnapshotSha256`; `locks/lean-target-c-manifest.json` records the snapshot, resolved order, compiler identity, and fresh interface hashes. Changed dependencies during the build reject its output. Installed JavaScript consumers need only the prepared component and its runtime package, without Lake or dependency checkouts.

`publish --dry-run` supplies the verified dependency snapshot to both independent clean root checkouts. It checks each checkout against the captured root files and rechecks the original dependencies before authorizing the candidate. Keep the local packages and cached Git checkouts available throughout that command. Root files must match the committed revision; local dependencies are identified by their captured contents.

This path supports Lean dependency imports, including transitive packages and custom source directories in root and dependency libraries. Use explicit [module selection](../lean/existing-package.md#select-modules-in-a-custom-source-directory) for a custom root layout. [Declared C inputs](../lean/existing-package.md#declare-c-link-inputs) compile with the WASM profile; `locks/side-module-link-manifest.json` records their compiler, include closure, and object hashes under `nativeCompilation`.

Locked builds also accept [declared `lean-text-v1` generators](../lean/existing-package.md#generate-lean-and-c-sources). The engine runs selected pure tools and compiles their Lean/C/header outputs. `bundle/generated/lake-generated-sources.json` retains their bytes and receipts; the target-C and link manifests bind its digest. The publication dry run reproduces generation in both isolated builds. Installed npm users do not need Lean or generator tooling.

A generator can also produce a [selected public entry module](../lean/existing-package.md#generate-the-public-entry-module). Captured and generated public modules use the same source-only request and compiler-owned signature discovery. `bundle/metadata/lake-entry-exports.json` binds those types to the capture, any generated outputs, compiler, and interfaces; target compilation checks the record again. The same build and publication commands apply. npm accepts copied primitives, concrete copied aliases, nested arrays and Lists, copied records and tagged variants, Option, Except, nested binary products, [bounded recursive copied values](../javascript-typescript.md#recursive-values) and synchronous callbacks with primitive or copied payloads. Copied values and callables can share one component. Preparation and loading check the shared runtime's capabilities for the selected ABI, including recursive output ownership. Consumers get the matching runtime through the generated package dependency.

To compile an [explicit reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract), keep one `.binding-ir.json` file and set `modules` in `lean-bridge.exports.json`. Put declaration selection in the review, not `exports` in the configuration. The engine checks reviewed copied-value and callable signatures against fresh Lean metadata, retains documentation and argument names, and binds the review into its compiler request and package evidence. `analyze` alone validates the document without checking source correspondence. Prepared npm packages use the same installation and automatic runtime loading as ordinary-source packages.

To publish concrete versions of generic Lean functions, configure [finite specializations](../lean/existing-package.md#export-concrete-specializations). Lean checks the selected types and instance dictionaries; each configured name becomes a concrete JavaScript/TypeScript function. The source configuration and compiler applications travel with the build bundle and publication receipts.

Optional [export contracts](../lean/existing-package.md#declare-export-contracts) can declare copied primitives and containers, call-scoped borrowed callbacks, and explicitly owned returned functions. Lean checks ownership and effects against the implemented synchronous boundary. Unsupported requirements stop the build before linking; package assembly and publication retain the captured configuration.

Missing pins, source drift, symlinks, package overrides, ambiguous modules, undeclared custom targets, prebuilt native libraries, precompiled modules, and extra compiler/linker flags fail explicitly. Reviewed foreign-function contracts still need builder support. See the [locked npm build evidence](../evidence/lake-wasm-workspace-20260911.md), [C-input acceptance](../evidence/lake-c-inputs-20260911.md), and [generated-package acceptance](../evidence/lake-generated-packages-20260912.md).

## Export synchronous Lean IO

Use this profile when a JavaScript or TypeScript caller needs an immediate
answer from state held in Lean. An `IO.Ref` counter can change without
turning the caller's result into a `Promise`. The package can export `IO`,
`BaseIO`, `EIO`, and pure companion functions. Select the declarations and
make the in-memory effect boundary explicit:

```json
{
  "schemaVersion": 1,
  "modules": ["Ledger"],
  "exports": ["Ledger.add", "Ledger.readTotal", "Ledger.choose"],
  "nativeEffects": [],
  "targets": { "npm": { "name": "@example/ledger-io", "version": "1.0.2" } }
}
```

Alternatively, select the functions in one `.binding-ir.json` review and
omit `exports`. The build checks the review against fresh Lean interfaces.
Arguments may use the 19 copied scalar types; returns and declared `EIO`
errors may also use nested `Except`. `USize` and `ISize` are 32-bit on this
target. Filesystem access, host imports, tasks, and resource handles are not
part of this profile.

Use a prepared CLI containing the shared runtime. By default the build runs in
Docker or native Nix, where the npm effects engine supplies Lean 4.32.2 and
Emscripten 6.0.6. From the Lean project:

```sh
lean-bridge build --project . --target npm --output build/ledger-release
lean-bridge verify --receipt build/ledger-release/package-set-receipt.json
```

To build with the [local author SDK](../contributing/author-toolchain.md#package-javascript-wasm-compiler-inputs)
instead, use a prepared CLI that also contains the target headers, and select
the host backend. A host build is for local work and cannot be published:

```sh
export LEAN_BRIDGE_BUILD_BACKEND=host
export LEAN_BRIDGE_LEAN_PREFIX=/absolute/path/to/lean-4.32.2
export LEAN_BRIDGE_JS_EMSDK=/absolute/path/to/emsdk-6.0.6
lean-bridge build --project . --target npm --output build/ledger-release
```

The `packages/npm/` directory contains the component archive, its exact
shared-runtime dependency, and their receipt. Install both archives for a
local handoff. This profile builds npm separately, in the npm effects engine.
The engine compiles your Lean code; the shared runtime it embeds is the one
your installed Lean Bridge CLI ships, passed in pinned by its SHA-256.
See [calling synchronous IO from JavaScript](../javascript-typescript.md#synchronous-lean-io).

`lean-bridge publish --project . --target npm --dry-run --output <new directory>`
builds this package twice from clean checkouts and compares every file, as for
[other package sets](../publishing.md#build-and-approve-the-same-artifacts). The report
records the runtime hashes for both builds, and two builds that embedded
different runtimes are refused. The result is a checked handoff: publish the
two authorized archives with `npm publish`, runtime first.

### Export an immediate iterator

Use `iterators` for a pull that returns an `Option` in `BaseIO`, `IO`, or
`EIO` without waiting on a task. Export the factory, not the private cursor
or its methods. For example, the [Pulls fixture](../../tests/fixtures/javascript-immediate/Pulls.lean)
has `sequence : UInt32 → BaseIO Cursor`, `next : Cursor → BaseIO (Option UInt32)`,
and `finish : Cursor → BaseIO Unit`:

```json
{
  "schemaVersion": 1,
  "modules": ["Pulls"],
  "exports": ["Pulls.sequence"],
  "iterators": [
    { "open": "Pulls.sequence", "next": "Pulls.next", "close": "Pulls.finish" }
  ],
  "nativeEffects": [],
  "targets": { "npm": { "name": "@example/pulls", "version": "1.0.0" } }
}
```

Use the same synchronous SDK and build command as above. The [consumer](../javascript-typescript.md#iterate-without-a-promise)
gets an `IterableIterator` with a deterministic `return()`. This npm route
supports copied items and declared failures, not host imports or OS effects.
For pulls that actually wait for Lean work, use the [threaded profile](#build-a-threaded-npm-handoff).

## Export functions that call JavaScript objects

Use `hostImports` when your Lean code accepts an application-owned object,
calls its members, or returns it to JavaScript. The Workshop project includes the
[host contract](../../tests/fixtures/javascript-host-meter/lean-bridge.hosts.json),
[export configuration](../../tests/fixtures/javascript-host-meter/lean-bridge.exports.json),
and [Lean source](../../tests/fixtures/javascript-host-meter/Workshop.lean).
The host contract declares `Box`; it does not implement the class.

```lean
import LeanBridge.Host.Javascript

open LeanBridge.Host.Javascript

def readBox (box : Box) : IO UInt32 := box.read
```

Select the qualified Lean functions in `exports`, or supply a reviewed
`.binding-ir.json` public interface. Lean Bridge checks either selection
against the compiled source. Build it the same way as synchronous IO:

```sh
lean-bridge build --project . --target npm --output build/workshop-release
lean-bridge verify --receipt build/workshop-release/package-set-receipt.json
```

The `packages/npm/` handoff contains a component archive and its exact
shared-runtime dependency. The component includes a checked identity broker
so packages using the same host contract can preserve object identity on one
heap. The application supplies its classes via [`withHosts`](../javascript-typescript.md#pass-application-objects-to-lean).
This profile is for synchronous, in-memory calls. It does not grant filesystem
access or move application objects onto a Lean task thread.

### Include an application object in a record

Use an ordinary Lean structure as the argument or result of a synchronous
`IO` export. For example:

```lean
structure Pair where
  lead : Box
  sample : ByteArray
  sequence : Nat
  spare : Box

def flip (pair : Pair) : IO Pair := do
  let n ← pair.lead.read
  return ⟨pair.spare, pair.sample.push n.toUInt8, pair.sequence + 1, pair.lead⟩
```

Select `flip` by its qualified name. The compiler reads the constructor and
field projections; do not specify offsets or a JavaScript layout. The generated
[record constructor](../javascript-typescript.md#pass-a-record-containing-application-objects)
retains the original application objects and copies the scalar fields. A
reviewed interface with a different field order does not match this source.
This path covers flat record arguments and results, not record-shaped errors
or queued task results.

### Return a function that captures an application object

Select the factory in `exports`. For example,
`remember (captured : Box) : IO (Box → IO Box)` returns a reusable function
whose lifetime is bounded by its creating `withHosts` binding. The argument
and result of the inner function can each be a supported scalar or an imported
JavaScript class. Do not add the returned function to `resources` or
`taskExports`: it is neither a public resource class nor a task. The same
factory can accompany a real task that accepts it as a callback. See the
[Lean declarations](../../tests/fixtures/javascript-threaded-host-functions/Workshop.lean),
[export selection](../../tests/fixtures/javascript-threaded-host-functions/lean-bridge.exports.json)
and [JavaScript usage](../javascript-typescript.md#pass-application-objects-to-lean).

## Build a threaded npm handoff

Select the declarations in `taskExports` or group the cursor's `open`, `next`, and `close` in `asyncIterators`. The [Jobs example](../../tests/fixtures/javascript-wasm-generated-tasks/lean-bridge.exports.json) includes both and a synchronous companion that releases a pending worker. Lean checks the actual signatures.

For an object owned by **JavaScript**, use `hostImports` alongside the task
or cursor [selection](../../tests/fixtures/javascript-threaded-host/lean-bridge.exports.json). Do not list its class in `resources`. The [threaded
Workshop](../../tests/fixtures/javascript-threaded-host/Workshop.lean) calls
a host method from a worker, returns a host object in a task or cursor,
and uses that object as a typed error payload. The npm consumer supplies
the class once with `withHosts`.

Threaded npm packages support in-memory Lean IO. A `nativeEffects` grant
cannot enable filesystem or environment access on this target. The publisher
checks selected tasks, cursor pulls and finalizers, synchronous exports, and
module initialization before emitting a handoff.

Return or compose the Lean task instead of synchronously waiting for it.
The worker may need the JavaScript owner to run an application method.
For this combination, the build rejects known blocking primitives such as
`Task.get`, `IO.wait`, and blocking mutex acquisition wherever they appear
in the compiled dependencies of a selected operation or initializer. The
audit does not distinguish where a transitive function will run; it also
does not establish that arbitrary application code terminates.

For a task that uses an application-owned Lean object, list its fully qualified type in `resources`, as in the [Depot configuration](../../tests/fixtures/javascript-wasm-resource-tasks/lean-bridge.exports.json). The type must compile to a heap object. A worker may capture a borrowed argument; a returned object, yielded item, or typed error payload gives the caller an independent lease. Two components can exchange the type if they use the same runtime, compiler, and defining Lean source, including its application imports.

For a retained application callback, use a parameter of type `α → IO β` on a selected task. Each side can be a supported copied scalar or a JavaScript class declared in the package's host imports. These are two different contracts: a scalar is copied; a host object arrives as the original instance. The [Relay example](../../tests/fixtures/javascript-wasm-retained-tasks/Relay.lean) uses scalars. The [Workshop example](../../tests/fixtures/javascript-threaded-host-callbacks/Workshop.lean) passes a `Box` to JavaScript and accepts a different `Box` in reply. Listing a Lean-owned resource in `resources` does not itself admit that type as a host-class callback argument.

Set `taskIOErrors` only when the task’s `Except IO.Error` represents failure rather than data. External system effects such as filesystem access remain outside this profile.

By default, a task may invoke a retained callback repeatedly. To give a
particular registration one invocation, name its **Lean parameter** in
`lean-bridge.exports.json`:

```json
"taskCallbackPolicies": [
  {"declaration": "Budget.probe", "parameter": "f", "invocation": "once"}
]
```

`Budget.probe` must be in `taskExports`, and `f` must be one of its
callback parameters. Entering the JavaScript function uses up the allowance,
even if the function throws or returns a rejected promise. A second request
fails through the callback’s existing error channel. A different parameter
or a fresh task invocation has its own allowance, even for the same JavaScript
function. See the complete [author configuration](../../tests/fixtures/javascript-once-callback/lean-bridge.exports.json)
and [Lean code](../../tests/fixtures/javascript-once-callback/Budget.lean).
This setting applies to the threaded npm task profile.

By default the build runs in Docker or native Nix, and the engine builds the threaded SDK with its own Lean and Emscripten, so nothing else needs to be set. A host build, which is for local work and cannot be published, needs the SDK on this machine: select `LEAN_BRIDGE_BUILD_BACKEND=host`, and use an author CLI containing the threaded SDK or set `LEAN_BRIDGE_JS_TASK_INPUTS` to the prepared SDK directory. Then set `LEAN_BRIDGE_LEAN_PREFIX` to Lean 4.32.2 and `LEAN_BRIDGE_JS_EMSDK` to the matching pinned Emscripten 6.0.6 installation. A separately supplied `LEAN_BRIDGE_JS_TASK_INPUTS_SHA256` pins the SDK manifest to an identity from a trusted source. A single-threaded browser runtime cannot substitute for this kit.

```sh
lean-bridge build --project . --target npm --output build/tasks
lean-bridge verify --receipt build/tasks/package-set-receipt.json
```

Distribute the two archives in `build/tasks/packages/npm` together. Different components compiled for the same threaded runtime depend on the same exact runtime package. This is a local handoff; it does not upload either package. [SDK preparation and checks](../evidence/threaded-task-probe.md#prepare-the-author-sdk) are maintainer steps, not consumer requirements.

## Build owned-value npm packages

An explicit `ownedAggregates` policy selects the ownership-aware npm compiler.
Version 4 reviewed contracts use the same compiler after validation against
fresh Lean metadata. This path supports resources inside records, arrays,
Lists, options, results, aliases, variants, and finite recursive values, plus
synchronous callbacks and returned functions. It preserves resource identity
and requires explicit cleanup.

Use a prepared CLI containing the shared runtime. Select Nix to supply the
pinned Lean and Emscripten toolchain:

```sh
export LEAN_BRIDGE_BUILD_BACKEND=nix
lean-bridge build --project /path/to/library --target npm --output /path/to/new-release
lean-bridge verify --receipt /path/to/new-release/package-set-receipt.json
```

For a local SDK build, use a prepared CLI that also includes the
[JavaScript-Wasm compiler headers](../contributing/author-toolchain.md#package-javascript-wasm-compiler-inputs).
Set the author SDK paths and select the host backend. A host build is for
local work and cannot be published:

```sh
export LEAN_BRIDGE_LEAN_PREFIX=/absolute/path/to/lean-4.32.2
export LEAN_BRIDGE_JS_EMSDK=/absolute/path/to/pinned-emsdk-6.0.6
export LEAN_BRIDGE_BUILD_BACKEND=host
lean-bridge build --project /path/to/library --target npm --output /path/to/new-release
lean-bridge verify --receipt /path/to/new-release/package-set-receipt.json
```

The release contains `javascript-wasm/component/`, its authenticated compiler
inputs and metadata, and two archives in `packages/npm/`. The component archive
includes generated JavaScript and TypeScript, the compiled Wasm side module,
source notices, and the exact shared-runtime dependency. It uses the same
runtime package assembler as copied npm components. Consumers install the
archives together or let their registry resolve that dependency.

`targets.npm.name` and `targets.npm.version` still set the downstream package
coordinate. Source package metadata supplies the license; an undeclared license
remains `UNLICENSED`. Add a supported native target to compile the same captured
API for both widths. The combined build checks source, compiler, review, and
semantic API agreement before exposing either release.

Explicit `nix` and `docker` selections use a source-only ownership request
through the component engine. The engine verifies the captured source,
generated inputs, export selection, and output inventory. Nix acceptance builds
ordinary and reviewed packages with unusable host SDK paths, then installs and
executes them offline after removing their producer directories. The
owned-specific Docker installed-package check remains open.

### Anchor a result to an input

Declare the parameter that bounds a borrowed result's lifetime in `contracts`:

```json
{
  "contracts": {
    "Owned.retainTicket": {
      "result": {
        "ownership": "borrow",
        "lifetime": { "scope": "parameter", "anchor": "arg0" }
      }
    }
  }
}
```

Use this alongside the project's `resources` and `ownedAggregates` policy.
The ordinary contract uses `arg0` for the first runtime slot even if its
[public name](../lean/existing-package.md#name-the-arguments-in-an-npm-package) changes.
A reviewed API uses its authored parameter name. The result follows the original input owner. Releasing
its last root or transferring it expires borrowed descendants, including empty
containers.

Packages with these declarations expose owned results as `LeanValue<T>`.
Consumers use `get()`, `share()`, `retain()`, and `dispose()` without importing a
runtime or handling owner identifiers. The [consumer example](../javascript-typescript.md#borrowed-results-and-whole-value-owners)
shows the lifetime rules and typed aggregate construction. Copied results keep
their ordinary JavaScript representation. Returned functions can also declare
their own argument-anchored results as described below.

### Anchor a callback result

Put a nested `callable.result` decision on the returned function or host-callback
parameter. The [shared author configuration](c.md#anchor-a-callback-result-to-its-argument)
shows the complete syntax. Argument numbering starts over inside each callback;
the selected argument's original owner bounds that invocation's result.

Consumers pass the selected argument as a whole `LeanValue<T>` and receive a
whole owner for the borrowed result. Other borrowed callback arguments keep
their usual input forms. Host callbacks may return a borrowed payload or a
whole owner of the declared result type. The bridge converts that reply before
expiring the host argument frame. The [consumer example](../javascript-typescript.md#borrowed-callback-results)
shows disposal and independent retention.

Callback-result lifetimes are independent of export-result anchors, receiver
methods, and consuming inputs. A combined C/npm build checks the same declared
lifetimes against its native and wasm32 models. Selecting another consumer
target that does not implement this capability rejects the build.
Retained host callbacks, asynchronous invocation, and callback input transfers
remain unsupported.

### Export methods and properties

Mark the first Lean parameter as a receiver in the export contract. A property
has no remaining parameters and is read-only in JavaScript and TypeScript:

```json
{
  "contracts": {
    "Owned.serial": { "receiver": "property" },
    "Owned.retainTicket": {
      "receiver": "method",
      "result": {
        "ownership": "borrow",
        "lifetime": { "scope": "receiver", "anchor": "receiver" }
      }
    }
  }
}
```

Merge these decisions with the package's existing exports, resource declarations,
and `ownedAggregates` policy. The compiler checks the receiver type. Consumers
get named owner types with properties and methods, such as `ticket.serial` and
`ticket.retainTicket()`. They do not construct resource handles or load a runtime.

Use a receiver lifetime only when the result follows that receiver. A result
borrowed from another Lean parameter retains its parameter lifetime and original
source name, such as `arg1`. Marking the first parameter as a receiver does not
renumber source parameter names. A consuming receiver uses the existing
`arg0` transfer contract. Its method consumes the original owner, including
shared roots and borrowed descendants.

Receiver exports also work without callback declarations or borrowed results.
The [consumer example](../javascript-typescript.md#methods-and-properties)
shows member calls, independent retention, and typed receiver construction.

### Publish the owned package

Commit the author package and declare `package.license` with nonempty license
terms before creating a publication candidate:

```sh
lean-bridge publish --project /path/to/library --target npm \
  --dry-run --output /path/to/new-candidate
lean-bridge publish --manifest /path/to/new-candidate/publish-manifest.json
```

The dry run compiles two independent clean checkouts in Docker or Nix and
compares the complete release, including both npm archives. It validates the owned package-set receipt,
reconstructs generated package bytes, and retains the ownership build plan,
SBOM, compiler assurance, and provenance. The engine packs the archives.
If the local packing tools match the recorded versions, verification can
reconstruct the archives locally. Otherwise, it uses the locked engine.
The execute command uses the same
signer configuration and immutable registry transaction described below.
Its shared-runtime dependency must already be available at the exact recorded
version and archive hash. Retrying a completed transaction does not republish it.
The resulting signed archive receipt can be checked without the author source
or compiler. The copied-value publication workflow is unchanged.

### Declare consuming inputs

Use `contracts` to declare an owned argument as `transfer`, alongside the
project's `resources` and `ownedAggregates` selections. For example:

```json
{
  "contracts": {
    "Owned.retainTicket": {
      "parameters": [
        { "ownership": "transfer", "lifetime": { "scope": "call", "anchor": null } }
      ]
    }
  }
}
```

A schema-4 reviewed API can declare the same ownership directly. The compiler
checks both source paths, and the component receipt records which parameters
consume ownership. Generated JavaScript functions accept the values normally;
their [lifetime rules](../javascript-typescript.md#consuming-inputs) take effect
at the native handoff. Generated TypeScript requires a returned Lean lease for
a consuming callable argument. Borrowed callback arguments still accept
ordinary JavaScript functions.

## Export callbacks and returned functions

Callback arguments and returned functions can use any of the nineteen supported primitives. Each callable accepts one to sixteen arguments. For example:

```lean
namespace Functions

def apply (value : UInt32) (callback : UInt32 → UInt32) : UInt32 :=
  callback value

def makeAdder (captured : UInt32) : UInt32 → UInt32 :=
  fun value => captured + value

end Functions
```

Lean function types are curried. Set the outer arity of `makeAdder` to one so the generated API returns a function instead of accepting both arguments at once:

```json
{
  "schemaVersion": 1,
  "modules": ["Functions"],
  "exports": ["Functions.apply", "Functions.makeAdder"],
  "arities": { "Functions.makeAdder": 1 }
}
```

Build and publish with the same commands as a scalar component. The package declares its exact shared-runtime dependency; consumers do not register callback dispatchers or configure Wasm imports. Older prepared runtimes are rejected during packaging with a rebuild diagnostic.

Callbacks are borrowed until the enclosing call returns. Returned functions own an explicit lease and expose `dispose()`, `disposed`, and `Symbol.dispose`. Read [values and cleanup](../javascript-typescript.md#values-and-cleanup) for consumer usage. For a callback that outlives the call or replies asynchronously, [export a threaded task](#build-a-threaded-npm-handoff) with a supported scalar or host-class signature. A reviewed contract supplies the same arity through its parameter list and returned callable type; do not repeat export decisions in its configuration.

### Export structured callbacks

Callback arguments and results can also use copied arrays, Lists, options,
results, products, records, variants, aliases, and finite recursive values.
Primitive and structured functions can share one npm component.

For the [consumer example](../javascript-typescript.md#structured-callbacks),
name the package `structured` and save `Structured.lean`:

```lean
namespace Structured

structure Payload where
  text : String
  rows : Array (Option String)
  count : Nat
  nested : Option (Except String (UInt64 × Unit))

inductive Tree where
  | leaf (value : Nat)
  | branch (children : Array Tree)

def callRecord (value : Payload) (callback : Payload → Payload) :=
  callback value

def makeRecord (captured : Payload) : Bool → Payload → Payload :=
  fun selected value => if selected then captured else value

def callRecursive (value : Tree) (callback : Tree → Tree) :=
  callback value

end Structured
```

Select the exports and the returned function's outer arity in
`lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Structured"],
  "exports": ["Structured.callRecord", "Structured.makeRecord", "Structured.callRecursive"],
  "arities": { "Structured.makeRecord": 1 },
  "targets": { "npm": { "name": "structured", "version": "1.0.0" } }
}
```

Build with the usual `--target npm` command. Lean-generated typed constructors
and accessors implement the copied boundary; consumers use plain JavaScript
values and generated TypeScript types. Callbacks keep one to sixteen arguments,
and copied values use the [structured-call limits](../javascript-typescript.md#structured-callbacks).
Callback and resource identities cannot appear inside copied containers.
Recursive callback payloads currently target npm; combined target builds must
use types supported by every selected target.

## Build npm and CPAN together

Select both targets to build the same ordinary Lean API for JavaScript and Perl:

```sh
lean-bridge build --project /path/to/library --target npm --target cpan --output /path/to/new-release
```

Install the npm build engine and the [native CPAN toolchain](cpan.md#build-an-ordinary-lean-project). The command uses the CLI's prepared Wasm runtime and the selected native Lean compiler and Perl interpreters. Keep npm and CPAN package names under `targets.npm` and `targets.cpan` in the same `lean-bridge.exports.json`.

The builder captures the source tree and Lake dependencies once, compiles one Wasm component and one native component, then checks that both profiles expose the same source API. That comparison includes types, ownership, effects, specialization choices, and export contracts. Each profile also retains its compiler and artifact evidence. Both must succeed before the output directory appears; a failed or canceled build releases neither package set.

| Output | Contents |
| --- | --- |
| `packages/npm/` | Component and runtime `.tgz` archives, npm receipt, and standalone verifier |
| `profiles/wasm/` | Wasm bundle and compiler execution evidence |
| `profiles/native/archives/` | Component and runtime CPAN `.tar.gz` archives and receipts |
| `profiles/native/native/` | Compiled native component, runtime, and checked metadata |
| `multi-profile-release.json` | Shared source/API identity and both profiles' package and evidence hashes |

Verify the npm handoff with `lean-bridge verify --receipt /path/to/new-release/packages/npm/component-package-receipt.json`. Install the CPAN archives using the [prepared-package instructions](../consume/perl.md).

Add `--target c` or `--target cpp` to include [prepared native C/C++ archives](c.md#build-an-ordinary-lean-project). Those targets share the same native compilation with CPAN. You can also omit CPAN and build npm with either C-family target; no Perl installation is needed in that case.

The selected exports must fit both profiles: copied primitives, arrays, Lists, options, results, products, acyclic records, variants, aliases, and synchronous callbacks with those payloads, including supported concrete specializations. Source-configured closure arities still require separate target builds. Resources also use a separate native build. Unsupported targets or incompatible APIs fail explicitly. This command prepares archives; publish them using the npm instructions below and the [CPAN publication steps](cpan.md).

## Publish an ordinary component

Install the prepared CLI candidate using [author setup](../lean/setup.md#install-a-prepared-cli), then complete [your first component](../lean/first-component.md). Set [shared license terms](../publishing.md#declare-license-terms) in `lean-bridge.exports.json` and commit the nonempty terms files. The publication check accepts declared `package.licenseFiles` paths, or conventional `LICENSE`, `LICENCE`, `COPYING`, and `LICENSES/` files, including nested paths and case variations. A `NOTICE` or `COPYRIGHT` filename alone does not identify license terms. The source `package.json` remains an npm-only license fallback; if both declarations exist, they must match exactly.

The publication check matches every root notice and its bytes to the captured source inventory. It also binds the shared configuration and any source `package.json` license declaration to their captured bytes. Commit license changes and rebuild the candidate; editing the SBOM or release files invalidates the evidence.

The runtime is published centrally by Lean Bridge. Your publisher checks that its exact dependency coordinate and tarball hash already exist in the selected registry. It does not upload the runtime under your credentials. A missing or different runtime blocks publication before the component upload.

The runtime version identifies its contents, the package generator, and the tools that packed it. The file `runtime/package/runtime-identity.json` records the file hashes, modes, timestamp, archive implementation, Node, zlib, and ICU versions, platform, architecture, and default collation locale.

To reproduce a runtime or recheck an owned package that rebuilds it, use the recorded environment. Even a Node patch update changes the runtime version. In a Docker or Nix build the engine packs both archives with its own Node, for every kind of npm package, so the runtime version does not depend on the Node installed on your machine. A host build packs with your Node, and its runtime version follows it. The registry must contain that exact version before you publish the component.

Consumers can install packages and verify downloaded files without matching the producer’s packing tools. See the [runtime packing audit](../evidence/runtime-packing-identities-20260916.md).

### Choose the npm name and version

Set the npm coordinate in `lean-bridge.exports.json` at the Lean project root. Use a name or scope you own:

```json
{
  "schemaVersion": 1,
  "targets": {
    "npm": {
      "name": "@your-org/your-component",
      "version": "0.1.0"
    }
  }
}
```

Merge `targets` into your existing file if you already [configure exports](../lean/existing-package.md#configure-exports). Either setting is optional; omitted values use the component's name and version. Declaring `targets.npm` does not select a build target; use `--target npm`.

Names must be lowercase npm names of at most 214 characters, including the scope. Unscoped names must start with a letter or digit. Use an exact version such as `0.1.0` or `0.1.0-beta.1`. Ranges and tags are not versions. Lean Bridge rejects `+build` metadata because npm removes it when publishing. The component cannot use the reserved runtime name. [npm package name and version rules](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#name).

These settings change the generated npm package while preserving the Lean library's identity in proof and build metadata. Package assembly reads them from the sealed build bundle. The receipt records both identities; use `lean-bridge verify` to check its archives. Publication checks the coordinate against the bundled settings before signing. Commit changed settings and create a new candidate instead of editing a prepared archive.

### Configure signing

Use an Ed25519 signing key from your release process. To create a new key, set `COMPONENT_SIGNING_KEY_FILE` to a new file in a private directory outside your repository, then run:

```sh
node --input-type=module -e '
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
writeFileSync(process.env.COMPONENT_SIGNING_KEY_FILE,
  privateKey.export({ type: "pkcs8", format: "pem" }), { flag: "wx", mode: 0o600 });
writeFileSync("publication-public.pem",
  publicKey.export({ type: "spki", format: "pem" }), { flag: "wx" });
'
lean-bridge-signing-policy \
  --identity https://example.com/your-release-team \
  --public-key publication-public.pem \
  --output publication-signer-policy.json
```

Use your release team's actual identity. The helper reads only the public key and prints the policy hash. Give recipients that hash through a trusted channel so they can authenticate your receipts. Keep the private key outside commits, archives, and logs. On Unix, the publisher rejects group-readable or world-readable key files and symlinks.

Create `lean-bridge.cli.json` in the source project:

```json
{
  "schemaVersion": 2,
  "publish": {
    "npm": {
      "registry": "https://registry.npmjs.org/",
      "tag": "next",
      "access": "public",
      "authMode": "token"
    },
    "signing": {
      "policyFile": "publication-signer-policy.json",
      "keyFileEnvironment": "COMPONENT_SIGNING_KEY_FILE"
    }
  }
}
```

For a rehearsal, replace the registry with your loopback endpoint. Commit this configuration and the public policy. `policyFile` is relative to the configuration file; `keyFileEnvironment` names an environment variable containing the private-key path, never the key itself.

### Reproduce and publish

From the committed source project, create a new candidate:

```sh
lean-bridge publish --project . --target npm --dry-run \
  --output build/npm-release-gate
```

The dry run builds two independent copies, compares their bytes, and binds the registry, tag, access level, authentication mode, and public signer policy into the version-two manifest. It reads no registry credentials or private key and performs no registry upload.

Both copies must build in Docker or Nix. With `LEAN_BRIDGE_BUILD_BACKEND=host`, the dry run stops with `host-build-not-publishable` before it checks out or builds anything. The reproducibility report records how each copy was built, and `publish` refuses a manifest whose report does not show two Docker or Nix builds, including one from a dry run made before this check. Host builds remain available for local work.

Review the candidate. For token mode, supply `NPM_TOKEN` through your secret manager and export `COMPONENT_SIGNING_KEY_FILE`. Then execute the same manifest from the project directory:

```sh
lean-bridge publish --manifest build/npm-release-gate/publish-manifest.json
```

The publisher signs the authorization, verifies the runtime dependency, uploads the approved component tarball, and downloads it to confirm its hash. It records `registry-transaction.json` and a signed `release-receipt.json`. Run the same command to resume an interrupted transaction; an already completed transaction is checked without another upload or changes to its signed state.

Changing the destination or signing policy requires a new dry run. Project `.npmrc` files, ambient npm configuration, lifecycle scripts, and default tags cannot override the manifest. These author publications do not require Lean Bridge's internal production-release approvals.

### GitHub trusted publishing

Set `authMode` to `oidc` before creating the candidate. Configure the package's npm trusted publisher for the exact GitHub repository and workflow. The publisher requires Node 22.14.0 or newer, npm 11.5.1 or newer, and GitHub's `id-token: write` permission. Configure each new package after its initial authorized token publication. [npm trusted publishers](https://docs.npmjs.com/trusted-publishers/).

OIDC mode uses the workflow's identity-token endpoint, does not call `npm whoami`, and does not fall back to `NPM_TOKEN`. The Ed25519 receipt-signing key is still required. npm provenance and Lean Bridge's signed receipt are separate records.

## Other package and operator flows

The following recipes cover repository fixtures and direct npm uploads. A direct `npm publish` does not create Lean Bridge's signed transaction records. Publish the reviewed `.tgz`, then download the registry's copy and compare its bytes. [npm publish reference](https://docs.npmjs.com/cli/v11/commands/npm-publish/).

## Choose the package and its owner

Lean Bridge produces three different npm handoffs:

| Build | Package set | Preparation |
| --- | --- | --- |
| Ordinary Lean component | Component plus its exact `@lean-bridge/runtime` dependency | [Local package handoff](local-handoff.md) |
| Universal Alpha fixture | `@lean-bridge/alpha@0.0.0`, including its selected runtime assets | Universal candidate below |
| PHP-Wasm extension | `php-wasm-lean-alpha@0.0.0`, selecting one loading profile | PHP-Wasm subsection below |

The Alpha names identify repository fixtures. They do not grant you publishing rights. Use them only in a registry where you control those coordinates. A public release needs a package name or scope you own, a new version, and regenerated, reviewed package metadata. Never rename an archive or edit its embedded `package.json` after approval.

For an ordinary component, the CLI verifies the centrally published runtime dependency. Do not publish `@lean-bridge/runtime` under a downstream author's credentials.

## Prepare and verify the candidate

For a local Alpha archive, start with the prepared bundle from the [example artifact build instructions](../consume/receive-package.md#build-the-example-artifacts-as-a-maintainer):

```sh
node scripts/build-npm-package.mjs \
  --bundle build/consumer-universal-bundle --output build/publish-npm-package
```

For a universal reproducible candidate, use a clean committed checkout and a new output directory:

```sh
node scripts/lean-bridge.mjs publish --project . --target npm --dry-run \
  --output build/npm-release-gate
npm run verify:release-authorization -- \
  --authorization build/npm-release-gate \
  --candidate build/npm-release-gate/release
```

Select the coordinate, archive path, and SHA-256 from that candidate's manifest. The executor accepts both the universal version-one manifest and the ordinary component's version-two manifest.

The ordinary component flow above supplies signing through CLI configuration. Universal repository releases retain the reviewed integration in [Sandbox release](../contributing/sandbox-release.md#rehearse-a-registry-release) and its project production-approval policy. The manual npm commands below do not create `registry-transaction.json` or a signed `release-receipt.json`.

## Upload to your sandbox

Install Node and npm in the publisher environment. Configure an existing local registry at `http://127.0.0.1:4873/`, with an account allowed to publish the reviewed package. Replace the archive path and coordinate below with their actual values:

```sh
export LEAN_BRIDGE_NPM_REGISTRY=http://127.0.0.1:4873/
export LEAN_BRIDGE_NPM_ARCHIVE=/absolute/path/to/approved-package.tgz
export LEAN_BRIDGE_NPM_COORDINATE=@your-org/your-component@0.1.0
tar -xOf "$LEAN_BRIDGE_NPM_ARCHIVE" package/package.json
sha256sum "$LEAN_BRIDGE_NPM_ARCHIVE"
npm login --registry "$LEAN_BRIDGE_NPM_REGISTRY" --auth-type=legacy
npm whoami --registry "$LEAN_BRIDGE_NPM_REGISTRY"
```

Compare the printed name, version, dependencies, and hash with the reviewed record. Inspect `publishConfig`: its registry and access settings must agree with the selected sandbox. Correct a mismatch upstream and regenerate the candidate. `npm login` saves credentials in npm's user configuration; keep that file outside source control and release artifacts. [npm login](https://docs.npmjs.com/cli/v11/commands/npm-login/), [publishConfig](https://github.com/npm/cli/blob/latest/docs/lib/content/configuring-npm/package-json.md#publishconfig).

The example coordinate is scoped. Run `npm config get @your-org:registry` with your own scope before the dry run. When a scope has a configured registry, npm sends that scope's packages there, and `--registry` does not override the mapping. If the command prints a registry, add `--@your-org:registry="$LEAN_BRIDGE_NPM_REGISTRY"` to every `npm publish`, `npm view`, `npm pack`, and `npm install` command below. The Lean Bridge release adapter passes both flags for the same reason.

First check the proposed upload without writing:

```sh
npm publish "$LEAN_BRIDGE_NPM_ARCHIVE" --dry-run --ignore-scripts \
  --registry "$LEAN_BRIDGE_NPM_REGISTRY" --tag sandbox
```

After the release owner authorizes this sandbox write, upload that same archive:

```sh
npm publish "$LEAN_BRIDGE_NPM_ARCHIVE" --ignore-scripts \
  --registry "$LEAN_BRIDGE_NPM_REGISTRY" --tag sandbox
```

The explicit tag avoids moving `latest`. Apply the access level required by the registry and reviewed package policy. [Production review](../publishing.md#build-and-approve-the-same-artifacts) still governs project releases.

## Publish to the public npm registry

Complete package ownership and the approvals for the release you operate. This repository's governed release also requires its production profile approval. An approved direct upload uses the npm client below; it does not create Lean Bridge's signed transaction records.

Authenticate against the public endpoint with the publisher account, then upload the exact approved archive:

```sh
export LEAN_BRIDGE_NPM_REGISTRY=https://registry.npmjs.org/
npm login --registry "$LEAN_BRIDGE_NPM_REGISTRY"
npm whoami --registry "$LEAN_BRIDGE_NPM_REGISTRY"
npm publish "$LEAN_BRIDGE_NPM_ARCHIVE" --ignore-scripts \
  --registry "$LEAN_BRIDGE_NPM_REGISTRY" --access public --tag latest
```

`--access public` makes this a public package release. A scoped private release must use its separately approved restricted-access policy. Use the approved prerelease tag instead of `latest` for a preview release. Supply any authentication challenge through npm's prompt or the reviewed CI credential provider, not a recorded command containing a secret. Repeat the download and consumer checks below against this public endpoint. [npm access, tags, and authentication options](https://docs.npmjs.com/cli/v11/commands/npm-publish/).

## Download and verify the result

Inspect the exact version and fetch it with a fresh cache:

```sh
npm view "$LEAN_BRIDGE_NPM_COORDINATE" dist.tarball dist.integrity \
  --registry "$LEAN_BRIDGE_NPM_REGISTRY" --json
mkdir -p build
LEAN_BRIDGE_NPM_CHECK_DIR=$(mktemp -d "$(pwd)/build/npm-registry-check.XXXXXX")
npm pack "$LEAN_BRIDGE_NPM_COORDINATE" --ignore-scripts \
  --registry "$LEAN_BRIDGE_NPM_REGISTRY" \
  --cache "$LEAN_BRIDGE_NPM_CHECK_DIR/cache" \
  --pack-destination "$LEAN_BRIDGE_NPM_CHECK_DIR" --json \
  > "$LEAN_BRIDGE_NPM_CHECK_DIR/download.json"
LEAN_BRIDGE_NPM_DOWNLOADED="$LEAN_BRIDGE_NPM_CHECK_DIR/$(node -p \
  'require(process.argv[1])[0].filename' "$LEAN_BRIDGE_NPM_CHECK_DIR/download.json")"
cmp "$LEAN_BRIDGE_NPM_ARCHIVE" "$LEAN_BRIDGE_NPM_DOWNLOADED"
sha256sum "$LEAN_BRIDGE_NPM_ARCHIVE" "$LEAN_BRIDGE_NPM_DOWNLOADED"
```

`cmp` must exit successfully. `npm pack` fetches a named registry package into the chosen directory; passing the coordinate here avoids repacking your source tree. Keep the metadata, archive hash, registry endpoint, and consumer result with the release record. [npm view](https://docs.npmjs.com/cli/v11/commands/npm-view/), [npm pack](https://docs.npmjs.com/cli/v11/commands/npm-pack/).

In a fresh application directory, install the exact coordinate with `npm install --ignore-scripts --registry "$LEAN_BRIDGE_NPM_REGISTRY" "$LEAN_BRIDGE_NPM_COORDINATE"`. Select the consumer check for the package you published:

- For the ordinary `onboarding-small` component, npm installs its exact runtime dependency automatically. Run the [JavaScript and TypeScript example](../javascript-typescript.md).
- For `php-wasm-lean-alpha`, run the [PHP-Wasm example](../php.md#php-wasm) with the selected loading profile.
- For the universal `@lean-bridge/alpha` fixture, run this `Box` check from the clean installation directory. It prints `42` and releases the resource:

```sh
node --input-type=module -e '
import { Box } from "@lean-bridge/alpha";
const box = new Box(42);
try {
  if (box.read() !== 42) throw new Error("Unexpected Alpha result");
  console.log(box.read());
} finally {
  box.dispose();
}
'
```

Use the actual package name and exports for a renamed component. If the integration produced a signed release receipt, also verify the downloaded archives through [Use a prepared release](../consume/receive-package.md#authenticate-a-signed-archive).

## Publish the PHP-Wasm profile

Follow [Build and publish PHP packages](php.md#php-wasm-with-npm) for PHP-Wasm's package inputs, profile selection, npm archive preparation, and consumer verification.

## Recover a failed upload

After an uncertain response, inspect and download the coordinate before retrying. Matching bytes establish that the upload arrived; different bytes require an incident review or a new version. npm does not permit reusing a published name/version pair. An approved corrective release can deprecate a bad version, but deprecation does not replace its bytes. [npm version immutability](https://docs.npmjs.com/cli/v11/commands/npm-publish/), [npm deprecate](https://docs.npmjs.com/cli/v11/commands/npm-deprecate/).

For a signed Lean Bridge transaction, preserve the manifest and transaction record and follow [transaction recovery](../contributing/production-release.md#recover-an-interrupted-release). Return to [Publishing](../publishing.md) for the shared approval and handoff flow.

### Publish npm packages

The package-manager recipe above remains available at this address. Return to [target selection](../publishing.md) or [consumer installation](../consume.md).
