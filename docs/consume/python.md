# Use a Lean package from Python

Install the publisher's platform wheel and import its generated Python module. The wheel includes the API, native adapter, compiled Lean component and runtime. Consumers need neither Lean nor a C compiler.

## Use a prepared release

### Ordinary project packages

Use Python 3.11 or newer on Linux x86-64 with glibc 2.38 or newer. Install the original wheel in an isolated environment. This example uses the Iris acceptance package; substitute the filename and module supplied by your publisher:

```sh
python3 -m venv .venv
./.venv/bin/python -m pip install \
  ./iris_api-2.0.0rc1-py3-none-manylinux_2_38_x86_64.whl
```

Save this as `ordinary.py`:

```python file=python/ordinary.py
from lean_iris import array_u32, echo_nat, echo_text, echo_u32

assert echo_u32(42) == 42
assert echo_nat(2**4096 + 1) == 2**4096 + 1
assert echo_text("Lean λ\0") == "Lean λ\0"
assert array_u32([0, 2**32 - 1]) == (0, 2**32 - 1)

print("42; exact integers and copied arrays")
```

Run `./.venv/bin/python ordinary.py`. The wheel supplies type annotations, type stubs and a `py.typed` marker. Importing it verifies its native libraries and loads a compatible shared runtime automatically. There is no runtime path or `ctypes` setup in application code.

pip also installs any Python dependencies declared by the wheel. Packages with
deep or heavily repeated type annotations use `TypeAliasType` to avoid expanding
the same type repeatedly. Python 3.12 and newer supply it in the standard library.
On Python 3.11, pip installs `typing_extensions>=4.6,<5` automatically when needed.
Runtime aliases expose their precise target through `__value__`. Shallow hints
and the exact list-or-tuple input types in the stubs remain unchanged.

For an offline installation, download the wheel's dependencies on a connected
machine using the same Python version and platform as the consumer:

```sh
./.venv/bin/python -m pip download --only-binary=:all: --dest wheelhouse \
  ./iris_api-2.0.0rc1-py3-none-manylinux_2_38_x86_64.whl
```

Transfer the publisher's verified wheel and `wheelhouse/`, then install with
`--no-index --find-links ./wheelhouse`. Keep dependency resolution enabled.
The publisher's Lean Bridge receipt identifies its own wheel; verify third-party
dependency downloads under your dependency policy.

For deeply nested APIs, use a current static checker. The 24-level collection
fixture passes strict checking with mypy 2.3.1. Mypy 1.17.1 expands its nested
union aliases excessively, even when a consumer only imports the package.

Ordinary packages support pure functions over 19 primitive types, concrete copied aliases, arrays, Lists, copied records, tagged variants, options, results and nested binary products, including bounded recursive values. `Unit` is `None`; integers are exact Python `int` values with fixed-width range checks. `Bool` requires `bool`, and floating-point inputs require `float`. `Char` requires a `str` containing exactly one Unicode scalar. `String` is strict Unicode `str`, including embedded NUL; `ByteArray` requires `bytes`. Arrays and Lists accept exact lists or tuples and return owned tuples. Records are generated frozen dataclasses; returned nested values are independent copies.

Reserved Python field names gain a trailing underscore, such as Lean `bytes`
becoming Python `bytes_`. Conflicting projected names stop generation. The native
layout keeps the original field meaning. Dataclasses provide field-by-field
equality and pattern matching; fields containing input lists remain mutable,
and list and tuple fields retain Python's normal comparison rules.

Python conversion and native input/output copying each have a 16 MiB budget. Array and List conversion count at least eight bytes per element, and text counts encoding/decoding storage. These budgets do not bound all Python object overhead or the Lean algorithm's working memory. Inputs raise `TypeError`, `ValueError` or an encoding error when invalid. Native failures raise the package's `LeanBridgeError`. Native results and temporary buffers are released even if Python result conversion fails.

Calls can run on separate threads. Do not mutate inputs during conversion. The loader rejects free-threaded interpreters and calls after `fork`; start a fresh interpreter in the child process. Subinterpreters and non-CPython implementations have not been accepted. See the [installed-wheel evidence](../evidence/native-python-20260915.md) for tested versions and cases.

### Bind a Python object that Lean calls

Some components call methods on your own objects. The meter example ships a
component wheel for your CPython version and a shared runtime wheel. With both
in the publisher's `archives/` directory, install without a registry:

```sh
./.venv/bin/python -m pip install --no-index --find-links ./archives lean-meter==2.0.1
```

Save this as `meter.py` and run it with `./.venv/bin/python meter.py`:

```python
import lean_meter

class Meter:
    def read(self) -> int:
        return 47

with lean_meter.bind_hosts(Box=Meter):
    assert lean_meter.read_level(box=Meter()) == 47
```

`Box` is the name in the component's contract; your class doesn't have to
inherit from a generated base class. The call into Lean returns the value
from your Python method. pip installs the matching runtime automatically.

The package declares whether a host-object kind is `weak-canonical` or
`strong-canonical`. A weak import releases its reference when Lean no
longer needs the object. A strong import keeps the exact Python instance
until the last matching binding exits, including a binding in another
component. A call rejected during argument validation does not start that
retention. An exception raised after Lean has entered the call does not
undo it. The [installed-wheel checks](../evidence/python-host-kinds-20261124.md)
exercise both binding orders on CPython 3.11 and 3.12.

For components that export a Lean `Except`, inspect the result as a value:
`Ok.value` holds a success and `Err.error` holds a rejection. A function
declared with Lean's `EIO` instead raises the component's `LeanEIOError`:
`exc.payload` holds the typed error, and `exc.declaration` names the Lean
function. If Lean simply propagates an exception from your Python method in
`IO`, you can catch that original Python exception. None of these calls
requires `await`. The [Workshop consumer](../../tests/fixtures/host-object/installed.py)
exercises all three cases.

An invalid tag in a synchronous `Except` or `EIO` result is different from
a declared error. The bridge raises `RuntimeError` and retires the shared runtime.
Catching it inside a host property does not let the enclosing call succeed
or allow another host method to run. Start a fresh process to use the
packages again.

When a returned value or declared error contains an application-owned
object, the active arm holds the original Python object, including inside
nested `Ok`/`Err` values. You can inspect the value or `exc.payload` after
`bind_hosts` exits. Holding it is an ordinary Python reference; you do not
need to keep the binding open or call `close` on the object.

### Pass your Python objects inside a record

In the [Rack example](../../tests/fixtures/python-host-record/Workshop.lean),
Lean accepts and returns a record containing two meters and a numeric offset.
Use the component wheel that exports `Rack`. With the `Meter` class above:

```python
first, second = Meter(), Meter()
with lean_meter.bind_hosts(Box=Meter):
    with lean_meter.Rack(primary=first, offset=5, backup=second) as rack:
        result = lean_meter.reorder(rack)
    with result:
        assert result.primary is second
        assert result.backup is first
        assert result.offset == 52  # 5 + first.read()
```

The fields are read-only. Lean returns the same Python objects, not copies.
Closing a rack releases **its** references; it neither closes your meters nor
invalidates another rack that holds them. You can also hold a returned rack
past the binding and inspect its fields before closing it. Calling into Lean
still requires an active binding. See the [installed consumer](../../tests/fixtures/python-host-record/consumer.py)
for validation, exception, and lifetime examples.

### Call a Lean function that remembers your Python object

A component can return a function instead of an object. In the
[closure example](../../tests/fixtures/python-host-closures/Closures.lean),
`remember` captures your meter. The returned function calls both meters'
`read` methods and gives you back the one you originally supplied:

```python
first, second = Meter(), Meter()
with lean_meter.bind_hosts(Box=Meter):
    with lean_meter.remember(first) as recall:
        assert recall(second) is first
    assert recall.closed
```

The returned `LeanClosure` belongs to the binding that created it. You can
call it repeatedly on that binding's thread. Closing it or exiting the binding
prevents new calls; reopening the binding does not revive it. Closing it from
inside a method lets the current invocation finish. For an asyncio component,
invoke it in the binding's active context as well. This differs from a returned
meter: the meter is yours and remains usable after the binding closes.

### Pass your objects through a Lean task

A worker can carry a Python object while the callback that uses it runs on
your asyncio loop. In the [worker example](../../tests/fixtures/python-host-tasks/Workers.lean),
`relay` sends a box to your callback and returns its reply. With the `Meter`
class above, use the component wheel that exports `relay`:

```python
async def exchange():
    first, second = Meter(), Meter()
    async with lean_meter.bind_hosts(Box=Meter):
        answer = await lean_meter.relay(first, lambda box: second if box is first else box)
        assert answer is second
```

Use `async with` when a task or iterator can outlive the call that created it.
Leaving the binding cancels its pending calls, closes its cursors, and waits
for the cancelled operations to finish. A coroutine created in that binding
cannot start in a later binding, even if you bind the same class again.
Already delivered objects are yours. A callback can call a synchronous Lean
method, but it cannot close the binding while it is executing. The
[installed-wheel results](../evidence/python-worker-wheels-20261124.md)
also cover closing one binding while another package still uses the same class.

### Call synchronous IO

Call a `native-python-io-v1` function directly on the process main thread
in the main interpreter, without `await` or `bind_hosts`. Start a fresh
process instead of reusing an initialized runtime after `fork`.
For example, `text = journal.read(path)` returns a string or raises
`journal.LeanIOError` with the Lean declaration and a message.
`journal.LeanEIOError.payload` carries the typed value thrown by an `EIO`
function. By contrast, a returned `Except` is an ordinary `Ok` or `Err`
value. A wrong Python type or out-of-range integer fails conversion before
the exported function runs. See the [installed Python example](../../tests/fixtures/native-sync-io-clients/consumer.py).

### Pull from a synchronous Lean iterator

A package can export a normal Python iterator over a stateful Lean cursor.
For the [Counting example](../../tests/fixtures/python-sync-iterator/Counting.lean):

```python
from lean_counting import numbers

with numbers(99) as values:
    for value in values:
        print(value)
        if value == 1:
            break
```

The first `next()` opens the cursor. Each `next()` runs one Lean pull on
the owning main thread; there is no prefetch, event loop or worker. A Lean
`Option.some ()` yields Python `None`; only `Option.none` ends iteration.
Exhaustion and pull errors close the cursor. Use `with` for deterministic
cleanup on an early `break`: Python does not notify a retained iterator
that its caller left a loop. Explicit `close()` is idempotent.

The underlying Lean runtime can still have native threads. Start a fresh
process if you need another owner; a forked child cannot use an inherited
cursor or run its finalizer on the parent's behalf.

### Await a Lean task

Install the [Timers release](../publish/pypi.md#export-a-lean-task-to-asyncio)
from its two wheels:

```sh
./.venv/bin/python -m pip install --no-index --find-links ./archives lean-timers==1.0.0
```

Save this as `timers.py`:

```python
import asyncio
import lean_timers

async def main():
    print(await lean_timers.later(14))  # 42

asyncio.run(main())
```

Calling `later` creates a coroutine; awaiting or scheduling it starts the
call. Lean notifies the event loop when the result is ready. Use
`asyncio.create_task`, `asyncio.gather`, and `cancel()` as usual. Cancellation
stops delivery and asks Lean to cancel; a computation that doesn't check
`IO.checkCanceled` can still finish, but can't deliver a second result.
If the shared runtime retires, every pending wait wakes and raises
`RuntimeError`; it does not need another completion or a Python callback
to arrive first.
No Python worker thread, polling loop or manual runtime setup is required.

### Pass a callback to a Lean task

Pass a normal Python function. The [Retained example](../publish/pypi.md#let-a-lean-task-call-python)
calls it twice on the same asyncio loop that started the task:

```python
import asyncio
import lean_retained

async def main():
    result = await lean_retained.repeat_call("start", lambda s: s + "!")
    print(result)  # start!!

asyncio.run(main())
```

The callable runs synchronously on your loop. It can call synchronous Lean
APIs; it must return a value, not a coroutine. The package releases it when
the exported task settles or is cancelled. To stop it sooner, wrap it in
`lean_retained.RetainedCallback(fn)` and call `close()`. A call already
executing can finish; later calls fail. An escaped Lean closure cannot call
back into an expired Python scope.

If the package declares a callback parameter as `once`, Lean can invoke that
registration once. If it tries again, the package raises
`CallbackAlreadyInvoked` when you await the task, unless Lean handled the
failure itself. Passing the same function to a new task or a second parameter
gives it a separate allowance. The limit does not affect your own Python
calls to that function.

If Lean propagates the callback's original error back to the await that owns
it, Python receives the same exception object. Lean can also catch it and
return a value, or throw a new error with the same message. A declared
terminal Lean IO failure raises
`LeanTaskError`; its `declaration` names the export. A typed factory rejection
raises `LeanEIOError`. An ordinary returned `Except` remains `Ok` or `Err`.
See the [installed CPython 3.11 and 3.12 results](../evidence/python-retained-tasks-20261122.json)
for the exact four wheels and what was checked.

### Read a Lean stream

The same Timers wheels export async iterators. Save this as `stream.py`:

```python
import asyncio
import lean_timers

async def main():
    async with lean_timers.units(10) as ticks:
        async for tick in ticks:
            print(tick)  # None is a Unit item, not the end of the stream.
            break

asyncio.run(main())
```

The first pull opens the Lean cursor. Each `anext` asks Lean for one item;
there is no prefetch. Use plain `async for` when reading to exhaustion. Use
`async with` (or `contextlib.aclosing`) when you may break early: a bare
`break` does not close a retained Python iterator. You can also `await ticks.aclose()`
on the owning event loop, even during a pull. It wakes the pending reader
without emitting a late item. Cancelling the reader propagates
`asyncio.CancelledError` and closes the stream. If you cancel an `anext`
already waiting on Lean, its close action runs before the reader gets that
exception. A worker that ignores cancellation can still finish computing
the item, but the reader won't receive it. An explicit `aclose()` afterward
doesn't run the close action again. See the [installed cancellation check](../evidence/async-delivery-crosswalk-20261125.md#cancelling-a-pull-already-waiting-on-lean).

Use the same event loop for every pull and close on an open stream. A
different loop cannot take it over, even on the same thread. If a pull must
wait for Lean, the Linux wheel uses the loop's `add_reader`. If the loop
refuses registration, the pull raises that error and the cursor closes;
the binding is still usable.

A typed startup failure raises `LeanEIOError`. A typed failure during a pull
raises `LeanStreamError`, with `declaration` and `payload`. An `Ok` or `Err`
yielded as an item is still a value. See the [working consumer](../../tests/fixtures/python-lean-tasks/streams.py).
In an object-bearing stream, a pull that throws a Lean `IO.Error` instead
raises `LeanStreamIOError` with the declaration and Lean's message.

### Share a Lean resource across packages

Two wheels built against the same Lean definition share the same Python
class: `lease_desk.Ticket is lease_depot.Ticket`. Use a ticket from either
package directly in the other. This example prints `42`:

```python
import asyncio
import lease_desk as desk
import lease_depot as depot


async def main():
    with desk.issue(40) as ticket:
        with await depot.revisit(ticket, lambda n: n + 2) as returned:
            assert returned.same_resource(ticket)
            print(desk.count(returned))


asyncio.run(main())
```

A returned ticket owns a lease. `with` releases it on exit; `close()` is
idempotent. Assigning another variable does not acquire a lease. Call
`ticket.retain()` for an independently closable owner, and
`ticket.same_resource(other)` to compare the underlying Lean objects.
Use the original process main thread and keep the argument open until the
coroutine starts or the stream first pulls. A coroutine or stream sitting
in a variable has not called Lean yet.

A resource returned as a stream item or as `LeanEIOError.payload` or
`LeanStreamError.payload` also owns a lease. You can close the original
argument and keep using that result. The packages reject a closed lease,
another kind of resource, or a same-named type built from different Lean
source. No raw handles, callback registration, or runtime setup are needed.
If a worker thread drops the last Python reference, the next resource
call on the main thread drains the deferred release. Use `with` when the
release must happen at a particular point.
The installed type stubs also distinguish these definitions when you check
calls across packages. If the package declares several error payload types,
the exception's `payload` annotation lists their union; use `isinstance` to
narrow it before using the value.
See the [author configuration](../publish/pypi.md#export-a-shared-lean-resource),
the [installed client](../../tests/fixtures/python-task-resources/installed.py),
and the [CPython 3.11 and 3.12 verification receipts](../evidence/python-resource-leases-20261123.json).

### Arrays and records

For an installed [Parcels package](../publish/pypi.md#export-arrays-and-records),
save this as `arrays-records.py`:

```python
from lean_parcels import Parcel, reverse

parcel = Parcel(label="Seeds", counts=[2, 7])
result = reverse(parcel)

assert result == Parcel(label="Seeds", counts=(7, 2))
assert parcel.counts == [2, 7]
print(f"{result.label}: {', '.join(map(str, result.counts))}")
```

Run `./.venv/bin/python arrays-records.py`. It prints `Seeds: 7, 2`.
`reverse` returns a new record with tuple-valued counts. It leaves the input
record and its list unchanged. Records use their declared field names and types;
dicts and record subclasses are not interchangeable with the generated class.
The [installed collection checks](../evidence/python-collections-20260922.md)
cover all nineteen primitives, seven record types and 24 nested array levels on
both source paths, including offline dependency resolution and strict typing.

### Options, results and products

`Option[T]` is `None` or `Some(value)`. Import `Some` from the installed package.
`Some(None)` preserves a present Unit or an absent inner option; it never becomes
the outer `None`. `Result[T, E]` is `Ok(value)` or `Err(value)`. Both wrappers keep
their branch even when `T` and `E` are the same type. They are frozen dataclasses
with a `value` field and support Python pattern matching.

For the Compounds acceptance package, save this as `compounds.py`:

```python
from lean_compounds import Some, Ok, Err, classify, next, flip, tuple_uint32

assert classify(None) == 0
assert classify(Some(None)) == 1
assert classify(Some(Some(None))) == 2
assert next(None) == Some(None)
assert flip(Ok((42, Some(None)))) == Err((42, Some(None)))
assert tuple_uint32((1, 2)) == (2, 1)
```

Run `./.venv/bin/python compounds.py` after installing that package's wheel.
Generated annotations use `Option[T]`, `Result[T, E]` and `tuple[A, B]`.
`A × (B × C)` remains `(a, (b, c))`, not a flat three-element tuple. Products
require exactly two elements in a tuple; Python lists are accepted for Lean arrays and Lists.
Options and results require their explicit wrappers, not bare payloads or dicts.
An `Err` is a returned domain value; conversion and runtime failures raise
exceptions separately.

These types can contain arrays, Lists, copied records and each other, within the
32-level type limit and existing copy budgets. Resources and callbacks cannot
be placed inside copied values. See the [installed compound checks](../evidence/python-compounds-20260920.md).

### Lists

Lean `List T` accepts a Python `list[T]` or `tuple[T, ...]` and returns an owned
`tuple[T, ...]`. Empty Lists, duplicates and order are preserved. Elements can
contain the supported copied types, including arrays, options, results, products
and records. Lists and arrays remain distinct in the reviewed contract. Container
subclasses and arbitrary iterators are rejected.

For the Lists acceptance package, save this as `lists.py`:

```python
from lean_lists import reverse_uint32, mix

assert reverse_uint32([1, 2, 2, 3]) == (3, 2, 2, 1)
assert reverse_uint32(()) == ()
assert mix([[1, 2], [], [3]]) == ((3,), (), (2, 1))
```

Run `./.venv/bin/python lists.py` after installing its prepared wheel. Native
output cleanup is automatic, including if a nested Python conversion fails.
The [installed List checks](../evidence/python-lists-20260920.md) cover both source
paths. Lists also work as [callback and closure payloads](#structured-callback-values).

### Named aliases

Concrete copied Lean aliases become named `TypeAlias` declarations in the module
and its type stub. They use the target's ordinary Python values. An alias of
`Nat` is still an exact `int` and rejects negative input; an alias of a record
is the same frozen dataclass. Aliased arrays and Lists accept lists or tuples
and return independent tuples. Aliases introduce no wrapper or disposal step.

For the Aliases acceptance package, save this as `aliases.py`:

```python
from lean_aliases import Count, Rows, increment, reverse_rows

count: Count = 41
rows: Rows = ((1, 2), ())
assert increment(count) == 42
assert reverse_rows(rows) == ((2, 1), ())
assert reverse_rows([[1, 2], []]) == ((2, 1), ())
```

Run `./.venv/bin/python aliases.py` after installing its prepared wheel.
The [installed alias checks](../evidence/python-aliases-20260921.md) exercise
all nineteen primitive targets, chains, records and nested containers, including
strict checking of the installed stubs. Concrete aliases can also refer to the
[recursive values](#recursive-values) below. Acyclic aliases also work in
[structured callback values](#structured-callback-values).

### Tagged variants

Concrete copied Lean inductives become a union of named, frozen dataclasses.
For example, `Signal` is `SignalIdle | SignalStopped | SignalData | SignalMarker`.
Construct the case you need, then inspect the result with `isinstance` or pattern
matching. Empty cases and a case containing `Unit` remain different values.

After installing the Variants acceptance wheel, save this as `variants.py`:

```python
from lean_variants import SignalData, SignalIdle, SignalStopped, echo, next

assert echo(SignalIdle()) == SignalIdle()
assert next(SignalIdle()) == SignalStopped()

match next(SignalData(41, "queued")):
    case SignalData(42, "queued!"):
        print("The next signal carries 42 and queued!")
    case _:
        raise AssertionError("Unexpected signal")
```

Run `./.venv/bin/python variants.py`. Each constructor's `kind` class attribute
retains its Lean name, such as `"data"`; calls select cases by their exact
generated class. Dictionaries, subclasses and numeric tags do not substitute
for constructor values. Calls validate payload types and ranges. Field names use
snake_case; reserved names gain a trailing underscore, such as `bytes_`.

Variant fields can contain supported copied records, arrays, Lists, options,
results and products. Returned containers are independent tuples, even when
inputs use lists. The 32-level type limit and existing copy budgets apply.
The [installed variant checks](../evidence/python-variants-20260921.md) cover
both source paths, strict stubs, relocation and conversion-failure cleanup.
Recursive values use the graph adapter described below. Identity-bearing variant
payloads require the explicit [ownership profile](#resource-containing-values).

### Recursive values

Prepared wheels expose finite recursive records and inductives as named frozen
dataclasses. Mutually recursive types and concrete aliases work the same way.
Construct values with the generated classes and call ordinary typed functions;
the wheel loads its native libraries and shared Lean runtime automatically.

After installing the Recursive acceptance wheel, save this as `recursive.py`:

```python
from typing import assert_never
from lean_recursive import Spine, SpineLeaf, SpineNext, spine


def depth(value: Spine) -> int:
    match value:
        case SpineLeaf():
            return 0
        case SpineNext(child):
            return 1 + depth(child)
    assert_never(value)


original = SpineNext(SpineNext(SpineLeaf(42)))
copied = spine(original)
assert copied == original and copied is not original
print(f"Depth: {depth(copied)}")
```

Run `./.venv/bin/python recursive.py`. It prints `Depth: 2`.
Lists and arrays accept exact lists or tuples and return independent tuples.
`Some`, `Ok`, and `Err` preserve option and result constructors inside recursive
values. A domain error returned as `Err` does not raise a bridge exception.

Calls accept at most 128 levels and 262,144 visited nodes. Arguments and the
result share a 16 MiB native-copy budget and a separate 16 MiB accounted Python
conversion-storage budget. Cycles, invalid constructors, wrong scalar types,
out-of-range integers and invalid Unicode are rejected. The adapter releases
native output and temporary buffers even if a Python conversion raises.
Malformed native output retires the shared runtime; earlier copied Python
results remain usable. Start a fresh interpreter after `fork`.

Stubs retain recursive unions and container types for strict type checking.
Runtime annotations use finite `TypeAliasType` references; `__value__` exposes
their targets. On Python 3.11, pip installs `typing_extensions` automatically
when container aliases need it.
Python 3.12 and newer use the standard library. Recursive values also work as
[callback and closure payloads](#recursive-callback-values). Copied fields cannot
contain resource or callback identities.

The [recursive wheel checks](../evidence/python-recursive-packages-20260923.md)
exercise both source paths on CPython 3.11 and 3.12, strict typing, three-package
runtime sharing, failed conversions and fork rejection with a held runtime lock.

### Callbacks and returned Lean closures

Ordinary-source and compiler-checked reviewed wheels accept synchronous Python callables with primitive, structured and bounded recursive arguments and results. The same nineteen primitive conversions apply inside callbacks and returned closures, including exact integers and Unicode scalars.

For the Callables acceptance package, save this as `callbacks.py`:

```python
from lean_callables import call_nat, make_string

assert call_nat(2**4096, lambda value: value + 1) == 2**4096 + 1

with make_string("captured\0🌿") as choose:
    assert choose(True, "argument") == "captured\0🌿"
    assert choose(False, "argument") == "argument"
```

Returned functions have a typed `LeanClosure` API. Use `with`, or call `close()` explicitly. Closing twice is safe; `closed` reports the state. Calling a closed closure raises `RuntimeError`. Garbage collection also releases the lease, but does not replace deterministic cleanup. Closures cannot be copied or pickled.

Invoke a closure on its creating thread. Closing from another thread waits for an active call; closing during same-thread re-entry defers disposal until that call finishes. Independent calls and closures can run on different threads.

If a callback raises, the caller receives the original Python exception after native cleanup. Later callback invocations in that call are suppressed. Nested synchronous calls are allowed, with a native re-entry limit of 64. Callback conversions share the exporting call's 16 MiB conversion budget. Async callbacks are rejected. Lean cannot retain a borrowed host callback beyond the exporting call; attempts to invoke an expired callback raise `LeanBridgeError`. An explicitly selected task can instead [retain an IO callback on its event loop](#pass-a-callback-to-a-lean-task).

See the [Python callable acceptance record](../evidence/python-callables-20260918.md) for installed-wheel boundary and lifetime checks.

### Structured callback values

Callbacks and returned closures can carry arrays, Lists, options, results,
products, acyclic records, variants and concrete aliases. They use the same
Python values as ordinary exported functions.

Callback arguments own independent copies. Arrays and Lists arrive as tuples;
the callback may return an exact list or tuple. Returned Lean closures also
accept lists or tuples and return owned tuples. For the Structured acceptance
package, save this as `structured-callbacks.py`:

```python
from lean_structured import Option, Some, call_array, make_array


def append_note(rows: tuple[Option[str], ...]) -> list[Option[str]]:
    return [*rows, Some("found\0🌿")]


result = call_array([None, Some("")], append_note)
assert result == (None, Some(""), Some("found\0🌿"))

with make_array(result) as choose:
    assert choose(True, []) == result
    assert choose(False, [Some("replacement")]) == (Some("replacement"),)
```

`None`, `Some(None)` and `Some(Some(None))` retain separate meanings for nested
options. `Ok` and `Err` preserve Lean domain results; exceptions raised by the
callback propagate as the original Python exception after native cleanup.
Records and variants use their generated classes. Aliases reuse their target
values without wrappers.

Callback result buffers stay alive until Lean finishes copying them. Each
Python call and its callbacks share a 16 MiB conversion allowance. Native
conversions have a separate 16 MiB allowance; neither limit bounds the Lean
algorithm's working memory or all Python allocator overhead. Resource-containing
aggregates use the separate [ownership profile](#resource-containing-values).
This callable profile does not deliver results asynchronously or place callbacks inside copied containers: see [await a Lean task](#await-a-lean-task) and [calling a function stored in a record](#calling-a-function-stored-in-a-record).

The [installed structured callback checks](../evidence/python-structured-callables-20260924.md)
cover both source paths on CPython 3.11 and 3.12, strict typing, relocated wheels,
nested allocation failures and unchanged installed files.

### Recursive callback values

The Structured acceptance package also exports a recursive `Tree`. Its generated
`TreeLeaf` and `TreeBranch` classes work in ordinary calls, callback arguments,
callback results and returned closures. Save this as `recursive-callbacks.py`:

```python
import lean_structured as api


def increment(value: api.Tree) -> api.Tree:
    if isinstance(value, api.TreeLeaf):
        return api.TreeLeaf(value.value + 1)
    return api.TreeBranch(tuple(increment(child) for child in value.children))


original = api.TreeBranch((api.TreeLeaf(2**256), api.TreeBranch(())))
changed = api.call_recursive(original, increment)
expected = api.TreeBranch((api.TreeLeaf(2**256 + 1), api.TreeBranch(())))
assert changed == expected

with api.make_recursive(changed) as choose:
    assert choose(True, api.TreeLeaf(0)) == expected
    assert choose(False, original) == original
```

Callbacks receive independent values. Captured values survive changes to the
original Python containers. `close()` releases the closure's native identity;
later invocation raises `RuntimeError`. A closure stays bound to its creating
thread even after that thread exits and the OS reuses its thread ID.

The graph adapter rejects cyclic Python values. Each call shares a 16 MiB native
copy budget across its inputs, callbacks and result, plus a separate 16 MiB
accounted Python conversion budget. Values can visit at most 262,144 nodes and
128 levels, counting each record, constructor, container and scalar edge.
Callback exceptions and conversion failures release temporary owners before
propagating to the Python caller. Malformed native output retires the runtime.

The [installed recursive callback checks](../evidence/python-recursive-callables-20260925.md)
cover both source paths, Python 3.11/3.12, strict typing, allocation failures,
creator-thread exit and closure-capacity recovery.

### Resource-containing values

When the publisher selects resource identities and an explicit ownership policy,
ordinary wheels expose those resources inside records, variants, arrays, Lists,
options, results, products and recursive values. Install the publisher's wheel
normally. It includes the generated API, compatible Lean runtime and GMP;
application code needs no native-library configuration.

For the Owned acceptance package, save this as `owned-values.py`:

```python
import lean_owned_aggregates as api

with api.new_ticket(2**256 + 1, "receipt") as ticket:
    bundle = api.Bundle(ticket, None, (), (), api.Payload(-7, b"payload"))
    returned = api.callback_record(bundle, lambda value: value)
    with returned.primary as copied_ticket:
        assert api.serial(copied_ticket) == 2**256 + 1
        assert api.label(copied_ticket) == "receipt"

    with api.identity_closure(None) as echo:
        with echo(bundle).primary as copied_ticket:
            assert api.serial(copied_ticket) == api.serial(ticket)
```

Run `./.venv/bin/python owned-values.py`. Records and constructor cases are
frozen dataclasses. Returned containers are independent tuples, while resource
fields retain their original Lean identities through checked ownership leases.
All nineteen primitive types can appear alongside resource fields.

Use `with` or `close()` to release a resource wrapper. A shallow Python copy
shares its ownership lease; closing either wrapper leaves the other usable.
`retain()` acquires independent native ownership. Garbage collection supplies
fallback cleanup on the creating thread. Resources reject use on another thread,
after creator-thread exit or after fork. Deep copying and pickling identities
are rejected.

Callback containers are independent values, but their resource fields borrow
the invocation and expire when it returns. Call `retain()` inside the callback
to keep one. Reply values are copied and retained before callback-local storage
expires. An original callback exception returns to the caller after native
cleanup. Functions that require a failure-path value accept
`with_recovery(function, typed_value)`; that value never turns a failed callback
into a successful result. Async functions and awaitable replies are rejected.

Returned Lean closures support `with`, `retain()` and `close()`. They can be
passed back as callbacks, including higher-order arguments. Returning a closure
that captures a call-scoped Python callback does not extend that callback's
lifetime; invoking the expired callback raises `LeanBridgeError`.

Each call shares limits of 128 levels, 262,144 visited nodes, 16 MiB of native
conversion data and 16 MiB of accounted Python conversion storage across its
inputs, callbacks and result. Cycles and invalid values are rejected. These
limits do not bound Lean's working memory or every Python allocation overhead.
See [owned-wheel acceptance](../evidence/owned-python-packages-20260927.md) and
the [author configuration](../publish/pypi.md#export-resource-containing-values).

### Calling a function stored in a record

In the [Tariff example](../../tests/fixtures/onboarding/leased-closure-fields/Owned.lean),
`quote` is a Lean function that captures a base price. Calling `echo_tariff`
returns a new record with its own lease on that function:

```python
from lean_tariff_quotes import echo_tariff, make_tariff

tariff = make_tariff(40)
with tariff.quote:
    copy = echo_tariff(tariff)

with copy.quote as quote:
    assert quote(2) == 42
```

Use the context manager (or `close()`) on each returned function. Passing
`Tariff(lambda units: ...)` to Lean raises `TypeError`: the field requires an
existing typed Lean closure. A Python callable passed directly to a callback
parameter is borrowed for that call, even if Lean puts it in a record.
Calling it after the borrow ends raises `LeanBridgeError`.

### Return a Lean function from a Python callback

`staged_quote` calls your pricing callback with a base price. Return a Lean
function from the installed package; Lean calls it with the number of units.

```python
from lean_tariff_quotes import make_tariff, staged_quote, with_recovery

def choose(base):
    return make_tariff(base + 80).quote

with make_tariff(700).quote as recovery:
    price = staged_quote(with_recovery(choose, recovery), 10, 3)
    assert price == 93
```

`with_recovery` supplies a live function of the required type before Lean
enters the callback. It does not swallow exceptions. If `choose` raises,
the caller gets that same exception, not a price calculated by `recovery`.
You can also return a Lean function you already own and keep using it after
the call. Returning a plain Python lambda instead raises `TypeError`.
The [complete example](../../tests/fixtures/structured-types/tariff-staged.py)
checks both ownership cases.

### Transferred inputs

A publisher can mark a resource-containing argument as transferred. Pass its
ordinary Python value to the function. At the Lean call boundary, the argument's
resource leases close, including shallow aliases and sibling resources sharing
the same returned owner. Copied fields remain Python values. Call `retain()`
before the transfer when another part of your application needs independent
ownership.

For the transfer acceptance wheel, save this as `owned-transfers.py`:

```python file=python/owned-transfers.py
import copy
from lean_owned_aggregates import new_ticket, retain_ticket, serial

original = new_ticket(42, "shipment")
alias = copy.copy(original)
independent = original.retain()

with retain_ticket(original) as received:
    assert original.is_closed and alias.is_closed
    assert serial(received) == 42
    assert serial(independent) == 42

independent.close()
print("transferred")
```

Run `./.venv/bin/python owned-transfers.py`. This fixture declares
`retain_ticket`'s parameter as transferred; ownership follows the publisher's
contract, not a function's name.
Generated function docstrings identify the consuming arguments; inspect them
with `help()` before passing resources that other code still uses.

Validation and preparation failures leave the inputs usable. Once Lean receives
them, callback exceptions and result-conversion failures leave them consumed.
Reentrant callbacks observe caller aliases as closed while their callback-local
borrows remain valid. Retain a callback borrow before transferring it. Two
transferred arguments cannot share a resource lease; use independent retains.
Borrow-only functions keep their existing behavior.

### Results borrowed from an input

A publisher can tie a returned value to one input owner. Those packages expose
resource-containing results as `Value[T]`, including empty arrays, `None` and
empty constructors. Call `get()` to access the checked value. Pass the `Value`
itself to an anchored or consuming parameter; other parameters use ordinary
Python values.

For the borrowed-result acceptance wheel, save this as `owned-borrows.py`:

```python file=python/owned-borrows.py
import lean_owned_aggregates as api

with api.new_ticket(42, "example") as owner:
    view = api.retain_ticket(owner)
    independent = view.retain()
    assert view == owner

assert view.is_closed
with independent:
    print(api.serial(independent.get()))

with api.copy_value([], result_of=api.echo_array) as empty:
    borrowed_empty = api.echo_array(empty)
    assert borrowed_empty.get() == ()
assert borrowed_empty.is_closed
```

Run `./.venv/bin/python owned-borrows.py`. This fixture declares `retain_ticket`'s
result as borrowed from its argument. The method `Value.retain()` instead creates
independent ownership.

`copy.copy(value)` shares its original owner and immutable storage. `close()`
releases that wrapper. Resource wrappers extracted by `get()` can also share an
owning lease. Releasing the last owning alias expires borrowed results and their
descendants. A borrow does not keep its anchor alive. Checked access, resource
operations and equality raise `LeanBridgeError` for expired owners. Equality
compares canonical resource identity; independently retained aliases compare
equal. Already extracted ordinary fields remain Python data.

Whole-value reads, retains and shallow copies capture their payload before
validation. If another thread closes the wrapper during an operation, that
operation uses its captured payload or raises `LeanBridgeError` for expiration.
Resource calls still run on the creating thread.

Use `copy_value(record)` for generated records, variants and resources. For
containers, `result_of=api.function` selects the function's exact result type,
including when the value is empty. `parameter_of=(api.function, "arg2")` selects
an argument type. Neither selector calls the function. `Value.retain()` already
knows its type and needs no selector. Returned Lean closures are callable
`Value` objects. Callback payloads remain ordinary Python values whose resource
leaves expire at callback return unless explicitly retained.

In these packages, transferred parameters consume the original `Value` owner,
including empty values. Aliases and borrowed descendants become closed before
callback reentry. Validation failures preserve inputs; errors after handoff
leave them consumed. A borrowed root cannot transfer, and a call cannot consume
its result anchor or that anchor's ancestor. Retain a borrow first when independent
ownership is needed. Packages without result anchors keep the API above.

### Callback results borrowed from an argument

A returned Lean function can declare that its result borrows one of its own
arguments. Pass that argument as a `Value[T]`. The callback returns a checked
`Value[T]` view that expires with the selected argument's original owner, even
when Lean returns captured data. Closing the closure does not close that view.
Retain or copy the result to give it independent ownership.

For the callback-result acceptance wheel, save this as `owned-callback-results.py`:

```python file=python/owned-callback-results.py
import lean_owned_aggregates as api

ticket = api.new_ticket(42, "ready")
bundle = api.Bundle(ticket.get(), None, (), (), api.Payload(0, b""))
owner = api.copy_value(bundle)
callback = api.make_record(bundle)

# The callback result borrows its second argument, not its captured bundle.
view = callback(False, owner)
print(api.serial(view.get().primary))
independent = view.retain()

owner.close()
assert view.is_closed
print(api.serial(independent.get().primary))

view.close()
independent.close()
callback.close()
ticket.close()
```

Run `./.venv/bin/python owned-callback-results.py`. It prints `42` twice.
Borrowed descendants and empty recursive constructors keep the same lifetime
checks. A shallow copy shares its owner; `retain()` creates an independent one.
Passing a returned closure back into Lean accepts either the `Value` wrapper or
its checked `get()` result, including packages with host callbacks disabled.

When a package enables synchronous Python callbacks, their arguments remain raw
generated Python values. A borrowed callback reply or explicit recovery value
can be a raw value or a whole `Value[T]`. The adapter checks and copies it before
the callback frame expires. Escaped argument resources expire on return unless
retained inside the callback. Recovery does not turn an exception into success;
the caller receives the original exception after native cleanup.

Consuming methods expire aliases and borrowed descendants before callback
reentry. Validation failures leave the input open; errors after handoff leave
it consumed. Retaining an exception traceback does not retain hidden result
owners. These contracts do not enable retained host callbacks or async replies.

### Methods and properties

Packages with [receiver exports](../publish/pypi.md#export-methods-and-properties)
provide named methods and read-only properties on `Value[T]`. Lean's
`retainTicket` becomes `retain_ticket()`, and the declared `serial` property
becomes `owner.serial`.

For the receiver acceptance wheel, save this as `owned-receivers.py`:

```python file=python/owned-receivers.py
import lean_owned_aggregates as api

with api.new_ticket(42, "receiver") as owner:
    view = owner.retain_ticket()
    independent = view.retain()
    print(view.serial)

assert view.is_closed
with independent:
    print(independent.serial)
```

Run `./.venv/bin/python owned-receivers.py`. It prints `42` twice. The borrowed
view expires when the original owner closes; the retained value stays usable.
A method can instead anchor its result to another argument, whose lifetime then
controls the result. Properties that return copied strings or numbers remain
usable after the call.

Record fields remain on the checked value: `record.get().primary` reads a field,
while `record.primary` calls the exported property. Resource leaves expose only
members that do not require the whole result owner. The generated stubs reject
members used on the wrong `Value[T]`, and runtime dispatch checks the nominal
type. Free functions remain available.

A consuming method such as `owner.transfer_ticket()` consumes the original
owner. Aliases and borrowed descendants become closed before a reentrant callback
can use them. Retain a borrowed value before transferring it. Receiver packages
preserve whole result owners even when they have no borrowed-result exports.

### Alpha resource example

The remaining example uses the separate Alpha fixture and its fixed API.
New packages use the ordinary source and ownership profiles described above.

### Requirements and package

Use Python 3.11 or newer on Linux x86-64 with glibc 2.38 or newer, with pip and Python's `venv` module. The [support contract](../consumer-support.v1.json) records the tested profile.

Obtain `lean_bridge_alpha-0.0.0-py3-none-manylinux_2_38_x86_64.whl` from the publisher's release channel. [Use a prepared release](receive-package.md) covers handoff authentication separately.

## Install the wheel

This walkthrough installs the Alpha fixture wheel that this repository builds. For a published package, follow [ordinary project packages](#ordinary-project-packages). The Alpha wheel declares no dependencies, so the command below passes `--no-deps`; keep dependency resolution enabled for every other wheel.

Put the original release wheel in your project directory, then install it in an isolated environment:

```sh
python3 -m venv .venv
./.venv/bin/python -m pip install --no-index --no-deps \
  ./lean_bridge_alpha-0.0.0-py3-none-manylinux_2_38_x86_64.whl
```

pip checks the wheel's platform tag and Python requirement. The installed package loads its bundled native libraries when imported.

## Call Lean

Save this file as `main.py`:

```python file=python/main.py
from lean_alpha import (
    Box, DisposedResourceError, Payload, make_adder, round_trip, with_callback,
)


def require(condition):
    if not condition:
        raise RuntimeError("Unexpected Alpha result")


with Box(42) as box:
    require(box.read() == 42 and box.identity() is box)
box.close()  # Closing an already-closed resource is safe.
try:
    box.read()
except DisposedResourceError:
    pass
else:
    raise RuntimeError("A closed Box must reject reads")

value = round_trip(Payload(True, 41, "Lean λ", b"\x00\xff", (0, 2**32 - 1)))
require(not value.enabled and value.count == 42)
require(value.label == "Lean λ" and value.bytes == b"\x00\xff")
require(value.values == (0, 2**32 - 1))
require(with_callback(40, lambda current: current + 2) == 44)
with make_adder(2) as add_two:
    require(add_two(40) == 42)

print("Box: 42; payload: 42; callback: 44; closure: 42")
```

Run it with the same interpreter used for installation:

```sh
./.venv/bin/python main.py
```

Expected output:

```text
Box: 42; payload: 42; callback: 44; closure: 42
```

## Values and cleanup

The [hosted Fin matrix](../evidence/fin-native-hosted-20261010/receipt.json) also verifies ordinary-source and independently reviewed products, arrays of products, and plain record/variant fields on this host. It retains separate Python 3.11 and 3.12 executions and does not extend the earlier reports' dispatch measurements.

### Checked records

Prepared packages expose checked Lean records as generated records containing
only runtime payload fields. Pass those fields without proofs. Lean runs the
constructor selected for each parameter; it can reject or normalize the input.
A rejected call leaves your record unchanged and names the parameter and
constructor. Results contain copied payloads with proofs erased.

The [installed checked-record tests](../evidence/checked-record-native-promotion-20261011.md)
cover ordinary-source and independently reviewed packages, including packages
that only return checked records. They test `Interval`, `Sized 3` and
`Bounded 0 101` on Python 3.11 and 3.12.

The [closed value-index archive](../evidence/checked-record-value-index-python-promotion-20261020.md)
adds top-level copied records indexed by closed `Bool`, `String`, and `Nat`
values. The index remains authenticated Lean metadata rather than a dataclass
field; Python `int` carries every Nat payload field.

The [nested checked-record archive](../evidence/nested-checked-record-python-20261016/index.json)
adds the acyclic `Packet`, `Holder` and `ChoicePacket` forms. The nested `Packet`
contains a `Fin 10` digit and a checked `Nat` word, both represented by exact
Python `int` values. Installed wheels check direct and repeated inputs, arrays,
lists, options, products, both `Result` branches, `Holder.packet`, and the active
`ChoicePacket.value` field. Constructor-free results return tuples and `Some`
values containing `Packet` without proof fields or input-constructor metadata.

Both source routes and both API modes reproduce one complete wheel from two
author roots. After author removal, offline installations run the unchanged
caller on CPython 3.11.16 and 3.12.14 before and after relocation, for four
executions per selection. The same wheel spans both interpreter floors. The
retained local runs use Linux x64/glibc 2.36. Invalid nested fields preserve the
complete Python object graph, and a later valid call succeeds. [Inherited
checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md)
separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in Python on both source routes and both supported interpreter floors. The retained full and result-only wheels preserve aliases, lists, options and active variants; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free frozen dataclasses. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned positions, retained identity and cyclic host objects remain separate work.
The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-python.yml)
rebuilds all four selections on both supported Python floors.

### Checked records across callback boundaries

Synchronous copied-value callbacks use the same generated dataclasses without
proof fields. If a host callback returns a checked record, wrap it with
`with_recovery(function, value)`, where `value` is a valid record of the exact
declared result type. The package validates the recovery before entering Lean
or invoking the function. Lean then runs the selected record constructor on the
actual reply. Rejection raises `LeanBridgeError`; the recovery is never returned
as successful output.

Checked records produced by Lean arrive at a Python callback as ordinary
proof-free dataclasses. Returned `LeanClosure` values run the selected record
constructor on Python-supplied arguments before their body. This also works in
the tested option, result and array containers, and for a record whose field has
its own selected `Subtype` constructor. A rejected closure call leaves the
closure open for reuse. Retained and asynchronous callbacks do not accept checked records. [Owned checked records](#owned-checked-records) have separate acceptance.

The recurring [callback checked-record workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/callback-checked-record-languages.yml)
builds ordinary-source and independently reviewed wheels, removes the author
tree, installs without a registry and runs the independent 26-check consumer.

### Checked Lean values

Independently reviewed packages support top-level primitive-base `Subtype`
parameters and results. The [reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md)
ran twelve exports with 2,025 checks on each of Python 3.11.16 and 3.12.14. They verify constructor selection,
normalization, rejection recovery and replay after moving the installed package.
Error messages use the parameter names in the reviewed API. These earlier runs cover top-level parameters and results and did not measure
dispatch counts.

Ordinary-source and reviewed-IR packages map `Fin n` to exact Python `int` values below `n`. Bounds apply inside `Array`, `List`, `Option`, binary products, the active `Except` branch, and nonrecursive, nongeneric record or variant fields. A negative input raises `ValueError`; `bool` and other non-`int` values raise `TypeError`. An input at or above the bound raises `LeanBridgeError` with status 1 and a message naming the parameter and bound. Products use pairs, `Option` uses `None` or `Some`, and `Except` uses `Err` or `Ok`. The generated docstrings and stubs list each bound. `Fin 0` has no valid element, but empty containers, absent options and inactive branches remain valid.

A top-level `Subtype` uses its primitive base value. The package runs the author's checked Lean constructor; rejection raises `LeanBridgeError` with status 1 naming the parameter and constructor. A normalizing constructor can change the value passed to the export. See [authoring checked values](../lean/existing-package.md#export-a-checked-subtype).

Finite function specializations become ordinary Python functions, such as `echo_nat`. Python passes neither type arguments nor instance dictionaries. A closed generic structure named by a Lean alias becomes a generated record class, such as `NatBox`. The [installed checks](../evidence/generic-record-specializations-20261007.md) cover direct record exports and configured functions over record, `List` and `Option` aliases on Python 3.11 and 3.12, in addition to the earlier scalar and `Array UInt32` cases.

The [earlier Python CI receipt](../evidence/python-refinements-20261007/receipt.json) records ordinary-source checks. Scalar `Fin` ran on Python 3.11 and 3.12 with source-free installation, relocation and Python dispatch probes. That receipt's container `Fin` and `Subtype` checks measured dispatch separately in C.

Separately, [reviewed scalar Fin](../evidence/reviewed-scalar-hosts-20261007/receipt.json) runs on Python 3.11 and 3.12, and [reviewed container Fin](../evidence/reviewed-fin-hosts-20261007/receipt.json) runs through installed Python packages. Both local reviewed reports measure source and adapter rejection inside the installed Python process.

The newer [Python/Rust container CI receipt](../evidence/python-rust-container-dispatch-20261009/receipt.json) records 2,029 Python checks per source route, with author sources removed before offline installation and reproducible wheels retaining the `manylinux_2_38_x86_64` floor. Both ordinary-source and reviewed-IR packages measure `mirrorAll` and `orDefault` inside the installed Python process. Invalid public calls enter neither the adapter nor the Lean function; raw invalid calls enter the adapter but not the function. Valid calls enter both. These counters do not measure products, fields, callbacks or `Subtype`. The [original artifact membership](../evidence/python-rust-container-dispatch-20261009/artifact-membership.json) binds each report to its retained CI ZIP. The Python job succeeded; the parent workflow was cancelled. These reports do not claim a full installed-tree move.

The [structural Fin receipt](../evidence/fin-python-ruby-20261008/receipt-v2.json) adds ordinary-source and reviewed-IR products, arrays of products, and record/variant fields on Python 3.11.16 and 3.12.14. Each interpreter has its own execution logs, although the report JSON is identical. The installed checks cover invalid inputs, unchanged caller data and recovery after rejection. These runs do not measure dispatch or establish recursive, generic or indexed refined fields, Subtype fields or callbacks.

### Arrays of generic records

Ordinary-source packages also accept Array-valued fields and arrays of alias-named generic records. Use the generated record types and the array representation listed below; no Lean type arguments are passed at runtime. The [native Array acceptance](../evidence/generic-record-array-rollout-20261009.md) covers round trips, empty arrays, invalid members and recovery while retaining the original List, Option and specialization checks. These are local installed-package results; the page records their exact runtime scope.

### Subtypes inside containers

Ordinary-source and reviewed packages also accept checked `Subtype` leaves
inside `Array`, `List`, `Option`, products and `Except`. Use the base value
inside each generated host container listed in the conversion table. The package
runs the selected Lean constructor for each present leaf; absent options, empty
containers and inactive branches need no value or proof. Accepted normalization
reaches the Lean export. Rejection leaves the caller's input unchanged, and a
subsequent valid call can use the same package.

The [installed structural checks](../evidence/structural-subtype-promotion-20261011.md)
cover primitive `Nat`, `String` and `UInt8` bases, mixed `Fin`, transparent
aliases with distinct constructor choices, and one closed `List` specialization.
They cover both author routes on Python 3.11 and 3.12.
These local runs do not measure dispatch counts or establish hosted
release-floor acceptance.

### Subtypes across callback boundaries

When a host callback returns a selected `Subtype`, pass the callback and one
valid value of that callback's declared result type through
`with_recovery(function, value)`. The package checks the recovery value before
Lean or the callback runs. Lean then applies the selected constructor to the
callback's actual reply. Constructor rejection raises `LeanBridgeError` with
status 1; an exception raised by the Python function returns as the same
exception object. The recovery value only lets Lean finish the rejected call.
It is never substituted for successful output.

Returned Lean closures accept the generated base Python types and check every
selected `Subtype` leaf before their body runs. This includes the admitted
copied containers, such as options, results and arrays. A rejected call leaves
the closure open, so a later valid call can reuse it. Call `close()` when the
closure is no longer needed. These directional callback checks are implemented for synchronous copied-value
callbacks. Retained callbacks with refined payloads and asynchronous Python replies remain unsupported.
The [hosted owned-Subtype matrix](../evidence/owned-subtype-promotion-20261023.md) covers one selected `Nat` Subtype field in the tested acyclic `Bundle` owner on both source routes. Host input is validated before ownership transfer; rejection keeps ownership with the caller. Leased or retained results preserve the owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs and owned Subtype callback positions remain separate work. Owned checked-record fields have [separate acceptance](../evidence/owned-checked-record-promotion-20261025.md).

### Subtypes in copied records

Use the generated frozen dataclass for a copied record or variant. A checked
field takes its primitive's Python value: `None` for `Unit`, `bool` for `Bool`,
`int` for integer bases and machine words, `float` for `Float32` and `Float`,
`str` for `String` and `Char`, and `bytes` for `ByteArray`. The tested Linux x64
packages use 64-bit machine words. The package runs the checked Lean
constructor selected for each input site. Two exports can choose different
constructors for the same record, including different normalization. Only the
active variant case runs its field constructors. Rejection leaves the caller's
values unchanged; subsequent valid calls still work.

Copied results contain existing Lean values projected into the generated
dataclasses, without proof fields or an input-constructor call. A package that
only returns those values needs no input constructor selections. Arrays and
lists in these results are tuples, with nested `Some`, `Ok` and `Err` values
preserving their branches.

The [original nominal checks](../evidence/nominal-subtype-python-acceptance-20261012.md)
cover Nat fields, aliases, mixed Fin guards and constructor-free results.
The [expanded installed checks](../evidence/nominal-primitive-subtype-python-20261014/index.json)
cover all nineteen primitive bases: `Unit`, `Bool`, unsigned and signed
fixed-width integers, `Nat`, `Int`, `Float32`, `Float`, `String`, `ByteArray`,
`Char`, `USize` and `ISize`. Ordinary and reviewed packages reproduce the same
complete wheel from two author roots. Full and standalone result-only APIs
install offline after author removal and replay unchanged callers after
physical relocation on CPython 3.11.16 and 3.12.14, using Linux x64/glibc 2.36.

The [required Python workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-python.yml)
runs those four selections on both interpreter floors. The local archive does
not establish its hosted result. Retained or asynchronous refined callbacks, recursive owned graphs, owned callback positions, recursive and dependent Subtypes, generic Subtypes beyond the closed `GenericNat` alias, plus constructor/source entry
counts, remain separate work.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

### Type conversions

Profiles: Python. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

For native Python wheels, the [IO](#call-synchronous-io) and [asyncio](#await-a-lean-task) profiles also support [shared Lean resources](#share-a-lean-resource-across-packages). The general audit rows below are separate from those installed profiles.

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Python in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Python in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Python in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Python on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Python on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Python in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Python in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `None` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages use None in every position. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Only exact bool values are accepted, without numeric coercion. Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact int in 0..18446744073709551615; no floating-point conversion. Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact nonnegative int without a fixed bit-width limit. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact signed int without narrowing. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Require float and round to binary32; NaN classification, infinities and signed zero are tested. Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `str` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Strict Unicode str preserves embedded NUL; surrogate code points are rejected during UTF-8 encoding. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `bytes` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact bytes input and independently owned immutable output. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `tuple[T, ...] (also list[T] input)` (input, field); `tuple[T, ...]` (result); `tuple[T, ...] from Lean; tuple[T, ...] or list[T] to Lean` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact list or tuple inputs are snapshotted and recursively checked. Returned tuples own their elements; conversion budgets apply at every level. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Exact tuples and lists preserve element order and nesting on input; owned tuples preserve all nineteen primitives and nested records on output. Invalid elements, misaligned nonempty native buffers and oversized copies reject. Runtime aliases bound repeated deep annotation expansion without widening installed static types. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `Option[T] = Some[T] \| None` (input, result, field); `None or Some(value), preserving nested presence` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | None, Some(None) and Some(Some(None)) preserve nested Unit options. Only None or the generated Some wrapper is accepted; payloads use their declared conversion rules. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `Result[T, E] = Ok[T] \| Err[E]` (input, result, field); `Ok(value) or Err(value)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated frozen Ok and Err wrappers each hold value. Branches remain distinct for equal payload types. Domain errors return Err; boundary failures raise exceptions. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `tuple[A, B] (nested binary products)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly two elements in an ordinary tuple, preserving binary nesting and per-position types. Python lists are accepted for Lean arrays and Lists, not products. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `Generated frozen dataclass` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated frozen dataclasses use compiler-owned accessors. Returned nested arrays, records and byte values are independent copies. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Generated frozen dataclasses preserve declared field order, nominal record identity, empty and one-field records and nested values. Python keywords and reserved names gain a checked underscore suffix without changing Lean field names. pip installs the typing backport automatically on Python 3.11 only when deep shapes require runtime aliases. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Source-named TypeAlias of the ordinary Python target value` (input, result, field); `Named TypeAlias retaining its copied target values` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Names appear in module exports, stubs, signatures and fields. Target checks and ownership are unchanged: exact integers with range checks, list-or-tuple inputs and independent tuple results, and the same frozen dataclass for record aliases. Unit uses TypeAlias = None. An alias of Nat still rejects negative input. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `union of named frozen constructor dataclasses` (input, result, field); `Generated constructor dataclasses` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Construct named frozen dataclasses and inspect them with isinstance or structural pattern matching. The union alias and Literal kind annotations preserve constructor identity; calls select cases by exact generated class, not numeric tags or arbitrary attributes. Only the active payload is converted. Results contain independent copied values; nested arrays and Lists return tuples. Empty cases and Unit fields remain distinct. Invalid inputs, unknown native tags and copy-budget failures reject with automatic native-output and scratch cleanup. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `Box / generated resource class` (result) | Ordinary source: Not audited. Reviewed IR: Not audited (input, field, callback input, callback result); Generator inspected (result) | Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `Callable[[...], R]` (input) | Ordinary source: Installed checks passed (input); Not audited (result, field, callback input, callback result). Reviewed IR: Installed checks passed (input); Not audited (result, field, callback input, callback result) | Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `tuple[T, ...] \| list[T]` (input); `tuple[T, ...]` (result); `tuple[T, ...] \| list[T] (input); tuple[T, ...] (output)` (field); `tuple[T, ...] from Lean; tuple[T, ...] or list[T] to Lean` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact Python lists or tuples are accepted; results and returned record fields hold independent tuples. Preserve order, duplicates and nesting. Reject container subclasses, iterators, cycles and coercible elements; native results and scratch clear even if Python conversion raises. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows, post-fork use and over-budget values reject without retaining partial owners or closure leases. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `str` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. int with range checks for the 64-bit compiled Lean target. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. int with signed range checks for the 64-bit compiled Lean target. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `Exact int below the declared bound; declared list/tuple and Some carriers for containers` (input); `int below the bound; independent tuples and Some carriers for containers` (result); `Exact int checked against the field's closed bound` (field); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use exact int values, rejecting bool and numeric coercions. Arrays/Lists accept lists or tuples and return independent tuples; products use pairs, Option uses None/Some, and Except uses Err/Ok. Record and active variant fields retain their declared bounds. Empty, absent and inactive Fin 0 payloads are valid; every present Fin 0 value is rejected. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `Declared primitive base value checked by the named Lean constructor; also in generated structural containers; also in tested acyclic records and variants` (input); `Constructed subtype projected to its primitive base value; also in generated structural containers; also in tested acyclic records and variants` (result); `declared primitive's host value in generated frozen record and variant dataclasses across nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean through with_recovery(callback, value)` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In Python, checked fields retain the declared primitive's host representation across all nineteen tested bases: None for Unit, bool for Bool, int for every integer and native machine word, float for Float32 and Float, str for String and Char, and bytes for ByteArray. Generated frozen dataclasses carry the record and variant fields. Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked. Rejection preserves caller values and later valid calls succeed. Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages. Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In Python, checked fields retain the declared primitive's host representation across all nineteen tested bases: None for Unit, bool for Bool, int for every integer and native machine word, float for Float32 and Float, str for String and Char, and bytes for ByteArray. Generated frozen dataclasses carry the record and variant fields. Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked. Rejection preserves caller values and later valid calls succeed. Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages. GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor. In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover. Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning selected Subtypes. Recovery is validated before callback entry and is never successful output. Returned Lean closures validate selected Subtype inputs before invoking their body. Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. |
| `Checked records and closed Nat indices` | `Generated record dataclass with int and tuple payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; Frozen slotted zero-field Python Witness dataclass; Token keeps tag: None and Marker remains a distinct frozen dataclass; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated record dataclass with int and tuple payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; Frozen slotted zero-field Python Witness dataclass; Token keeps tag: None and Marker remains a distinct frozen dataclass; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Generated frozen Python Packet dataclass with int digit and word fields nested inside Holder and ChoicePacket; no proof field; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `generated proof-free record values checked by the selected constructor in returned-closure inputs; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `generated proof-free record values from a host callback checked by Lean through with_recovery(callback, value); checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested frozen Packet dataclass carries a Fin 10 digit and a checked Nat Subtype word as exact Python int values. Holder nests Packet, and ChoicePacket carries it in the active Choice branch. Generated Python adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Closed Bool, String and Nat indices remain authenticated metadata rather than Python dataclass fields. Generated frozen records use exact Python int values for `count`, `size` and every `EmptySized.data` element. Full wheels exercise exact per-site constructors, negative-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only wheels expose the same copied records without checked-input metadata. Proof-only Witness crosses as a frozen, slotted Python dataclass with no fields. Token retains tag: None, Marker remains a distinct frozen dataclass, Some(Witness()) stays distinct from None, and sequences retain their length and Mark branch. Full wheels validate exact classes, the nullary constructor and recovery; result-only wheels project Lean-produced proof-erased values without input-constructor metadata. The proof-free host value carries bound and below as payload fields. Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result. Standalone result-only packages expose Lean-produced results without checked-input metadata. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested frozen Packet dataclass carries a Fin 10 digit and a checked Nat Subtype word as exact Python int values. Holder nests Packet, and ChoicePacket carries it in the active Choice branch. Generated Python adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning checked records. Recovery is validated before callback entry and is never successful output. Lean-produced callback arguments carry only record payload fields; returned Lean closures apply the selected record and nested field constructors before their body. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the bound and Fin payload through the profile's ordinary Nat representation. The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary. Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. |
| `Recursive copied structures` | `Named frozen dataclasses, constructor unions, transparent aliases and owned tuple/Some/Ok/Err values` (input, result, field); `Generated recursive constructor dataclasses and TypeAliasType aliases; typed Callable parameters and owned LeanClosure results` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use exact generated constructor classes and scalar types. Arrays and Lists accept exact lists or tuples and return independent tuples. TypeAliasType bounds runtime hints; precise stubs preserve static recursive unions. Input validation precedes native allocation or initialization. Finally blocks release native results and temporary owners; malformed output retires the shared runtime. Constructor identity and recursive aliases survive independent copied values. Arrays and Lists accept lists/tuples and return tuples. Conversion scopes retain callback replies until native copying completes. Original callback errors return after cleanup; malformed native output retires the runtime. Captured values release on close or fallback finalization. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete Python function for each configured specialization` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured application produces a monomorphic Python function. The open declaration is absent. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean resolves configured type arguments at build time; Python passes no placeholder. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature); `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean selects the dictionary before native compilation; Python cannot replace it. Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs. Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. |
| `Optional parameter with default` | `Typed parameter with the Lean-declared Python default` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `None or T; Option remains generated None_/Some` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | None or T; Option remains generated None_/Some. Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations. Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. |
| `IO α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | `async def returning T` (signature) | Ordinary source: Not audited. Reviewed IR: Generator inspected | Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `LeanClosure[[...], R]` (result) | Ordinary source: Not audited (input, field, callback input, callback result); Installed checks passed (result). Reviewed IR: Not audited (input, field, callback input, callback result); Installed checks passed (result) | Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | `Iterator[T]` (signature) | Ordinary source: Not audited. Reviewed IR: Generator inspected | Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | `AsyncIterator[T]` (signature) | Ordinary source: Not audited. Reviewed IR: Generator inspected | Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

This table describes the prepared Alpha wheel used above. Names such as `Payload` and `Box` refer to its generated API, not a conversion of every Lean structure into that Python class.

| Lean type | Python type | Conversion rules |
| --- | --- | --- |
| `Bool` | `bool` | Requires `True` or `False`. |
| `UInt32` | `int` | Requires an integer from `0` through `4294967295`; `bool` is rejected even though Python treats it as an integer subclass. |
| `String` | `str` | Encoded as UTF-8 on input and decoded on return. |
| `ByteArray` | `bytes` | `Payload` copies byte input into immutable `bytes`; returned bytes are owned Python data. |
| `Array UInt32` | `tuple[int, ...]` | `Payload` copies the sequence into a tuple and validates each unsigned element. |
| `Payload` | `Payload` | Frozen dataclass with the five fields shown above; no explicit cleanup. |
| `Box` | `Box` | Identity-bearing wrapper. `identity()` returns the same object; use `with` or `close()`. |
| `UInt32 → UInt32` callback | `Callable[[int], int]` | Synchronous Python callable; arguments and results obey the `UInt32` range. |
| Returned Lean closure | `Transform` | Callable object returned by `make_adder`; use `with` or `close()`. |

## Types, errors, and cleanup

`Payload` is a frozen dataclass. It copies bytes and sequence inputs into `bytes` and `tuple`. Alpha uses unsigned 32-bit integers, so pass integers from 0 through 4,294,967,295. Generated validation rejects out-of-range inputs before calling Lean.

Alpha's `round_trip` toggles `enabled`, increments `count`, and preserves the label, bytes, and values. `with_callback` calls your callback with the input plus one, then adds one to its result: `40 → 41 → 43 → 44` in the example.

Use `with` for `Box` and the `Transform` returned by `make_adder`. Both release their Lean resources when the block exits, including on exceptions. `close()` is idempotent; a closed `Box` raises `DisposedResourceError` on reuse. Ordinary copied `Payload` values need no cleanup.

## Troubleshooting

These notes apply to the Alpha walkthrough above.

- If `venv` is missing, install your distribution's Python venv package before creating the environment.
- If pip rejects the wheel's platform, use a supported Linux environment. Updating pip cannot provide a missing glibc version.
- If `import lean_alpha` fails, run pip and the program through the same `.venv/bin/python`.
- If loading the native library fails, keep the installed package intact and check the reported glibc and architecture requirements. Copying only its Python files omits the native component.

#### Diagnose wheel compatibility

For the Alpha release, request its adjacent `python-wheel-preflight.mjs` for more detail before retrying installation. This optional diagnostic needs Node.js 22; normal wheel installation and Python calls do not. Ordinary wheels use pip's platform check and the generated loader instead.

```sh
node ./python-wheel-preflight.mjs \
  --wheel ./lean_bridge_alpha-0.0.0-py3-none-manylinux_2_38_x86_64.whl \
  --python ./.venv/bin/python
```

The preflight checks the selected interpreter, glibc, architecture, Python version, and pip's accepted wheel tags. Exit status 2 means the host cannot install this wheel. Do not rename, retag, or unpack the archive to bypass pip's decision.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers Python on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the Python build-and-publish guide](../publish/pypi.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Package authors and acceptance

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/pypi.md).
