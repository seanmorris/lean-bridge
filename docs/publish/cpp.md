# Build and publish C++ packages

Prepare C++20 wrappers, C bindings, native libraries, and CMake metadata, then distribute the original archive through a release page or artifact server.

For ordinary-source builds, declare the library's [description, authors, and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

## Build an ordinary Lean project

Use the [ordinary C/C++ build](c.md#build-an-ordinary-lean-project) with `--target cpp`. For pure exports, select `--target c --target cpp` to produce both archives from one native compilation. For standalone IO, tasks, or streams, select `cpp` alone. The author needs Node 22, Lean 4.32.2, C11 and C++20 compilers, and binutils on Linux x86-64; consumers need only their C++ toolchain and the prepared archive.

For pure exports, the generated namespace follows the source component. A project named `sample` produces `sample.hpp` and functions in `lean_bridge::sample`. Fixed-width integers use exact-width C++ types, `String` becomes `std::string`, and `ByteArray` becomes `std::vector<uint8_t>`. Both `Nat` and `Int` use `boost::multiprecision::cpp_int`; negative `Nat` inputs raise `Error` before Lean runs. Unit parameters use `std::monostate`, and Unit results return `void`.

Packages using `Nat` or `Int` include pinned Boost.Multiprecision and Boost.Config 1.90.0 headers and their Boost Software License. Builds and downstream installs need no Boost download. CMake and pkg-config supply `BOOST_MP_STANDALONE`; use the packaged include path and this same mode throughout your application. The package records dependency sources and file hashes in `share/lean-bridge/boost.json`.

C++ arrays use `std::vector<T>` and records use generated structs with owned fields. Both can nest. `Array Bool` uses `std::vector<bool>`; its packed storage is converted to the C API's individual Boolean values. Empty records use empty C++ structs. The [copied-value rules](c.md#copied-arrays-and-records) define the shared budget and nesting limit.

Records provide defaulted field-by-field `operator==`, including packages with
no tagged variants. Floating-point fields follow C++ equality: NaN is unequal
to itself, and positive and negative zero compare equal. Conversion preserves
their values, including the sign of zero. C/C++ keywords in field names gain a
trailing underscore. See the [Parcel export](c.md#copied-arrays-and-records),
[consumer example](../consume/cpp.md#arrays-and-records) and
[installed collection checks](../evidence/native-collections-20260921.md).

`Option T` uses `std::optional<T>`, including `std::optional<std::monostate>` for `Option Unit` and nested optionals for nested options. `Except E T` uses `Result<T, E>`, an alias for `std::variant<Ok<T>, Err<E>>`. Construct `Ok<T>{value}` or `Err<E>{error}` and read its `value` member with `std::get` or `std::visit`. Products use `std::pair<A, B>` and retain their binary nesting. All three can contain supported primitives, arrays, copied records, and each other, including in synchronous callback signatures. The [installed compound checks](../evidence/native-compounds-20260920.md) cover ordinary-source and reviewed-IR packages.

Concrete copied aliases export source-named `using` declarations for the target's
C++ type. Alias chains and aliases of supported primitives, records, and containers
preserve their compiler-checked identities without adding value wrappers. Public
name collisions fail before packaging. See
[named copied aliases](c.md#named-copied-aliases) for admission rules and
[consumer examples](../consume/cpp.md#named-aliases).

C++ results own their data. Scoped input views keep nested buffers alive through the call. Generated wrappers free intermediate C results on success and exceptions, including allocation failures partway through a nested result. Invalid UTF-8 or an exceeded copy budget raises the generated `Error` with the underlying status and code. C++ allocation failures propagate as `std::bad_alloc`. The [type conversion table](../consume/cpp.md#type-conversions) records installed coverage by position.

Set `targets.cpp.name` and `targets.cpp.version` in `lean-bridge.exports.json` to choose archive coordinates. The package includes the C API, native libraries, matching runtime, CMake, and pkg-config metadata. C++ does not require a separately installed C package or Lean runtime.

## Export synchronous IO

Select your Lean functions in `exports`, [declare their native OS access](../lean/export-decisions.md#declare-native-os-access),
and build with `--target cpp`. Use `nativeEffects: []` for in-memory state.
The `native-cpp-io-v1` archive exposes ordinary C++20 functions. A package
using copied values has no coroutine or dispatcher header. If it returns
nominal resources, it includes the ownership support needed to share leases
with task packages and handle off-thread destruction. See [calling synchronous IO](../consume/cpp.md#call-synchronous-io).

For a synchronous C++ range, declare the factory, the immediate pull, and
the `BaseIO Unit` finalizer under `iterators`. Export the factory; the cursor
type and helper declarations stay private. The C++ package includes the
range and owner-thread cleanup support. Use `asyncIterators` for a pull
that returns a real Lean task. See [the C++ range example](../consume/cpp.md#iterate-without-a-dispatcher).

## Call C++ objects from Lean

The [meter project](../../tests/fixtures/cpp-host-workshop/Workshop.lean)
imports `LeanBridge.Host.Cpp` and calls real C++ methods. Its
[host contract](../../tests/fixtures/cpp-host-workshop/lean-bridge.hosts.json)
describes the nominal type, mutable property, methods, and ownership of
their results. The [export configuration](../../tests/fixtures/cpp-host-workshop/lean-bridge.exports.json)
selects that contract with `hostImports` and names the functions to publish.

Build the package with `lean-bridge build --project . --target cpp --output release-cpp`.
The `native-cpp-host-v1` archive includes a C++20 header, the compiled
libraries, CMake, and pkg-config metadata. Distribute the archive and its
receipt.

The consumer uses the actual class as a template argument: a
constructor uses `std::make_shared`, a method calls the declared member, and
a property calls its named getter or setter. See [the consumer example](../consume/cpp.md#pass-application-objects-to-lean).
The archive records the producing libstdc++ ABI and its header checks
compatibility at compile time.

A plain `IO` entry does not return a future.
A synchronous `IO` function can also take or return a flat public Lean
structure with imported application objects and copied scalar fields. The
generated binding provides a C++ value type with typed getters. The compiler
checks the Lean constructor, projections, field order, and host identities on
both the ordinary and reviewed routes. See the [C++ record example](../consume/cpp.md#keep-c-objects-in-a-lean-record).

To return a task or cursor on the same binding, select it in `taskExports` or
`asyncIterators`. The generated C++20 member returns a future or a pull stream
and the archive includes the dispatcher headers. A Lean worker may carry an
imported object; call its C++ operations in an owner-thread callback, not from
the Lean worker thread. See [awaiting work on an application object](../consume/cpp.md#await-work-on-an-application-object).

When a member returns a borrowed object, set its result ownership to
`borrow` and name the owner: `{ "scope": "receiver", "anchor": "receiver" }`
or `{ "scope": "parameter", "anchor": "dial" }` for an argument named
`dial`. The generated C++ binding checks that the result shares that
owner's control block. Use a lease for a result with an independent owner.
See the [borrowed member example](../../tests/fixtures/cpp-host-anchors/Workshop.lean).

A synchronous factory can return a unary Lean IO function over imported C++
classes or copied scalars. For example, with `Box` from `LeanBridge.Host.Cpp`:

```lean
def reader (meter : Box) : IO (UInt32 → IO UInt32) :=
  pure fun offset => do return (← meter.read) + offset
```

Select the factory in `exports`. The consumer receives a move-only object
with `operator()` and `close()`; no function pointer or scheduler is part
of the interface. A grant for filesystem access is still required if the
returned function reads a file when invoked.

## Export tasks and streams

If the Lean code uses files, environment variables, or other OS facilities,
[declare its native OS access](../lean/export-decisions.md#declare-native-os-access).
Scheduling a task or waiting for its result does not require a grant.

Declare a real Lean `Task` in `taskExports`. For a stream, put its factory,
pull, and close functions in `asyncIterators`. The compiler checks the same
[Lean signatures as the C task profile](c.md#export-tasks-and-pull-streams).
A synchronous `IO` function stays synchronous. Use `targets.cpp.name` and
`targets.cpp.version` for the archive coordinates and build one C++ release:

```sh
lean-bridge build --project ./pulse --target cpp --output ./release-cpp
lean-bridge verify --receipt ./release-cpp/package-set-receipt.json
```

The `native-cpp-task-v1` archive contains a C++20 header, the compiled component,
and its shared runtime. The producer typechecks the public header before
packaging. Supplying a reviewed `.binding-ir.json` does not replace fresh
elaboration. The manifest names the C++ namespace, CMake target, and pkg-config
package. The receipt’s archive digest covers the C++ headers, build metadata,
and native libraries. Packages sharing a coroutine dispatcher should have the
same `cppTaskSupportAbi` in their manifests. ABI 2 keeps its headers and C++
types separate from the older completion-only dispatcher. An archive that
omits the field uses ABI 1. The two can link into the same application, but
their futures run on separate dispatchers.
The [C++ consumer](../consume/cpp.md#await-a-task-or-pull-a-stream)
uses owning C++ values; no application code passes C handles or Lean pointers.

Task and stream payloads can use exact `Nat` and `Int`, fixed-width and
machine-word integers, `Char`, `Bool`, both float widths, `Unit`, strings,
byte arrays, and nested returned `Except`. For exact integers the archive
includes pinned Boost.Multiprecision 1.90.0 headers and their license. It
does not require a GMP installation. Declare a heap resource in `resources`
to expose its move-only C++ class as a direct argument, result, item, or typed
error. Independently built components share that class when the declaring
Lean module, its transitive application imports and the compiler match.
Host callbacks and resources nested inside copied sums are not supported on
this path. The [resource release receipts](../evidence/resource-tasks-20261122.json)
cover cross-package identity, cancellation, and disposal. The [exact-integer receipts](../evidence/exact-task-integers-20261122.json)
cover results, stream items, and typed errors. The [task lifecycle evidence](../evidence/cpp-task-streams-20261122.json)
records which archives, compilers, and consumer builds were tested. It also shows
how to repeat the checks from those archives without rebuilding Lean.

### Export a callback-taking task

A standalone C++ task package accepts the same per-parameter
[`taskCallbackPolicies` setting as C](c.md#export-a-callback-taking-task).
The worker checks the allowance before it queues a host call. A propagated
denial becomes `CallbackAlreadyInvoked` on the future; a new registration of
the same C++ callable has its own allowance. Host-import packages do not
accept this setting.

Select the factory in `taskExports`. A parameter of type `α → IO β` becomes
a synchronous C++ callable retained by the task. Both `α` and `β` must be
copied primitives. `Unit` maps to an empty argument list or a `void` reply;
`Nat` and `Int` use the archive's exact integer type.

For example, an export with type
`(String → IO String) → IO (Task (Except IO.Error String))` can also appear
in `taskIOErrors`. Then an outer `.error` rejects the future; an ordinary
returned `Except` remains a value. The compiler checks that exact shape on
both source routes. A callback-taking factory runs off the owner thread so it
can ask the caller for a value before it returns. Its failures arrive on
await. A factory without callbacks still reports a start failure at the call.
See the [C++ example](../consume/cpp.md#pass-a-callback-to-a-lean-task).

## Copied tagged variants

Export concrete, non-recursive Lean inductives with copied constructor fields.
Lean Bridge emits a named struct for each constructor and a `std::variant` for
the enclosing type. `Signal.data (count : UInt32) (label : String)` becomes
`SignalData{count, label}`. Empty constructors have different types, even when
they have no payload. `Unit` fields remain present as `std::monostate`.

Generated Lean functions construct, identify, and read each branch. The native
adapter does not inspect Lean object tags or constructor offsets. Inputs and
outputs share the 16 MiB copy budget and the 32-level type nesting limit.
Payloads may nest supported copied records and containers. Case and field name
collisions fail during generation; C++ keywords in fields gain a trailing
underscore. Variants can be synchronous callback arguments and results; their
fields cannot retain callback or resource identities. For recursive APIs, see
[recursive copied values](../consume/cpp.md#recursive-copied-values).

Select `--target cpp` for these packages. Add `--target c` for the
[public C/C-GMP representation](c.md#copied-tagged-variants). Combined native
variant builds also admit [Python](pypi.md#export-tagged-variants),
[Rust](cargo.md#export-copied-tagged-variants),
[.NET](nuget.md#export-copied-tagged-variants),
[Java/Kotlin](maven.md#export-copied-tagged-variants),
[Ruby](rubygems.md#export-copied-tagged-variants) and
[Perl](cpan.md#export-copied-tagged-variants) when each selected target accepts
the full API. Native PHP, PHP-Wasm, and WIT/WASI also support copied variants;
structured callback signatures still require support from every selected target.
The C transport included
in a C++ archive is an implementation layer; use the C target for its public API
and GMP integer handling.
See the [consumer example](../consume/cpp.md#tagged-variants) and
[installed evidence](../evidence/cpp-variants-20260921.md).

## Primitive callbacks and returned closures

Ordinary-source and independently reviewed builds support synchronous callbacks and returned Lean closures with all nineteen primitives. Pass a typed lambda or function as a callback; move-only lambdas work too. Arguments are owned C++ values. Return the declared C++ type exactly, including an explicit `cpp_int` result for arithmetic expression templates. A `Unit` callback result is `void`.

Generated trampolines catch C++ exceptions before returning to C and rethrow the original exception once the native call returns. The first failure suppresses later callbacks in the same call. Returned `LeanClosure<Result(Args...)>` values are move-only, provide `call`, `operator()`, `close` and `is_closed`, and release automatically on destruction. Invoke and explicitly close them on their creating thread. Moving them does not transfer thread ownership. Self-close during an active call defers disposal until the call returns.

For an ordinary export that returns a function, set its outer parameter count in `arities`. Reviewed contracts carry that count in their declaration instead. Call-scoped host callbacks must not escape into a retained Lean closure. The adapter rejects expired borrows, calls after close, and post-fork use. Callables share the C adapter's 16 MiB conversion budget, 64-level call nesting limit, and 4,096 live-closure capacity. See the [installed primitive acceptance record](../evidence/cpp-callables-20260919.md).

### Export copied callback payloads

Arrays, Lists, options, results, products, acyclic records, tagged variants, and aliases work in callback and returned-closure signatures on both authoring paths. Declare their Lean types directly. The [structured fixture](../../tests/fixtures/onboarding/structured-callables/Structured.lean) and [C++ consumer example](../consume/cpp.md#structured-callbacks-and-closures) show the generated API.

C++ receives owned values in callbacks and copies the returned value into Lean. Consumers use standard containers and generated value types without C buffers or ownership hooks. Callback and closure results receive the same validation as ordinary arguments, including nonnegative `Nat`, valid UTF-8, and the conversion budget. Acyclic type nesting is limited to 32 levels. Packages containing recursive callback values use the graph conversion limits instead. Copied fields cannot hide resource or callback identities. Resource aggregates use the explicit ownership API below; tasks use [export tasks and streams](#export-tasks-and-streams).

Select `--target cpp`, or combine `--target c --target cpp`. All seventeen consumer profiles accept acyclic copied callback signatures. The [installed structured acceptance](../evidence/cpp-structured-callables-20260924.md) includes typed compiler rejections, exception recovery, allocation-failure cleanup, and runtime-only deployment.

### Export recursive callbacks

The [recursive publisher example](c.md#export-recursive-callbacks) builds C and
C++ archives from one Lean tree definition. Select only `--target cpp` if no C
archive is needed. The [C++ consumer](../consume/cpp.md#recursive-callbacks) uses
named constructors, owned containers, and move-only returned closures.
Recursive callback payloads work in npm packages and in every native target: C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI. A combined
release still requires every selected target to support every export.

## Resource-containing values

Select resource types and the [aggregate ownership policy](c.md#resource-containing-c-values)
in `lean-bridge.exports.json`, then build with `--target cpp`. Add `--target c`
to generate both archives from one native compilation. Other targets must support
that ownership contract before they can join the same build.

The [owned-value fixture](../../tests/fixtures/onboarding/owned-cpp-composition/lean-bridge.exports.json)
selects `Owned.Ticket` as a resource and uses lease ownership with required
disposal, queued finalization, and cycle rejection. It exports resource-bearing
collections, records, variants, boxed recursive chains, and typed callbacks.
Set `arities` to the outer argument count for exports returning functions.
Independently reviewed version-4 contracts can select the same API after the
builder reconciles them with fresh Lean metadata.

```sh
lean-bridge build --project /path/to/owned-package \
  --target c --target cpp --output /path/to/new-owned-release
```

C++ packages contain generated value/call headers, the shared C adapter, the
compiled Lean component and runtime, GMP 6.3.0, and pinned Boost 1.90.0 headers
when exact integers are used. The CMake target supplies C++20, threads, and the
Boost standalone definition. pkg-config supplies matching include/link settings.
The archive records its package and target names; the C++ CMake name ends in
`Cpp` and its target ends in `_cpp`, so it can coexist with the C target.

Resource wrappers use checked leases and automatic cleanup. Copied containers
own their storage while resource leaves preserve identity. Callback resources
borrow the invocation's lifetime; consumers call `retain()` to keep one. Returned
closures can receive typed mutable callbacks. Factories that cannot derive typed
recovery require the consumer's `with_recovery(callback, value)` wrapper.
See [resource-containing C++ values](../consume/cpp.md#resource-containing-values).

Packaging regenerates the headers and lifetime rules from the authenticated
contract and compares the pinned Boost files. Recomputed file hashes cannot
authorize altered adapters. The
[installed checks](../evidence/owned-cpp-values-20260927.md) build both source paths,
delete producer inputs before installation, and run consumers through pkg-config,
relocated CMake and sanitizers. Copied records still cannot conceal resource
ownership.

### Transfer input ownership

Select `ownership: "transfer"` for the consuming parameter through
[export contracts](c.md#transfer-input-ownership). Ordinary configuration and an
independently reviewed version-4 API support the same selection. Build with
`--target cpp`, or select a combination of C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI.
A combined native build accepts transfer contracts only when every selected target is in that list.

C++ projects transferred arguments as rvalue references. Consumers pass
`std::move(value)`; resource aliases close at the native handoff, before a host
callback can run. Independent `retain()` references survive. Validation failures
preserve all inputs, while later failures leave them consumed. See
[the C++ consumer rules](../consume/cpp.md#transferred-inputs).

These packages use native model version 8, package manifest version 4,
`ownedValues` version 3, and `cppValues` version 2. Packaging reconstructs both
the native move contract and C++ alias/lifetime rules from compiler-authenticated
metadata. Packages without input transfers or result anchors keep their original
versions and header bytes.

### Anchor a result to an input

Declare a result with `ownership: "borrow"` and a parameter lifetime through the
[C result-anchor configuration](c.md#anchor-a-result-to-an-input). Use the
compiler's parameter name in ordinary configuration or the authenticated reviewed
parameter name in reviewed IR. Build with `--target cpp`, or combine C and C++.
Every selected target must support the declared lifetime contract.

For a package with anchored results, C++ wraps resource-containing function
results in `Value<T>`. The wrapper preserves the original result owner for empty
constructors as well as populated values. Its borrowed descendants expire when
that owner is released or transferred. `retain()` and `copy_value()` create
independent owners. See the [consumer example](../consume/cpp.md#borrowed-results).

These packages use native model version 9, package manifest version 5,
`ownedValues` version 4, and `cppValues` version 3. Packaging authenticates the
anchor parameters, whole-value ownership, canonical equality, and original-owner
transfer contract against compiler metadata and regenerated source. Packages
without result anchors retain their existing APIs and generated bytes.

### Anchor a callback result to its argument

Use the nested [callback-result contract](c.md#anchor-a-callback-result-to-its-argument)
to select a callback-local argument as the result's lifetime anchor. Ordinary
configuration uses `arg0`, `arg1`, and so on. Reviewed contracts use their own
callback parameter names. Neither the outer export's arguments nor the closure
handle count toward those positions.

Build with `--target cpp`. Returned closure calls require the selected argument
as `Value<T>` and return a checked `Value<Result>`. Host callback replies accept
the declared value or its whole-owner wrapper. See the
[consumer example](../consume/cpp.md#callback-result-owners).

These contracts use native model version 11, native component receipt version 7,
package manifest version 7, `ownedValues` version 6, and `cppValues` version 5.
Packaging regenerates the selected argument, expiry, retention, and host-reply
rules from compiler metadata and verifies the generated source. Callback-local
anchors work without ordinary result anchors, methods, or host callbacks.
Packages without callback-result anchors keep their existing contract versions.

### Export methods and properties

Use the shared [receiver configuration](c.md#export-methods-and-properties) to
select `"receiver": "method"` or `"receiver": "property"`. Lean's first runtime
argument is the receiver; a property has no remaining runtime arguments. Its
type must be a configured resource or an owned nominal record or variant.

Build with `--target cpp`, or combine C and C++. C++ exposes snake-case members
on `Value<T>` and zero-argument const accessors for properties. Consuming
receivers require rvalues. `close`, `is_closed`, `get`, and `retain` are reserved
owner operations; exports with those member names are rejected. Record fields
remain separate from exported properties. See the
[consumer example](../consume/cpp.md#methods-and-properties).

For a result borrowing its receiver, select a `"receiver"` lifetime with
`"anchor": "receiver"`. Parameter anchors still use original Lean argument
positions, including the receiver: `arg1` names the first remaining argument.
A consuming receiver cannot anchor its own borrowed result.

Receiver packages use native model version 10, manifest version 6, `ownedValues`
version 5, and `cppValues` version 4. Packaging checks the member names, receiver
types, method/property kinds, and ownership against fresh compiler metadata and
regenerated headers. Packages without receiver exports keep their existing API.

## Build the reviewed Alpha example

### Check the build inputs

The Alpha example uses a reviewed universal bundle containing its compiled native component and target metadata. An ordinary Lake project alone does not provide those inputs. Follow [existing-library preparation](../lean/existing-package.md) and the [target overview](../publishing.md) before adapting another package.

### Build the target package

From a Lean Bridge checkout, [build the example bundle](../contributing/testing.md#build-the-example-artifacts-as-a-maintainer). With that bundle at `build/consumer-universal-bundle`, use a new output directory:

```sh
node scripts/build-c-family-package.mjs --ecosystem cpp \
  --bundle build/consumer-universal-bundle --output build/publish-cpp
```

The builder emits `lean-bridge-alpha-0.0.0-cpp.tar.gz`. The package identity and version come from the bundle; change them upstream before generating a public candidate. The tested native runtime is x86-64 Linux with glibc 2.38 or newer.

## Verify installation

Run the complete [C++ consumer example](../consume/cpp.md) against the produced archive. It installs or links the generated public API without compiling Lean. Keep the platform requirements and verification result with the package.

## Distribute and recover

Use [archive distribution](archives.md#freeze-the-handoff) for checksum records, GitHub Releases, HTTPS hosting, download verification, and interrupted-upload recovery. A universal `cpp` target retains an archive; it does not upload it. Your release owner chooses the destination and approves the exact bytes.

The archive supplies its documented host integration. It does not register a package with Conan, vcpkg, an OCI registry, or another unimplemented package manager. [Signed Nix caches](nix.md) provide an additional channel for declared flake outputs.
