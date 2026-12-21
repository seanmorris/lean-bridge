# Build and publish Rust packages

Build an ordinary Lake project with `--target cargo` to produce a typed Rust crate with compiled native libraries. Consumers use Cargo without Lean or handwritten FFI. Resource-containing values require the explicit ownership contract described below.

For ordinary-source builds, declare the library's [description, authors, and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

Lean Bridge creates a deterministic `.crate` for direct installation. Cargo's publishing command creates another archive from a source directory before uploading it. It has no option that uploads an existing `.crate` unchanged. A Cargo CLI publication therefore needs its own reviewed archive and verification record. [cargo publish](https://doc.rust-lang.org/cargo/commands/cargo-publish.html).

## Build an ordinary Lean project

Install the [C author toolchain](c.md#build-an-ordinary-lean-project), Rust 1.90 or newer, and Cargo. Set `LEAN_BRIDGE_RUSTC` and `LEAN_BRIDGE_CARGO` only if the tools are not on `PATH`. The production target is Linux x86-64 with glibc 2.38 or newer.

Configure the source exports and Cargo coordinates in the project's `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Cedar"],
  "exports": ["Cedar.echo_u32", "Cedar.echo_nat", "Cedar.echo_text", "Cedar.array_u32"],
  "targets": { "cargo": { "name": "cedar-api", "version": "2.0.0-rc.1" } }
}
```

Use your own modules, exports, and package coordinate. Build into a new directory:

```sh
lean-bridge build --project ./cedar --target cargo --output ./release-cargo
```

The build compiles Lean and its C adapter, checks the generated Rust with a pinned dependency lock, then archives those files without further compiler access. `release-cargo/archives/cedar-api-2.0.0-rc.1.crate` contains Rust sources, native libraries, licenses, source identities, and package receipts. Repeat `--target c`, `--target nuget`, or another supported ordinary target to share the native compilation. Name and version come from the export configuration, not an archive rename.

The crate retains the library's and captured Lake dependencies' [source notices](../publishing.md#retain-library-and-dependency-licenses). Set [shared license terms](../publishing.md#declare-license-terms) in `package.license` to populate Cargo's `license` field. Without a declaration, the field remains unset; it never borrows Lean Bridge's MIT license.

This path supports pure copied primitives, nested arrays and Lists, copied records, tagged variants, options, results, binary products, and finite recursive values. Synchronous callbacks and returned closures accept those copied values, including recursive trees. Rust receives typed `FnMut` callbacks returning `Result` and owned `LeanClosure` values with automatic `Drop` cleanup. Resource-containing aggregates use the [ownership profile](#export-resource-containing-values). This copied profile has no asynchronous operations; see [export a task or pull stream](#export-a-task-or-pull-stream). The crate pins `num-bigint` and `sha2`; Cargo resolves them normally, so author checks need network access or a populated Cargo cache. The native libraries are embedded in downstream executables. See [ordinary Rust consumption](../consume/rust.md#ordinary-project-packages), [copied-value acceptance](../evidence/native-rust-20260915.md) and [callable acceptance](../evidence/rust-callables-20260919.md).

Authenticate and distribute the original archive through your controlled release channel. For a registry upload, follow the separate Cargo review below with your crate's coordinates. The preparation commands preserve the supplied lockfile and handle Alpha's optional `.cargo_vcs_info.json`. The unsigned native receipts are not universal transaction authorizations. Check the registry's package size limit before selecting this delivery method: the crate includes a full Lean runtime.

## Export synchronous IO

Select your `IO`, `EIO`, or `BaseIO` functions in `exports` and [declare their native OS access](../lean/export-decisions.md#declare-native-os-access).
Build with `--target cargo`. The `native-rust-io-v1` component depends on
the exact shared runtime **without its async feature**. Cargo installs the
runtime automatically; a synchronous-only consumer does not compile the
reactor. Use the same verified runtime archive when multiple components
need it. A real task component enables async on that same version. See
[calling synchronous IO](../consume/rust.md#call-synchronous-io).

To publish a synchronous iterator, select its Lean factory and name
`open`, `next`, and `close` under `iterators`. The [Dials example](../../tests/fixtures/native-immediate-cursor/Dials.lean)
returns an immediate `Option` from the pull function and writes a file
in its `BaseIO Unit` finalizer, so it needs the filesystem grant.
Set your Cargo coordinates under `targets.cargo`. The generated cursor uses
the standard `Iterator` trait without the runtime's async feature.

## Import application-owned Rust objects

Point `hostImports` in `lean-bridge.exports.json` at the host declarations. For each imported type, include `rust` in its host targets and declare how object identity works. For a borrowed member result, name its receiver or parameter anchor. Import `LeanBridge.Host.Rust` in Lean and use the generated types and members directly:

```lean
import LeanBridge.Host.Rust
open LeanBridge.Host.Rust

def readMeter (box : Box) : IO UInt32 := box.read
```

Select the Lean wrapper functions to export and build with `--target cargo`. You can also supply a reviewed binding IR instead of an export list. The build checks it against the compiled declarations before it writes a package-set receipt. See the [example publisher](../../tests/helpers/rust-host-publish.mjs) for both routes.

Distribute both archives in the receipt: the component and its exact `lean-bridge-task-runtime` dependency. Compatible components share the runtime; the `host-objects` feature does not enable async. A worker may carry an imported object, or pass it to a retained callback on the binding thread. Calling a Rust member directly from worker code is rejected at build time. The downstream application [binds its own Rust types](../consume/rust.md#let-lean-call-your-rust-objects). The [installed-package evidence](../evidence/rust-host-packages-20261125.md) records the releases and consumer checks. To expose a task or pull stream on the same binding, select its Lean declaration in `taskExports` or `asyncIterators`. The generated crate enables async delivery automatically. The [installed worker test](../evidence/static-host-workers-20261125.md#installed-rust-futures-and-streams) covers both source routes. Use `taskIOErrors` when a terminal `Except IO.Error` is a task failure rather than a returned value.

### Export a record containing an imported object

Use an ordinary Lean structure in the signature of a synchronous `IO` export.
For example, a structure can have fields of types `Box`, `ByteArray`, `Nat`,
and another `Box`. No Rust layout or field offsets belong in your Lean source.
The build uses the elaborated constructor and projections on both author
routes. A reviewed contract with a different field order is rejected.
This covers flat records of imported objects and primitives as arguments and
results; it does not enable record-shaped `EIO` failures or task results.
See [how a Rust application constructs the record](../consume/rust.md#pass-a-record-containing-your-rust-objects).

### Export a returned function on an object binding

Export a synchronous factory with a type such as
`Box → IO (UInt32 → IO UInt32)` through the normal `exports` list.
The inner function can capture an imported Rust object and call its members
on later invocations. Its argument and result must each be a supported
primitive or a declared host object. Do not put the factory in `taskExports`:
calling the returned function runs its Lean IO body synchronously.
Declare any required native effects, including those used only inside that
body. See [how callers use the lease](../consume/rust.md#call-a-function-returned-by-lean).

## Export a task or pull stream

If the Lean code uses files, environment variables, or other OS facilities,
[declare its native OS access](../lean/export-decisions.md#declare-native-os-access).
Scheduling a task or waiting for its result does not require a grant.

For a Linux x86-64 task release, select Lean declarations by name in `lean-bridge.exports.json`, then run your normal `--target cargo` build:

```json
{
  "schemaVersion": 1,
  "modules": ["Pulse"],
  "taskExports": ["Pulse.bytes"],
  "asyncIterators": [{"open": "Pulse.series", "next": "Pulse.next", "close": "Pulse.close"}],
  "targets": {"cargo": {"name": "pulse", "version": "1.0.0"}}
}
```

The build checks the exports against fresh Lean interfaces. `taskExports` must return real Lean tasks. A cursor's next operation must produce a task with explicit exhaustion; its close operation must accept that cursor and return `BaseIO Unit`. To carry application-owned heap resources directly in arguments, results or typed failures, also list their fully qualified Lean names in `resources`. The independent reviewed route uses the same checks.

The `native-rust-task-v1` receipt names **two crates**. The component contains its compiled adapter and public Rust functions. The runtime contains the shared Lean libraries and executor integration; its exact version identifies those bytes and the Rust support code. Verify the full receipt. Before publishing your component, check that the registry already has the exact `lean-bridge-task-runtime` version. Only the crate's authorized maintainers should upload that dependency. If it is missing, coordinate with them or distribute the prepared archives together.

The generated dependency uses Cargo's default registry. If you repackage for a private registry, set the runtime dependency's `registry` explicitly and verify the resulting archives and dependency resolution. An offline [Cargo directory source](https://doc.rust-lang.org/cargo/reference/source-replacement.html#directory-sources) can instead supply the two original checked archives and their ordinary dependencies. The [consumer walkthrough](../consume/rust.md#await-a-task-or-pull-a-stream) shows the resulting API.

If Cargo repackages the runtime, its registry checksum can differ from the prepared archive's checksum. Verify the downloaded runtime against the separately approved publication archive first. In a **separate publishing directory**, resolve the component lockfile against that registry runtime and review the lockfile diff before packaging the component. Keep the original handoff and its receipt unchanged.

### Export a callback-taking task

For a standalone task, use `taskCallbackPolicies` to allow a parameter
one invocation instead of the default repeated calls:

```json
{"taskCallbackPolicies":[{"declaration":"Budget.probe","parameter":"f","invocation":"once"}]}
```

Use the Lean parameter name. The first invocation spends the allowance even
if the callback returns an error. The ordinary and reviewed source routes
check the same policy. Host-object bindings do not yet accept this option.

Select a declaration such as `Retained.repeatCall (s : String) (f : String → IO String) : BaseIO (Task (Except IO.Error String))` in `taskExports`. To treat that particular task's outer `Except IO.Error` as a terminal failure, also list the declaration in `taskIOErrors`. A normal returned `Except ε α` is a value; the build does not infer an exception convention from its name. Callback parameters must have the actual Lean type `α → IO β` with supported copied scalar arguments and replies.

The installed component generates the Rust closure signature, schedules the factory off the owner thread, and delivers the result through the executor. Neither the publisher nor the consumer supplies FFI or polling glue. See [the Rust callback example](../consume/rust.md#pass-a-callback-to-a-lean-task).

Selecting `taskIOErrors` on a declaration **without** a callback only changes how the terminal result is decoded. Its factory still runs at the call site, its normal Rust `Task<T>` is unchanged, and it allocates no callback queue.

## Export arrays and records

Select concrete exports using `Array T` and acyclic Lean structures in the shared
configuration. Both source paths support all nineteen primitives, nested arrays
and records, including empty and single-field structures. The compiler checks
the source constructors and accessors before generating the Rust adapter.

Inputs borrow slices and structs; results own vectors and named structs.
Generated structs derive `Clone`, `Debug`, and `PartialEq`, preserving nested
value equality with Rust's floating-point semantics. Invalid fields and missing
borrows fail compilation. The existing 32-level schema bound and 16 MiB
accounting budgets apply. See the [consumer example](../consume/rust.md#arrays-and-records).
The [installed collection record](../evidence/rust-collections-20260922.md) covers
original crates, offline dependency resolution, source-free execution, and failure cleanup.

## Export options, results, and products

Ordinary-source and reviewed-IR builds compile `Option`, `Except` and nested binary `Prod` values, including mixtures with all nineteen primitives, arrays, Lists, and acyclic record fields. Consumers use Rust `Option<T>`, `Result<T, E>`, and `(A, B)` without native declarations. Inputs borrow the container; results own their copied data. The function's outer `Result<_, Error>` reports bridge failures separately from a Lean `Except` value.

Use concrete signatures and select the exports in `lean-bridge.exports.json`. A [reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract) receives the same fresh compiler checks. See the [consumer example](../consume/rust.md#options-results-and-products) and [installed crate evidence](../evidence/rust-compounds-20260920.md). Acyclic compounds can be callback and closure payloads, but cannot contain resource or callback identities.

## Export copied Lists

Export concrete `List` parameters, results and record fields through the shared
configuration. No Cargo-specific type annotation is needed. Rust inputs borrow
slices; outputs and record fields use owned vectors. Lists can nest with the
other supported copied types within the existing 32-level and 16 MiB limits.
They retain a distinct contract identity from Arrays. The generated adapter
handles native cleanup on conversion failure and panic unwinding.

See the [consumer example](../consume/rust.md#lists) and
[installed crate checks](../evidence/rust-lists-20260920.md). Lists can also be
callback and closure payloads. Combined packages require every selected target
to accept the same API.

## Export named copied aliases

Use concrete `abbrev` declarations or type-valued `def` declarations in your
selected signatures. The compiler preserves their names and targets, and a
reviewed contract must match them. Cargo packages export `pub type` declarations
for supported copied primitives, containers, and records, including alias chains.
Generated names cannot collide with Rust types, public exports, or runtime
helpers. Alias inputs keep the target's borrowing rules; results own their data.

No Cargo-specific alias configuration is needed. See the
[consumer example](../consume/rust.md#named-aliases) and
[installed crate checks](../evidence/rust-aliases-20260921.md). Recursive targets
use the graph profile below. Acyclic aliases can be callback and closure payloads;
identity-bearing aggregates require explicit ownership. All selected targets must
accept an alias's complete type graph.

## Export copied tagged variants

Select functions over concrete, non-recursive Lean inductives in your ordinary
export configuration or independently reviewed contract. No numeric tag mapping
or Rust-specific variant configuration is needed. The compiler records the
constructors and payload types; generated Lean helpers construct and inspect
values without exposing compiler object layouts.

Cargo packages export named Rust enums with unit cases or named payload fields.
Generated constructor names use PascalCase and fields use snake_case. Reserved
words gain a trailing underscore; collisions fail before native compilation.
Inputs borrow their enum; returned values own independent copies. Use the
[consumer example](../consume/rust.md#tagged-variants) and
[installed acceptance record](../evidence/rust-variants-20260921.md).

Payloads may contain all nineteen primitives and supported copied containers,
records, and other non-recursive variants. Generic, indexed, recursive,
proof-bearing, callable, and identity-bearing payloads are not admitted by this
profile. Native multi-target variant builds currently admit C, C++, Python,
Rust, .NET, Java, Kotlin, Ruby, and Perl when every selected target accepts the complete API.
Other targets retain their own admission checks.

## Export recursive copied values

Select concrete recursive exports in the shared configuration or an independently
reviewed contract, then build with `--target cargo`. The build chooses the graph
adapter automatically. It produces named Rust enums and structs, using `Box`
for recursive or oversized fields and native `Vec`, `Option`, `Result`, and tuples
for their containers. Transparent aliases keep their public names.

Cargo-only graph builds need the native C compiler but do not require a public
C package, GMP, or Boost. Other copied-value targets can join when every selected
target accepts the complete API. Synchronous recursive callbacks use the
callable graph adapter below. Resources, asynchronous operations, open generics,
dependent types, and proof-bearing payloads are not part of this copied profile.

The graph limit is depth 128, 262,144 visited nodes, 16 MiB of accounted native
copy storage, and a separate 16 MiB Rust conversion-storage budget per call.
These budgets cover inputs and output; they do not bound Lean working memory.
The prepared crate embeds authenticated libraries and loads the shared runtime
automatically. See the [consumer example](../consume/rust.md#recursive-values)
and [installed-package evidence](../evidence/rust-recursive-packages-20260923.md).

## Export callbacks and closures

Add concrete callable exports to your Lean module:

```lean
namespace Callables
def callUInt32 (value : UInt32) (callback : UInt32 → UInt32) := callback value
def makeString (captured : String) : Bool → String → String :=
  fun useCaptured value => if useCaptured then captured else value
end Callables
```

Select those exports in `lean-bridge.exports.json`, set `"arities": { "Callables.makeString": 1 }`, and choose your package's `targets.cargo.name` and `version`. The arity leaves the final two arguments in the returned closure. Build with `--target cargo`. The [consumer example](../consume/rust.md#callbacks-and-returned-lean-closures) uses these two functions.

For a [reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract), the outer signature determines the arity; omit configuration `arities`. Primitive callbacks require repeated invocation, same-agent re-entry, deferred self-disposal, synchronous value delivery, and the native callback failure policy. Host arguments borrow the call, while returned closures own explicit leases. Both source paths receive fresh Lean compiler checks before linking.

You can combine Cargo with other native targets when every selected target accepts the API and export configuration. All native profiles support primitive callables; compound values have a narrower target set. Consumers need no native declarations or Lean toolchain; Cargo compiles only Rust and links the packaged libraries.

### Structured callback values

Use the same export configuration for acyclic copied callable payloads:

```lean
namespace Structured
def callArray (values : Array (Option String))
    (callback : Array (Option String) → Array (Option String)) := callback values
def makeArray (captured : Array (Option String)) :
    Bool → Array (Option String) → Array (Option String) :=
  fun useCaptured values => if useCaptured then captured else values
end Structured
```

Select `Structured.callArray` and `Structured.makeArray`, and set
`"arities": { "Structured.makeArray": 1 }` for an ordinary-source build. A reviewed
contract records that boundary instead. Arrays, Lists, options, results, products,
acyclic records, variants and aliases share the copied-value mappings described
above. Rust callbacks own their arguments; returned closures borrow call inputs.
See the [consumer example](../consume/rust.md#structured-callback-values).
The [installed checks](../evidence/rust-structured-callables-20260924.md) compile
that example from both prepared package paths without author sources or Lean.

Structured callable builds can combine `cargo`, `c`, and `cpp`. Every selected
target must admit the API. Identity-bearing copied fields, higher-order callbacks, and asynchronous delivery are not part of this callable profile; see [export resource-containing values](#export-resource-containing-values) and [export a callback-taking task](#export-a-callback-taking-task).

## Export recursive callbacks and closures

Use concrete recursive types in callback signatures and captured values:

```lean
namespace Structured
inductive Tree where
  | leaf (value : Nat)
  | branch (children : Array Tree)

def callRecursive (value : Tree) (callback : Tree → Tree) := callback value

def makeRecursive (captured : Tree) : Bool → Tree → Tree :=
  fun selected value => if selected then captured else value
end Structured
```

Select `Structured.callRecursive` and `Structured.makeRecursive` in
`lean-bridge.exports.json`, set `"arities": { "Structured.makeRecursive": 1 }`,
and build with `--target cargo`. A reviewed contract records the outer arity
instead, so omit `arities` from that build's configuration. The compiler checks
the full recursive and callable signatures before generating Rust or C.

Cargo-only builds produce one crate with embedded native libraries. No public
C package, GMP, or Boost dependency is needed. Recursive callable APIs can also
target `c`, `cpp`, `pypi`, `rubygems`, `nuget`, `maven`, `cpan`, `php-native`, and `wit-wasi`; each selected target must accept the complete API.
Consumer Cargo builds compile Rust and link the prepared libraries without Lean
or C source compilation. Runtime loading is automatic.

Rust borrows exported copied inputs and gives callbacks owned copies. Returned
`LeanClosure` values own their captures, invoke on their creating thread, and
release with `close()` or `Drop`. The graph uses depth 128, 262,144 visited nodes,
16 MiB native-copy, and separate Rust conversion-storage budgets per call.
Same-thread native reentry is bounded to 64 calls; closures share 4,096 identity
slots. Resource or callable identities inside copied fields and asynchronous callbacks are not part of this recursive profile; see [export resource-containing values](#export-resource-containing-values) and [export a callback-taking task](#export-a-callback-taking-task).

See the [consumer example](../consume/rust.md#recursive-callback-values) and
[installed acceptance](../evidence/rust-recursive-callables-20260925.md).

## Export resource-containing values

Declare the resource types and the lifetime policy for aggregates containing
them. For the `Owned` acceptance module, the following configuration produces
the consumer API shown under [resource-containing values](../consume/rust.md#resource-containing-values):

```json
{
  "schemaVersion": 1,
  "modules": ["Owned"],
  "resources": ["Owned.Ticket"],
  "ownedAggregates": {
    "ownership": "lease",
    "disposal": "required",
    "fallback": "queued-finalizer",
    "cycles": "reject"
  },
  "exports": ["Owned.newTicket", "Owned.serial", "Owned.bundle", "Owned.callbackRecord"],
  "targets": { "cargo": { "name": "owned-values", "version": "1.2.3" } }
}
```

Use your own module, resource names, exports, and package coordinates. Build with
`lean-bridge build --project ./owned --target cargo --output ./release-owned`.
The compiler checks the resource definitions and all aggregate and callable
signatures. Independently reviewed version-4 contracts receive the same fresh
compiler checks. Missing ownership policies fail before native compilation.

This profile requires the C author toolchain and Rust 1.90 or newer. The build
compiles and bundles GMP 6.3.0, including its license and corresponding source.
Cargo-only builds do not need Boost or a public C package. A combined
`--target c --target cpp --target cargo` build shares one native component and
owned-value adapter. Each selected target must accept the complete contract.

Generated records and enums use native Rust containers, transparent aliases, and
`Box` fields for recursion. Resource leaves keep checked leases, including in
callback arguments and returned closures. The Rust compiler rejects mismatched
resource types, sending or sharing resource wrappers between threads, and
callbacks missing required typed recovery. Runtime checks reject expired
borrows and post-fork calls. Input transfer requires the explicit contracts below.
Borrowed results use the [input-anchor contract](#anchor-a-result-to-an-input).
This ownership profile does not deliver results asynchronously; see [export a task or pull stream](#export-a-task-or-pull-stream).

The adapter enforces depth 128, 262,144 visits, and separate 16 MiB Rust/native
accounting budgets. Each package binds its generated types, lifetime rules,
C/GMP ABI assertions, and native libraries to the compiler-derived contract.
Packaging rechecks these inputs before creating the archive. Consumers need
neither Lean nor GMP installed and supply no native linker configuration.

## Transfer input ownership

Use the [shared export-contract syntax](../lean/existing-package.md#declare-export-contracts)
to select `ownership: "transfer"` for a resource-containing parameter. The
[C author example](c.md#transfer-input-ownership) shows the full configuration.
Keep `resources` and `ownedAggregates`, and set the Cargo coordinate under
`targets.cargo`. Ordinary-source and independently reviewed APIs receive fresh
Lean type checks before generating consuming calls.

Rust consumers pass an explicit mutable reference. The bridge validates every
input and prepares all native snapshots before handoff. It then consumes the
represented resource leases together, so aliases observe closed inputs during
callback reentry. Independent retains survive. Errors after handoff do not
restore inputs. See the [complete consumer example](../consume/rust.md#transferred-inputs).

Transfer-enabled crates use `owned-rust-v2`. Their Rust ownership contract is
version 2; compiled Rust and package receipts use version 3. The shared C adapter
uses version 4 and records its input-transfer contract. Packaging regenerates
the expected signatures and ownership rules before accepting these receipts.
Packages without transfers keep their existing versions and API.

A combined transfer build can select C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI.
It accepts these contracts only when every selected target is in that list. No registry publication is part of
the build command.

## Anchor a result to an input

Declare `ownership: "borrow"` and a parameter lifetime in the
[shared export contracts](../lean/existing-package.md#declare-export-contracts).
The [C author example](c.md#anchor-a-result-to-an-input) shows the result declaration.
Keep `resources`, `ownedAggregates`, and the Cargo package coordinate. The compiler
checks the selected parameter against the Lean signature on both source paths.

Cargo packages with anchored results return resource-containing values as
`Value<T>`. They keep original owners for empty constructors as well as populated
values. Consumers use checked `get()` access and explicit `retain()` or
`copy_value()` for independent ownership. Consuming calls take `&mut Value<T>`
and expire that owner's borrowed descendants. See the [consumer example](../consume/rust.md#borrowed-results).

These crates use `owned-rust-v3`, Rust ownership contract version 3, and compiled
Rust/package receipts version 4. The shared C adapter uses version 5 and binds
the compiler-derived result-anchor contract. Packaging regenerates the native
and Rust sources before accepting an archive. Every target in a combined build
must accept the complete ownership contract.

## Anchor a callback result to an argument

Declare the borrowed result inside the callable contract. Anchor indices count
the callback's own runtime parameters, excluding its closure and any enclosing
export's arguments. For `makeRecord : Bundle → Bool → Bundle → Bundle`, export
one argument and describe the returned closure's result:

```json
{
  "arities": { "Owned.makeRecord": 1 },
  "contracts": {
    "Owned.makeRecord": {
      "result": {
        "ownership": "lease",
        "lifetime": { "scope": "explicit", "anchor": null },
        "callable": {
          "result": {
            "ownership": "borrow",
            "lifetime": { "scope": "parameter", "anchor": "arg1" }
          }
        }
      }
    }
  }
}
```

Merge these entries into the package's existing configuration. Keep its module,
export, resource, and owned-aggregate declarations. `arg1` selects the closure's
`Bundle` argument after its `Bool` argument. Rust callers supply `&Value<Bundle>`;
the returned value expires with that argument's original owner, even if Lean
returns the captured bundle. Both ordinary source and reviewed contracts receive
fresh compiler checks.

Host callback results use the same nested `callable.result` declaration on the
callback parameter. Rust accepts the exact raw reply or its `Value<T>` owner,
validates it, and copies it before the callback's argument borrows expire.
Recovery values follow the same rule. Returned Lean closures can be passed back
as callable arguments. See the [consumer example](../consume/rust.md#borrowed-callback-results).

These crates use `owned-rust-v5`, Rust ownership contract version 5, and compiled
Rust/package receipts version 6. The native model records the callback-local
anchor separately from export anchors, receivers, and transfers. Packaging
regenerates the source and ownership contracts before accepting the archive.
The producer API can omit host callback support while preserving returned
closure owners and independent `retain()` copies. The CLI enables host callbacks.
Every target in a combined build must accept the complete contract.

## Export methods and properties

Use the [shared receiver configuration](c.md#export-methods-and-properties) to
select a Lean function's first runtime argument as a method or property receiver.
The receiver must be a named resource, owned record, or owned variant. Properties
take no remaining arguments. Declare a receiver-bound result with
`"lifetime": { "scope": "receiver", "anchor": "receiver" }`; use the remaining
parameter's original argument index to anchor a result elsewhere.

Rust emits snake-case methods on `Value<T>` and zero-argument property accessors.
Consuming receivers take `&mut self`; other receivers take `&self`. Methods cannot
replace the ownership API's `close`, `get`, `is_closed`, `retain`, `try_equal`,
`same_identity`, `call`, or internal owner-access helpers. Copied fields remain
ordinary fields. See the [consumer example](../consume/rust.md#methods-and-properties).

Receiver crates use `owned-rust-v4`, Rust ownership contract version 4, and
compiled Rust/package receipts version 5. The shared C adapter uses version 6
and authenticates both receiver and result-anchor descriptors. Receivers also
work in resource-only APIs with no aggregate, callback, or borrowed-result
capability. C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI may
share a receiver build.

## Package identity and publisher prerequisites

The Alpha fixture uses crate `lean_bridge_alpha@0.0.0` and Rust edition 2021. Its native libraries target Linux x86-64 with glibc 2.38 or newer. Build and run consumer checks on that platform.

Use the fixture coordinate only in a registry you control. For crates.io, establish ownership of the intended name and select an unused version. Ordinary source builds set these in `targets.cargo`. For Alpha, regenerate the canonical package mapping and artifacts through a reviewed build change. Changing only the tarball filename does not change the crate identity.

Choose either an operator-controlled Cargo registry with a publishing API or crates.io. A static crate download directory alone is not a Cargo registry. Cargo needs an index and its associated API and download configuration. [Alternate registries](https://doc.rust-lang.org/cargo/reference/registries.html), [registry index format](https://doc.rust-lang.org/cargo/reference/registry-index.html).

## Build and verify the Lean Bridge archive

For the separate Alpha fixture, prepare the native universal bundle using the [example artifact build instructions](../consume/receive-package.md#build-the-example-artifacts-as-a-maintainer), then create the Cargo projection in a new directory:

```sh
node scripts/build-cargo-package.mjs \
  --bundle build/consumer-universal-bundle --output build/publish-cargo-package
```

For a reproducible universal candidate, use a clean committed checkout:

```sh
node scripts/lean-bridge.mjs publish --project . --target cargo --dry-run \
  --output build/cargo-release-gate
npm run verify:release-authorization -- \
  --authorization build/cargo-release-gate \
  --candidate build/cargo-release-gate/release
```

The stock CLI has no Cargo registry adapter. Its universal manifest authorizes the original Lean Bridge archive, not a later Cargo repack. A maintained adapter would need to implement the registry's [publish API](https://doc.rust-lang.org/cargo/reference/registry-web-api.html), preserve the authorized archive bytes, and verify the resulting registry checksum through the transaction layer. That integration is not supplied here.

If you need to distribute the original approved archive now, give consumers the exact file through a [local handoff](local-handoff.md) or controlled artifact store and use the [Rust vendor-install recipe](../consume/rust.md).

## Prepare a separate Cargo publisher source

For an operator-approved Cargo CLI release, authenticate the original archive first, then extract a copy into a new review directory. Set the path and exact coordinates from your prepared release:

```sh
export LEAN_BRIDGE_CARGO_ARCHIVE=/absolute/path/to/cedar-api-2.0.0-rc.1.crate
export LEAN_BRIDGE_CARGO_NAME=cedar-api
export LEAN_BRIDGE_CARGO_VERSION=2.0.0-rc.1
export LEAN_BRIDGE_CARGO_REGISTRY=lean_sandbox
export LEAN_BRIDGE_CARGO_REVIEW="$(pwd)/build/cargo-publisher-review"
```

For the Alpha fixture, use its archive path, `lean_bridge_alpha`, and `0.0.0` instead. Run the remaining snippets in the same Bash session:

```sh
set -euo pipefail
mkdir -p build
mkdir "$LEAN_BRIDGE_CARGO_REVIEW"
tar -xzf "$LEAN_BRIDGE_CARGO_ARCHIVE" -C "$LEAN_BRIDGE_CARGO_REVIEW"
cd "$LEAN_BRIDGE_CARGO_REVIEW/$LEAN_BRIDGE_CARGO_NAME-$LEAN_BRIDGE_CARGO_VERSION"
if [ -f .cargo_vcs_info.json ]; then
  mv .cargo_vcs_info.json ../original-cargo-vcs-info.json
fi
mkdir .cargo
```

Alpha includes `.cargo_vcs_info.json`; ordinary-source crates do not. Cargo rejects that reserved filename when it appears in the source it is about to package. When present, retain the original beside the extracted source, as above, and let Cargo manage its own archive metadata. Do not alter the approved input archive. This preparation starts a new packaging review.

Create `.cargo/config.toml` in this publisher source, replacing the deliberately invalid example URL with your registry's approved sparse-index URL:

```toml
[registry]
global-credential-providers = ["cargo:token"]

[registries.lean_sandbox]
index = "sparse+https://registry.example.invalid/index/"
credential-provider = "cargo:token"
```

Have the secret provider supply `CARGO_REGISTRIES_LEAN_SANDBOX_TOKEN`. The `cargo:token` provider reads this environment variable; it can also store tokens unencrypted if used with `cargo login`, so keep token files outside the source and release records. An organization can substitute its approved secure credential provider. [Cargo registry authentication](https://doc.rust-lang.org/cargo/reference/registry-authentication.html).

## Package, test, and approve Cargo's output

Run from the extracted publisher source:

```sh
if [ ! -f Cargo.lock ]; then
  cargo generate-lockfile --offline
fi
cargo package --locked --offline --registry "$LEAN_BRIDGE_CARGO_REGISTRY"
cargo publish --dry-run --locked --registry "$LEAN_BRIDGE_CARGO_REGISTRY"
sha256sum "$LEAN_BRIDGE_CARGO_ARCHIVE" \
  "target/package/$LEAN_BRIDGE_CARGO_NAME-$LEAN_BRIDGE_CARGO_VERSION.crate"
cp "target/package/$LEAN_BRIDGE_CARGO_NAME-$LEAN_BRIDGE_CARGO_VERSION.crate" \
  "$LEAN_BRIDGE_CARGO_REVIEW/reviewed-cargo-archive.crate"
```

Ordinary crates keep their supplied lockfile and need its dependencies in the local Cargo cache for this offline check. Alpha has no external Rust dependencies, so its missing lockfile can be generated offline. The publishing dry run may inspect the registry, but does not upload. Keep Cargo's build verification enabled. `--locked` checks dependency resolution; it does not promise equality with Lean Bridge's original archive. Cargo normalizes packaging metadata and includes its lockfile. [cargo package](https://doc.rust-lang.org/cargo/commands/cargo-package.html), [cargo publish options](https://doc.rust-lang.org/cargo/commands/cargo-publish.html).

Install `reviewed-cargo-archive.crate` into a fresh vendor directory and run the complete [Rust consumer](../consume/rust.md). Review the new archive contents, platform requirements, version, and SHA-256. Preserve both the original Lean Bridge hash and the newly approved Cargo hash. The original signed receipt cannot authenticate these changed archive bytes.

## Upload to the sandbox or crates.io

After the operator approves Cargo's archive for the selected sandbox, publish from the unchanged publisher source:

```sh
cargo publish --locked --registry "$LEAN_BRIDGE_CARGO_REGISTRY"
```

This command packages again, so the post-upload byte check remains required. Do not use `--no-verify` or `--allow-dirty` to hide a packaging failure. A successful upload is a manual registry result, not a Lean Bridge signed transaction receipt.

For crates.io, first complete package ownership and [production review](../publishing.md#build-and-approve-the-same-artifacts), including the applicable publisher integration. Supply the authorized production token as `CARGO_REGISTRY_TOKEN`, select the production registry, and repeat the package, consumer, and archive-approval steps in a new review directory for that registry before the write:

```sh
export LEAN_BRIDGE_CARGO_REGISTRY=crates-io
cargo publish --dry-run --locked --registry crates-io
```

Once the crates.io candidate is approved:

```sh
cargo publish --locked --registry crates-io
```

An organization may instead use Cargo's approved credential-provider integration. Verify that the native libraries fit the registry's package limits and that the package metadata describes its Linux platform. The existing repository production approval block cannot be bypassed by switching clients. [Publishing on crates.io](https://doc.rust-lang.org/cargo/reference/publishing.html).

## Verify the published crate and consumer

For crates.io, download the exact published version into a new directory:

```sh
LEAN_BRIDGE_CARGO_CHECK_DIR=$(mktemp -d "$LEAN_BRIDGE_CARGO_REVIEW/download.XXXXXX")
curl --fail --location \
  "https://crates.io/api/v1/crates/$LEAN_BRIDGE_CARGO_NAME/$LEAN_BRIDGE_CARGO_VERSION/download" \
  --output "$LEAN_BRIDGE_CARGO_CHECK_DIR/published.crate"
cmp "$LEAN_BRIDGE_CARGO_REVIEW/reviewed-cargo-archive.crate" \
  "$LEAN_BRIDGE_CARGO_CHECK_DIR/published.crate"
sha256sum "$LEAN_BRIDGE_CARGO_CHECK_DIR/published.crate"
```

For a private registry, use its documented authenticated download mechanism and the exact URL derived from its index's `dl` configuration. Do not assume every registry uses crates.io's path. Compare the download against `reviewed-cargo-archive.crate`, and compare its SHA-256 with the index entry's `cksum`. The [registry index specification](https://doc.rust-lang.org/cargo/reference/registry-index.html) defines these fields.

Then run the [Rust example](../consume/rust.md) in a fresh project with a pinned registry dependency instead of the local path. For the sandbox fixture, use this dependency and the same registry configuration:

```toml
[dependencies]
lean_bridge_alpha = { version = "=0.0.0", registry = "lean_sandbox" }
```

Use the actual approved crate name and version. For crates.io, omit the `registry` field. Resolve the lockfile, then run `cargo run --release --locked`. Alpha's loader requires its installed native files at their build-time location; ordinary crates embed them in the executable. Record the consumer result and registry checksum with the manual publication record.

## Recover an interrupted release

A Cargo publishing timeout may happen while the client waits for the index after an accepted upload. Inspect the registry before repeating the write. Matching downloaded bytes establish success; an occupied coordinate with different bytes requires a new version and review. [Cargo publication sequence](https://doc.rust-lang.org/cargo/commands/cargo-publish.html).

The release owner may approve yanking a broken version after arranging a corrective release. Yanking changes dependency selection; it does not erase downloads or remove the version from existing lockfiles. [cargo yank](https://doc.rust-lang.org/cargo/commands/cargo-yank.html).

Keep any universal candidate record separate from this repackaged release. [Sandbox release](../contributing/sandbox-release.md#rehearse-a-registry-release) and [Publishing](../publishing.md) describe the signed transaction integration needed for the original exact-archive workflow.

### Publish Rust crates

The package-manager recipe above remains available at this address. Return to [target selection](../publishing.md) or [consumer installation](../consume.md).
