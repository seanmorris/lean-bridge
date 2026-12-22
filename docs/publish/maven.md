# Build and publish Java and Kotlin packages

Build an ordinary Lean project with `--target maven` to produce a prepared Java/Kotlin JAR and POM. Generated APIs support all nineteen primitive types, nested arrays and Lists, copied records, tagged variants, options, results, binary products, bounded recursive copied values, and synchronous callables with primitive, acyclic, or recursive copied payloads. Consumers install the artifacts without compiling Lean or writing native conversions.

For ordinary-source builds, declare the library's [description, authors, and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

Deploy the reviewed JAR and POM to an organization-controlled Maven repository. Java and Kotlin consumers use the same artifact.

## Build an ordinary Lean project

Use the [author toolchain](../contributing/author-toolchain.md), a native C compiler, JDK 22 and the Kotlin 2.2.0 compiler distribution. Set `LEAN_BRIDGE_JAVAC` and `LEAN_BRIDGE_KOTLINC` to their compiler executables if they are not on PATH. `LEAN_BRIDGE_JAVA`, when set, must select the same JDK as `javac`. If a wrapper puts `kotlinc` outside its distribution, set `LEAN_BRIDGE_KOTLIN_HOME` to the directory containing its `lib/` folder. The current native package profile is Linux x86-64 with glibc 2.38 or newer.

Select modules and functions in `lean-bridge.exports.json`. Choose coordinates your organization owns:

```json
{
  "schemaVersion": 1,
  "modules": ["Maple"],
  "exports": ["Maple.echo_nat", "Maple.echo_text", "Maple.matrix"],
  "targets": {
    "maven": { "name": "com.acme:maple-api", "version": "2.0.0-rc.1" }
  }
}
```

Build into a new directory:

```sh
lean-bridge build --project /absolute/path/to/maple --target maven \
  --output /absolute/path/to/maple-release
```

The release contains `archives/maple-api-2.0.0-rc.1.jar`, its companion `.pom`, and `native-release.json` with their hashes. `packages/maven/repository/` also contains both files in Maven's group/artifact/version layout, with SHA-256 sidecars. The JAR includes Java 22 classes, the companion `.kotlin` API with Kotlin type metadata, native libraries, generated sources, compiler evidence, and dependency license notices. Its POM declares `kotlin-stdlib:2.2.0`; downstream Maven and Gradle projects resolve it automatically. Its README names both generated APIs. Changing the Maven coordinate does not rename their Lean-derived packages.

This copied-value profile accepts concrete values, synchronous callbacks and returned closures. Acyclic conversions allow 32 type levels with 16 MiB copy budgets. [Recursive copied values](../consume/java.md#recursive-values) allow 128 value levels and 262,144 visited values, with separate 16 MiB native-copy and scratch/output budgets. These limits do not measure Lean working memory or all JVM heap allocation. [Recursive callback values](#recursive-callback-values) use the same bounded graph conversion.

For aggregates containing a resource, see [owned resources and aggregates](#owned-resources-and-aggregates). For asynchronous delivery, select [tasks and streams](#export-tasks-and-streams); their results can also be [direct resource leases](#export-resource-bearing-tasks-and-streams).

Repeat `--target` to share one native compilation across Maven, NuGet, C, C++, and CPAN when all selected targets admit the complete API. Add npm when the API fits its [supported shapes](../lean/export-decisions.md#start-with-the-runnable-npm-shapes); that adds one Wasm compilation. A failed target leaves no partial release.

Test the original archives with the [Java](../consume/java.md#call-an-ordinary-lean-package) and [Kotlin](../consume/kotlin.md#call-an-ordinary-lean-package) consumers. Archive assembly verifies compiled artifacts without invoking a compiler. Verify the release with `lean-bridge verify --receipt /absolute/path/to/maple-release/package-set-receipt.json`. Distribute this receipt, its `.json.sha256` sidecar and the named archives together. The receipt checks local file consistency; it is unsigned.

### Attach editor sources

For copied values, resources, IO, tasks, and streams, publish the matching
`-sources.jar` alongside the binary JAR and POM. For Maple, look in
`packages/maven/repository/com/acme/maple-api/2.0.0-rc.1/`. Maven calls
this extra file the `sources` classifier. It puts generated Java and Kotlin
files under their package names so editors can find Javadoc and KDoc.

The source archive is optional for running the library. The package-set
receipt covers the binary and POM. To check the attachment, compare its
SHA-256 with `META-INF/lean-bridge/sources.jar.sha256` in the verified
binary JAR. That JAR also carries the original generated files under
`META-INF/lean-bridge/jvm/src/main/` for copied values and resources, or
`META-INF/lean-bridge/generated/src/main/` for IO, tasks, and streams.

For example, after attaching the Timers sources, look up `immediate` in
the Java and Kotlin APIs. Both should show what the argument means and
which Lean function runs. Java returns a future. Kotlin suspends the
calling coroutine until the result is ready.

## Import an application-owned JVM class

Use a host import when the application implements a class and Lean needs to
call its constructor, methods, or properties. This is the reverse of exporting
a Lean-owned resource. The publisher needs the **contract**, not the application's
class files. The consumer supplies the class when it opens a binding.

For example, a host contract can declare a nominal `Box` with a
`UInt32 → IO Box` constructor and a `Box → IO UInt32` read method. Set the
nominal type's `host.targets` to `["jvm"]`. In the Lean library:

```lean
import LeanBridge.Host.Jvm

namespace Workshop
open LeanBridge.Host.Jvm

def make (n : UInt32) : IO Box := Box.create n
def read (box : Box) : IO UInt32 := box.read
end Workshop
```

Set `hostImports` in `lean-bridge.exports.json` to the import-contract filename,
select `Workshop.make` and `Workshop.read` in `exports`, and configure a single
`maven` target. Use the ordinary build and receipt-verification commands above.
The build checks the generated host module and the selected declarations against
fresh Lean compiler output; a reviewed public binding IR must agree with that
output. The JAR supplies the native runtime and binding code to both
[Java](../consume/java.md#bind-an-application-owned-class) and
[Kotlin](../consume/kotlin.md#bind-an-application-owned-class). Ordinary
exports stay synchronous. To pass an application class through a Lean worker,
also select its task or cursor as described under [tasks and streams](#export-tasks-and-streams).
The worker may carry the object or send it to a retained callback; it cannot
invoke a JVM member from an arbitrary Lean scheduler thread. Calls to those
members belong on the JVM owner. Imported classes and Lean-owned resources
remain distinct; this author profile does not combine their declarations.

A synchronous `IO` export may accept or return a flat public Lean structure
containing an imported JVM class and scalar fields. Select the functions
normally. Lean checks the constructor and field projections; both Java and
Kotlin get typed record classes. Host objects retain identity, mutable byte
arrays are copied, and one returned record has a shared 16 MiB copy budget.
Review may change field documentation, but not field order or ownership.
This record support does not select asynchronous delivery or declare an EIO
record payload.

A synchronous export can return an imported class in either branch of
`Except`, or throw it in a declared `EIO` error. Nested `Except` values
are supported. The compiler records a lease, not a copy, on a result or
error site containing an imported class. Callers receive their application
object through the generated API; they do not close the error payload.

A synchronous IO factory can also return a function that closes over an
imported object. For example, select this declaration in `exports`:

```lean
def remember (captured : Box) : IO (Box → IO Box) :=
  pure fun supplied => do
    let _ ← supplied.read
    return captured
```

The generated Java and Kotlin APIs return an `AutoCloseable` callable. Its
argument and reply use the declared JVM types, and its lifetime is bounded
by the binding that created it. Select the factory itself, not its function
body, in `exports`. An OS effect inside the returned function still needs
the corresponding grant.

## Export synchronous IO

Select the Lean declarations by name and declare their OS access. For
example, `Journal.store : String → String → IO Unit` and
`Journal.read : String → IO String` need the filesystem grant:

```json
{
  "schemaVersion": 1,
  "modules": ["Journal"],
  "exports": ["Journal.store", "Journal.read", "Journal.choose"],
  "nativeEffects": ["filesystem"],
  "targets": {"maven": {"name": "com.acme:journal-io", "version": "1.2.0-rc.1"}}
}
```

Use `nativeEffects: []` for in-memory-only I/O. Both ordinary selection
and a reviewed Binding IR are checked against the current Lean source.
Build with `lean-bridge build --project . --target maven --output release`.
Publish the resulting JAR **and its POM** using the Maven instructions below.
The POM declares the Kotlin standard library; the JAR contains both compiled
language APIs and the verified native libraries.

Select ordinary `exports` for these synchronous calls, not `taskExports`.
The `native-jvm-io-v1` profile supports the nineteen scalar types and nested
returned or thrown `Except` values. It does not turn a Lean task, iterator,
or resource into a synchronous copied value. See the installed
[Java](../consume/java.md#call-synchronous-io) and
[Kotlin](../consume/kotlin.md#call-synchronous-io) examples, the
[original package receipts](../evidence/jvm-sync-io-20261123.json), and the
[native OS grant reference](../lean/export-decisions.md#declare-native-os-access).

### Export synchronous resource parameters and results

Select a resource by its Lean declaration. For example, Desk allocates an
open file inside `Shared.Ticket`, so its build needs the filesystem grant:

```json
{
  "schemaVersion": 1,
  "modules": ["Desk"],
  "exports": ["Desk.issue", "Desk.count", "Desk.checkTicket"],
  "resources": ["Shared.Ticket"],
  "nativeEffects": ["filesystem"],
  "targets": {"maven": {"name": "com.acme:desk", "version": "1.0.0"}}
}
```

A second package can import the same Lean module and select the same resource.
The compiler and the source of the resource and its imports determine its
identity, not the Maven coordinates or the spelling `Ticket`. Each JAR ships
the same Java class for a compatible kind and verifies its native ledger at
load time. Install the packages on the same application classpath. In a plugin
host, the shared type needs a common defining classloader.

A direct resource parameter is borrowed for the call. A direct result or
declared `EIO` error carries its own lease. See the compiled
[Java](../consume/java.md#share-a-lean-resource-between-packages) and
[Kotlin](../consume/kotlin.md#share-a-lean-resource-between-packages) examples.
This selection exports synchronous IO. For tasks and streams, select their
delivery protocols as described below. The [synchronous installed-package evidence](../evidence/jvm-sync-resources-20261123.json)
records both load orders, the incompatible lookalike package, and cleanup
after a typed error or runtime retirement.

## Export an immediate iterator

Select the constructor as an export and name its pull and finalizer under
`iterators`. For example, the [Dials module](../../tests/fixtures/native-immediate-cursor/Dials.lean)
opens a counter, pulls a `BaseIO (Option UInt32)`, and closes with
`BaseIO Unit`. Its finalizer writes a file, so the package needs the
filesystem grant.

```json
{
  "schemaVersion": 1,
  "modules": ["Dials"],
  "exports": ["Dials.sequence"],
  "iterators": [{"open": "Dials.sequence", "next": "Dials.next", "close": "Dials.finish"}],
  "nativeEffects": ["filesystem"],
  "targets": {"maven": {"name": "org.example:dials", "version": "1.0.0"}}
}
```

Use `IO` or `EIO` for a pull that can fail. Its exception identifies the
pull declaration, separately from any constructor error. Use a standalone
synchronous package for this protocol; a pull that returns a Lean `Task`
belongs under `asyncIterators`. See the [Java](../consume/java.md#iterate-without-a-scheduler)
and [Kotlin](../consume/kotlin.md#iterate-without-a-scheduler) loop examples.

## Export tasks and streams

Select declarations returning a real Lean `Task` in `taskExports`. For a pull
cursor, name the factory, next operation, and close operation. List ordinary
synchronous companions only in `exports`. For example:

```json
{
  "schemaVersion": 1,
  "modules": ["Timers"],
  "exports": ["Timers.immediate", "Timers.units", "Timers.pulls"],
  "taskExports": ["Timers.immediate"],
  "asyncIterators": [
    {"open": "Timers.units", "next": "Timers.nextUnit", "close": "Timers.closeUnits"}
  ],
  "targets": {"maven": {"name": "com.acme:timers", "version": "1.0.0"}}
}
```

Use the ordinary Maven build and verification commands above. A reviewed
Binding IR uses the same task and cursor selections; the compiler checks
them against the current Lean declarations. The `native-jvm-task-v1` JAR
contains both Java and Kotlin APIs. Its POM supplies Kotlin 2.2.0 and
`kotlinx-coroutines-core-jvm:1.8.0`. Real tasks become Java futures and
Kotlin suspend functions; cursors become demand-driven Java publishers and
cold Kotlin flows. An ordinary `IO` method still returns directly.
For a copied-only `IO (Task α)`, the factory runs on the native owner before the Java
method hands back its future. Put long-running work inside the Lean task
if it should continue after that point. A stream factory, in contrast,
does not run until a subscriber requests its first item.

For a task returning `Except IO.Error α`, select its declaration in
`taskIOErrors` to surface terminal IO failure separately from a factory
failure. An ordinary returned `Except` remains data. Scalar arguments,
copied results, and nested returned or thrown `Except` values are supported.
See the [Java](../consume/java.md#await-tasks-and-consume-streams) and
[Kotlin](../consume/kotlin.md#await-tasks-and-consume-streams) examples.

### Export resource-bearing tasks and streams

List the direct resource kinds in `resources`, alongside the usual task and
cursor selections. A task may return a resource or fail with a declared
resource payload; a cursor may emit one or fail with one at its next step.
The same nominal type can also occur as a companion parameter or result.
Here Depot uses the same Lean definition of `Shared.Ticket` as Desk:

```json
{
  "schemaVersion": 1,
  "modules": ["Depot"],
  "resources": ["Shared.Ticket"],
  "exports": ["Depot.checked", "Depot.tickets"],
  "taskExports": ["Depot.checked"],
  "asyncIterators": [{"open": "Depot.tickets", "next": "Depot.next", "close": "Depot.close"}],
  "nativeEffects": ["filesystem"],
  "targets": {"maven": {"name": "com.acme:depot", "version": "1.0.0"}}
}
```

The [Lean fixture](../../tests/fixtures/resource-tasks/Depot.lean) shows the
factory and step signatures. A task can also borrow a resource while it
calls a retained host function; the callback's own arguments and replies
remain copied scalars. See the installed
[Java](../consume/java.md#receive-resources-from-tasks-and-streams) and
[Kotlin](../consume/kotlin.md#receive-resources-from-tasks-and-streams)
examples and [package evidence](../evidence/jvm-lease-tasks-20261123.json).

### Export a retained task callback

By default, Lean may call a registered parameter more than once. To enforce
one invocation for `f` on the standalone task below, add this field to
`lean-bridge.exports.json` (shown in isolation):

```json
{
  "taskCallbackPolicies": [{"declaration": "Feedback.once", "parameter": "f", "invocation": "once"}]
}
```

Use the Lean parameter name. The first call spends the allowance before
Java or Kotlin runs, even if the callback throws. Other tasks and parameters
get independent registrations. Both authoring routes check this policy;
the option does not apply to packages with JVM host imports.

In `Feedback.lean`, write an ordinary Lean function:

```lean
namespace Feedback

def once (n : UInt32) (f : UInt32 → IO UInt32) : BaseIO (Task (Except IO.Error UInt32)) :=
  IO.asTask (f n)

end Feedback
```

Select it in `lean-bridge.exports.json`. The `taskExports` entry exposes the
task. The `taskIOErrors` entry makes a terminal `IO.Error` an exception
instead of a returned value:

```json
{
  "schemaVersion": 1,
  "modules": ["Feedback"],
  "exports": ["Feedback.once"],
  "taskExports": ["Feedback.once"],
  "taskIOErrors": ["Feedback.once"],
  "targets": { "maven": { "name": "com.acme:feedback", "version": "1.0.0" } }
}
```

The parameter `f` becomes a Java function or a Kotlin lambda. Inputs and
replies are copied; the host does not receive a native pointer or a Lean closure.

Unlike a copied-only task factory, a factory that accepts a callback runs
asynchronously: it can request a callback *before* returning its inner task.
Lean may catch a callback error. If the same error escapes, the JVM caller
receives its original throwable; a new Lean error with the same text is
still a different failure. A JVM virtual-machine, linkage, or thread-death
error retires the shared native runtime. Cross-language marshalling and
callback scheduling require no consumer-supplied event loop.

See the installed [Java](../consume/java.md#pass-a-callback-to-a-lean-task)
and [Kotlin](../consume/kotlin.md#pass-a-callback-to-a-lean-task) examples
and the [JVM callback receipts and replay instructions](../evidence/jvm-retained-tasks-20261123.json).

## Export options, results, and products

Both ordinary-source and independently reviewed-IR builds compile `Option T`, `Except E T` and nested `A × B` values. They can contain admitted primitives, arrays, and acyclic records. The Java API supplies sealed `Option<T>` and `Result<T, E>` interfaces with record branches and a binary `Pair<A, B>` record. The companion Kotlin API supplies sealed interfaces and final classes with non-nullable, covariant type parameters. Both compare nested array contents. Generic primitive payloads use boxed JVM types. None, Some Unit and nested options remain distinct; domain errors return `Err` values while bridge failures throw exceptions.

Select concrete exports in `lean-bridge.exports.json`, or supply a [reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract). Lean checks the source API before adapter generation on either path. Every selected target must admit the full API in a combined build. See the [Java](../consume/java.md#options-results-and-products) and [Kotlin](../consume/kotlin.md#options-results-and-products) examples and the [installed Maven evidence](../evidence/jvm-compounds-20260920.md).

## Export Lists

Ordinary-source and reviewed-IR builds support `List T` in inputs, results, and copied record fields. Elements can use all nineteen primitives, nested arrays and Lists, records, `Option`, `Except`, and binary products. Select concrete exports in the ordinary configuration or reviewed contract; no List-specific setting is required.

Java callers use typed arrays; Kotlin uses the corresponding primitive or reference arrays. `List UInt32`, for example, uses Java `long[]`, and Kotlin `LongArray`. The generated conversions preserve order, duplicates, nesting, and independent result storage. The existing copy budgets and 32-level type limit apply. Acyclic Lists also work in [callbacks and returned closures](#structured-callback-values). See the [Java](../consume/java.md#lists) and [Kotlin](../consume/kotlin.md#lists) examples and the [installed Maven evidence](../evidence/jvm-lists-20260920.md).

## Export named copied aliases

Ordinary-source and reviewed-IR builds preserve concrete copied aliases over
supported primitives, containers, and records. Keep alias names and targets in
a reviewed contract; flattening them changes that contract and fails compiler
reconciliation. The generated Java API uses transparent target values. Its
manifest, README and source documentation retain alias identities and chains,
including their use at parameters, results, and record components.

Java and Kotlin consume the same JAR. This profile does not export wrapper
classes or separate Kotlin `typealias` declarations. Aliasing retains target
checks: UInt32 uses range-checked `long`/`Long`, and Nat still rejects negative
`BigInteger` values. See the [Java](../consume/java.md#named-copied-aliases) and
[Kotlin](../consume/kotlin.md#named-copied-aliases) examples and the
[installed Maven evidence](../evidence/jvm-aliases-20260921.md).

## Export copied tagged variants

Select concrete non-recursive Lean inductives through the ordinary export
configuration or an independently reviewed contract. Lean checks the source
constructors and payloads before generation. No variant-specific configuration
is required.

The JAR exposes a sealed Java interface with one record per constructor and a
companion sealed Kotlin interface with named constructor classes. Java switches
and Kotlin `when` expressions can match all cases exhaustively.
Constructor names use PascalCase; accessors use camelCase, escape Java keywords,
and preserve distinguishing trailing underscores. Colliding names reject before
compilation. The private FFM adapter computes aligned C union layouts and reads
only the active payload. Generated Lean helpers keep runtime object layouts
private. The [Kotlin acceptance record](../evidence/kotlin-collections-20260922.md)
checks the companion APIs alongside the original Java API in installed packages.

Payloads may contain all nineteen primitives and supported copied containers,
records, and other non-recursive variants. Null cases and active null payloads
reject. Generic, indexed, proof-bearing, callable, and identity-bearing
payloads are not admitted. For recursive constructor families, use the
[recursive copied-value profile](../consume/java.md#recursive-values).
Combined native variant builds currently accept C,
C++, Python, Rust, .NET, JVM, Ruby, and Perl when every selected target accepts the entire API.

Review the [Java](../consume/java.md#tagged-variants) and
[Kotlin](../consume/kotlin.md#tagged-variants) examples and the
[installed acceptance record](../evidence/jvm-variants-20260921.md) before
publishing the original JAR and POM.

## Export callbacks and returned functions

Select primitive callable exports in `lean-bridge.exports.json`:

```lean
namespace Maple
def call_word (value : UInt32) (callback : UInt32 → UInt32) : UInt32 :=
  callback (callback value)
def make_word (captured value : UInt32) : UInt32 := captured + value
end Maple
```

Include both exports and set `"arities": { "Maple.make_word": 1 }` to return a function after accepting the captured value. For reviewed Binding IR, the outer parameter count makes that decision; do not also configure `arities`.

Callbacks accept one to sixteen primitive, acyclic, or recursive copied arguments and a copied result. Java and Kotlin use generated functional interfaces such as `FnUInt32ToUInt32`; returned functions implement their matching interface and `AutoCloseable`. Exact integers retain `BigInteger`. Calls borrow host callbacks synchronously and contain thrown exceptions until native cleanup. See the [Java](../consume/java.md#callbacks-and-returned-lean-functions) and [Kotlin](../consume/kotlin.md#callbacks-and-returned-lean-functions) examples for thread ownership and cleanup.

Both source paths use the existing private C callable ABI. A combined build rejects the complete request if a selected target does not support its callable signatures.

## Structured callback values

Arrays, Lists, options, results, nested binary products, copied records, variants
and aliases can appear in callback arguments/results and returned closures.
For the consumer examples, add this API to `Structured.lean`:

```lean
namespace Structured
structure Payload where
  text : String
  rows : Array (Option String)
  count : Nat
  nested : Option (Except String (UInt64 × Unit))

def callRecord (value : Payload) (callback : Payload → Payload) := callback value
def callArray (value : Array (Option String))
    (callback : Array (Option String) → Array (Option String)) := callback value
def makeRecord (captured : Payload) : Bool → Payload → Payload :=
  fun selected value => if selected then captured else value
end Structured
```

Select the functions and the capture arity in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Structured"],
  "exports": ["Structured.callRecord", "Structured.callArray", "Structured.makeRecord"],
  "arities": { "Structured.makeRecord": 1 },
  "targets": {
    "maven": { "name": "org.leanbridge:structured", "version": "1.0.0" }
  }
}
```

These coordinates identify the local acceptance example. Choose your own
coordinates when publishing. Build with `--target maven` using the command
above. Reviewed contracts specify the outer parameter count in their function
declarations instead of the `arities` configuration.

The JAR supplies Java records and a separate Kotlin API with Kotlin value types.
Each callback has a typed functional interface; consumers pass lambdas.
Returned closures copy captures and implement `AutoCloseable`. Their arguments
and results retain independent nested storage. Both adapters share process
guards, native loading and closure leases. The [Java](../consume/java.md#structured-callback-values)
and [Kotlin](../consume/kotlin.md#structured-callback-values) examples use the same JAR.

This acyclic profile uses copied callback payloads. See the [recursive callback profile](#recursive-callback-values) for recursive types. Host callbacks borrow the
enclosing synchronous call, and returned closures own explicit leases.
Callback identities or resources inside copied
aggregates, retained host callbacks, and asynchronous delivery are not part of this callable profile.

## Recursive callback values

Ordinary-source and reviewed-IR Maven builds support recursive copied values in
callback arguments, callback results, and returned closures. Java and Kotlin
consume one JAR, with separate typed value classes and a shared native runtime.

For the consumer examples, save `Structured.lean`:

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

Select both functions and the capture arity in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Structured"],
  "exports": ["Structured.callRecursive", "Structured.makeRecursive"],
  "arities": { "Structured.makeRecursive": 1 },
  "targets": {
    "maven": { "name": "org.leanbridge:structured", "version": "1.0.0" }
  }
}
```

These coordinates identify the local acceptance example. Choose your own when
publishing. Build and verify the release with the commands above, then publish
its original JAR and POM using the repository instructions below. Reviewed
contracts specify the outer parameter count instead of configuring `arities`.

The [Java](../consume/java.md#recursive-callback-values) and
[Kotlin](../consume/kotlin.md#recursive-callback-values) examples use typed lambdas
and deterministic closure cleanup. Callback inputs, returned values, and
captures keep independent copied storage. Recursive conversion permits 128
value levels, 262,144 visited values, and separate 16 MiB native-copy and
accounted host-storage budgets. Callbacks are synchronous and call-scoped;
returned functions own explicit leases. Resources and callable identities inside copied aggregates, retained host callbacks, and asynchronous delivery are not part of this callable profile; see [owned resources and aggregates](#owned-resources-and-aggregates) and [export a retained task callback](#export-a-retained-task-callback).

## Owned resources and aggregates

For repeated Linux builds, the producer can [reuse the checked private GMP library](../publishing.md#reuse-checked-gmp-in-native-resource-packages).

Select the owned-value profile when records or other containers carry resources.
For a Lean package named `owned-aggregates`, put these declarations in `Owned.lean`:

```lean
namespace Owned

structure Ticket where
  serial : Nat
  label : String

structure Payload where
  count : Int
  bytes : ByteArray

structure Bundle where
  primary : Ticket
  spare : Option Ticket
  peers : Array Ticket
  history : List Ticket
  payload : Payload

def newTicket (serial : Nat) (label : String) : Ticket := ⟨serial, label⟩
def serial (ticket : Ticket) : Nat := ticket.serial
def callbackRecord (value : Bundle) (callback : Bundle → Bundle) : Bundle :=
  callback value

end Owned
```

Select the resource and ownership policy in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Owned"],
  "exports": ["Owned.newTicket", "Owned.serial", "Owned.callbackRecord"],
  "resources": ["Owned.Ticket"],
  "ownedAggregates": {
    "ownership": "lease",
    "disposal": "required",
    "fallback": "queued-finalizer",
    "cycles": "reject"
  },
  "targets": {
    "maven": { "name": "org.leanbridge:owned-values", "version": "1.2.3" }
  }
}
```

Build with `lean-bridge build --project . --target maven --output release`.
Verify `release/package-set-receipt.json` with `lean-bridge verify` before
handing off or publishing the JAR and POM. Use coordinates you control for
publication. The [Java](../consume/java.md#owned-resources-and-aggregates) and
[Kotlin](../consume/kotlin.md#owned-resources-and-aggregates) examples call this API.

The package contains both typed APIs, the compiled Lean component, the shared
runtime, and a private GMP library. Compatible JVM packages share verified
dependencies. Loading rejects conflicting component builds, incompatible
runtimes, and unverified preloads. Native libraries remain loaded until process
exit; normal JVM shutdown removes their extracted files.

Reviewed contracts use the same ownership-aware Maven projection. Borrowed
inputs, explicitly owned results, and author-selected input transfers are
supported. [Parameter-anchored results](#anchor-a-result-to-an-input-owner) use
whole-value owners. For other lifetimes see [receiver anchors](#export-methods-and-properties)
and [callback-result anchors](#anchor-a-callback-result).

### Transfer input ownership

To consume a resource argument, add this function inside `namespace Owned` and
include `Owned.retainTicket` in `exports`:

```lean
def retainTicket (ticket : Ticket) : Ticket := ticket
```

Add this entry to `contracts` in `lean-bridge.exports.json`:

```json
{
  "Owned.retainTicket": {
    "parameters": [
      { "ownership": "transfer", "lifetime": { "scope": "call", "anchor": null } }
    ]
  }
}
```

The compiler authenticates the decision for both ordinary source and reviewed
APIs. The Maven JAR exposes the same typed values. Java Javadoc and Kotlin KDoc
name each consuming argument. The version-2 JVM contract records the handoff and
alias rules; packaging checks it against the compiled native transfer contract.

At the Lean call boundary, resource aliases sharing the input's lease close
together. Independent retains remain usable. Invalid inputs and failures during
snapshot preparation preserve ownership. Failures after handoff leave the input
consumed. Two consuming arguments cannot share a lease. Callback borrows require
an explicit retain before transfer. See the [Java](../consume/java.md#consuming-inputs)
and [Kotlin](../consume/kotlin.md#consuming-inputs) examples.

A combined transfer build can select C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI.
Every selected target must admit the complete API.

### Anchor a result to an input owner

Declare a borrowed result in `lean-bridge.exports.json`. For example, given
`Owned.retainTicket (ticket : Ticket) : Ticket`:

```json
{
  "schemaVersion": 1,
  "modules": ["Owned"],
  "exports": ["Owned.retainTicket"],
  "resources": ["Owned.Ticket"],
  "arities": { "Owned.retainTicket": 1 },
  "ownedAggregates": {
    "ownership": "lease",
    "disposal": "required",
    "fallback": "queued-finalizer",
    "cycles": "reject"
  },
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

Use the parameter identifier reported by analysis. Reviewed Binding IR can
declare the same ownership and lifetime on its result site. Fresh compiler
metadata must agree with the selected declarations before packaging.

Packages with these declarations use `owned-jvm-v3`. Java and Kotlin APIs
expose `Value<T>` for resource-bearing results, anchor inputs, and consuming
inputs. The version-3 JVM receipt records original-owner expiration, transitive
descendants, empty-value owners, raw views, canonical identity comparison, and
typed copy factories. Packaging checks those rules against the version-4 native
ownership contract. Altering outer file hashes does not bypass that comparison.

Build with `lean-bridge build --project . --target maven`. The prepared JAR
contains both APIs and their native dependencies. Consumers need no Lean tools
or explicit runtime setup. See the [Java](../consume/java.md#borrowed-results-and-whole-owners)
and [Kotlin](../consume/kotlin.md#borrowed-results-and-whole-owners) examples.

A combined anchored-result build can select C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI.

### Anchor a callback result

In `callable.result`, choose `"ownership": "borrow"` and set
`"lifetime": { "scope": "parameter", "anchor": "arg0" }` to borrow from the
callback's first argument. This index belongs to the callback, not the export.

The generated closure expects a whole owner at that position. See the
[Java](../consume/java.md#callback-result-owners) and
[Kotlin](../consume/kotlin.md#callback-result-owners) examples and the
[installed Maven checks](../evidence/owned-jvm-callback-results-20261003.json).

### Export methods and properties

Select the first Lean runtime argument with `"receiver": "method"` or
`"receiver": "property"`. It must be a declared resource or an owned record or
variant. Properties take only the receiver; methods may take other arguments.
Keep the resource and aggregate policies from the previous example, and add
the selected declarations to `exports` and `arities`:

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

Build with `lean-bridge build --project . --target maven`. Java receives
`TicketValue.getSerial()` and `TicketValue.retainTicket()`; Kotlin receives
`TicketValue.serial` and `TicketValue.retainTicket()`. The static `Api` calls
remain available. Nominal owner classes extend `Value<T>` and keep the original
receiver's ownership slot through borrows and consuming calls. Read-only
properties have no setters. A method may instead anchor its result to another
argument using that argument's original runtime index, such as `arg1`.

Raw resource views expose only members that do not borrow from or consume the
receiver. `share()` preserves the same owner and `retain()` creates an
independent one. Both return the nominal owner type. Packages with receivers
use `owned-jvm-v4`, version-4 JVM receipts, and version-5 native ownership
contracts. Packages without receiver declarations retain their existing format.

Maven can share one receiver build with C, C++, Cargo, PyPI, RubyGems, NuGet, CPAN, native PHP, and WIT/WASI. See the executable
[Java](../consume/java.md#methods-and-properties) and
[Kotlin](../consume/kotlin.md#methods-and-properties) examples.

## Build the repository layout

The separate Alpha interoperability fixture retains its resource and callback examples.

From the Lean Bridge checkout with the pinned Nix environment:

```sh
nix --extra-experimental-features 'nix-command flakes' build \
  .#maven-package --out-link build/publish-maven
```

The fixture writes these files beneath `build/publish-maven/repository/org/leanbridge/lean-alpha/0.0.0/`:

- `lean-alpha-0.0.0.jar`
- `lean-alpha-0.0.0.pom`
- A `.sha256` file for each artifact.

The release root also contains `maven-projection.json`. The JAR includes the generated JDK 22 classes and native libraries for x86-64 Linux with glibc 2.38 or newer.

For an existing verified universal bundle, use a new output directory:

```sh
node scripts/build-maven-package.mjs \
  --bundle build/consumer-universal-bundle --output build/maven-package
```

Check both the [Java](../consume/java.md) and [Kotlin](../consume/kotlin.md) consumers against the package. Contributors can also run the [managed acceptance checks](../contributing/testing.md#consumer-acceptance).

## Choose coordinates your organization owns

The example coordinate is `org.leanbridge:lean-alpha:0.0.0`. Do not publish it as your own package.

For ordinary projects, set `targets.maven.name` to a lowercase `groupId:artifactId` and `targets.maven.version` to an exact three-part release version, optionally with a prerelease suffix. Mutable selectors, version ranges, and SNAPSHOT releases are rejected. Rebuild to change coordinates; do not edit an approved JAR or POM.

For the separate Alpha fixture, the [universal bundle mapping](../../src/release/universal-release-bundle.mjs) fixes the package name and [Alpha's Binding IR](../../poc/lean-link-spike/bindings/alpha.binding-ir.json) supplies the version. Do not override coordinates during deployment to disguise that fixture.

## Produce and review the candidate

For an ordinary release, reproduce the build from a different source location, compare both archive hashes, and execute fresh installed consumers. Review source and dependency licenses. Preserve the original JAR, POM, and `native-release.json` for the approved upload.

The signed-candidate workflow below applies to the universal Alpha bundle, not ordinary Maven outputs. Use a clean committed checkout. The publication ecosystem is `maven`; its binding target is `jvm`.

```sh
node scripts/lean-bridge.mjs publish --project . --target maven --dry-run \
  --output build/maven-candidate
```

Recheck the manifest and candidate bytes before uploading:

```sh
node --input-type=module -e '
import { verifyPublishManifest } from "./src/release/publish-manifest.mjs";
const result = await verifyPublishManifest({
  manifestPath: process.argv[1], requestedTargets: ["maven"]
});
console.log(JSON.stringify(result.manifest.targets, null, 2));
' build/maven-candidate/publish-manifest.json
```

Retain both the JAR and POM hashes. Complete the [sandbox record](../contributing/sandbox-release.md#rehearse-a-registry-release) and [production approval process](../publishing.md#build-and-approve-the-same-artifacts) for the actual destination.

The installed CLI supplies only the npm transaction adapter. A Maven deploy command does not produce a Lean Bridge signed completion receipt. The reviewed integration must authorize the chosen repository and credentials; the manifest's default Maven Central destination does not authorize a private repository.

## Configure repository credentials

Use JDK 22 and Maven 3.9. The upload below pins Maven Deploy Plugin 3.1.4.

Create a private `settings.xml` containing environment references, not token values:

```xml
<settings xmlns="http://maven.apache.org/SETTINGS/1.2.0">
  <servers>
    <server>
      <id>lean-bridge-release</id>
      <username>${env.LEAN_BRIDGE_MAVEN_USERNAME}</username>
      <password>${env.LEAN_BRIDGE_MAVEN_PASSWORD}</password>
    </server>
  </servers>
</settings>
```

Your credential provider injects `LEAN_BRIDGE_MAVEN_USERNAME` and `LEAN_BRIDGE_MAVEN_PASSWORD` for the operator-controlled repository. The server ID must match the deployment's `repositoryId`. Keep rendered credentials and debug logs out of source control. [Maven settings reference](https://maven.apache.org/settings.html)

Set the non-secret paths and endpoint:

```sh
export LEAN_BRIDGE_MAVEN_SETTINGS=/absolute/path/to/private/settings.xml
export LEAN_BRIDGE_MAVEN_REPOSITORY=https://maven.example.invalid/releases/
export LEAN_BRIDGE_MAVEN_JAR=/absolute/path/to/the-reviewed-artifact.jar
export LEAN_BRIDGE_MAVEN_POM=/absolute/path/to/the-reviewed-artifact.pom
```

Replace each placeholder with the reviewed value. Use a repository accepting ordinary Maven deployment, not the Maven Central publisher API.

## Upload the exact JAR and POM

An authorized operator runs:

```sh
mvn --batch-mode --settings "$LEAN_BRIDGE_MAVEN_SETTINGS" \
  org.apache.maven.plugins:maven-deploy-plugin:3.1.4:deploy-file \
  "-DrepositoryId=lean-bridge-release" \
  "-Durl=$LEAN_BRIDGE_MAVEN_REPOSITORY" \
  "-Dfile=$LEAN_BRIDGE_MAVEN_JAR" \
  "-DpomFile=$LEAN_BRIDGE_MAVEN_POM" \
  -DretryFailedDeploymentCount=1
```

The plugin reads the coordinates from the supplied POM. Do not add coordinate overrides or substitute a generated POM. [Maven Deploy Plugin parameters](https://maven.apache.org/plugins/maven-deploy-plugin/deploy-file-mojo.html)

## Publish to Maven Central

The current projection cannot produce a complete Central release. A reviewed producer must add an owned Central namespace, a POM with developer and SCM information and license URL, `-sources.jar`, `-javadoc.jar`, and detached `.asc` signatures for the JARs and POM. Its upload bundle also needs Central's required checksums. Add these outputs before freezing and approving the expanded candidate. [Central requirements](https://central.sonatype.org/publish/requirements/)

The Maven producer must attach the approved Lean Bridge JAR without recompiling or repacking it, attach the source/documentation artifacts, and verify its outgoing files against the approved inventory. That producer integration is not generated by this checkout.

Configure the reviewed producer's POM with Central Publisher Plugin 0.11.0:

```xml
<build>
  <plugins>
    <plugin>
      <groupId>org.sonatype.central</groupId>
      <artifactId>central-publishing-maven-plugin</artifactId>
      <version>0.11.0</version>
      <extensions>true</extensions>
      <configuration>
        <publishingServerId>central</publishingServerId>
        <autoPublish>false</autoPublish>
      </configuration>
    </plugin>
  </plugins>
</build>
```

In its private settings file, use server ID `central` and environment references to the Central user-token username and password. The plugin supplies checksums, but does not create the missing sources, documentation, signatures, or POM metadata. [Central Maven publisher](https://central.sonatype.org/publish/publish-portal-maven/)

After that producer and the full release are approved, the operator runs:

```sh
mvn --batch-mode --settings "$LEAN_BRIDGE_MAVEN_SETTINGS" \
  --file /absolute/path/to/reviewed-central-producer/pom.xml deploy
```

This uploads to the Central Portal for validation. With `autoPublish` disabled, an authorized operator reviews the deployment in the Portal and explicitly publishes it. Record that deployment ID and confirm publication before consumer checks. [Central upload and manual publication](https://central.sonatype.org/publish/publish-portal-maven/#publishing)

## Verify through a clean consumer cache

Set the reviewed `groupId:artifactId:version`, then resolve it into a new cache. For Central consumption, set `LEAN_BRIDGE_MAVEN_REPOSITORY=https://repo.maven.apache.org/maven2/`; retain the controlled repository URL for a private release.

```sh
export LEAN_BRIDGE_MAVEN_COORDINATE=your.owned.group:your-artifact:1.0.0
export LEAN_BRIDGE_MAVEN_DOWNLOADS="$PWD/build/maven-published-downloads"
mvn --batch-mode --settings "$LEAN_BRIDGE_MAVEN_SETTINGS" \
  "-Dmaven.repo.local=$LEAN_BRIDGE_MAVEN_DOWNLOADS" \
  org.apache.maven.plugins:maven-dependency-plugin:3.8.1:get \
  "-Dartifact=$LEAN_BRIDGE_MAVEN_COORDINATE" \
  "-DremoteRepositories=lean-bridge-release::default::$LEAN_BRIDGE_MAVEN_REPOSITORY" \
  -Dtransitive=false
```

Fetch the POM with the same command and `-Dartifact="$LEAN_BRIDGE_MAVEN_COORDINATE:pom"`. Compare both downloaded files with the candidate's original JAR and POM using `cmp` or the manifest's SHA-256 values. A checksum downloaded beside an artifact is not an independent publisher identity.

Run the [Java](../consume/java.md#compile-and-run) and [Kotlin](../consume/kotlin.md#compile-and-run) programs against the fetched JAR. Both must produce the documented output. Save the endpoint, coordinates, upload result, downloaded hashes, and consumer results with the candidate.

If a reviewed publisher integration supplies a signed release receipt, apply [recipient archive verification](../consume/receive-package.md#authenticate-a-signed-archive) to each named artifact as well.

## Recover an interrupted deployment

A JAR upload can succeed before the POM or metadata upload fails. Inspect the repository's exact coordinate and compare each existing file before retrying. Keep partial-deployment logs and the original candidate.

If any published file differs, stop and involve the repository and release owners. Use an approved new version for corrected content. A repository's overwrite or deletion capability is not authority to replace an immutable reviewed release.

### Publish a Maven package

The package-manager recipe above remains available at this address. Return to [target selection](../publishing.md) or [consumer installation](../consume.md).
