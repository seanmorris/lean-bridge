# Build and publish Python packages

Build an ordinary Lake project into a prepared Python wheel with `--target pypi`. Consumers install it with pip and call typed Python functions without compiling Lean or configuring native libraries. Synchronous callbacks and returned Lean closures accept copied values. Resource-containing values use the explicit ownership profile below.

For ordinary-source builds, declare the library's [description, authors and URLs](../publishing.md#declare-package-metadata) once in `lean-bridge.exports.json`.

Upload the generated platform wheel with Twine, then download and verify that same file before running the Python consumer. Twine uploads existing distribution files without rebuilding them. This guide uses TestPyPI for the operator-authorized registry exercise. [Twine documentation](https://twine.readthedocs.io/en/stable/).

Only builds without `hostImports`, `taskExports`, `asyncIterators`, `iterators` or `nativeEffects` produce a wheel that PyPI accepts: one `py3-none-manylinux_2_38_x86_64` file. A build that selects any of those keys produces two wheels: a component tagged for one CPython ABI and `linux_x86_64`, and the shared runtime `lean-bridge-host-runtime` with a local version of the form `1+<hash>`. PyPI and TestPyPI do not accept local versions or the plain `linux_x86_64` tag, so give those two wheels to consumers directly or through a private index.

## Build an ordinary Lean project

Prepare the source and select exports using [shared export configuration](../lean/existing-package.md#configure-exports). The ordinary Python path accepts pure functions over nineteen copied primitives, concrete copied aliases, arrays, Lists, copied records, tagged variants, `Option`, `Except` and nested binary products, including bounded recursive values. A separate callable profile accepts synchronous primitive callbacks and returned closures. Set the distribution name and an exact normalized three-part PEP 440 version:

```json
{
  "schemaVersion": 1,
  "modules": ["Iris"],
  "exports": ["Iris.echo_u32", "Iris.echo_nat", "Iris.echo_text", "Iris.array_u32"],
  "targets": {
    "pypi": { "name": "iris-api", "version": "2.0.0rc1" }
  }
}
```

Use a lowercase hyphen-separated distribution name you own. For these copied-value and callable packages, Python imports follow the compiled component name, not the distribution name: component `iris` becomes `lean_iris`. Release versions such as `1.2.3`, `2.0.0rc1` and `1.2.3.post1` are accepted. The development default is `0.0.0+local`; choose a public version before uploading to PyPI.

On Linux x86-64 with the pinned Lean toolchain, native C compiler and Python 3.11 or newer available, run:

```sh
lean-bridge build --project ./iris --target pypi --output ./release-iris
```

Set `LEAN_BRIDGE_PYTHON` to an absolute interpreter path if Python is not available as `python3`. The build checks generated Python syntax without loading ambient Python modules. It creates `release-iris/archives/iris_api-2.0.0rc1-py3-none-manylinux_2_38_x86_64.whl`. The wheel contains generated functions, frozen record classes, stubs, verified native libraries, compiler receipts and license notices. It needs no extension build or setuptools at installation. This path emits a wheel, not an sdist.

Deep type annotations use standard `TypeAliasType` boundaries while keeping
precise list-or-tuple inputs and tuple results. For these packages, wheel metadata
declares `typing_extensions>=4.6,<5` on Python 3.11 only. pip handles that dependency;
Python 3.12 and newer use the standard library. Do not tell consumers to disable
dependency resolution. For disconnected deployments, prepare a wheelhouse using
the [offline installation recipe](../consume/python.md#ordinary-project-packages).
The package-set receipt covers your original wheel, not third-party dependencies.

Repeat `--target` to combine PyPI with npm, CPAN, C, C++, Cargo, NuGet, Maven, RubyGems or WIT/WASI when their type profiles all accept the exports. Lean compiles once per required native/Wasm profile. A failed projection leaves no partial release directory.

Before upload, run `lean-bridge verify --receipt ./release-iris/package-set-receipt.json` and the [installed Python example](../consume/python.md#ordinary-project-packages). Distribute the receipt, its `.json.sha256` sidecar and the original `archives/` paths with the wheel for [Node-only verification](../consume/receive-package.md#verify-a-local-package-set). These unsigned checks detect byte and metadata drift; they do not authenticate the publisher. The [acceptance record](../evidence/native-python-20260915.md) covers relocated builds, offline pip installation, cleanup and shared-runtime composition.

Use the Twine upload and download checks below for an ordinary wheel too. The Alpha-specific source projection and preflight are separate.

## Call Python objects from Lean

The [meter project](../../tests/fixtures/python-host-meter/lean-bridge.exports.json)
shows the two sides of this interface. The application supplies a Python
class with a `read()` method. A public Lean function accepts an instance and
returns its reading:

```lean
import LeanBridge.Host.Python
namespace Workshop
open LeanBridge.Host.Python

def readLevel (box : Box) : IO UInt32 := box.read
end Workshop
```

In `lean-bridge.exports.json`, set `hostImports` to
[`lean-bridge.hosts.json`](../../tests/fixtures/python-host-meter/lean-bridge.hosts.json).
That file describes the **imports**: a nominal `Box` and its borrowed
receiver and copied `UInt32` result. Select the application's own public
functions with `modules` and `exports`. Lean Bridge generates the import
module; don't add your own `LeanBridge/Host/Python.lean`.

Choose `host.identity` per nominal kind. Use `weak-canonical` to share the
same Python object without holding it for the whole binding. Use
`strong-canonical` when a successful host-member result or a fully validated
call should pin the instance until the last compatible binding closes.
Neither mode uses the object's `__hash__` or `__eq__` to establish identity.

Build the Lake package on Linux x86-64 with Lean 4.32.2, a C compiler, and CPython 3.11 or 3.12
with its shared library and development headers. From the repository root:

```sh
lean-bridge build --project tests/fixtures/python-host-meter \
  --target pypi --output build/meter-release
lean-bridge verify --receipt build/meter-release/package-set-receipt.json
```

The CLI compiles the selected modules and inspects their fresh Lean interfaces.
The release contains `binding-ir.json` (the **exports**), a compiler evidence
file, and two wheels under `archives/`: the CPython-specific component and
its exact shared-runtime dependency. This profile uses the distribution name
with underscores for the Python import: `lean-meter` becomes `lean_meter`.
Give consumers both wheels. See
[binding a Python class](../consume/python.md#bind-a-python-object-that-lean-calls)
for the offline installation and call.

For a reviewed build, copy the emitted `binding-ir.json` into your source
project as `api.binding-ir.json`. Keep `modules` and `hostImports`; the review
can now supply the export list. The next build checks the review against
fresh signatures, effects, ownership and the host-import identity. A mismatch
stops the build before it exposes a release. Editing documentation alone does
not change the API contract.

The Lean signature controls what the Python caller receives:

| Exported Lean result | Installed Python call |
| --- | --- |
| `IO α` | Returns the value. An unhandled exception from a Python method reaches its caller as the original exception. |
| `IO (α → IO β)` | Returns a typed, closable `LeanClosure[α, β]` tied to the creating host binding. |
| `EIO ε α` | Returns the value on success; raises the package's `LeanEIOError` with the original typed payload on failure. |
| `Except ε α` or `IO (Except ε α)` | Returns `Ok(value)` or `Err(error)`. Returning `.error` does not raise. |

These calls are synchronous. Export arguments may be copied scalars or
declared host objects. Returned `Except` values and `EIO` error payloads may
nest and contain either supported copied values or the Python classes named
in your import contract. The generated contract records a lease when a
result or error can carry a host object. For example,
`EIO Nat (Except String UInt32)` has two distinct error channels: a thrown
`Nat` and a returned `String`. See the [compiled example](../../tests/fixtures/host-object/Workshop.lean).
For worker results and stream items, select the [async export](#let-a-lean-task-call-python) too.
This profile builds one target at a time. Python host-member calls themselves
are synchronous; compound member arguments and custom native objects are not supported.

To keep an application object for a later call, return a function that
captures it. For example:

```lean
def reader (captured : Box) : IO (UInt32 → IO UInt32) :=
  pure fun extra => do
    return (← captured.read) + extra
```

Select the factory as an ordinary export; it does not belong in `taskExports`.
The returned function takes one explicit, nondependent argument. Its argument
and reply may each be a copied scalar or an imported Python class. Lean
Bridge checks host-member dependencies and native effects in the function
body as well as the factory. For instance, a returned file reader needs
`nativeEffects: ["filesystem"]` even if the factory itself reads nothing.
See the [Lean fixture](../../tests/fixtures/python-host-closures/Closures.lean)
and [Python usage](../consume/python.md#call-a-lean-function-that-remembers-your-python-object).

## Export synchronous IO to Python

Select the functions in `exports`, [declare native OS access](../lean/export-decisions.md#declare-native-os-access),
and build with `--target pypi`. Use `nativeEffects: []` for an API that
needs no OS access. The `native-python-io-v1` package exposes ordinary Python
functions; the exact shared runtime wheel is a package dependency. No host
binding or asyncio loop is required. See [how Python handles errors](../consume/python.md#call-synchronous-io).

## Export a shared Lean resource

Use `resources` for an opaque Lean-owned heap type. For example, Desk issues a
`Shared.Ticket` that owns a mutable counter and a file descriptor:

```json
{
  "schemaVersion": 1,
  "modules": ["Desk"],
  "exports": ["Desk.issue", "Desk.count", "Desk.checkTicket"],
  "resources": ["Shared.Ticket"],
  "nativeEffects": ["filesystem"],
  "targets": {"pypi": {"name": "lease-desk", "version": "1.0.0"}}
}
```

The [Desk module](../../tests/fixtures/ruby-task-resources/Desk.lean) imports
the [resource definition](../../tests/fixtures/resource-tasks/Shared.lean).
Select the same definition in a second package's `resources` list to borrow
or return tickets there. Its compiler and declaring module's transitive
application imports must match; unrelated entry modules need not match.
The two packages share the Python class and ownership ledger. No Python
implementation of the resource or separate namespace package is required.

Build each project normally with `--target pypi`. Select genuine task
factories in `taskExports`, and pull protocols in `asyncIterators`. A direct
resource can be an argument, result, declared failure, or stream item.
Resource-containing copied sums are a different contract; `resources` by
itself does not make their ownership unambiguous. See
[how Python code uses the installed pair](../consume/python.md#share-a-lean-resource-across-packages)
and the [wheel verification receipts and replay instructions](../evidence/python-resource-leases-20261123.json).

## Export a Lean task to asyncio

If the Lean code uses files, environment variables, or other OS facilities,
[declare its native OS access](../lean/export-decisions.md#declare-native-os-access).
Scheduling a task or waiting for its result does not require a grant.

Use `taskExports` to select functions that should deliver an awaitable on Linux
x86-64 CPython. The [Timers package](../../tests/fixtures/python-lean-tasks/Timers.lean)
needs no host-import contract. Its delayed calculation runs on Lean's scheduler:

```lean
def later (n : Nat) : BaseIO (Task Nat) := BaseIO.asTask do
  IO.sleep 15
  return n * 3
```

List the Lean name in `taskExports` and select its module with `modules`.
If the package also exports ordinary calls, include the complete public list
in `exports`. For a reviewed build, keep `taskExports` and supply the emitted
API as `api.binding-ir.json` instead of listing `exports`. Both routes check
the actual Lean signatures. For the [full example](../../tests/fixtures/python-lean-tasks/lean-bridge.exports.json):

```sh
lean-bridge build --project tests/fixtures/python-lean-tasks --target pypi --output build/timers
lean-bridge verify --receipt build/timers/package-set-receipt.json
```

An explicitly selected `Task α`, `BaseIO (Task α)`, `IO (Task α)`, or
`EIO ε (Task α)` delivers `α`. A startup failure from `EIO` raises the typed
exception when awaited. An `Except` **inside** the task stays a returned value
unless you explicitly select terminal `IO.Error` delivery as described below.
Ordinary `IO α` is not an async contract. A factory without retained callbacks
starts on the calling thread: put long-running work *inside* its task.
Task arguments may use copied scalars or opaque objects declared in
`hostImports`; results may nest `Except` over these values. A worker can
carry the object and pass it back. It cannot invoke a Python member directly:
take a callback and let the generated adapter dispatch it on the Python loop.
[Use the installed awaitable](../consume/python.md#await-a-lean-task).

### Let a Lean task call Python

Use an ordinary unary Lean function argument, `α → IO β`. Either side can
be a copied scalar or a Python class from the package's import contract.
For example:

```lean
def repeatCall (s : String) (f : String → IO String) :
    BaseIO (Task (Except IO.Error String)) :=
  IO.asTask do f (← f s)
```

In [the example package](../../tests/fixtures/python-retained-tasks/Retained.lean),
this declaration lives in the `Retained` namespace. Select it in
`lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Retained"],
  "taskExports": ["Retained.repeatCall"],
  "taskIOErrors": ["Retained.repeatCall"]
}
```

`taskIOErrors` selects the **outer** `Except IO.Error` of a task result as
its failure channel. Lean checks that exact signature. Without this selection,
`IO.Error` is not a copied payload, so the build rejects that signature; it
doesn't silently reinterpret it. A successful value can still contain its own
`Except`. Keep the selection for reviewed builds, too.

Each callback parameter allows repeated calls by default. To admit only one,
add `"taskCallbackPolicies": [{"declaration": "Retained.repeatCall", "parameter": "f", "invocation": "once"}]`
to the configuration. Use the binder name from the Lean declaration.
In this example the second call to `f` fails, even if Lean caught an
exception from the first one. A different parameter or a fresh invocation
of `repeatCall` gets its own allowance. A reviewed interface cannot change
the allowance selected by the source project.

The package runs callback-capable factories on Lean's scheduler, including
calls made before the factory returns a task. It dispatches each invocation
to the owning Python event loop and resolves a Lean promise with the reply.
To propagate the original Python exception, rethrow the caught `IO.Error`
itself; `IO.ofExcept` turns it into text and constructs a different error.
Cancellation revokes the callback even if Lean stored the function for later.
Each export call can queue up to 256 unanswered requests and retain up to
4,096 caught Python exceptions. Keep callbacks short so other event-loop
work can run. [Call the installed package](../consume/python.md#pass-a-callback-to-a-lean-task).

For a class-bearing signature such as `Box → (Box → IO Box) → BaseIO (Task (Except IO.Error Box))`,
keep the package's `hostImports` and select the function in `taskExports` and
`taskIOErrors`. The reviewed route uses the same selections. The [Lean fixture](../../tests/fixtures/python-host-tasks/Workers.lean)
also returns a box as a typed failure and as a cursor item. The
[Python caller](../consume/python.md#pass-your-objects-through-a-lean-task) gets
the original instance. A wrong callback return type fails the call even if the
Lean function catches `IO.Error`; a Python exception raised by the callback
can be caught by Lean or propagated unchanged.

## Export a synchronous iterator

Select a factory, a pull operation and a finalizer under `iterators` in
`lean-bridge.exports.json`. Only the factory belongs in the public export list:

```json
{
  "schemaVersion": 1,
  "modules": ["Counting"],
  "exports": ["Counting.numbers"],
  "iterators": [{"open": "Counting.numbers", "next": "Counting.next", "close": "Counting.finish"}],
  "nativeEffects": [],
  "targets": {"pypi": {"name": "lean-counting", "version": "1.0.0"}}
}
```

The [Lean example](../../tests/fixtures/python-sync-iterator/Counting.lean)
keeps the concrete cursor type private to the component. Its factory can be
pure or use `BaseIO`, `IO`, or `EIO`. The pull takes that cursor and
returns an immediate `Option α` in `BaseIO`, `IO`, or `EIO ε`;
the finalizer takes the same cursor and returns `BaseIO Unit`.
The compiler checks all three functions, including native effects in the
pull and finalizer. A reviewed interface must agree on the pull effect,
error types, and protocol names. Use `asyncIterators` for a task-backed
pull. The standalone PyPI cursor package does not mix the two delivery modes.

## Export an async iterator

Choose three public Lean definitions: a factory for your own cursor, a pull
operation that returns a real task, and a close operation. Only the factory
appears in the installed Python API. List the modules defining all three in
`modules`. For example, the [Timers source](../../tests/fixtures/python-lean-tasks/Timers.lean)
defines `units : Nat → BaseIO UnitCursor`, `nextUnit : UnitCursor → BaseIO (Task (Option Unit))`,
and `closeUnits : UnitCursor → BaseIO Unit`. Select them in `lean-bridge.exports.json`:

```json
{
  "schemaVersion": 1,
  "modules": ["Timers"],
  "asyncIterators": [
    {"open": "Timers.units", "next": "Timers.nextUnit", "close": "Timers.closeUnits"}
  ]
}
```

The factory can return the cursor directly or in `BaseIO`, `IO`, or `EIO ε`.
Keep the factory, task creation, and close operation short: they run on the
calling event loop. Put work for the next element inside the task. Each call
to `next` produces one task; `some x` emits one item and `none` ends the stream.
To report a typed pull failure, return `BaseIO (Task (Except ε (Option α)))`.
An `Except` **inside** `Option` is an element, not a failed pull. Items and
typed errors use the same copied scalars and nested `Except` as task results.

Close may run while a cancelled task is still finishing. Synchronize any
shared cursor state, and have workers check `IO.checkCanceled` when appropriate.
On the owning live runtime, the bridge calls close once for every opened
cursor, including after exhaustion and failure. An iterator closed before
its first pull never opens. Neither a forked child nor a retired runtime
runs the original cursor's Lean cleanup.
Both build routes check the actual cursor and helper signatures; a reviewed
API must name the same helpers. A factory, pull, or close operation that
calls a Python host member is rejected even if the call is indirect.
[Consume the stream in Python](../consume/python.md#read-a-lean-stream).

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
`targets.pypi` to a distribution name and version you own. Build with
`--target pypi` as above. The generated module is `lean_parcels`, and its
`Parcel` class takes `label` and `counts` fields.

Arrays and acyclic records can nest with the other supported copied types.
Python callers use the generated dataclasses, ordinary integers and lists or
tuples. Returned arrays are independent tuples. Required fields retain their
order and meaning; reserved Python names gain a trailing underscore, with
collisions rejected before packaging. Run the
[consumer example](../consume/python.md#arrays-and-records) against the original
wheel before publishing. The [installed collection record](../evidence/python-collections-20260922.md)
covers both source paths, Python 3.11/3.12, exact typing and conversion-failure cleanup.

## Export options, results and products

Both ordinary-source and reviewed-IR builds compile `Option T`, `Except E T`
and `A × B`. Their contents can use all nineteen primitives, arrays, Lists, acyclic
records and these constructors recursively, within the 32-level type limit.
Python receives generated `Some`, `Ok` and `Err` wrappers and binary tuples.
Unit and nested options retain their presence; success and error retain their
branch when payload types match. `Except` errors remain returned values.

The wheel includes the wrappers, type aliases and stubs. Consumers need no
constructor numbers, serialization layer or manual runtime configuration.
Python conversions and native copies each have a 16 MiB call budget. Resources
and callbacks inside copied values are not admitted. Recursive data uses the
[graph adapter](#export-recursive-values).
Acyclic compound values also work as [callback and closure payloads](#structured-callback-values).

Run the [compound consumer example](../consume/python.md#options-results-and-products)
before publishing. The [acceptance record](../evidence/python-compounds-20260920.md)
covers both source paths, offline installation, nested values and cleanup.
Combined builds require every selected target to support the same API.

## Export copied Lists

Export `List` parameters, results or record fields without a target-specific
annotation. Python accepts exact lists or tuples and returns owned tuples.
Lists can nest with arrays, copied records, options, results and binary products.
Their conversion limits match the other copied containers. List and Array keep
distinct contract types even though both use Python sequences. Lists also work
as [callback and closure payloads](#structured-callback-values).
See the [consumer example](../consume/python.md#lists)
and [installed checks on both source paths](../evidence/python-lists-20260920.md).

## Export named copied aliases

Concrete `abbrev` and type-valued `def` aliases retain public names as Python
`TypeAlias` declarations. Both source paths preserve checked alias targets and
chains in the contract. Functions and record fields use the named annotations;
the private adapter keeps the target's storage, validation and cleanup rules.
Aliases can name supported primitives, copied records, arrays, Lists, options,
results and binary products. Names that collide with Python builtins, functions,
records or generated helpers fail before packaging.

An alias of `Unit` emits `TypeAlias = None`, which strict type checkers accept.
An alias of `Nat` still rejects negative values. Python's numeric annotations do
not encode fixed-width ranges, so runtime validation remains necessary.
See the [consumer example](../consume/python.md#named-aliases) and
[installed wheel and stub checks](../evidence/python-aliases-20260921.md).
Concrete aliases can also name supported recursive values and appear in callback
and closure signatures. Generic aliases and alias cycles are not admitted.

## Export tagged variants

Export functions over concrete, non-recursive Lean inductives without a
Python-specific annotation. Both source paths compile typed constructor helpers
and include named frozen dataclasses and union annotations in the wheel.
For a Lean `Signal.data` constructor, the public class is `SignalData`.
Case classes support structural pattern matching; consumers do not pass Lean
constructor numbers or configure the runtime.

Payloads can contain all nineteen primitives and supported copied containers,
records and other variants. The adapter reads only the active case and releases
native output even if Python conversion raises. Generated constructor names and
escaped field names must be unique. Naming collisions fail before compilation.
Recursive values use the graph adapter below. Generic, indexed, callable and
identity-bearing payloads remain outside the copied projection.

Run the [variant consumer example](../consume/python.md#tagged-variants) before
publishing. The [installed acceptance record](../evidence/python-variants-20260921.md)
covers original offline-installed wheels, independent source contracts, strict
type checking and failure cleanup. Combined builds require every selected
target to accept the same signatures.

## Export recursive values

Export concrete recursive records and inductives without a Python-specific
annotation. For example:

```lean
namespace Recursive
inductive Spine where
  | next (value : Spine)
  | leaf (value : UInt32)
def spine (value : Spine) : Spine := value
end Recursive
```

Select `Recursive.spine` in `lean-bridge.exports.json` and build with
`--target pypi`. The wheel contains named constructor dataclasses, precise recursive
stubs, checked native conversions and the automatic runtime loader. Consumers
do not need Lean, a C compiler, GMP or Boost.

Both source paths support direct and mutual recursion, copied records,
transparent concrete aliases, all nineteen primitives and nested containers,
options, results and products. Schema references stay finite; values have a
128-level depth limit and a 262,144-node visit limit. Arguments and output share
the 16 MiB native-copy allowance, with a separate 16 MiB accounted Python
conversion-storage allowance. These budgets do not bound Lean working memory
or all Python allocator overhead.

Names and escaped fields must be unique. Cycles, malformed native branches,
uninhabited inputs and unsupported effect or ownership policies are rejected.
Calls use exact generated classes; Python subclasses are not alternate
constructors. Native results clear on conversion exceptions. Run the
[recursive consumer example](../consume/python.md#recursive-values) against the
prepared wheel before publishing. Combined builds require each selected
target to support the same recursive API.

The [installed wheel checks](../evidence/python-recursive-packages-20260923.md)
cover ordinary and reviewed contracts, original offline-installed archives,
relocation, strict typing and deterministic rebuilds. The package assembler
checks graph metadata and regenerated native adapter sources before packaging.

## Export callbacks and closures

Callback arguments and results can use any of the nineteen primitives and the copied structures below, including bounded recursive values. The generated Python API accepts typed callables and returns callable `LeanClosure` objects with `close()` and context-manager support. Consumers do not write native declarations.

For example, add these definitions to your Lean module:

```lean
namespace Callables
def callNat (value : Nat) (callback : Nat → Nat) : Nat := callback value
def makeString (captured : String) : Bool → String → String :=
  fun useCaptured value => if useCaptured then captured else value
end Callables
```

Select both exports and set `"arities": { "Callables.makeString": 1 }` in `lean-bridge.exports.json`. That arity leaves the final two arguments in the returned closure. For a [reviewed contract](../lean/existing-package.md#compile-a-reviewed-contract), the outer signature determines the arity instead; omit configuration `arities`.

Both source paths enforce synchronous value delivery, repeated invocation, same-agent re-entry, deferred self-disposal and the native callback failure policy. Host callbacks are call-scoped borrows; returned closures are explicit leases. Retained host callbacks, callable containers and asynchronous delivery are rejected. All native-runtime targets admit primitive callables. Combined builds still require every selected target to accept the same API and author configuration.

Run the [installed callable example](../consume/python.md#callbacks-and-returned-lean-closures) before publishing. The [acceptance record](../evidence/python-callables-20260918.md) includes exact wheel identities, source-hidden offline installation and lifetime checks.

## Structured callback values

Arrays, Lists, options, results, binary products, acyclic records, variants and
concrete aliases can cross callbacks and returned closures on both source paths.
For example:

```lean
namespace Structured

def callArray (value : Array (Option String))
    (callback : Array (Option String) → Array (Option String)) :=
  callback value

def makeArray (captured : Array (Option String)) :
    Bool → Array (Option String) → Array (Option String) :=
  fun selected value => if selected then captured else value

end Structured
```

Select `Structured.callArray` and `Structured.makeArray`. For ordinary source,
set `"arities": { "Structured.makeArray": 1 }`. A reviewed contract owns the
outer arity instead. Build with `--target pypi`; consumers use the generated
functions from the wheel without configuring native callbacks.

Python callbacks receive owned tuples for arrays and Lists, and can return exact
lists or tuples. Returned closures accept those input containers and return
owned copies. Nested options retain every presence layer; `Except` uses `Ok` and
`Err` independently of Python exceptions. The generated stubs distinguish input
containers from callback arguments and closure results. Run the
[structured consumer example](../consume/python.md#structured-callback-values)
against the prepared wheel before publishing.

Host callbacks remain call-scoped borrows. Resource-containing aggregates and asynchronous delivery are not part of this callable profile; see [export resource-containing values](#export-resource-containing-values) and [export a Lean task to asyncio](#export-a-lean-task-to-asyncio). Higher-order callbacks still need adapter support.
Combined builds require every selected target to accept the same structured
signature.

## Export recursive callbacks and closures

The graph adapter accepts finite recursive values inside synchronous callback
arguments and results. Returned closures can capture and receive the same values:

```lean
namespace Structured

inductive Tree where
  | leaf (value : Nat)
  | branch (children : Array Tree)

def callRecursive (value : Tree) (callback : Tree → Tree) : Tree :=
  callback value

def makeRecursive (captured : Tree) : Bool → Tree → Tree :=
  fun selected value => if selected then captured else value

end Structured
```

Select both functions, build with `--target pypi`, and set
`"arities": { "Structured.makeRecursive": 1 }` for ordinary source. A reviewed
contract supplies the outer arity itself. No extra public C package is required.
Combined recursive-callable builds support C, C++, Cargo, PyPI, RubyGems, NuGet, Maven, CPAN, native PHP and WIT/WASI targets.

Python receives `TreeLeaf` and `TreeBranch` constructors and precise recursive
stubs. The wheel includes its compatible runtime; Python 3.11 resolves the
required `typing_extensions` dependency through pip. Python 3.12 uses the
standard library. Run the [recursive callback example](../consume/python.md#recursive-callback-values)
against the original wheel before publishing.

Host callbacks remain borrowed for the outer call. Returned Lean closures own
their capture and require `close()` or a `with` block. Cyclic Python inputs,
invalid constructors and values beyond the 128-level, 262,144-node or 16 MiB
copy limits are rejected. Callback exceptions propagate after native cleanup.
Copied fields cannot contain resources or callable identities.

## Export resource-containing values

Select nominal resources and the aggregate ownership policy in shared export
configuration. For the Owned acceptance project:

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
  "exports": [
    "Owned.newTicket", "Owned.serial", "Owned.label",
    "Owned.callbackRecord", "Owned.identityClosure"
  ],
  "arities": { "Owned.identityClosure": 1 },
  "targets": {
    "pypi": { "name": "owned-values", "version": "1.2.3" }
  }
}
```

Build with `lean-bridge build --project ./owned --target pypi --output ./release-owned`.
The source analyzer derives container and callback types from elaborated Lean.
An independently reviewed version-4 contract can specify the same ownership
decisions and is checked against fresh compiler metadata before building.

Python receives typed resource wrappers, frozen dataclasses, constructor unions,
finite aliases and tuples. Resource leaves can appear in records, variants,
arrays, Lists, options, results, binary products and recursive values. All
nineteen primitive fields keep their ordinary Python conversions. Synchronous
host callbacks borrow resource leaves for one invocation; `retain()` explicitly
extends ownership. Returned Lean closures can receive typed callbacks and serve
as callback arguments themselves. Input transfers, owner-anchored results and
callback-result borrows use the explicit contracts below.

The wheel includes GMP and the shared Lean runtime with their licenses and
source notices. Import verifies the bundled libraries, shares compatible loaded
libraries, and rejects conflicting or externally preloaded unverified native
libraries. Consumer setup remains an ordinary pip install and Python import.
The author needs Python 3.11+, Lean and the native C build tools. A PyPI-only
build needs no public C package. Combined C, C++, Cargo and PyPI selections
share one compiled component and owned C adapter.

Run the [resource-containing consumer example](../consume/python.md#resource-containing-values)
against the original wheel before upload. The
[owned-wheel checks](../evidence/owned-python-packages-20260927.md) cover source-free
offline installs, relocation, typed consumers, ownership and loader isolation.
Upload this wheel using the same Twine workflow below.

## Transfer input ownership

Use the [export-contract syntax](../lean/existing-package.md#declare-export-contracts)
to select `ownership: "transfer"` for a resource-containing parameter. The
[C author example](c.md#transfer-input-ownership) shows the full configuration.
Keep `resources` and `ownedAggregates`, and put the Python coordinate under
`targets.pypi`. Ordinary Lean analysis and independently reviewed contracts use
the same compiler-checked ownership decisions.

Build with `lean-bridge build --project ./owned --target pypi --output ./release-owned`.
Python consumers pass ordinary values. The adapter validates all arguments,
prepares native snapshots and consumes the represented resource leases together
at the Lean call boundary. Shallow aliases and sibling resources sharing an
owner close together; independent retains survive. Errors after handoff do not
restore ownership. See the [consumer example](../consume/python.md#transferred-inputs).

Transfer-enabled wheels use `owned-python-v2`, ownership contract version 2 and
package receipt version 3. The shared C adapter uses version 4 with
`ownedValues` version 3. Package verification reconstructs these contracts from
compiler metadata and rejects changed consumption or alias rules. Packages
without transfers retain their existing versions and generated API.

A combined transfer build can select the compatible native consumer targets.
The PHP-Wasm, npm and WIT/WASI projections also support explicit input transfers.
Building a wheel does not upload it.

## Anchor a result to an input

The [C author example](c.md#anchor-a-result-to-an-input) declares a result borrowed
from a particular input owner. Keep its resource and `ownedAggregates` declarations
and select `targets.pypi` for a Python wheel. Ordinary source and reviewed IR use
the same compiler-checked lifetime contract. Combined builds require each selected
target to support the same exports and lifetime decisions.

Build with `lean-bridge build --project ./owned --target pypi --output ./release-owned`.
Consumers receive `Value[T]` roots with checked access, shared shallow copies and
explicit independent retains. Empty results keep their owners. Borrowed results
expire with the original anchor's release or transfer. Resource equality compares
canonical identity and rejects expired values. See the
[consumer example](../consume/python.md#results-borrowed-from-an-input).

These wheels use `owned-python-v3`, ownership and binding contract version 3,
and package receipt version 4. The shared C adapter uses version 5 with
`ownedValues` version 4. Verification reconstructs both the shared native and
Python contracts from compiler metadata, including the original owner, transitive
expiration, empty values, copy selectors, equality and original-owner transfers.
Packages without result anchors keep their prior API and contract versions.

## Export methods and properties

Select an owned nominal first argument as a receiver using the
[shared receiver configuration](../lean/existing-package.md#declare-export-contracts).
Use `"receiver": "method"` for a method, or `"receiver": "property"` for a
zero-argument, read-only property. Reviewed IR declares the same owner and
receiver explicitly. Methods use snake_case names on `Value[T]`; properties use
attribute access, such as `owner.serial`. Generated `.pyi` files retain the
nominal receiver and argument types.

A result can borrow its receiver or another argument. Borrowed results expire
when that original owner is released or transferred, including through empty
containers and chained borrows. Consuming methods use the original owning slot;
validation failures preserve the input, while failures after handoff leave it
consumed. A method cannot consume its result's lifetime anchor.

Receiver packages use Python contract version 4, the `owned-python-v4` backend,
and wheel receipt version 5. The compiler-authenticated receiver descriptor is
also included in the native component and adapter receipts. Package verification
compares those descriptors and regenerates the public API and stubs before
assembling the wheel. Receiver-only packages need no callback or borrowed-result
capability. Older packages without receiver exports keep their existing formats.

Execute the [consumer example](../consume/python.md#methods-and-properties)
against the original prepared wheel before publishing. Callback-result lifetime
anchors are separate from receiver-bound export results.

## Anchor a callback result to its argument

A returned Lean function can borrow its result from one of its own arguments.
Keep the resource and `ownedAggregates` declarations, and select the export's
outer arity. For `makeRecord : Bundle → Bool → Bundle → Bundle`, an outer arity
of one returns a function with two arguments. Put this decision under
`contracts["Owned.makeRecord"]`:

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

`arg1` selects the returned function's second argument. It does not count the
outer `Bundle` argument or a private closure handle. Reviewed IR states the
same decision using the callback parameter name; compilation checks the type
and position against Lean metadata.

Build with `lean-bridge build --project ./owned --target pypi --output ./release-owned`.
The selected callback argument takes a `Value[T]`, and the result borrows its
original owner. Empty values and borrowed descendants keep that lifetime.
Python host callbacks still receive raw generated values. Their reply and
explicit recovery value can be raw or a whole `Value[T]`; conversion finishes
before the callback frame expires. A callback exception remains an exception.

These wheels use `owned-python-v5`, Python contract version 5 and package receipt
version 6. The shared C adapter uses version 7 with `ownedValues` version 6.
Verification reconstructs callback-local numbering, owner selection, transitive
expiration and reply handoff from compiler metadata. The capability does not
require host callbacks or export-result anchors. Without an actual callback
result borrow, existing package formats remain unchanged.

Combine PyPI with C, C++, Cargo and npm when the selected exports are accepted by
every target. Run the [consumer example](../consume/python.md#callback-results-borrowed-from-an-argument)
against the original wheel before upload. Retained host callbacks, asynchronous
delivery and ownership transfers into callbacks remain outside this contract.

## Choose the package name and platform

This section describes the Alpha fixture's fixed coordinates.

The universal Alpha fixture produces distribution `lean-bridge-alpha==0.0.0`, imported as `lean_alpha`. Its supported wheel is `lean_bridge_alpha-0.0.0-py3-none-manylinux_2_38_x86_64.whl`: Python 3.11 or newer, Linux x86-64, and glibc 2.38 or newer. Keep that platform tag intact.

TestPyPI has its own accounts and package database. Establish ownership of the project name there and obtain a TestPyPI token through the registry's account controls. Do not use production credentials. The fixture name does not establish ownership; use it only in a registry you control. For a different public name or version, regenerate the canonical package mapping and artifacts through the reviewed build workflow before freezing the release. The builder has no `--name` override. [TestPyPI account and upload guide](https://packaging.python.org/en/latest/guides/using-testpypi/).

## Build and verify the candidate

This section describes the repository's reviewed Alpha bundle, not the ordinary source build above.

From the checkout, prepare the native universal bundle using the [example artifact build instructions](../consume/receive-package.md#build-the-example-artifacts-as-a-maintainer), then project it into a new directory:

```sh
node scripts/build-pypi-package.mjs \
  --bundle build/consumer-universal-bundle --output build/publish-pypi-package
```

The builder emits a wheel, an sdist, a wheel preflight script, and a projection record. It copies the native libraries already recorded in the bundle. The sdist is an additional source distribution; rebuilding it does not reproduce the approved wheel automatically. The supported consumer recipe installs the original platform wheel.

For a reproducible universal candidate, use a clean committed checkout:

```sh
node scripts/lean-bridge.mjs publish --project . --target pypi --dry-run \
  --output build/pypi-release-gate
npm run verify:release-authorization -- \
  --authorization build/pypi-release-gate \
  --candidate build/pypi-release-gate/release
```

The universal `pypi` target records both the wheel and sdist. Review their coordinates, paths, and hashes. A complete transaction for that target would publish both approved files. The wheel-only TestPyPI exercise below produces a separate manual sandbox record.

The stock CLI has no PyPI registry adapter. A successful package build or dry run does not supply one. Twine does not create Lean Bridge's signed publication attestation, transaction record, or completion receipt. Project production releases still require the [shared approvals and reviewed integration](../publishing.md#build-and-approve-the-same-artifacts).

## Check the wheel locally

Use an isolated Python environment on the supported native platform. Install the publisher tool separately from the package being released:

```sh
python3 -m venv .publish-venv
./.publish-venv/bin/python -m pip install twine==7.0.0
export LEAN_BRIDGE_PYPI_WHEEL=/absolute/path/to/approved-platform-wheel.whl
export LEAN_BRIDGE_PYPI_NAME=your-owned-lean-package
export LEAN_BRIDGE_PYPI_VERSION=0.1.0
./.publish-venv/bin/python -m twine check --strict "$LEAN_BRIDGE_PYPI_WHEEL"
sha256sum "$LEAN_BRIDGE_PYPI_WHEEL"
```

Replace the example variables with the reviewed metadata and actual wheel filename. Compare the hash with the candidate record. `twine check` checks distribution metadata and description rendering; the [Python consumer](../consume/python.md) supplies the execution and cleanup checks. Run that consumer against the local wheel before uploading.

Alpha releases also include an optional Node-based wheel diagnostic. Ordinary releases do not need it:

```sh
export LEAN_BRIDGE_PYPI_PREFLIGHT=/absolute/path/to/python-wheel-preflight.mjs
node "$LEAN_BRIDGE_PYPI_PREFLIGHT" --wheel "$LEAN_BRIDGE_PYPI_WHEEL" \
  --python ./.publish-venv/bin/python
```

## Upload to TestPyPI

Have the approved secret provider supply `TWINE_PASSWORD` with the TestPyPI API token for this command. Twine 7 selects token authentication automatically for PyPI and TestPyPI; `TWINE_USERNAME=__token__` is not required by this pinned version. Do not put the token in a shell command, committed `.pypirc`, transcript, or release report. After the operator approves the external write:

```sh
./.publish-venv/bin/python -m twine upload \
  --repository-url https://test.pypi.org/legacy/ --non-interactive \
  "$LEAN_BRIDGE_PYPI_WHEEL"
```

The explicit upload URL keeps the exercise on TestPyPI. Avoid `--skip-existing`: a filename collision needs a byte comparison, not a skipped check. If publishing an approved sdist too, pass its exact filename in addition to the wheel and verify both downloads. Twine's upload and authentication options are documented in its [command reference](https://twine.readthedocs.io/en/stable/#twine-upload).

## Publish to PyPI

Complete [production review](../publishing.md#build-and-approve-the-same-artifacts) for the exact coordinates, files, credentials, and publisher implementation. Establish ownership of the project on PyPI separately from TestPyPI. Have the secret provider replace `TWINE_PASSWORD` with the authorized PyPI token; TestPyPI tokens do not authenticate to PyPI.

The operator-approved upload uses PyPI's production endpoint:

```sh
./.publish-venv/bin/python -m twine upload \
  --repository-url https://upload.pypi.org/legacy/ --non-interactive \
  "$LEAN_BRIDGE_PYPI_WHEEL"
```

Pass the approved sdist filename too if it belongs to this release. Verify production downloads with `--index-url https://pypi.org/simple/` in the next section. The upload still does not create Lean Bridge's signed transaction records, and it must not be used to bypass a project's blocked release approval. [PyPI and TestPyPI repository endpoints](https://packaging.python.org/en/latest/specifications/pypirc/).

## Download, compare, and install

Run these commands on the wheel's supported platform. Use a new download directory and disable the pip cache:

```sh
mkdir -p build
LEAN_BRIDGE_PYPI_CHECK_DIR=$(mktemp -d "$(pwd)/build/pypi-registry-check.XXXXXX")
./.publish-venv/bin/python -m pip download --no-cache-dir --no-deps \
  --only-binary=:all: --index-url https://test.pypi.org/simple/ \
  --dest "$LEAN_BRIDGE_PYPI_CHECK_DIR" \
  "$LEAN_BRIDGE_PYPI_NAME==$LEAN_BRIDGE_PYPI_VERSION"
LEAN_BRIDGE_PYPI_DOWNLOADED="$LEAN_BRIDGE_PYPI_CHECK_DIR/$(basename "$LEAN_BRIDGE_PYPI_WHEEL")"
cmp "$LEAN_BRIDGE_PYPI_WHEEL" "$LEAN_BRIDGE_PYPI_DOWNLOADED"
sha256sum "$LEAN_BRIDGE_PYPI_WHEEL" "$LEAN_BRIDGE_PYPI_DOWNLOADED"
```

The download must have the expected filename and identical bytes. `--only-binary=:all:` prevents an sdist rebuild from silently replacing the reviewed wheel. `--no-deps` prevents this fixture check from fetching unrelated packages. Do not add another package index to compensate for a missing release. [pip download](https://pip.pypa.io/en/stable/cli/pip_download/).

Create a fresh consumer venv, install the downloaded wheel with dependency resolution enabled, and execute the matching [Python example](../consume/python.md). For an offline check, use `--no-index --find-links ./wheelhouse` with the prepared dependency wheels. Alpha consumers can run the optional packaged preflight first. Record the program's visible output and cleanup result. Retain the downloaded hash, filename, version, TestPyPI project URL, and any upload response alongside the approved candidate. PyPI's [release JSON API](https://docs.pypi.org/api/json/#get-a-release) also exposes per-file URLs and SHA-256 digests for comparison.

If a reviewed integration produced a signed Lean Bridge receipt, give consumers that receipt, its verifier, and the independently trusted signer-policy hash. A successful Twine upload alone does not produce those records.

## Recover a failed or partial upload

After a timeout, inspect the exact TestPyPI release and compare its downloadable files before retrying. Retry only missing approved files; stop on a hash mismatch. An accepted filename cannot be reused for replacement bytes, even after deletion. Publish a corrected version through a new review instead. [PyPI filename reuse policy](https://pypi.org/help/#file-name-reuse).

Keep a manual sandbox record distinct from a completed multi-file universal transaction. [Sandbox release](../contributing/sandbox-release.md#rehearse-a-registry-release) and [Publishing](../publishing.md) explain the records required for the shared release flow.

### Publish Python wheels to PyPI

The package-manager recipe above remains available at this address. Return to [target selection](../publishing.md) or [consumer installation](../consume.md).
