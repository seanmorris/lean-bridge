# Build and publish Ruby packages

Build an ordinary Lean project with `--target rubygems` to produce an installable gem. Generated Ruby APIs support all nineteen primitives, nested arrays and Lists, copied records, tagged variants, options, results, nested binary products, named copied aliases, bounded recursive values, synchronous callbacks over copied values, and returned Lean closures. Consumers install the package without compiling Lean or writing native conversions.

For ordinary-source builds, declare the library's [description, authors, and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

An unversioned local Lean project builds as gem version `0.0.0` so a normal
`require` can load it. Set `targets.rubygems.version` to your intended
release version before publishing.

Build and validate the generated gem, then upload its exact bytes to a gem server controlled by your organization. Rehearse against a sandbox with credentials that cannot publish to production.

## Call Ruby objects from Lean

Use a host import when the application owns an object and Lean needs to call
its methods. Declare `"hostImports": "lean-bridge.hosts.json"` alongside
`modules`, `exports`, and `targets.rubygems` in your export configuration.
The [box contract](../../tests/fixtures/ruby-host-meter/lean-bridge.hosts.json)
declares a Ruby class with a constructor, methods, and a read/write property.
Lean Bridge supplies the module; do not add a copy to your Lake package.

```lean
import LeanBridge.Host.Ruby
open LeanBridge.Host.Ruby

def update (box : Box) (value : UInt32) : IO UInt32 := do
  box.setLevel value
  box.getLevel
```

Build with `lean-bridge build --project . --target rubygems --output release`.
The publisher needs Ruby 3.3 development headers; the consumer only needs the
matching Ruby runtime. For a reviewed build, keep the import contract and Lean
sources: the build checks the review against freshly compiled members.

You can select a `taskExports` or `asyncIterators` entry that carries the class.
For example, the [worker fixture](../../tests/fixtures/ruby-host-workers/Workers.lean)
takes a `Box → IO Box` callback and passes its original box to it. The Ruby
consumer services the callback when it awaits the task. Calling a Ruby member
from the Lean worker, even through a helper function, fails the build.

Use an imported class in `Except` results or `EIO` errors when callers need
the original Ruby object. The generated contract records a lease on the
result or error payload, including when the object is nested in another
`Except`. This does not change the copied-value or task profiles.
See [how the Ruby application supplies the class](../consume/ruby.md#supply-a-ruby-object-to-lean).

To return a function that captures a Ruby instance, export a synchronous
factory of type `IO (α → IO β)`. The argument and reply can be copied scalars
or imported Ruby classes. For example:

```lean
def reader (captured : Box) : IO (UInt32 → IO UInt32) :=
  pure fun extra => do return (← captured.read) + extra
```

The generated callable belongs to the creating `bind_hosts` block. Its
signature and required capabilities appear in the reviewed interface. An IO
effect inside the function body needs the same grant as an immediate export.
This is distinct from accepting a Ruby block as a task argument.
The [worker qualification](../evidence/ruby-worker-gems-20261124.md) includes
the ordinary and reviewed gem receipts and the checks run after installation.

## Build an ordinary Lean project

Use the [author toolchain](../contributing/author-toolchain.md), a native C compiler and MRI Ruby 3.3 with RubyGems. Set `LEAN_BRIDGE_RUBY` to the Ruby executable if it is not on PATH. The current native profile is Linux x86-64 with glibc 2.38 or newer.

Select modules and functions in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Willow"],
  "exports": ["Willow.echo_nat", "Willow.echo_text", "Willow.matrix"],
  "targets": {
    "rubygems": { "name": "willow-api", "version": "2.0.0.rc.1" }
  }
}
```

Use a gem name your organization owns, then build into a new directory:

```sh
lean-bridge build --project /absolute/path/to/willow --target rubygems \
  --output /absolute/path/to/willow-release
```

The release contains `archives/willow-api-2.0.0.rc.1-x86_64-linux.gem` and `native-release.json` with its hash. The gem includes Ruby sources, compiled native libraries, compiler evidence, and dependency license notices. Its README lists the Lean-derived module and function names. Changing the gem coordinate does not rename that module.

The acyclic copied profile supports up to 32 type levels. Packages with recursive types use the [recursive limits](#export-recursive-values). Native input/output conversion shares a 16 MiB budget; Ruby conversion scratch has a separate 16 MiB budget. Resource-containing aggregates use the [explicit ownership profile](#export-resource-containing-values). This copied profile has no asynchronous effects; see [export a task or pull stream](#export-a-task-or-pull-stream). Repeat `--target` to share one native compilation with other native targets when all accept the exports. Add npm when the API fits its [supported shapes](../lean/export-decisions.md#start-with-the-runnable-npm-shapes); that adds one Wasm compilation. A failed target leaves no partial release.

Archive assembly uses RubyGems without invoking a compiler. Test the original gem with the [ordinary Ruby consumer](../consume/ruby.md#call-an-ordinary-lean-package). Verify the release with `lean-bridge verify --receipt /absolute/path/to/willow-release/package-set-receipt.json`. Distribute this receipt, its `.json.sha256` sidecar and the named archives together. The receipt checks local file consistency; it is unsigned.

## Export synchronous IO

Select `IO`, `EIO`, or `BaseIO` functions by name. Declare the [native OS
access](../lean/export-decisions.md#declare-native-os-access) they need, or
use `nativeEffects: []` for an in-memory API. Build with `--target rubygems`.
For example:

```json
{
  "schemaVersion": 1,
  "modules": ["Journal"],
  "exports": ["Journal.read", "Journal.store"],
  "nativeEffects": ["filesystem"],
  "targets": {"rubygems": {"name": "journal-ruby", "version": "1.0.0"}}
}
```

The `native-ruby-io-v1` receipt identifies one MRI 3.3 Linux x86-64 gem
with its matching runtime. It supports copied primitive inputs and outputs,
including exact integers, and nested `Except` values in results and typed
errors. Add [explicit resource types](#export-a-shared-lean-resource) for
identity-bearing inputs or results. For an immediate iterator, list the
three declarations under `iterators`, for example
`{"open":"Dials.sequence","next":"Dials.next","close":"Dials.finish"}`.
The pull must return an immediate `Option` inside its declared Lean effect.
Build the synchronous gem normally; Ruby consumes it with
[`each` or `next`](../consume/ruby.md#read-a-synchronous-iterator).
Tasks and task-backed iterators use the task profile below. Distribute
the original archive using the same RubyGems workflow as the pure package.
See [calling synchronous IO](../consume/ruby.md#call-synchronous-io).

## Export a task or pull stream

Select the real Lean factory in `taskExports`. To expose a cursor, list its
factory, one-item pull, and close declarations under `asyncIterators`. A
stream-only package needs no `taskExports`. For the
[Pulse source](../../tests/fixtures/c-lean-tasks/Pulse.lean):

```json
{
  "schemaVersion": 1,
  "modules": ["Pulse"],
  "taskExports": ["Pulse.bytes"],
  "asyncIterators": [{"open": "Pulse.series", "next": "Pulse.next", "close": "Pulse.close"}],
  "targets": {"rubygems": {"name": "ruby-pulse", "version": "1.0.0"}}
}
```

Build with `lean-bridge build --project . --target rubygems --output release`.
Distribute the original `native-ruby-task-v1` gem; it embeds the matching
runtime. See the [tested source and reviewed-IR handoffs](../evidence/ruby-fiber-tasks-20261122.json)
for the package and client hashes. Use `taskIOErrors` only for a selected `Task (Except IO.Error α)`
whose error should raise from `await`. A normal returned `Except` remains
data. The task profile accepts copied primitive arguments, copied primitive
or nested `Except` results, and explicitly selected top-level resources.
See [the Ruby consumer flow](../consume/ruby.md#await-a-task-or-read-a-stream).

### Export a callback-taking task

For a standalone task, use the Lean parameter name in `taskCallbackPolicies`:

```json
{"taskCallbackPolicies":[{"declaration":"Budget.probe","parameter":"f","invocation":"once"}]}
```

Omitted parameters allow repeated calls. Lean workers compete for one
allowance per registration before Ruby dispatch; a failed first call still
uses it. The ordinary and reviewed package routes check the same policy.
Bindings with imported Ruby objects do not yet accept this option.

Give the selected task a unary parameter of type `α → IO β`, where both
types are copied primitives. No additional callback manifest is required.
For example, `Feedback.once : UInt32 → (UInt32 → IO UInt32) → BaseIO (Task (Except IO.Error UInt32))`
uses both `taskExports: ["Feedback.once"]` and `taskIOErrors: ["Feedback.once"]`.
The second selection makes terminal IO failures raise instead of returning
an `Except` value. Lean workers send requests; the Ruby thread running
`await` calls the block and supplies its reply. See [calling it from Ruby](../consume/ruby.md#pass-a-callback-to-a-lean-task)
and the [ordinary and reviewed gem receipts](../evidence/ruby-retained-tasks-20261122.json).

### Export a shared Lean resource

List an application-owned heap type in `resources` by its full Lean name,
and select the functions that use it. For the
[Desk example](../../tests/fixtures/ruby-task-resources/Desk.lean):

```json
{
  "schemaVersion": 1,
  "modules": ["Desk"],
  "resources": ["Shared.Ticket"],
  "exports": ["Desk.issue", "Desk.count", "Desk.checkTicket"],
  "nativeEffects": ["filesystem"],
  "targets": {"rubygems": {"name": "ruby-lease-desk", "version": "1.0.0"}}
}
```

Here `Desk.issue` opens a file, so the filesystem grant is necessary.
To share the type with a task gem, build both with the same pinned Lean
toolchain and the same declaring module and imports. Each gem includes the
verified native resource library and loads it automatically. A same-named
type from a different module revision does not become interchangeable.
The [installed gem results](../evidence/ruby-resource-leases-20261122.json)
include a separately built gem with the same type name and layout that the
other two correctly refuse.

Direct arguments are borrowed. A resource returned by a synchronous call,
task, stream pull, or typed error is a separate lease. A scalar callback
can operate alongside a leased argument, as in
[Exchange.revisit](../../tests/fixtures/ruby-task-resources/Exchange.lean).
This contract does not put resources inside copied sums or make them
arguments or replies of the callback itself. See [sharing resources from Ruby](../consume/ruby.md#share-a-lean-resource-between-gems).

## Export arrays and records

Add these definitions to `Parcels.lean`:

```lean
namespace Parcels

structure Parcel where
  label : String
  counts : Array Nat

def reverse (value : Parcel) : Parcel :=
  { value with counts := value.counts.reverse }

end Parcels
```

Select `Parcels` in `modules` and `Parcels.reverse` in `exports`, then set
`targets.rubygems` to a gem name and version your organization owns. Build with
`--target rubygems` as above. The generated module is `LeanBridge::Parcels`;
its `Parcel` class takes the required keywords `label:` and `counts:`.

Arrays and acyclic copied records can nest with supported copied types.
Ruby callers use `Array`, exact integers, and named record classes. Generated
records and variant constructors provide value equality, hashing, and key
pattern matching. Frozen records can contain mutable arrays and strings;
conversions copy those payloads. See the [consumer example](../consume/ruby.md#arrays-and-records).

The [installed collection record](../evidence/ruby-collections-20260922.md)
includes this Lean example and its Ruby caller, original archive identities
and both compiler-checked source paths.

## Export named copied aliases

Declare concrete aliases in Lean and select the functions that use them. No
alias-specific configuration is needed:

```lean
namespace Aliases

abbrev Count := UInt32
abbrev Rows := Array (List Count)

def increment (value : Count) : Count := value + 1
def reverse_rows (value : Rows) : Rows := value.map List.reverse

end Aliases
```

Ruby calls use target values such as `Integer` and nested `Array`. The generated
gem records alias names, unflattened targets and chains in its binding manifest,
README and public API comments, including parameter, result, and record-field
types. It does not create alias constants or wrapper classes. Target validation
and copied ownership still apply.

Ordinary-source and reviewed-IR builds share this behavior. A reviewed contract
must retain named alias references and their definitions; replacing them with
flattened primitive or container types fails compiler reconciliation. See the
[consumer example](../consume/ruby.md#named-copied-aliases) and
[installed evidence](../evidence/ruby-aliases-20260921.md). Aliases can also refer
to [recursive copied types](#export-recursive-values). Acyclic copied aliases
work in [callback and closure payloads](#structured-callback-values).
Recursive callable payloads use [export recursive callbacks and closures](#export-recursive-callbacks-and-closures). Identity-bearing alias targets remain unsupported.

## Export copied tagged variants

Select concrete, non-recursive Lean inductives through the normal export
configuration or a reviewed contract. Lean checks each source constructor and
payload before generation. No Ruby-specific variant configuration is required.

Each family becomes a Ruby class with nested constructor classes, such as
`Signal::Data`. Constructors take required keyword arguments and expose
read-only accessors and `deconstruct_keys` for pattern matching. Objects are
frozen, while contained arrays and strings remain mutable copied values. Calls
reject unknown subclasses, invalid fields, and null cases. The private Fiddle
adapter checks aligned C union layouts and converts only the active payload.
Generated Lean helpers keep runtime tags and object offsets private.

Payloads can contain all nineteen primitives and supported copied containers,
records, and other admitted variants. Recursive families use the profile below.
Generic, indexed, proof-bearing, callable, and identity-bearing payloads remain
outside this copied profile.
Combined native variant builds admit C, C++, Python, Rust, .NET, JVM, Ruby, and Perl
when every selected target accepts the complete API.

Use the [consumer example](../consume/ruby.md#tagged-variants) and inspect the
[installed acceptance record](../evidence/ruby-variants-20260921.md) before
publishing the original gem.

## Export Lists

Ordinary-source and reviewed-IR builds support `List T` in inputs, results, and copied record fields. Elements can use all nineteen primitives, nested Lists and arrays, records, `Option`, `Except`, and binary products. Select concrete exports as usual; no List-specific configuration is required.

Ruby callers use exact `Array` instances. Conversions preserve empty Lists, order, duplicates, nesting, and independent result storage. The existing 16 MiB accounting budgets and 32-level type limit apply. Lists also work in [structured callbacks and closures](#structured-callback-values). See the [consumer example](../consume/ruby.md#lists) and [installed gem evidence](../evidence/ruby-lists-20260921.md).

## Export options, results, and products

Add these definitions to `Compounds.lean`:

```lean
namespace Compounds
def classify (value : Option (Option Unit)) : UInt32 :=
  match value with
  | none => 0
  | some none => 1
  | some (some ()) => 2
def result_nat (value : Except Nat Nat) : Except Nat Nat :=
  match value with
  | .ok value => .error value
  | .error error => .ok error
def tuple_nat (value : Nat × Nat) : Nat × Nat :=
  (value.2, value.1)
end Compounds
```

Select `Compounds` in `modules` and its three functions in `exports`. Set the RubyGems name and version, then use the ordinary build command above. The [consumer example](../consume/ruby.md#options-results-and-products) calls this API without native glue.

Ruby maps `Option` to `nil` or `Some`, `Except` to `Ok` or `Err`, and each `Prod` to an exactly two-element array. Constructors are generated inside the package's public module only when needed. Each call checks the concrete payload types and preserves nested options and products. Mutable payloads are copied. Both ordinary source and [reviewed contracts](../lean/existing-package.md#compile-a-reviewed-contract) have [installed package evidence](../evidence/ruby-compounds-20260920.md); compiler validation still checks reviewed contracts against the Lean definitions.

## Export recursive values

In a Lake package named `recursive`, add these definitions to `Recursive.lean`:

```lean
namespace Recursive

inductive Spine where
  | next (value : Spine)
  | leaf (value : UInt32)

def spine (value : Spine) : Spine := value

end Recursive
```

Select `Recursive` in `modules` and `Recursive.spine` in `exports`. Set
`targets.rubygems.name` to `recursive-api` and `version` to `1.0.0`, then build
with `--target rubygems`. The Lake package name determines the Ruby namespace;
the gem coordinate does not change it.
The [Ruby caller](../consume/ruby.md#recursive-values) uses
`LeanBridge::Recursive::Spine::Next` and `Spine::Leaf` with required `value:`
keywords. The gem bundles its compiled component and runtime; installation does
not invoke a compiler.

The compiler validates finite, concrete copied type graphs, including direct
and mutual recursion, aliases, records, and nested containers. Conversion permits
up to 128 levels and 262,144 nodes, with a shared 16 MiB native-copy budget and a
separate 16 MiB accounted conversion-storage budget. Cyclic Ruby objects and
uninhabited values are rejected. Generated APIs preserve all nineteen primitive
conversions and return independent copies. Recursive values also work in
[callbacks and closures](#export-recursive-callbacks-and-closures). Resources and callable identities inside copied fields, and asynchronous payloads, are not part of this recursive profile; see [export resource-containing values](#export-resource-containing-values) and [export a task or pull stream](#export-a-task-or-pull-stream).

Recursive Ruby packages can share a native build with C, C++, Rust, and Python
when every selected target accepts the complete API. Native calls hold MRI's
GVL; post-fork calls, Ractors, and experimental M:N threads are rejected. A
malformed native result retires the shared runtime across compatible packages.

## Export callbacks and closures

Callback arguments and results can use any of the nineteen primitives, [acyclic copied structures](#structured-callback-values) or [recursive copied values](#export-recursive-callbacks-and-closures). Add these definitions to a Lean module:

```lean
namespace Callables
def callNat (value : Nat) (callback : Nat → Nat) : Nat := callback value
def makeString (captured : String) : Bool → String → String :=
  fun useCaptured value => if useCaptured then captured else value
end Callables
```

Select both exports and set `"arities": { "Callables.makeString": 1 }` in `lean-bridge.exports.json`. That arity leaves the final two arguments in the returned closure. Set `targets.rubygems.name` and `version`, then use the build command above.

For a [reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract), the outer signature determines the arity instead; omit configuration `arities`. The callback contract requires repeated invocation, same-agent re-entry, deferred self-disposal, synchronous value delivery, and the native callback failure policy. Arguments borrow the call; returned closures have explicit leases. Both source paths receive fresh Lean compiler checks before linking.

Generated Ruby functions accept callable objects or a final block. Returned `LeanClosure` objects have `call`, `close`, `closed?`, and `with` for scoped cleanup. Exceptions return to Ruby after native cleanup. Non-local block exits are rejected. Calls use MRI's default 1:1 threading, and closure invocation stays on its creating thread. See the [consumer example](../consume/ruby.md#callbacks-and-returned-lean-closures) and [installed evidence](../evidence/ruby-callables-20260919.md).

### Structured callback values

Arrays, Lists, options, results, products, records, variants and transparent
aliases can appear in callback signatures and returned closures. Select concrete
acyclic copied types. In a Lake package named `structured`, add `Structured.lean`:

```lean
namespace Structured
def callArray (value : Array (Option String))
    (callback : Array (Option String) → Array (Option String)) := callback value
def makeArray (captured : Array (Option String)) :
    Bool → Array (Option String) → Array (Option String) :=
  fun selected value => if selected then captured else value
end Structured
```

Select the exports in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Structured"],
  "exports": ["Structured.callArray", "Structured.makeArray"],
  "arities": { "Structured.makeArray": 1 },
  "targets": { "rubygems": { "name": "structured-api", "version": "1.0.0" } }
}
```

Build with `--target rubygems`. The [Ruby example](../consume/ruby.md#structured-callback-values)
calls these functions from the prepared gem. Reviewed contracts state the outer
signature instead of using configuration `arities`.

Callback arguments and results copy their nested storage. Returned closures copy
captured values and expose `with` and `close` for cleanup. `Some.new(API::UNIT)`
preserves a present Unit; domain errors use `Err`, while callback exceptions
return to Ruby after native cleanup. Resources in copied structures, retained host callbacks, and asynchronous delivery are not part of this callable profile; see [export resource-containing values](#export-resource-containing-values) and [export a callback-taking task](#export-a-callback-taking-task).

## Export recursive callbacks and closures

Export a finite recursive type directly in callback arguments and results:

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

Select these exports in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Structured"],
  "exports": ["Structured.callRecursive", "Structured.makeRecursive"],
  "arities": { "Structured.makeRecursive": 1 },
  "targets": { "rubygems": { "name": "structured-api", "version": "1.0.0" } }
}
```

Build with `--target rubygems`. The
[Ruby caller](../consume/ruby.md#recursive-callback-values) uses generated
`Tree::Leaf` and `Tree::Branch` classes, a Ruby block, and an owned `LeanClosure`.
The adapter validates finite values and retains callback reply storage until
Lean has copied it. Named aliases keep their target representation, including
aliases used only inside callback signatures.

The [recursive conversion limits](#export-recursive-values) apply. Returned
closures retain captures until `close`, scoped `with` cleanup, or finalization.
Invocation belongs to the creating process and Ruby thread lifetime. Native
reentry permits 64 active calls, and compatible packages share 4,096 closure
slots. Malformed native output retires the runtime. Resources and callable identities inside copied fields, retained host callbacks, and asynchronous delivery are not part of this callable profile; see [export resource-containing values](#export-resource-containing-values) and [export a callback-taking task](#export-a-callback-taking-task).

RubyGems-only builds need no extra C package target. A combined native build can
also select C, C++, PyPI, and Cargo when each accepts the complete contract.

## Export resource-containing values

For repeated Linux builds, the producer can [reuse the checked private GMP library](../publishing.md#reuse-checked-gmp-in-native-resource-packages).

Select resource types and the aggregate ownership contract explicitly. In a
Lake package named `owned-aggregates`, add these definitions to `Owned.lean`:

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
def callbackRecord (value : Bundle) (callback : Bundle → Bundle) : Bundle := callback value

end Owned
```

Configure the exports in `lean-bridge.exports.json`:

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
    "rubygems": { "name": "owned-values", "version": "1.2.3" }
  }
}
```

Build with the ordinary `--target rubygems` command. The
[Ruby example](../consume/ruby.md#resource-containing-values) requires the
installed gem and uses generated value classes, `retain`, `with`, and `close`.

The ownership profile supports resource-bearing records, variants, recursive
values, and synchronous callback payloads. All nineteen primitive fields retain
their normal Ruby meaning. Ordinary source and independently reviewed Binding
IR use the same compiler-checked C layouts and lifetime rules. Host callbacks
borrow for one call; retaining a callback argument retains its resource, not
the host callback itself. Parameter-anchored results use the whole-owner API
below. This ownership profile does not deliver results asynchronously; see [export a task or pull stream](#export-a-task-or-pull-stream).

The gem bundles an isolated GMP 6.3.0 library and its source and license notices.
Its loader authenticates native files and shares compatible Lean libraries
across gems. Ruby's system GMP keeps its own allocator. The producer records
both the public C implementation and Ruby's private pointer-call adapter, with
compiler-checked storage assertions. Consumers need no compiler or extension
build. Ruby uses a separate adapter from C, C++, Cargo, and PyPI in combined
builds; those targets still reuse the same compiled Lean component.

Limits are depth 128, 262,144 visits, 16 MiB of native conversion data, and a
separate 16 MiB of accounted Ruby conversion storage per call, including
callbacks and results. Resource use belongs to the creating Ruby thread and
process. MRI Ruby 3.3 on Linux x86-64 with 1:1 threads is required.

## Transfer input ownership

Use the [export-contract syntax](../lean/existing-package.md#declare-export-contracts)
to select `ownership: "transfer"` for a resource-containing parameter. The
[C author example](c.md#transfer-input-ownership) includes the full configuration.
Keep `resources` and `ownedAggregates`, and set the gem coordinate under
`targets.rubygems`. Ordinary Lean analysis and independently reviewed contracts
use the same compiler-checked ownership decisions.

Build with `lean-bridge build --project ./owned --target rubygems --output ./release-owned`.
The Ruby adapter validates all arguments and prepares native snapshots before
consuming their resource leases at the Lean call boundary. Shared aliases close
together; independent retains survive. Errors after handoff do not restore
ownership. See the [Ruby example](../consume/ruby.md#transferred-inputs).

Transfer-enabled gems use `owned-ruby-v2`, ownership contract version 2, and
package receipt version 2. The private Ruby adapter uses version 2 with
`ownedValues` version 3. Package verification reconstructs these contracts from
compiler metadata and rejects changed consumption or alias rules. Packages
without transfers keep their existing versions and generated API.

A combined transfer build can select the implemented native consumer targets.
Ruby keeps its private pointer-call adapter and isolated GMP library while sharing the
compiled Lean component. Building a gem does not upload it.

## Anchor a result to an input

Use the [result-anchor configuration](c.md#anchor-a-result-to-an-input) and set
the package coordinate under `targets.rubygems`. The analyzer checks the same
parameter-relative lifetime contract for ordinary Lean source and reviewed IR.
Build with the ordinary `--target rubygems` command.

The gem returns checked `Value` owners for resource-containing results,
including empty values. Result anchors and transferred parameters require
whole owners. Releasing or consuming an owner expires borrowed descendants;
`retain` and `copy_value` create independent ownership. Raw resource views from
`get` borrow the whole owner. See the
[consumer example](../consume/ruby.md#results-borrowed-from-an-input).

These gems use `owned-ruby-v3`, ownership contract version 3, and package receipt
version 3. The private Ruby adapter uses version 3 with `ownedValues` version 4.
Its receipt authenticates `resultAnchors` separately from `inputTransfers`,
including original-owner selection, transitive expiration, empty-value owners,
copy selectors, and canonical equality. Readers regenerate these rules from
compiler metadata and reject changes. Packages without result anchors retain
their existing API and contract versions.

A combined anchored-result build can select C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI.
The Ruby gem keeps its isolated GMP and private pointer-call adapter while
sharing the compiled Lean component and runtime.

## Export methods and properties

Use `receiver: "method"` or `receiver: "property"` in the
[export contracts](../lean/existing-package.md#declare-export-contracts).
Lean checks the first argument's nominal type; a property has no remaining
arguments. Keep ownership and result-anchor annotations on that same export.
The [C author example](c.md#export-methods-and-properties) shows the shared
configuration. Set your gem coordinate under `targets.rubygems` and build with
`--target rubygems`.

Ruby exposes snake-case methods and zero-argument property readers on checked
`Value` owners while retaining module functions. Generated members verify the
nominal receiver and preserve original-owner transfers, receiver-relative
results, and anchors on other arguments. Record fields remain fields on the
raw value. Members do not replace `get`, `retain`, `close`, or other ownership
operations; conflicting names reject during generation. See the
[installed consumer example](../consume/ruby.md#methods-and-properties).

Receiver gems use `owned-ruby-v4`, ownership contract version 4, and package
receipt version 4. Their private adapter uses version 4 with `ownedValues`
version 5. Authentication checks `receiverExports`, member names, declaration
kinds, and lifetimes against compiler metadata. Packages without receivers keep
their existing APIs and versions. Receiver-only APIs need no callback, copied
aggregate, or borrowed-result capability unless their declarations use it.

Combined receiver builds can select C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI. Ruby keeps
its private pointer-call adapter and isolated GMP library. The targets share
the compiled Lean component and runtime; each generated package carries its
own authenticated loader and ownership contract.

## Anchor a callback result to its argument

A returned Lean function can borrow its result from one of its own arguments.
Keep `resources` and `ownedAggregates`, and place the decision inside the
export's `callable.result` contract. For a function with the type
`Bundle → Bool → Bundle → Bundle`, select one outer argument with
`"arities": { "Owned.makeRecord": 1 }`. The returned function then has two
arguments; this contract selects its second argument:

```json
{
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
```

Place that object under `contracts["Owned.makeRecord"]`. Reviewed contracts
record the same decision on the callable result. The anchor names belong to
that callable, not the outer export or its private closure handle.

Ruby callers pass a checked `Value` for the selected argument. That argument's
original owner controls the result and every borrowed descendant, including
empty recursive values. Closing its last alias, exiting its creating thread, or
transferring it expires the result. `retain` and `copy_value` create independent
ownership. See the [Ruby example](../consume/ruby.md#results-borrowed-from-a-callback-argument).

Host callbacks may return the declared payload or a whole `Value`. The bridge
validates and converts the reply before the callback's borrowed arguments
expire. Recovery replies obey the same rule. Host callback storage still lasts
only for the call; this contract does not enable asynchronous delivery.

Build with `--target rubygems`. Callback-result gems use `owned-ruby-v5`,
Ruby ownership contract and gem receipt version 5, and native ownership model
version 6. The builder keeps callback-result anchors separate from export-result
anchors, receiver members, and consuming inputs. Combined releases can select
C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP, WIT/WASI, and npm when every target accepts the complete API.
Ruby retains its private adapter and GMP library while sharing the native Lean
component with the other native packages.

## Build the gem

The separate Alpha fixture retains its resource and callback examples.

From the Lean Bridge checkout with its pinned Nix environment:

```sh
nix --extra-experimental-features 'nix-command flakes' build \
  .#rubygems-package --out-link build/publish-rubygems
```

The fixture writes `build/publish-rubygems/lean_bridge_alpha-0.0.0.gem` and `rubygems-projection.json`. It bundles the Ruby API and native Lean libraries. Consumers use MRI Ruby 3.3 on x86-64 Linux with glibc 2.38 or newer; installation runs no native extension build.

For an existing verified universal bundle, use Ruby 3.3's `gem` command and a new output directory:

```sh
node scripts/build-rubygems-package.mjs \
  --bundle build/consumer-universal-bundle --output build/rubygems-package \
  --gem /absolute/path/to/ruby-3.3/bin/gem
```

Run the [Ruby consumer example](../consume/ruby.md) against the package before publication review. Contributors can also run the [managed acceptance checks](../contributing/testing.md#consumer-acceptance).

## Establish ownership and version

The example gem is `lean_bridge_alpha` version `0.0.0`. Do not upload that fixture to RubyGems.org.

For ordinary projects, set `targets.rubygems.name` and `targets.rubygems.version` before building. Names use lowercase letters, digits, underscores, and hyphens. Versions use three numeric parts and an optional dot-separated prerelease, such as `2.0.0.rc.1`. Hyphenated prereleases are rejected to prevent RubyGems from silently changing the version. Review source licenses and author metadata before publication; the generated gem marks the package license as `Nonstandard`.

For the separate Alpha fixture, update the reviewed [universal package mapping](../../src/release/universal-release-bundle.mjs), [Ruby generator](../../src/backends/ruby/generate.mjs), and [Alpha identity/version input](../../poc/lean-link-spike/bindings/alpha.binding-ir.json), then regenerate and test the bundle and gem.

Do not rename the archive or edit its gemspec after candidate approval. For a private package, review generating `allowed_push_host` metadata to restrict the destination; the current generated gemspec does not set it. [RubyGems publishing and private hosts](https://guides.rubygems.org/publishing/)

## Freeze and verify the candidate

For an ordinary release, reproduce the build from another source location, compare its archive hash, and execute a fresh installed consumer. Preserve the original gem and `native-release.json` for review.

The signed-candidate workflow below applies to the universal Alpha bundle, not ordinary gems. Use a clean committed checkout. The publication ecosystem is `rubygems`; its binding target is `ruby`.

```sh
node scripts/lean-bridge.mjs publish --project . --target rubygems --dry-run \
  --output build/rubygems-candidate
```

Recheck the manifest and candidate bytes:

```sh
node --input-type=module -e '
import { verifyPublishManifest } from "./src/release/publish-manifest.mjs";
const result = await verifyPublishManifest({
  manifestPath: process.argv[1], requestedTargets: ["rubygems"]
});
console.log(JSON.stringify(result.manifest.targets, null, 2));
' build/rubygems-candidate/publish-manifest.json
```

Use the reviewed archive path, name, version, and hash. Retain the [sandbox record](../contributing/sandbox-release.md#rehearse-a-registry-release) and complete the [production approvals](../publishing.md#build-and-approve-the-same-artifacts) for the chosen host.

The installed CLI has only the npm transaction adapter. `gem push` does not create a Lean Bridge signed completion receipt. A reviewed integration must bind the actual host and authority; a universal manifest naming RubyGems.org does not authorize a different private host.

## Authenticate and push

Set the non-secret archive path and controlled endpoint:

```sh
export LEAN_BRIDGE_GEM_ARCHIVE=/absolute/path/to/the-reviewed-package.gem
export LEAN_BRIDGE_GEM_HOST=https://gems.example.invalid
```

Replace the placeholders with approved values. Your credential provider injects `GEM_HOST_API_KEY`; give it push access to the owned gem, not owner-management or yank permissions unless that job requires them. Keep the token out of source files, shell history, and logs. [RubyGems API-key scopes and environment authentication](https://guides.rubygems.org/api-key-scopes/)

An authorized operator runs:

```sh
set +x
: "${GEM_HOST_API_KEY:?Supply the approved gem-host credential}"
gem push "$LEAN_BRIDGE_GEM_ARCHIVE" --host "$LEAN_BRIDGE_GEM_HOST"
```

The explicit `--host` selects the intended gem server. If that server requires MFA or another authentication flow, use its approved interactive or CI credential workflow rather than weakening account protection. [RubyGems push command](https://guides.rubygems.org/command-reference/#gem-push)

### Publish to RubyGems.org

After the owned name, regenerated package, sandbox record, and production approvals are ready, select RubyGems.org and run the same push command:

```sh
export LEAN_BRIDGE_GEM_HOST=https://rubygems.org
```

The account represented by `GEM_HOST_API_KEY` must own the gem or have permission to create its unused name. If the generated gem has `allowed_push_host`, it must agree with this reviewed public destination. [RubyGems.org publication and ownership](https://guides.rubygems.org/publishing/)

## Download, compare, and install

Set the name and version from the reviewed candidate. Use a new download directory and clear default gem sources for this fetch:

```sh
export LEAN_BRIDGE_GEM_NAME=your_owned_gem
export LEAN_BRIDGE_GEM_VERSION=1.0.0
mkdir build/rubygems-published-download
cd build/rubygems-published-download
gem fetch "$LEAN_BRIDGE_GEM_NAME" --version "$LEAN_BRIDGE_GEM_VERSION" \
  --platform x86_64-linux --clear-sources --source "$LEAN_BRIDGE_GEM_HOST"
export LEAN_BRIDGE_GEM_FILE="$LEAN_BRIDGE_GEM_NAME-$LEAN_BRIDGE_GEM_VERSION-x86_64-linux.gem"
cmp "$LEAN_BRIDGE_GEM_ARCHIVE" "$LEAN_BRIDGE_GEM_FILE"
sha256sum "$LEAN_BRIDGE_GEM_FILE"
```

Ordinary gems use the `x86_64-linux` platform suffix. The Alpha fixture uses the generic `ruby` platform and has no filename suffix; select that platform and filename when downloading the fixture. If the private host requires download authentication, configure its approved read credential separately. `GEM_HOST_API_KEY` authenticates publication; do not assume it configures every private download client. [RubyGems fetch command](https://guides.rubygems.org/command-reference/#gem-fetch)

The downloaded digest must match the reviewed manifest. Install only after comparison:

```sh
export GEM_HOME="$PWD/.gems"
export GEM_PATH="$GEM_HOME"
gem install "$LEAN_BRIDGE_GEM_FILE" --local --install-dir "$GEM_HOME" --no-document
```

Run the [Ruby program](../consume/ruby.md#write-the-application) against that installation. Save its output, the host, coordinate, upload result, and downloaded hash with the candidate.

Where an integrated publisher supplies a signed receipt, also run [recipient archive verification](../consume/receive-package.md#authenticate-a-signed-archive) with the separately trusted signer-policy identity.

## Recover a failed or incorrect release

After an interrupted upload, fetch the existing version and compare it before retrying. Matching bytes establish that the archive arrived; mismatched bytes require investigation and a new reviewed version.

If the release owner authorizes removal, `gem yank` removes the selected version from the host's index. RubyGems.org also removes the gem file, but mirrors may already have copied it. Rotate any exposed secrets even after a yank. [RubyGems removal policy](https://guides.rubygems.org/removing-a-published-gem/)

Use a new reviewed version for corrected content; do not use yanking to replace the archive under an existing release identity.

Keep the failed upload records, original archive, and recovery decision. Do not grant a publishing token yank rights merely to make retries easier.

### Publish a RubyGem

The package-manager recipe above remains available at this address. Return to [target selection](../publishing.md) or [consumer installation](../consume.md).
