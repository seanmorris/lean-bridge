# Use a Lean package from C++

Ordinary-source C++ releases include a generated header, C API, component library, and matching Lean runtime. The package README and `lean-bridge-package.json` give its namespace, CMake target, and pkg-config name. Loading the package initializes Lean automatically; no separate C package or Lean installation is needed. The walkthrough below uses Alpha's prepared example. Authors can [build C++ packages from ordinary Lean source](../publish/cpp.md#build-an-ordinary-lean-project).

The Alpha C++20 package provides typed values and move-only RAII wrappers over the compiled Lean component. CMake links the component and its shared runtime through one imported target. Ordinary-source and reviewed primitive packages also provide typed callbacks and move-only `LeanClosure` values.

## Use a prepared release

For a relocatable ordinary-source Linux SDK, install the executable in `bin/` beside the SDK’s `lib/` directory and move both together. Link through the supplied CMake target or pkg-config file. If you deploy the application separately, configure library discovery for that layout.

### Requirements and package

Use a C++20 compiler, CMake 3.20 or newer, and tar on Linux x86-64 with glibc 2.38 or newer. The [support contract](../consumer-support.v1.json) records the tested profile.

Request `lean-bridge-alpha-0.0.0-cpp.tar.gz` and the authentication files in [Use a prepared release](receive-package.md). Authenticate the archive before extraction.

## Create the project

Put the archive in your project directory and extract it:

```sh
mkdir -p vendor
tar -xzf ./lean-bridge-alpha-0.0.0-cpp.tar.gz -C vendor
```

Save this file as `CMakeLists.txt`:

```cmake file=cpp/CMakeLists.txt
cmake_minimum_required(VERSION 3.20)
project(lean_alpha_docs CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
find_package(LeanBridgeAlpha 0.0.0 EXACT CONFIG REQUIRED)
add_executable(consumer main.cpp)
target_link_libraries(consumer PRIVATE LeanBridge::Alpha)
```

## Call Lean

Save this file as `main.cpp`:

```cpp file=cpp/main.cpp
#include <lean_alpha.hpp>
#include <iostream>
#include <stdexcept>

void require(bool condition) {
    if (!condition) throw std::runtime_error("Unexpected Alpha result");
}

int main() {
    try {
        using namespace lean_bridge::alpha;
        Box box{42};
        require(box.read() == 42 && &box.identity() == &box);
        const Payload input{true, 41, "Lean λ", {0, 255}, {0, UINT32_MAX}};
        const auto value = round_trip(input);
        require(!value.enabled && value.count == 42);
        require(value.label == input.label && value.bytes == input.bytes);
        require(value.values == input.values);
        require(with_callback(40, [](std::uint32_t current) { return current + 2; }) == 44);
        require(with_callback(40, [](std::uint32_t current) { return current * 2; }) == 83);
        require(with_callback(40, [](std::uint32_t) { return 0; }) == 1);
        auto add_two = make_adder(2);
        require(add_two(40) == 42);
        add_two.close();
        box.close();
        box.close();
        require(box.closed() && add_two.closed());
        std::cout << "Box: 42; payload: 42; callback: 44; closure: 42\n";
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}
```

Configure, compile, and execute:

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_PREFIX_PATH="$(pwd)/vendor/lean-bridge-alpha-0.0.0-cpp"
cmake --build build
./build/consumer
```

Expected output:

```text
Box: 42; payload: 42; callback: 44; closure: 42
```

## Check an interval before using it

The [Intervals example](../../integrations/guarantees/intervals/Intervals.lean)
expects two natural numbers in order. If you need the width immediately,
call `api::width({3, 10})`. If you want to check an entry on a form and
calculate later, use `try_new`. You get either a private copy of the inputs
or an issue you can show the user.

```cpp
#include <intervals.hpp>
#include <iostream>

namespace api = lean_bridge::intervals;
using Width = api::checked::width_input;

int main() {
    api::Interval range{3, 10};
    auto result = Width::try_new(range);
    if (auto* issue = std::get_if<api::checked::Issue>(&result)) {
        if (issue->code == "interval.reversed")
            std::cerr << "The upper endpoint is below the lower endpoint.\n";
        return 1;
    }
    auto saved = std::get<Width>(std::move(result));
    range.hi = 20;
    std::cout << "Saved width: " << saved.call() << '\n';
    std::cout << "Current width: " << api::width(range) << '\n';
}
```

The program prints `Saved width: 7` and `Current width: 17`. Move a checked
input to give it to another part of your program. You can’t copy it.
Calling `call()` on the old object after a move throws `std::logic_error`.
The new owner releases the copy automatically, even when an exception
leaves the function. The operation still runs its normal input checks.

Try `{10, 3}`. The constructor rejects the pair before calculating a width.
The issue identifies argument zero, code `interval.reversed`, and field
`hi`. For `api::checked::widths_input`, a path of `[1, 2, "hi"]` means the
upper endpoint in the second row, third column. Use `std::get_if<size_t>`
for an index and `std::get_if<std::string>` for a field.

Only `Kind::rejected` means a Lean predicate failed. A negative natural
number fails conversion first. If you prefer exceptions, `Width::make(range)`
throws `api::checked::Failure` with the same `issue` on failure.
Look above `width` in `intervals.hpp` for the theorems about building an
interval and the separate theorem about calculating its width.

To inspect a C++ package offline, open the installed `.hpp` file and
look up the function name. The comments list the selected theorems.
The package's `binding-ir.json` records their statements and assumptions.
The `lean-bridge inspect` command currently reads npm packages.

Use a saved input for copied data. A [borrowed value](#borrowed-results)
still needs its owner, and checking a callback's fallback can't predict
what your code will return. The adapter checks each reply when it arrives.

## Use fixed-width integers

These examples use Lean’s `UInt32`. You pass ordinary `uint32_t` values.
Neither package needs Boost.Multiprecision or GMP.

### Reserve seats

A group of ten wants a ride in an eight-seat van. The
[Capacity package](../../integrations/guarantees/consumers/Capacity.lean)
takes the smaller of the group size and the available seats.

```cpp
#include <capacity.hpp>
#include <iostream>

namespace api = lean_bridge::capacity;

int main() {
    auto seats = api::reserve(10, api::empty_van());
    std::cout << "Seats reserved: " << seats << '\n';
}
```

This prints `Seats reserved: 8`. In `capacity.hpp`, the comment above
`reserve` names `Capacity.fits`, which proves the result never exceeds
the available seats. Both inputs can be any `UInt32`, so there’s no
separate input check.

### Check a table of groups

The [Parties package](../../integrations/guarantees/consumers/Parties.lean)
requires at least one person per group. The leader takes one seat. How
many guests does each group bring?

```cpp
#include <parties.hpp>
#include <iostream>

namespace api = lean_bridge::parties;

int main() {
    std::vector<std::vector<uint32_t>> bookings{{4, 1}, {3, 8}};
    auto saved = api::checked::rows_input::make(bookings);
    auto guests = saved.call();
    std::cout << "Guests in the last group: " << guests[1][1] << '\n';
}
```

The last group brings seven guests. Change `8` to `0` and `make` throws
`api::checked::Failure`. Its issue has the code `validation.rejected` and
path `[1, 1]`. Use `try_new` instead to handle it without an exception.
If the table is too large, the issue has kind `budget` and no rejection
code. Split the table into smaller batches before trying again.

## Call synchronous IO

A `native-cpp-io-v1` function runs on the process main thread and finishes
before it returns. For example, `auto text = api::read(path);` returns a
`std::string` or throws `api::IOError` with a declaration and message.
An `EIO ε` failure throws `api::DeclaredError<E>` with an owned `payload`.
If the function *returns* an `Except`, inspect the `Ok<T>` or `Err<E>` arm
of its `Result<T,E>` variant instead. There is nothing to wait on. A bad
argument or a call from the wrong thread is a boundary error, not a Lean
failure. See the [installed C++ caller](../../tests/fixtures/native-sync-io-clients/consumer.cpp).

A package that only copies values does not open a dispatcher or require a
thread library. A package that returns a Lean resource uses the same resource
type as a task package built for that runtime. You can pass the resource to
either package. If a worker thread drops a lease, the next call into the
resource package on the owner thread drains the pending release.

### Iterate without a dispatcher

The [Dials client](../../tests/fixtures/native-immediate-cursor/consumer.cpp)
uses a move-only, single-pass C++20 range. The factory opens a Lean cursor;
incrementing the iterator requests the next item on the main thread.

```cpp
for (auto value : lean_bridge::lbc_dials::sequence(10)) {
    if (value == 2) break;
}
```

The parameter `limit` in `sequence(limit)` is the first number to leave
out. With a limit of 10, the range would produce 0 through 9. Here the
loop stops at 2, so it never asks Lean for 3.

The temporary range closes at loop exit. If you keep the range in a
variable, you can resume it or call `close()`. Its `next()` returns
`std::optional<T>`; an empty optional means exhaustion. Factory and step
failures carry the declaration that threw, and an unsuccessful step closes
the range. Pull and close on the main thread. If another thread destroys
the range, the next main-thread call into the cursor API drains the pending
close. Normal main-thread process exit drains outstanding deferred closes
after workers have joined. No event loop is involved.

## Pass application objects to Lean

A `native-cpp-host-v1` archive calls your existing C++ classes. Include the
installed header and instantiate its `Binding` with those classes, in the
order listed in the header. You don't inherit from a bridge class, implement
a dispatch table, or install Lean.

For the [meter example](../../tests/fixtures/c-host-members/consumer.cpp),
`M` is the application's meter type:

```cpp
lean_bridge::workshop::Binding<M> workshop;
auto meter = std::make_shared<M>(12);
workshop.update(meter, 41);
auto same = workshop.identity(meter);
assert(same.get() == meter.get() && workshop.read(same) == 41);
```

An independently built package using the same host contract can use that
same `shared_ptr`. A returned object preserves its control block as well as
its address. Here, `meter` and `same` both point to the meter you created.
You can still use that meter after `workshop.close()`, but you can't call
`workshop.read()` again.

A member exception that Lean lets escape is rethrown as the
original C++ exception. If Lean maps it to `EIO String`, catch
`lean_bridge::sync_v1::DeclaredError<std::string>` instead. A returned
`Except` remains a value.

If an export returns a Lean function, use it as a move-only C++ callable:

```cpp
auto meter = api.make(40);
auto read_plus = api.reader(meter);
auto answer = read_plus(2);  // 42; reads the captured meter now
read_plus.close();           // destruction also releases the callable
```

Unlike the meter itself, `read_plus` needs the binding to run Lean code.
Call it on the original process’s main thread. It does not keep its binding
open. After the binding closes, invoking a saved callable throws
`lean_bridge::sync_v1::Closed`. If the last owner is destroyed from
another thread, release runs through the owner queue, not on that thread.

For a borrowed member result, use an aliasing `shared_ptr` when returning a
subobject: `std::shared_ptr<Dial>(parent, &parent->dial)`. It points at the
field but keeps the original parent alive. If the contract says the result
borrows from a parameter, use that parameter's owner, not the receiver's.
Creating another control block for the same address is not equivalent; that
invalid reply makes further Lean calls unavailable. The [two-class
client](../../tests/fixtures/cpp-host-anchors/client.cpp) exercises both cases.

Call or explicitly close the binding on the process main thread. Destroying
a synchronous-only binding on another thread queues its cleanup for the next owner-thread
entry; call `lean_bridge::sync_v1::drain_host_closes()` there if no more
calls are expected. Link the package's CMake target or pkg-config name;
both include the matching reference registry and Lean runtime.

### Keep C++ objects in a Lean record

A record holding application objects is a value type nested in the binding.
In the Gauge package, `Binding<Meter>::Pair` holds two `std::shared_ptr<Meter>`
values, a byte vector, and a multiprecision integer:

```cpp
using Api = lean_bridge::workshop::Binding<Meter>;
Api api;
auto left = std::make_shared<Meter>(23), right = std::make_shared<Meter>(19);
Api::Pair input{left, {9, 8}, 42, right};
auto flipped = api.flip(input);
assert(flipped.lead() == right);
assert(flipped.sequence() == 43);
```

Copying a record shares ownership of the original meters and copies its byte
and integer values. The getters work after the binding closes. Let the record
go out of scope to release its references; a shared pointer obtained from a
getter can live longer than the record. This differs from a returned Lean
function, which needs its binding to remain open.
See the [complete C++ client and installed results](../evidence/cpp-host-record-fields-20261126.md).

### Await work on an application object

When the package exports a task on its binding, pass your `shared_ptr` as
usual. Await the result in a coroutine, or call `.get()` on the main thread.
The [two-package example](../../tests/fixtures/static-host-workers/consumer.cpp)
binds two application classes, `Meter` and `Dial`. The task returns the
original meter, even if you release your own pointer before waiting:

```cpp
lean_bridge::workshop::Binding<Meter, Dial> workshop;
auto meter = std::make_shared<Meter>(12);
std::weak_ptr<Meter> original = meter;
auto pending = workshop.echo(meter);
meter.reset();
auto same = pending.get();
assert(same == original.lock() && same->read() == 12);
```

A retained callback takes and returns ordinary C++ values. It runs on
the binding thread and may call a peer binding. If Lean propagates a callback's
`std::exception`, the future rethrows the original exception, not a copy of its
message. A nonstandard thrown object retires the runtime.

Call `.next()` on a stream to request one item. It returns a future of
`std::optional<T>`; an empty optional means normal completion. Stop early with
`.close()`. Closing the binding cancels its outstanding operations without
closing other bindings. Dropping a worker-enabled binding on another thread
queues its cleanup on the coroutine dispatcher; `.get()` pumps it, or your main
loop can call `lean_bridge::async_v2::run_one(0)`. See the [installed C++ worker checks](../evidence/static-host-workers-20261125.md#installed-c20-futures-and-streams-on-application-objects).

## Await a task or pull a stream

For a package marked `native-cpp-task-v1`, include the C++ header and link
the CMake target or pkg-config package in its manifest. The prepared archive
includes Lean's runtime. In the `pulse` example:

```cpp
#include <lbc_pulse.hpp>
namespace pulse = lean_bridge::lbc_pulse;

pulse::Routine<unsigned> count_items() {
    auto stream = pulse::series(false, false, "example");
    unsigned count = 0;
    while (auto item = co_await stream.next()) ++count;
    co_return count;
}

int main() { return count_items().get() == 2 ? 0 : 1; }
```

The signature `series(fail, paused, label)` explains the two switches.
With both off, the first item holds the label and the second holds 73.
The loop counts both items, even though the label comes back in the
`Err` branch. Set `fail` to `true` to see the difference: the second
pull throws `StepError` instead of delivering an item. Leave `paused`
off unless another part of your program calls `release()`.

A task starts at the call. Await its `Future<T>`, or call `.get()` if a blocking
wait is appropriate. A stream waits for `.next()` before requesting an item;
only one pull can be outstanding. `std::nullopt` means exhaustion. A returned
`Result<T,E>` is a variant of `Ok<T>` and `Err<E>`: either branch can be a
stream item. Catch `IOError` for a Lean IO failure, `StartError<E>` for a typed
factory failure, and `StepError<E>` for a typed pull failure. Each carries the
Lean declaration and its payload or message.

Tasks and streams are move-only. Scope exit or explicit `.cancel()` / `.close()`
requests cleanup without waiting for non-cooperative work. A pending waiter
receives `Cancelled`; a second waiter on the same operation receives `Busy`.
Start, await, and resume on the process main thread. Dropping an owner on a
worker sends cleanup to the main thread; it runs when the dispatcher pumps or
the application next enters a generated function. `Routine<T>::get()` drives bridge waits with
`poll(2)`, not a timer or one thread per task. A host with its own coroutine
type may drive the dispatcher with `run_one(timeout_ms)`: zero checks without
blocking, and a positive timeout is in milliseconds. Resume and destroy
its suspended frames on that thread. `shutdown()` cancels active owners and
rejects new work. Pump existing waiters to receive `Cancelled`.

The [installed example](../../tests/fixtures/cpp-lean-tasks/consumer.cpp) also
exercises nested coroutines, cancellation while a pull is pending, and cleanup
when a suspended coroutine is abandoned. This is a separate package profile
from the general [type conversion matrix](#type-conversions). Its installed
tests cover the [listed task payloads](../publish/cpp.md#export-tasks-and-streams).

A declared resource such as `Ticket` is move-only. Use `ticket.clone()` for a
second independently owned lease, and `==` to compare Lean object identity.
A started task keeps its own reference: moving or closing the input cannot
invalidate the pending operation. A `StartError<Ticket>` or `StepError<Ticket>`
owns its payload too. Scope exit releases a lease; destroying it on a worker
queues release for the main dispatcher. See the [installed C++ example](../../tests/fixtures/resource-tasks/consumer.cpp).

In packages that export `Nat` or `Int`, the namespace defines `Nat` and
`Int` as `boost::multiprecision::cpp_int`. Pass an integer by const reference;
the call copies it before returning. Task results, stream items, and typed
exceptions own their values. A negative `Nat` throws `std::invalid_argument`.
Magnitudes count in 64-bit words toward the 16 MiB input copy budget shared
by the call’s arguments; an oversized input or result throws `std::length_error`.
The [installed C++ example](../../tests/fixtures/exact-task-integers/consumer.cpp)
uses `co_await` with the same integer type in values and errors.

### Pass a callback to a Lean task

Pass a lambda to the generated function. In this example Lean calls the lambda
twice. The call starts the task; `.get()` or `co_await` lets its callbacks run
on the process main thread, even if Lean needs an answer before its factory
returns. No worker calls your C++ code.

In a standalone task package, a parameter declared `once` runs at most
once per registration. If Lean retries that slot and propagates the
failure, awaiting the future throws the component's `CallbackAlreadyInvoked`.
Your own exception with the same message is still your original exception.

If your application drives the dispatcher with `run_one()`, the callbacks
also run before anyone awaits the future. On completion the dispatcher
releases the callable and saves the result or exception for the first waiter.

```cpp
#include <lbc_cpp_retained.hpp>

inline std::string guide_example() {
    using lean_bridge::lbc_cpp_retained::repeat_call;
    return repeat_call("hello", [](std::string s) { return s + "!"; }).get();
}
```

The first call turns `"hello"` into `"hello!"`. Lean sends that string
back through the same lambda, so `.get()` returns `"hello!!"`. Check the
parameter description in the header before reusing this pattern. A
callback marked for a single call can't run twice.

The future owns the callable, including a move-only capture. For early
revocation, pass a `RetainedCallback<R(A)>` and call its `.close()`. A call
already executing can finish; the next one throws `CallbackClosed`. Canceling
the future releases its copy without invoking a queued callback.

If Lean propagates a callback's original `std::exception`, the future rethrows
that exception with its C++ payload. If Lean catches it or throws a new error
with the same message, it does not become the original exception.
`TaskIOError` denotes a declared terminal Lean IO failure; `IOError` denotes a
factory IO failure. A non-standard C++ exception from the callback retires the
shared native runtime and reports `CallbackTrap`. The dispatcher wakes its
other pending waiters with `Unavailable`; they do not have to wait for their
Lean tasks to finish.

The [installed callback checks](../evidence/cpp-retained-tasks-20261122.json)
identify both archives and the client that exercised these behaviors.

## Values and cleanup

Ordinary-source arrays become `std::vector<T>`, and records become generated structs with owned fields. Both can nest; `Array Bool` uses `std::vector<bool>`. The wrapper keeps input views alive through the call and releases the intermediate C result even if copying a nested result throws. Returned C++ values are independent of the inputs and need no explicit cleanup.

The package enforces the same [copy budget and nesting limit](../publish/c.md#copied-arrays-and-records) as C. Invalid values raise the generated `Error`; C++ allocation failures propagate as `std::bad_alloc`.

### Arrays and records

For an installed [Parcels package](../publish/c.md#copied-arrays-and-records),
save `parcels.cpp`:

```cpp
#include "parcels.hpp"
#include <iostream>

namespace api = lean_bridge::parcels;

int main() {
    const api::Parcel input{"Seeds", {2, 7}};
    auto output = api::reverse(input);
    std::cout << output.label << ": " << output.counts[0]
              << ", " << output.counts[1] << '\n'; // Seeds: 7, 2
    output.counts[0] += 1;
    std::cout << input.counts[1] << '\n'; // 7; output owns a separate copy
    return output == api::Parcel{"Seeds", {8, 2}} ? 0 : 1;
}
```

Compile with the package's CMake target or pkg-config flags. Records support
field-by-field `==`, including nested vectors and arbitrary integers.
Floating-point fields retain ordinary C++ equality: NaN is unequal to itself
and signed zeros compare equal. Use `std::isnan` or `std::signbit` when those
distinctions matter. Field names follow the generated C API, including keyword
escaping such as `char_`.

The [installed collection checks](../evidence/native-collections-20260921.md)
cover both source paths and verify cleanup when C++ result allocation throws.

### Lists

Lean `List T` uses owned `std::vector<T>`, including `std::vector<bool>`. Lists preserve order, duplicates, and nested copied values. Inputs stay alive for the call, and returned vectors own independent copies. The contract retains the distinction between Lean Lists and Arrays. The [installed List checks](../evidence/native-lists-20260920.md) cover both source paths. Lists also work as synchronous callback and returned-closure arguments and results.

### Named aliases

Concrete Lean aliases become source-named C++ `using` declarations. For example,
`abbrev Count := UInt32` produces `using Count = uint32_t` in the package namespace.
Aliases of copied records and containers reuse their generated C++ types, so an
alias of `Array (List UInt32)` uses `std::vector<std::vector<uint32_t>>`.

Use aliases as their target values. They add no wrapper or conversion and keep
the target's validation, copying, and automatic cleanup. An alias of `Nat` still
rejects a negative input. The
[installed alias checks](../evidence/native-aliases-20260921.md) cover all nineteen
primitives, chains, records, and nested containers on both build paths.

### Exact integers and callable APIs

Ordinary-source and reviewed primitive packages use `boost::multiprecision::cpp_int` for both `Nat` and `Int`. The generated namespace also provides `Nat` and `Int` aliases. A negative value passed as `Nat`, including a record field or callback result, raises `Error`. Arithmetic uses ordinary Boost operations; there are no public limb buffers to construct.

The prepared archive includes pinned Boost 1.90.0 standalone headers when needed. Its CMake target and pkg-config flags set the include path and `BOOST_MP_STANDALONE`. Use those settings consistently across translation units, including any that include Boost directly. Consumers do not fetch Boost or compile Lean.

For example, a package exporting the [callable fixture](../../tests/fixtures/onboarding/callables/Callables.lean) supports this `main.cpp`:

```cpp
#include "callables.hpp"
#include <iostream>

namespace api = lean_bridge::callables;

int main() {
    const api::Nat large = api::Nat(1) << 200;
    const auto incremented = api::call_nat(large, [](api::Nat n) -> api::Nat {
        return n + 1;
    });
    auto choose = api::make_nat(incremented);
    std::cout << choose.call(true, 0) << '\n';
    // choose releases its Lean closure when it leaves scope.
}
```

Callbacks receive owned values and return the declared type exactly. The explicit `-> api::Nat` above converts Boost's arithmetic expression into a value before returning. `Unit` arguments use `std::monostate`; `Unit` results return `void`. Callback exceptions are rethrown in C++ after the native call returns, with the original exception type and payload.

Returned `LeanClosure<Result(Args...)>` values are move-only. Use `call(...)` or `operator()`, let destruction release them, or call `close()` explicitly. Repeated close is safe; `is_closed()` also identifies moved-from values. Invocation and explicit close must stay on the creating thread. Moving a closure to another thread does not make it callable there. Shared-object access still follows C++ synchronization rules. Start a fresh process after `fork` before using Lean.

The [installed primitive checks](../evidence/cpp-callables-20260919.md) cover all nineteen primitives, both source paths, invalid conversions, exceptions, and allocation failures. Alpha's older named `Transform` wrapper below is a separate example API.

### Bounded integers

A Lean `Fin n` parameter or result uses the same `cpp_int` as `Nat`. For `Library.mirror (value : Fin 10) : Fin 10`, `mirror(3)` returns `6`. `mirror(10)` and `mirror(-1)` throw `Error` with `status == LIBRARY_STATUS_INVALID_ARGUMENT`.

The check runs before Lean is called, so a later valid call still works. `Fin 0` parameters reject every value, and bounds wider than 64 bits are compared exactly. The header does not repeat the bound; read it from the Lean signature or the packaged `binding-ir.json`.

Top-level parameters and results are supported, including inside `Array`, `List` and `Option` (for example `Array (Fin 10)` or `Option (List (Fin 10))`): every element is checked before Lean is called, an empty array or `none` is valid even for `Fin 0`, and a rejection names the parameter and the bound of the element that failed. Both ordinary-source and reviewed packages also check `Prod` and active `Except` branches, including arrays of products. Closed nonrecursive record and active variant fields retain their bounds through these containers. The [product reports](../evidence/native-fin-products-20261007/receipt.json), [Array reports](../evidence/native-fin-product-array-dispatch-20261007/receipt.json) and [field reports](../evidence/native-fin-records-20261007/receipt.json) record the installed C/C++ checks.

Fin arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks also retain their bounds. The [ordinary callback report](../evidence/native-fin-callbacks-20261008/receipt.json) and [reviewed callback reports](../evidence/reviewed-callback-fin-20261008/receipt.json) cover these directions.

Ordinary C/C++ host callbacks also accept Fin replies when the reply type has a Fin-free failure value, for example `Option (Fin 5)` or `Array (Fin 5)`. The [host-reply report](../evidence/native-fin-replies-20261008/receipt.json) records 81 C and 74 C++ installed checks, with the separate wrapper-only sanitizer results identified in the same receipt.

The C wrapper checks every active bounded leaf, and Lean independently reconstructs each Fin from a decidable proof. On rejection, the call preserves its first error, suppresses later host callbacks and leaves your output unchanged. Lean can continue internally with a typed Fin-free placeholder; previous effects are not rolled back. Bare Fin replies and reply shapes whose selected failure constructor requires a Fin remain rejected.

Callback `Subtype` uses the explicit `with_recovery` API below. Checked records use the same recovery contract and have separate [hosted callback acceptance](../evidence/callback-checked-record-promotion-20261023.md); generic or recursive refined replies remain separate work.

The [hosted Fin matrix](../evidence/fin-native-hosted-20261010/receipt.json) also verifies ordinary-source and independently reviewed products, arrays of products, and plain record/variant fields on this host. It retains the original installed-package reports and does not extend the earlier reports' dispatch measurements.

### Checked values

A Lean `Subtype` parameter or result over a primitive base, such as `{ value : String // value.length > 0 }`, uses the base's usual type. The package runs the author's checked constructor from the export contract before the exported function; a rejected value fails the call with the same invalid-argument error as a `Fin` bound, with the message naming the parameter and constructor (`arg0 was rejected by Library.checkedWord`), and caller data stays unchanged. The exported function receives the constructed value, which a normalizing constructor may change. The package README names each constructor. These earlier checks cover top-level parameters and results; see the [installed checks](../evidence/native-subtype-20261007.md).

For a host callback whose result contains a selected `Subtype`, use
`with_recovery(callback, value)`. The value has the callback's exact erased
result type. It is validated before Lean or the callback runs; an invalid
recovery throws `Error` without invoking the callback. Lean independently runs
the selected constructor on the actual result. Rejection preserves the first
error, suppresses later callbacks in that call, and leaves the caller's output
unchanged. The recovery completes Lean's failure path and is never returned as
success. A returned Lean closure validates selected `Subtype` arguments before
its body runs and remains usable after a rejected call.

A checked record uses the same `with_recovery(callback, value)` wrapper when a
host callback replies with one: the recovery is the generated value record
with payload fields only, for example `Interval{lo, hi}`, and it is validated
before Lean or the callback runs. Lean applies the selected record constructor
to the actual reply, a checked payload field's own constructor first, and a
reply that fails either constructor throws `Error` with
`STATUS_INVALID_ARGUMENT` after exactly one callback invocation while leaving
later calls usable. Records Lean produces for the host, as callback arguments
or returned-closure results, are the same value records without proof fields.
A returned Lean closure constructs its checked-record arguments before its
body runs, and records inside `std::optional`, `std::vector`, or the generated
result type keep the direction of their site. The
`callback-checked-record-native` workflow describes the installed acceptance.

### Checked records and fixed indices

Use the generated value record with its payload fields: `Interval` has `lo` and `hi`, `Sized 3` has a `data` vector, and `Bounded 0 101` has `value`. Natural-number payloads use `boost::multiprecision::cpp_int`. Proof fields are absent from the host record; normal value ownership handles result cleanup.

The constructor selected by the package validates each input site before Lean receives the record. It rejects invalid intervals, lengths and bounds, or normalizes a copied payload without changing your input. The same record type can use different constructors at different functions. Results expose fields from a record Lean already constructed, including packages with no checked input.

The [top-level runs](../evidence/checked-records-20261008/receipt.json) cover these ordinary, reviewed, and result-only mappings. The [nested C/C++ archive](../evidence/nested-checked-record-native-20261016/index.json) adds a `Packet` with `Fin 10` and checked `Nat` subtype fields. Full packages cover direct and repeated inputs, vectors, Lists, options, pairs, both result branches, enclosing record fields and active variant fields. Separate result-only packages return vectors and options of `Packet` without input constructors. Every input site keeps its own record and nested-field constructor.

All four ordinary/reviewed and full/result-only selections reproduce complete packages from two author roots, install offline after author removal and replay the independent C++20 caller unchanged after physical relocation. Invalid graphs preserve caller values before a later valid call proves recovery. The local runs used Linux x64/glibc 2.36 and do not establish execution at the glibc 2.38 release floor. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-native.yml) requires the same four selections at that floor. [Inherited checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md) separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in C++ on both source routes. The retained full and result-only packages preserve aliases, vectors, options, and active variants; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free copied results.

The [hosted zero-payload archive](../evidence/zero-payload-checked-record-native-20261021.md) covers proof-only `Witness`, Unit-bearing `Token`, plain empty `Marker`, options, arrays, and active/inactive variant branches at copied parameters and results. C++ exposes `Witness` and `Marker` as distinct nominal empty structures; `Token` still carries its Unit field. Full packages run the selected nullary Lean constructor, preserve rejected inputs, and recover; result-only packages return the same proof-erased carriers without input-constructor metadata. The run passed on glibc 2.39 with a glibc 2.38 package floor.

Other recursive graph shapes, generic checked records, value-carrying receiver-dependent inherited fields, other index kinds, open dependent records, zero-payload callback forms, other recursive callback positions, owned positions, retained identity, cyclic host objects, and other zero-payload shapes remain unreviewed.

### Structured callbacks and closures

Callbacks and returned closures also accept arrays, Lists, options, results, products, copied records, tagged variants, and their aliases. They use the same owned C++ types as ordinary calls. A callback can return a different constructor or container size. Returned Lean closures retain independent copies of captured values.

For the [structured callable fixture](../../tests/fixtures/onboarding/structured-callables/Structured.lean), save `structured.cpp`:

```cpp
#include "structured.hpp"
#include <cassert>

namespace api = lean_bridge::structured;

int main() {
    const api::Payload input{"Seeds", {std::nullopt, std::string("found")},
                             api::Nat(1) << 200, std::nullopt};
    const auto output = api::call_record(input, [](api::Payload value) {
        value.count += 1;
        value.rows.emplace_back("visited");
        return value;
    });
    assert(output.count == input.count + 1);
    assert(input.rows.size() == 2 && output.rows.size() == 3);
    auto choose = api::make_record(output);
    assert(choose.call(true, input) == output);
    assert(choose.call(false, input) == input);
}
```

Use the archive's CMake target or pkg-config flags to compile it. Callback results must have the declared value type, not a borrowed reference. C++ exceptions retain their original type when rethrown; partial conversions release their storage before the exception reaches the caller.

The [installed structured checks](../evidence/cpp-structured-callables-20260924.md) cover all eight acyclic shapes on both source paths, nested empty and nonempty constructors, allocation failures, and compiler-free deployment. These signatures allow acyclic copied types up to 32 levels deep and share the 16 MiB native conversion budget. Recursive callback values use the graph API below. This structured-callable profile does not place callback identities inside copied values or make calls asynchronous. Values that carry resources use the [resource-containing values](#resource-containing-values) API, and tasks have [their own section](#await-a-task-or-pull-a-stream).

### Find out why a callback failed

The [positive number example](../../tests/fixtures/onboarding/callback-subtypes/CallbackSubtypes.lean)
asks your C++ function for a number greater than zero. Both the reply
and the fallback must meet that rule. The fallback lets Lean finish
cleanup after an error. You never receive it as a successful reply.

```cpp
#include <callbacksubtypes.hpp>
#include <iostream>

namespace api = lean_bridge::callbacksubtypes;

int main() {
    auto handler = api::with_recovery(
        [](const api::Nat&) { return api::Nat(0); }, api::Nat(1));
    if (auto issue = api::checked::check_call_host(handler)) {
        std::cout << issue->code << '\n';
        return 1;
    }
    try {
        std::cout << api::call_host(handler) << '\n';
    } catch (const api::Error& error) {
        if (!error.issue) throw;
        std::cout << error.issue->code << '\n';
    }
}
```

The check accepts the fallback of one without calling your function.
The call prints `validation.callback.result` because the function
returns zero. Change its reply to `api::Nat(2)` and the call prints
`2`. Change the fallback to zero and the check reports
`validation.callback.recovery` before the call.

For a function returned by Lean, `validation.closure.argument` tells
you which input failed. Both the argument number and list positions
start at zero. For example, pass `{std::nullopt, api::Nat(0)}` to
the function returned by `api::make_container_closure(1)`. Argument
zero has the path `[1, "value"]`: the second entry contains zero.
Each path step holds either a `size_t` index or a `std::string` field.

A closed function or a value that C++ can't convert raises `api::Error`
without a validation issue. If your callback throws, you get your
original exception back.

### Recursive callbacks

Recursive callbacks use the same named variants and owned containers as ordinary
recursive calls. Arguments, returned values, and captured values own independent
copies. For the [publisher example](../publish/c.md#export-recursive-callbacks),
save `recursive-callables.cpp`:

```cpp file=cpp/recursive-callables.cpp
#include "structured.hpp"
#include <cassert>
#include <iostream>

namespace api = lean_bridge::structured;

int main() {
    const api::Tree input = api::TreeBranch{{api::TreeLeaf{42}}};
    const auto output = api::call_recursive(input, [](api::Tree value) {
        auto &children = std::get<api::TreeBranch>(value.value).children;
        std::get<api::TreeLeaf>(children.at(0).value).value += 1;
        return value;
    });
    const api::Tree expected = api::TreeBranch{{api::TreeLeaf{43}}};
    assert(output == expected && input != output);
    auto choose = api::make_recursive(output);
    assert(choose.call(true, input) == expected);
    assert(choose.call(false, input) == input);
    std::cout << "43\n";
}
```

Compile with the installed archive's CMake target or pkg-config flags. The program
prints `43`. Recursive callbacks keep the same exact return-type checking,
exception propagation, and creator-thread closure rules as other C++ callbacks.
They share the graph's 128-level, 262,144-node, and 16 MiB native-copy limits across
arguments, callbacks, and results. Each constructor or container edge counts
toward depth; the 64-active-call and 4,096-live-identity limits still apply.
C and C++ headers from the same release work in either include order and link to
one runtime.

### Options, results, and products

| Lean | C++ |
| --- | --- |
| `Option T` | `std::optional<T>` |
| `Option Unit` | `std::optional<std::monostate>` |
| `Except E T` | `Result<T, E>` (`std::variant<Ok<T>, Err<E>>`) |
| `A × B` | `std::pair<A, B>` |

`std::nullopt`, an engaged Unit value, and an engaged empty optional remain distinct. `Ok<T>` and `Err<E>` each have a `value` member, so success and error remain distinct even when `T` and `E` are the same type. A domain error returns `Err<E>`; boundary failures throw the generated `Error`. Nested products remain nested pairs. These values can also appear inside arrays and generated record fields. Returned values own their contents and release them automatically. The [installed compound checks](../evidence/native-compounds-20260920.md) cover both build paths.

### Tagged variants

Each Lean constructor has a named C++ struct. The Lean type becomes a
`std::variant` of those structs. For the
[variant example](../../tests/fixtures/onboarding/native-variants/Variants.lean):

```cpp
#include "variants.hpp"
#include <cassert>

namespace api = lean_bridge::variants;

int main() {
    api::Signal input = api::SignalData{41, "ready"};
    const auto output = api::next(input);
    const auto& data = std::get<api::SignalData>(output);
    assert(data.count == 42 && data.label == "ready!");

    const auto stopped = api::next(api::SignalIdle{});
    assert(std::holds_alternative<api::SignalStopped>(stopped));
}
```

Use `std::get`, `std::holds_alternative`, or `std::visit` with the named
alternatives. Empty constructors remain distinct types; a Unit payload uses
`std::monostate`. You do not supply constructor numbers. Payloads can contain
supported primitives, records, variants, arrays, Lists, options, results, and
products. Returned strings and containers own their storage, independently of
the inputs and other returned fields. Constructor fields use snake_case; C++
keywords gain a trailing underscore, as in `bool_` and `char_`. Naming collisions
reject during generation.

The [installed variant checks](../evidence/cpp-variants-20260921.md) cover both
source paths, malformed inputs, and allocation-failure cleanup. Variants also work
as [callback payloads](#structured-callbacks-and-closures); variants that carry resources use the
[resource-containing values](#resource-containing-values) API.

## Recursive copied values

Packages containing recursive types expose named structs, owned standard
containers, and `Box<T>` where a recursive field needs indirection. Copying a box
duplicates its contents. Variant constructors remain named types; inspect their
`value` member with `std::get`, `std::holds_alternative`, or `std::visit`.

The [recursive example package](../../integrations/guarantees/consumers/cpp-graph.mjs)
includes a chain called `Spine`. A link (`SpineNext`) points to the rest
of the chain. The last link (`SpineLeaf`) holds a number. This example
passes a two-link chain to Lean and reads the number from the returned copy:

```cpp
#include <recursive.hpp>
#include <cassert>

int main() {
    namespace api = lean_bridge::recursive;
    const api::Spine input = api::SpineNext{api::SpineLeaf{41}};
    const auto output = api::spine(input);
    const auto& next = std::get<api::SpineNext>(output.value);
    assert(std::get<api::SpineLeaf>(next.value->value).value == 41);
}
```

The package loads its shared Lean runtime automatically. Results own independent
copies, including exact Boost integers. In `recursive.hpp`, the comment
above `spine` names the Lean input and explains who owns the result.
Pass `api::SpineNext{}` without a next link and the call throws
`api::Error`. Nested options preserve `None` versus `Some(None)`.

Calls share limits of 128 levels, 262,144 visited nodes, and 16 MiB native copied
storage across inputs and result. C++ conversion storage has a separate 16 MiB
budget. Invalid values and exceeded limits throw `Error` with status
`INVALID_ARGUMENT`. C++ allocation failures propagate `std::bad_alloc`; scoped
cleanup releases the native result. Malformed results retire the shared runtime.
See the [C++ conversion checks](../evidence/cpp-recursive-conversions-20260922.md).

## Resource-containing values

Packages built with an explicit [aggregate ownership policy](../publish/cpp.md#resource-containing-values)
support resources inside records, variants, and containers, including recursive
values. They ship their C adapter, Lean runtime, GMP, and any required Boost headers.
Use the package's CMake target or pkg-config flags; no separate runtime setup or
Lean installation is needed.

Containers own their copied storage. Resource leaves have named wrapper types,
such as `Ticket`, and preserve their underlying identity. Copying a wrapper shares
its result lease. `close()` releases that wrapper, while other owning copies stay
usable. `retain()` creates an independent lease. Default-constructed, moved-from,
and closed wrappers reject calls.

Resource arguments passed into a callback are borrowed until that invocation
returns. Copying the wrapper does not extend the borrow. Retain a resource inside
the callback when it needs to survive the call. For the
[owned-value example](../../tests/fixtures/onboarding/owned-cpp-composition/Owned.lean):

```cpp
#include "owned_aggregates.hpp"
#include <cassert>

namespace api = lean_bridge::owned_aggregates;

int main() {
    auto first = api::new_ticket(41, "saved");
    const api::Bundle input{first, std::nullopt, {first}, {}, {-7, {0, 255}}};
    api::Ticket borrowed, kept;
    auto output = api::callback_record(input, [&](const api::Bundle& value) {
        borrowed = value.primary;
        kept = value.primary.retain();
        return value;
    });
    assert(borrowed.is_closed());
    assert(api::serial(kept) == 41);
    assert(output == input);
}
```

Returned closures in this ownership API use function-call syntax, `close()`,
`is_closed()`, and `retain()`. They can receive typed host callbacks, including
mutable function objects. A retained Lean closure cannot extend a captured host
callback's call-scoped lifetime.

Factories without a usable failure-path value in their arguments require
`with_recovery(callback, value)`. The recovery must have the callback's declared
result type and pass normal input validation. For example:

```cpp
auto fallback = api::new_ticket(0, "recovery");
auto created = api::factory(api::with_recovery(
    [](const std::monostate&) { return api::new_ticket(42, "created"); },
    fallback));
```

Failure never returns the recovery as a successful result. C++ exceptions retain
their original type and payload after C and Lean cleanup. Later host callbacks
in that failed call are suppressed; subsequent independent calls can recover.

Resource calls belong to the creating thread and process. Foreign-thread
destruction queues cleanup for the creator; it does not allow foreign-thread
calls. Thread exit releases registered owners and invalidates escaped wrappers.
Objects inherited through `fork` reject use.

Each call shares 128-level, 262,144-visit and 16 MiB native/storage conversion
budgets across inputs, callbacks, and output. Boundary failures throw `Error` with
a `status` member; C++ allocation failures throw `std::bad_alloc`. The
[owned-value checks](../evidence/owned-cpp-values-20260927.md) exercise both source
paths, boxed recursion, nested options, retained resources, and source-free installs.
The inventory below retains its separately audited copied-value and Alpha cells.

### Transferred inputs

When the author [selects input transfer](../publish/cpp.md#transfer-input-ownership),
the generated function takes an rvalue reference. Pass `std::move(value)` or a
temporary. The bridge validates every argument before consuming any resource
lease. Validation failures preserve the inputs. Once Lean starts, the submitted
leases and their aliases are closed, even if the call later fails.

For the transfer-enabled `Owned` example, save `owned-transfers.cpp`:

```cpp file=cpp/owned-transfers.cpp
#include "owned_aggregates.hpp"
#include <cassert>
#include <iostream>
#include <utility>

namespace api = lean_bridge::owned_aggregates;

int main() {
    auto input = api::new_ticket(41, "saved");
    auto alias = input;
    auto kept = input.retain();
    auto output = api::retain_ticket(std::move(input));
    assert(input.is_closed() && alias.is_closed());
    assert(api::serial(kept) == 41);
    assert(api::serial(output) == 41);
    std::cout << "transferred\n";
}
```

Compile it with the package's CMake target or pkg-config flags. `retain_ticket`
is this example's transfer-enabled Lean export; the wrapper's `retain()` method
always creates an independent owner without consuming its input.

Use `checked::check_retain_ticket(input)` to check the ticket without
giving it up. Pass the ticket by reference, without `std::move`. The check
returns a status and does not run the operation or any callback. The
operation checks again when you call it.

Try inserting these lines before `auto output`:

```cpp
    assert(api::checked::check_retain_ticket(input) == OWNED_AGGREGATES_OK);
    assert(api::serial(input) == 41);
```

A host-assembled record or container may contain resources from several leases.
The call consumes each submitted lease as a whole, including sibling resources
outside the submitted value. Two transferred arguments cannot share a lease.
Call `retain()` first when a sibling or another argument must remain usable.
Copied fields remain ordinary C++ values.

Callbacks observe consumed inputs as closed before their body runs. Their own
resource arguments borrow the callback's lifetime and cannot be transferred;
retain those resources before passing them to a consuming export. Returned Lean
closures can be moved under the same rules. Moving does not change the creating
thread or process.

### Borrowed results

Packages with [parameter-anchored results](../publish/cpp.md#anchor-a-result-to-an-input)
return resource-containing values as `Value<T>`. This wrapper keeps the original
result owner even for an empty vector, `None`, or an empty variant. `get()`, `*`,
and `->` check that owner before exposing the C++ value.

```cpp file=cpp/owned-borrows.cpp
#include "owned_aggregates.hpp"
#include <cassert>
#include <iostream>

namespace api = lean_bridge::owned_aggregates;

int main() {
    auto owner = api::new_ticket(42, "example");
    auto borrowed = api::retain_ticket(owner);
    auto kept = borrowed.retain();
    assert(borrowed == owner);
    owner.close();
    assert(borrowed.is_closed());
    std::cout << api::serial(kept) << '\n';
}
```

Checking the borrowed ticket doesn't extend its lifetime. After the
owner closes, the check reports `OWNED_AGGREGATES_CLOSED`. The independent
copy in `kept` still prints `42`.

Replace `owner.close();` with these lines to see the change:

```cpp
    assert(api::checked::check_retain_ticket(borrowed) == OWNED_AGGREGATES_OK);
    owner.close();
    assert(api::checked::check_retain_ticket(borrowed) == OWNED_AGGREGATES_CLOSED);
```

Copying `Value<T>` shares its immutable storage and owner. `close()` releases that
copy; the owner remains alive while another owning copy or extracted resource
wrapper holds it. A borrowed result does not keep its anchor alive. Releasing the
last owning reference or transferring the owner expires every borrowed descendant.
Calling `retain()` or `copy_value(value)` creates an independent owner.

Use `copy_value(rawValue)` to give a resource-containing record or container its own
owner before passing it as an anchor. Anchor parameters require `Value<T>`, not a
raw container. In these packages, transferred parameters take `Value<T>&&` and
consume the original owner. Borrowed values must be retained before transfer. A
call cannot transfer its own result's anchor or an ancestor of that anchor.

Call `get()` again when you need a fresh lifetime check. A previously obtained
C++ reference does not check later access automatically. It stays valid only
while at least one `Value<T>` copy remains open: closing or destroying the last
copy frees the storage the reference points into. Copied resource wrappers
still reject use after their borrowed lifetime ends. Resource equality uses Lean
identity, including when the two wrappers belong to different result owners.

### Callback-result owners

A returned Lean closure can borrow its result from one of its arguments. Pass
that argument as `Value<T>`. The result expires with the supplied argument's
original owner, even when Lean returns data from the closure's capture. Closing
the closure does not close the supplied argument's owner.

```cpp file=cpp/owned-callback-results.cpp
#include "owned_aggregates.hpp"
#include <cassert>
#include <iostream>

namespace api = lean_bridge::owned_aggregates;

int main() {
    auto ticket = api::new_ticket(42, "callback");
    api::Bundle raw{ticket.get(), {}, {}, {}, {api::Int(0), {}}};
    auto captured = api::echo_record(raw);
    auto supplied = api::echo_record(raw);
    auto closure = api::make_record(captured);
    auto borrowed = closure(true, supplied);
    auto kept = borrowed.retain();
    supplied.close();
    assert(borrowed.is_closed());
    captured.close();
    closure.close();
    std::cout << api::serial(kept->primary) << '\n';
}
```

Borrowed descendants expire transitively, including empty recursive values.
`retain()` and `copy_value()` create independent owners. Callback-result anchors
do not require ordinary result anchors, receiver methods, or host callbacks.

For a host callback with a borrowed result contract, return the declared `T` or
`Value<T>`. Lean Bridge checks the reply and retains its resource contents before
the callback's borrowed arguments expire. An expired reply rejects. Exceptions
retain their C++ type and rethrow after native cleanup. Host callbacks remain
synchronous and call-scoped.

When a consuming method invokes a callback, aliases and borrowed descendants
close before that callback runs. A failure before the native handoff leaves the
input usable; a failure after the handoff leaves it consumed. Independent retains
survive either case.

### Methods and properties

Packages with [receiver exports](../publish/cpp.md#export-methods-and-properties)
provide named members on `Value<T>`. Properties use zero-argument const accessors.
Names use snake case: Lean's `retainTicket` becomes `retain_ticket()`.

```cpp file=cpp/owned-receivers.cpp
#include "owned_aggregates.hpp"
#include <cassert>
#include <iostream>

namespace api = lean_bridge::owned_aggregates;

int main() {
    auto owner = api::new_ticket(42, "receiver");
    auto view = owner.retain_ticket();
    auto kept = view.retain();
    std::cout << view.serial() << '\n';
    owner.close();
    assert(view.is_closed());
    std::cout << kept.serial() << '\n';
}
```

A receiver-bound result expires with its receiver's original owner. A method
can instead borrow another argument's owner; closing an unrelated receiver does
not expire that result. Copied properties, including strings and integers, own
their storage after the call.

Consuming methods require `std::move(value).method(...)`. Passing an lvalue or
const receiver to them fails compilation. Non-consuming properties on resource
leaves, such as `bundle->primary.serial()`, keep the same lifetime checks as free
functions. Record fields remain fields; `bundle.primary()` is the exported
property, while `bundle->primary` reads the record's field.

Receiver packages return resource-containing values as `Value<T>` even when
they have no borrowed-result exports. `retain()` and `copy_value()` create
independent owners; generated free functions remain available.

### Arrays of generic records

Ordinary-source packages also accept Array-valued fields and arrays of alias-named generic records. Use the generated record types and the array representation listed below; no Lean type arguments are passed at runtime. The [native Array acceptance](../evidence/generic-record-array-rollout-20261009.md) covers round trips, empty arrays, invalid members, and recovery while retaining the original List, Option, and specialization checks. These are local installed-package results; the page records their exact runtime scope.

### Subtypes inside containers

Ordinary-source and reviewed packages also accept checked `Subtype` leaves
inside `Array`, `List`, `Option`, products, and `Except`. Use the base value
inside each generated host container listed in the conversion table. The package
runs the selected Lean constructor for each present leaf; absent options, empty
containers, and inactive branches need no value or proof. Accepted normalization
reaches the Lean export. Rejection leaves the caller's input unchanged, and a
subsequent valid call can use the same package.

The [installed structural checks](../evidence/structural-subtype-promotion-20261011.md)
cover primitive `Nat`, `String` and `UInt8` bases, mixed `Fin`, transparent
aliases with distinct constructor choices, and one closed `List` specialization.
They cover both author routes.
These structural runs do not measure dispatch counts or establish hosted
release-floor acceptance.

A separate [hosted nominal entry measurement](../evidence/nominal-subtype-entry-promotion-20261026.md) runs the ordinary-source and reviewed-IR full and result-only C++ consumers after source-free offline installation and relocation on Linux x64/glibc 2.39. The same artifact measures C full-package public, validator, selected-constructor, adapter and Lean-source entries, but C++ is explicitly classified as executed without entry counters. Result-only packages record no constructor or source measurement. These test-only instrumented packages do not change the unmodified C++ support claim.

### Subtypes in copied records

Ordinary-source and reviewed packages also accept primitive-base Subtype
fields in acyclic copied records and variants. Use the generated record and
active-case fields with each primitive's usual C++ representation, including
`boost::multiprecision::cpp_int` for `Nat` and `Int`; do not add proof fields.
Each input site keeps its selected Lean constructor. Two uses of the same record can select different constructors and normalize the same payload
differently. A refused input raises the generated `Error`; later valid calls
still work with the same package.

Copied results expose values Lean has already constructed. They need no input
constructor selection, including in standalone result-only packages. The
[installed C/C++ checks](../evidence/nominal-subtype-native-acceptance-20261011.md)
cover repeated and nested records, active variants, transparent aliases,
structural containers, mixed `Fin` guards, exact 100-bit results, and recovery
after rejection.

The [nineteen-base C/C++ checks](../evidence/nominal-primitive-subtype-native-20261014/index.json)
extend these fields to all nineteen primitive bases, including signed and
heap-backed integers, floats, Unicode text, bytes, and 64-bit native machine
words. Both source routes exercise per-site normalization, active variant
branches, caller snapshots, and recovery after rejection in the full API.
Standalone result-only packages project existing Lean payloads without input
constructor selections. The [native CI workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-native.yml)
requires all four selections and retains complete original packages and reports.

Both source routes reproduce packages from two author roots, install without
the author sources and replay unchanged callers after relocating the installed
tree. These runs used Linux x64/glibc 2.36, GCC 12.2 and Lean 4.32.2. They do not
measure constructor/source entries or memory, or establish hosted release-floor
acceptance. Retained or asynchronous refined callbacks, recursive owned graphs, owned callback positions, recursive and dependent Subtypes, plus
generic Subtypes beyond the closed `GenericNat` alias, remain pending.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

The [hosted value-index matrix](../evidence/checked-record-value-index-matrix-promotion-20261020.md) retains ordinary-source and reviewed C++ packages for closed `Bool`, `String`, and `Nat` indexed records. Indices remain metadata; callers pass only the generated proof-free multiprecision payload fields.

For Linux C++20 task packages, see [Await a task or pull a stream](#await-a-task-or-pull-a-stream).
The table below records general C++ conversion coverage; its unaudited async
row does not describe the separate `native-cpp-task-v1` package.

### Type conversions

In the [interval example](#check-an-interval-before-using-it), `api::width` checks the endpoints and calculates the width in one call. Use `Width::try_new` to check the input now and calculate later.

Profiles: C++. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

Tested scope for C++: [checked records](../reference/type-evidence.md#checked-records-cpp), [Subtypes](../reference/type-evidence.md#subtypes-cpp), [dependent signatures](../reference/type-evidence.md#dependent-signatures-cpp), [explicit null](../reference/type-evidence.md#explicit-null-cpp) and [proof erasure](../reference/type-evidence.md#proof-erasure-cpp). Each linked block states the hosted acceptance and what remains outside it.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `std::monostate` (input, field, callback input); `void (no output)` (result, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass std::monostate; Unit results return void. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Typed bool values. Callback result types must match exactly. Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `uint8_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `uint16_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `uint32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `uint64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `int8_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: -128..127; reject overflow before narrowing. |
| `Int16` | `int16_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `int32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `int64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact-width C++ integers. C++ conversions occur before API entry; check wider or signed values before conversion. Callback result types must match exactly. Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `boost::multiprecision::cpp_int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact Boost.Multiprecision 1.90.0 cpp_int values. Prepared archives include standalone headers. Negative Nat inputs reject in all positions. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `boost::multiprecision::cpp_int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact signed Boost.Multiprecision 1.90.0 cpp_int values. Prepared archives include standalone headers. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | C++ float values preserve binary32 subnormals, signed zero, infinities and NaN classification. Callback results must return float. Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `double` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | C++ double values preserve binary64 subnormals, signed zero, infinities and NaN classification. Callback results must return double. Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `std::string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Length-delimited valid UTF-8, including embedded NUL. Invalid UTF-8 is rejected before the Lean call. Length-delimited valid UTF-8, including embedded NUL. Invalid UTF-8 rejects. Callback arguments and results own their strings. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `std::vector<uint8_t>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied uninterpreted bytes. Clear owned C outputs; C++ vectors own their data. Owned `std::vector<uint8_t>` values preserve uninterpreted bytes, including NUL. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `std::vector<T>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Owned `std::vector<T>`, including `std::vector<bool>`; scoped views preserve all nested input storage. Returned values are independent copies. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Owned `std::vector` values preserve all nineteen primitive elements, order, duplicates, empty and nested arrays and records, including `std::vector<bool>`. Output storage is independent. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `std::optional<T>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Disengaged, engaged Unit and engaged empty optional remain distinct. Returned payloads own their storage. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `Result<T, E> = std::variant<Ok<T>, Err<E>>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | `Ok<T>` and `Err<E>` wrappers each hold value, preserving branch identity even for equal payload types. Domain errors do not throw boundary exceptions. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `std::pair<A, B> (nested binary products)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | std::pair retains binary nesting, per-position types and owned copied contents. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `generated record struct` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated structs with owned fields and deep result cleanup on exceptions. Empty records use empty structs. Ordinary-source inputs/results/fields keep inherited parent subobjects in their generated named fields (for example to_base), with the parent's own struct nested inside. Keep overlapping-parent layouts exactly as generated. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Named structs preserve fields and nested values with defaulted field-by-field equality. Keyword fields gain a trailing underscore. Floating-point equality follows C++ semantics. Returned values release automatically, including partial output copies when allocation throws. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Source-named using declaration for the owned C++ target type` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Transparent target values, validation and ownership. Aliases add no wrapper; returned C++ containers and records own their copies. Aliased Nat still rejects negative input. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `std::variant of named constructor structs` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Named alternatives retain constructor identity, including empty cases and Unit payloads. Use std::get, std::holds_alternative or std::visit; no public constructor numbers. Payloads and results own independent storage. C++ keywords in fields gain a trailing underscore; naming collisions reject. Invalid input and budget failures throw Error; C++ allocation failures propagate std::bad_alloc with intermediate native cleanup. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `owned_checked_records::Ticket` (input, result, field); `tariff_quotes::Ticket` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass a live Ticket from the same runtime. Preserve the owner while borrowing and release each owned result once. Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `typed C++ callable` (input); `decltype(make_tariff(0).quote)` (result); `C++ callable accepting uint32_t` (field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Call-scoped borrow; typed owned callback arguments; original C++ exceptions rethrow after native cleanup. Same-thread nested calls are supported. Register the host function before use. A returned callable holds a lease whose validity depends on its registration. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `std::vector<T>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Owned `std::vector<T>`, including `std::vector<bool>`. Lists preserve order, duplicates and nesting with independent results. List and Array retain distinct IR constructors. Standard containers and generated value types retain nested constructors and independent ownership. Typed callbacks must return the declared value, not a reference. Exceptions rethrow after native cleanup; RAII releases partial inputs/results and returned closures. Expired borrows, invalid values, post-fork and wrong-thread use reject. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `char32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. The shared C boundary rejects out-of-range values before calling Lean. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `uint64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. C++ conversions occur before API entry; check wider or signed values before conversion. Lean arithmetic wraps at the compiled width. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `int64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. C++ conversions occur before API entry; check wider values before conversion. Lean arithmetic wraps at the compiled width. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `GMP mpz_srcptr (C) or boost::multiprecision::cpp_int (C++) checked against the declared bound` (input); `GMP mpz_ptr (C) or cpp_int (C++) below the declared bound` (result); `GMP integer (C) or cpp_int (C++) checked against the field's closed bound` (field); `boost::multiprecision::cpp_int values for arguments to returned Lean closures and Lean-produced arguments to host callbacks, constrained by the declared Fin bound` (callback input); `Ordinary source: boost::multiprecision::cpp_int values for Lean-produced leased-closure results and checked host replies inside the tested Fin-free-containment shapes, below the declared Fin bound` (callback result); `Reviewed IR: boost::multiprecision::cpp_int values for leased-closure results produced by Lean, below the declared Fin bound` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use Nat values with their declared closed bounds through arrays, lists, options, products and active Except branches. Every present constrained leaf is checked; empty or absent Fin 0 containers remain valid. Record and active variant fields keep Nat values and exact closed bounds. Constraints also apply inside their structural containers; an inactive Fin 0 branch is not constructed or read. In the ordinary-source C/C++ inherited-parent checks, a parent record's Fin 10 field keeps its bound in the child. Ordinary source: Earlier callback evidence covers arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks. Ordinary C/C++ host-produced replies retain Fin bounds inside Option, Array, List, tested nested containers, products, records and active Except/variant branches when the selected failure value contains no Fin inhabitant. A rejected reply preserves the first boundary error, suppresses later host callbacks and leaves caller output unchanged. Lean may continue with a typed Fin-free containment value; earlier effects are not rolled back and no default Fin is substituted. Bare Fin replies and selected failure constructors needing a Fin remain refused, as do callback Subtype and checked records. This report does not establish reviewed host replies, other native hosts, recursive or generic refined replies, asynchronous or retained callbacks, or installed dispatch counters. Record and active variant fields keep Nat values and exact closed bounds. Constraints also apply inside their structural containers; an inactive Fin 0 branch is not constructed or read. Reviewed IR: Fin arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks. Native host-produced refined replies are not established by this evidence; callback-result coverage here means results produced by Lean. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `GMP mpz_t, const char and uint8_t spans or cpp_int, std::string and std::vector<uint8_t>, checked by the exported Lean validator and constructed by the adapter before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `the base value projected from the proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `declared primitive's host value in generated C structs or C++ records and variants across nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean with an explicit typed recovery` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. [Tested scope](../reference/type-evidence.md#subtypes-cpp) |
| `Checked records and closed Nat indices` | `Generated value record with cpp_int and vector payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal empty C++ Witness carrier; Token keeps its Unit field and Marker remains a distinct nominal empty record; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated owning value record with cpp_int and vector payloads; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal empty C++ Witness result; Token keeps its Unit field and Marker remains a distinct nominal empty record; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Nested generated C++ Packet value with cpp_int digit and word fields inside Holder and the active Choice branch; no proof fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `proof-free generated C structs or C++ value objects validated by the selected constructors when passed to returned Lean closures; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `proof-free generated C structs or C++ value objects returned by host callbacks with an exact typed recovery value; checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. [Tested scope](../reference/type-evidence.md#checked-records-cpp) |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. [Tested scope](../reference/type-evidence.md#dependent-signatures-cpp) |
| `Recursive copied structures` | `Named structs and variants, standard containers and deep-copy Box<T>` (input, result, field); `Named C++ variants, owned containers and recursive Box<T> values` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Owned standard containers and named alternatives retain recursive identities. Copying `Box<T>` makes an independent copy; missing required boxes reject. Scoped cleanup releases native output on exceptions. Invalid input or limits throw Error; C++ allocation failures throw std::bad_alloc. Callbacks receive owned recursive values and return the exact declared type. Exceptions retain their original type. Returned move-only LeanClosure values retain independent captures and stay bound to the creator thread lifetime. Standard containers and RAII release results and partial conversions. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete function; generated struct per alias-named record (GMP integers in C, cpp_int in C++)` (signature); `Concrete reviewed function over named structs and List/Option aliases` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. An alias-named instantiation is one monomorphic host record type per alias; no type argument crosses at runtime. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Reviewed packages select finite applications from the authored Binding IR. Reviewed generic records retain each alias's name and compiler-resolved origin. Call the generated concrete function with the named record, List or Option value; no runtime type argument crosses the boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Reviewed record specializations fix the implicit type to a closed record or List/Option alias before compilation. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. [Tested scope](../reference/type-evidence.md#proof-erasure-cpp) |
| `Optional parameter with default` | `Typed C++ default argument over a stable full-arity function` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `std::optional<T>; source HostNull and Option remain separate nested layers` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. [Tested scope](../reference/type-evidence.md#explicit-null-cpp) |
| `IO α` | `Direct Journal call throwing IOError` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Observe the operation in call order. Handle an IO failure separately from a returned domain value. Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | `Journal call throwing DeclaredError<Payload>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Check the declared failure of the operation before using its result. A task can also fail later. Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | `DeclaredError<Result<std::string, std::uint32_t>>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Read the typed payload at the failing stage. Keep a returned error value distinct from an exception or status failure. Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | `Future<std::int64_t>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Drive the host scheduler or poll the operation until it settles. Check the result before accessing its value. Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | `std::shared_ptr<Meter>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Register the host implementation before calling. Preserve object identity, including aliases in record fields. Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `decltype(make_tariff(0).quote)` (input, field, callback input, callback result); `LeanClosure<Result(Args...)>` (result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Keep the captured state alive while invoking the closure. A retained callable must be released according to the package contract. Move-only typed calls, automatic destruction and idempotent close. Retained creator-thread tokens reject reused thread IDs. Expired borrows and post-fork calls reject. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | `Future::cancel()` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Request cancellation while work is pending. Account for cleanup before releasing the binding. Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | `Input range returned by sequence` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Read one item at a time. Distinguish exhaustion from an empty item and close the cursor on early exit. Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | `Stream<Result<std::uint32_t, std::string>>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Request the next item only after the previous pull settles. Observe terminal errors and release the stream on early exit. Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

These are the prepared Alpha package's public types in `lean_bridge::alpha`. The C++ wrapper handles the underlying C status and buffer cleanup.

| Lean type | C++ type | Conversion rules |
| --- | --- | --- |
| `Bool` | `bool` | Native Boolean value. |
| `UInt32` | `std::uint32_t` | Full unsigned 32-bit range. Check wider or signed values before conversion; a cast can wrap or truncate. |
| `String` | `std::string` | Owned UTF-8 bytes, including embedded NUL; length is explicit. |
| `ByteArray` | `std::vector<std::uint8_t>` | Owned byte buffer copied across the boundary. |
| `Array UInt32` | `std::vector<std::uint32_t>` | Owned vector of unsigned 32-bit elements. |
| `Payload` | `Payload` | Copyable value struct. `round_trip` borrows its input and returns an owned copy. |
| `Box` | `Box` | Move-only RAII resource; `identity()` returns a reference to the same wrapper. |
| `UInt32 → UInt32` callback | Callable taking and returning `std::uint32_t` | Pass a lambda or function object to the templated `with_callback`; it runs synchronously. |
| Returned Lean closure | `Transform` | Move-only RAII resource with `operator()` and optional early `close()`. |

Its generated `lean_alpha.hpp` defines the available API.

## Types, errors, and cleanup

`Payload` owns its `std::string` and `std::vector` fields. `round_trip` toggles `enabled`, increments `count`, and preserves the other values. `with_callback` calls the host callback with the input plus one, then adds one to its result: `40 → 41 → 43 → 44` in the example. Scalar values use `std::uint32_t`.

`Box` and returned `Transform` objects are move-only. Their destructors release the Lean resources, including when an exception unwinds the stack. Call `close()` for early release; repeated close is safe. `identity()` returns a reference to the same wrapper, so its lifetime cannot exceed the owning object. Copied payloads need no explicit cleanup.

Native status failures raise `lean_bridge::alpha::Error`, which exposes `status()` and `code()`. Calls on closed wrappers raise `std::runtime_error`. The callback adapter catches a C++ exception and rethrows it after control returns from Lean; do not throw across the underlying C ABI yourself.

## Troubleshooting

- If CMake cannot find the package, pass the extracted root through `CMAKE_PREFIX_PATH`.
- If compilation reports deleted copy operations, move the wrapper or pass it by reference instead of copying it.
- A closed wrapper cannot make further Lean calls. Keep the resource open for every callback or reference that depends on it.
- Keep the package's native libraries together, and check the glibc requirement when deploying.

### Named generic records

A prepared package exposes each closed alias-named generic record as a generated
value struct. Use its named fields and the wrapper's owning containers, then call
the concrete exported function without passing a Lean type argument. Normal C++
type rules apply; equal layouts do not make distinct struct types interchangeable.

The [reviewed package checks](../evidence/reviewed-instantiations-20261008/receipt.json)
cover direct record exports and nine specializations over records, List, and Option
aliases. They preserve compiler-resolved fields and alias origins through
source-free offline installation. These reviewed checks do not cover inherited,
recursive, indexed or refined generic records, or instance dictionaries over records.

### Inherited records

A parent is a nested value member, such as `to_base`, with its own generated struct
type. Construct that value explicitly. In the installed `GenericInheritance` fixture:

```cpp
namespace api = lean_bridge::genericinheritance;
const api::NatChild child{api::NatBase{4}, 7};
const api::NatChild grown = api::grow(child);
// grown.to_base.base == 5; grown.child == 14; child is unchanged.
```

Follow the installed header's field layout for overlapping parents; do not flatten
their fields or substitute C++ class inheritance. Returned values own their storage.
The [installed inheritance checks](../evidence/inherited-records-20261008/receipt.json)
cover ordinary-source packages: 2010 C++ checks for plain single, multiple, multilevel
and overlapping parents, including a parent `Fin 10` field; 2007 C++ checks for
closed generic aliases with universe and phantom arguments. Both fixtures reproduce
archives from two builds and install offline after deleting author/build files.
Reviewed inheritance and configured function specializations over inherited records
remain unverified. The [complete C++ consumer](../../tests/fixtures/generic-inheritance-consumers/cpp.cpp)
also exercises large integers and independently owned results.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers C++ on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the C++ build-and-publish guide](../publish/cpp.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Package authors and acceptance

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/cpp.md).
