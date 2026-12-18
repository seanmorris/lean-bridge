# Use a Lean package from C

The Alpha C archive provides a C11 header, the native component and Lean runtime, and CMake and pkg-config metadata. Every fallible call returns a status and writes details to `lean_alpha_error`.

The walkthrough below uses Alpha's prepared example. For an ordinary-source release, the package README and `lean-bridge-package.json` give its header, function prefix, CMake target and pkg-config name. Its compiled component and matching Lean runtime are included and initialize automatically. You do not write a runtime adapter or install Lean. See [ordinary-source package preparation](../publish/c.md#build-an-ordinary-lean-project) if you are the author.

## Use a prepared release

For a relocatable ordinary-source Linux SDK, install the executable in `bin/` beside the SDK’s `lib/` directory and move both together. The supplied pkg-config and CMake targets set the executable’s library search path; no loader environment variable is needed. If you deploy the application separately, configure library discovery for that layout.

### Requirements and package

Use a C11 compiler, CMake 3.20 or newer, and tar on Linux x86-64 with glibc 2.38 or newer. The [support contract](../consumer-support.v1.json) records the tested profile.

Request `lean-bridge-alpha-0.0.0-c.tar.gz` and the authentication files in [Use a prepared release](receive-package.md). Authenticate the archive before extracting it.

## Create the project

Put the archive in your project directory and extract it:

```sh
mkdir -p vendor
tar -xzf ./lean-bridge-alpha-0.0.0-c.tar.gz -C vendor
```

Save this file as `CMakeLists.txt`:

```cmake file=c/CMakeLists.txt
cmake_minimum_required(VERSION 3.20)
project(lean_alpha_docs C)
set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
find_package(LeanBridgeAlpha 0.0.0 EXACT CONFIG REQUIRED)
add_executable(consumer main.c)
target_link_libraries(consumer PRIVATE LeanBridge::Alpha)
```

## Call Lean

Save this file as `main.c`. The shared cleanup path releases partially constructed state if any call fails.

```c file=c/main.c
#include <lean_alpha.h>
#include <stdio.h>
#include <string.h>

#define CALL(expression) do { \
    if ((expression) != LEAN_ALPHA_STATUS_OK) { \
        fprintf(stderr, "Lean error %d: ", (int)error.code); \
        if (error.message) fwrite(error.message, 1, error.message_length, stderr); \
        fputc('\n', stderr); \
        goto cleanup; \
    } \
} while (0)
#define REQUIRE(condition) do { \
    if (!(condition)) { fputs("Unexpected Alpha result\n", stderr); goto cleanup; } \
} while (0)

static lean_alpha_status add_two(void *context, uint32_t value,
                                uint32_t *out, lean_alpha_error *error) {
    (void)context;
    (void)error;
    *out = value + 2;
    return LEAN_ALPHA_STATUS_OK;
}

int main(void) {
    int exit_code = 1;
    lean_alpha_error error = {0};
    lean_alpha_box *box = NULL;
    const lean_alpha_box *same = NULL;
    lean_alpha_owned_transform *adder = NULL;
    lean_alpha_payload output = {0};
    uint32_t result = 0;
    const uint8_t bytes[] = {0, 255};
    const uint32_t values[] = {0, UINT32_MAX};
    const char label[] = "Lean λ";
    const lean_alpha_payload input = {
        true, 41,
        {label, sizeof(label) - 1, NULL, NULL},
        {bytes, 2, NULL, NULL},
        {values, 2, NULL, NULL},
    };
    const lean_alpha_transform callback = {add_two, NULL};

    CALL(lean_alpha_box_create(42, &box, &error));
    CALL(lean_alpha_box_read(box, &result, &error));
    REQUIRE(result == 42);
    CALL(lean_alpha_box_identity(box, &same, &error));
    REQUIRE(same == box);
    CALL(lean_alpha_round_trip(&input, &output, &error));
    REQUIRE(!output.enabled && output.count == 42);
    REQUIRE(output.label.length == sizeof(label) - 1);
    REQUIRE(memcmp(output.label.data, label, sizeof(label) - 1) == 0);
    REQUIRE(output.bytes.length == 2 && memcmp(output.bytes.data, bytes, sizeof(bytes)) == 0);
    REQUIRE(output.values.length == 2 && memcmp(output.values.data, values, sizeof(values)) == 0);
    CALL(lean_alpha_with_callback(40, &callback, &result, &error));
    REQUIRE(result == 44);
    CALL(lean_alpha_make_adder(2, &adder, &error));
    CALL(lean_alpha_owned_transform_call(adder, 40, &result, &error));
    REQUIRE(result == 42);
    puts("Box: 42; payload: 42; callback: 44; closure: 42");
    exit_code = 0;

cleanup:
    lean_alpha_payload_clear(&output);
    lean_alpha_owned_transform_dispose(&adder);
    lean_alpha_box_dispose(&box);
    return exit_code;
}
```

Configure, compile, and execute:

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_PREFIX_PATH="$(pwd)/vendor/lean-bridge-alpha-0.0.0-c"
cmake --build build
./build/consumer
```

Expected output:

```text
Box: 42; payload: 42; callback: 44; closure: 42
```

## Call synchronous IO

With a `native-c-io-v1` package, call the generated `_call` function on the
process main thread and inspect its return status. `OK` writes the result
(including either arm of a returned `Except`). `TYPED_ERROR` writes the
declared `EIO` error into its own output slot. `IO_ERROR` can supply an owned
UTF-8 message. Argument-validation failures do not run the selected Lean
function. Zero-initialize owned aggregate outputs; dispose of buffers and
owned results with the functions named in the installed header. There is no
task handle to wait on. The [installed C example](../../tests/fixtures/native-sync-io-clients/consumer.c)
exercises each outcome and makes another call after both kinds of Lean failure.

If a declared error carries a resource, the error output owns a lease. You may
release the original input and pass the error payload to a separately installed
component that shares the resource type. Release that payload when you are done.
Copying the C struct does **not** retain it: a copy of an already released lease
is stale. The [two-package C11 client](../../tests/fixtures/native-sync-resource/last-owner.c)
shows the success, declared-error and stale-input branches side by side.

### Read a synchronous iterator

The [Dials client](../../tests/fixtures/native-immediate-cursor/consumer.c)
uses the installed header. Open the cursor on the main thread; each call
to `next` performs one Lean pull on that thread.

```c
#include <lbc_dials.h>

int first_dial(uint32_t *value) {
    lbc_dials_sequence_handle cursor = {0};
    lbc_dials_status status = lbc_dials_sequence_open(3, &cursor);
    if (status != lbc_dials_OK) return 0;
    status = lbc_dials_sequence_next(&cursor, value);
    lbc_dials_sequence_close(&cursor);  /* Early exit. */
    return status == lbc_dials_OK;
}
```

`OK` means the output is an item, even if it is zero. `END` means there is
no item. End-of-sequence and a Lean step failure close the cursor; closing
the same zeroed handle again is harmless. A copy of a closed handle cannot
be reused. Use the separate error output on a checked factory or step and
dispose of its payload using the generated header. There is no poll/take
pair or file descriptor for an immediate pull.

## Supply C objects to Lean

In a `native-c-host-v1` package the payload belongs to your application.
For example, Lean can read and update your existing meter without copying it.
The installed header declares one function pointer for each member the Lean
package uses. Fill in that table and pass it, plus your application context,
to `workshop_with_hosts`. Those names come from the example package; use the
names in your installed header.

```c
static uint32_t read_meter(void *context, workshop_box meter, uint32_t *out) {
    (void)context;
    void *payload = NULL;
    if (workshop_box_data(meter, &payload) != workshop_OK) return 37;
    *out = ((struct meter *)payload)->level;
    return 0;
}
```

Adopt a payload with `workshop_box_adopt(payload, destructor, &box)`.
Zero-initialize owners and diagnostic outputs. A struct assignment aliases the
same owner; use `workshop_box_clone` for an independent owner. Drop each owner
when finished. Close the binding before freeing its context. Calls, including
cleanup, belong on the process main thread. No Lean installation is needed.

If a factory returns a Lean function, its handle belongs to the binding that
created it. For a package exporting the [reader factory](../../tests/fixtures/c-host-closures/Closures.lean):

```c
workshop_status read_plus_two(workshop_binding binding, workshop_box box,
                              uint32_t *out, workshop_diagnostic *diag) {
    workshop_reader_closure read_plus = {0};
    workshop_status s = workshop_reader(binding, box, &read_plus, diag);
    if (s != workshop_OK) return s;
    s = workshop_reader_call(&read_plus, 2, out, diag);
    workshop_status cleanup = workshop_reader_drop(&read_plus);
    return s == workshop_OK ? cleanup : s;
}
```

Assigning the handle to a second variable creates an alias, not a second
owner. Dropping either alias revokes future calls. Closing the binding
revokes its remaining functions without closing a sibling binding. Calling
a stale handle doesn't run Lean.

A member's nonzero return code reaches `diagnostic.host_code` if it escapes
Lean unchanged. A Lean `IO.Error` carries a message; a thrown `EIO` writes its
declared payload to a separate output; a returned `Except` is an ordinary
value. The [complete C application](../../tests/fixtures/c-host-members/consumer.c)
registers both member tables, uses the same object from two packages, and
releases the final owner after closing the bindings.

### Keep application objects in a Lean record

When a record contains one of your objects, the generated header gives the
record a typed owner. In the Gauge example, `workshop_pair_make` borrows
the two meters, retains a lease on each and copies the byte and integer
fields. `workshop_flip` takes the record by value without consuming it:

```c
workshop_pair input = {0}, output = {0};
workshop_box lead = {0};
workshop_diagnostic diagnostic = {0};
assert(workshop_pair_make(left, sample, sequence, right, &input) == workshop_OK);
assert(workshop_flip(binding, input, &output, &diagnostic) == workshop_OK);
assert(workshop_pair_drop(&input) == workshop_OK);
assert(workshop_pair_get_lead(output, &lead) == workshop_OK);
assert(workshop_pair_drop(&output) == workshop_OK);
/* lead still refers to the original right-hand meter. */
assert(workshop_box_drop(&lead) == workshop_OK);
```

A struct assignment aliases the same owner. Use `workshop_pair_clone` if
both variables need to outlive each other. Getters for byte buffers and
wide integers return independent copies; use the header's clear function
when done. The [complete C client](../../tests/fixtures/c-host-record/consumer.c)
also handles an application error and checks that a stale record cannot
trigger a meter read. See the [installed C11 record results](../evidence/c-host-record-fields-20261126.md).

### Use an application object in a task or stream

When a package exports workers on its host binding, pass the same object handle
to the generated `_start` function. A successful start keeps its own reference;
you can drop yours. Call `_poll` on the main thread. On `PENDING`, watch its
borrowed file descriptor for readability, then poll again. Never read or close
that descriptor. On `OK`, call `_take` with zero-initialized output slots.
For a stream, call `_pull` before each item. `END` or a step error finishes the
stream; `_close` stops it early. Closing the binding cancels its outstanding
work, not work on another binding.

A task that needs a C operation on an object takes a typed callback. For
example, `workshop_callback_box_to_box_new` wraps your function, context and
optional destructor. The function runs during `_poll` on the binding thread.
It borrows the input; to return the same object, clone it into the reply
slot. Drop the callback handle after starting the task, or call its `_close`
to revoke future calls. An invocation that closes itself may finish.

A returned `Except` is a value. A thrown declared error has its own output;
factory, task and stream-step I/O failures have distinct statuses. A callback
can return `CALLBACK_ERROR` with a diagnostic containing its application code,
UTF-8 message and optional owned payload. Supply malloc-compatible storage for
the message and a destructor for the payload. Call `_diagnostic_clear` before
reusing it. The [complete C consumer](../../tests/fixtures/static-host-workers/consumer.c)
shows what to release on each branch. The [installed C worker checks](../evidence/static-host-workers-20261125.md#installed-c11-workers-on-application-objects) record both package routes.

## Wait for a task or pull a stream

A C archive marked `native-c-task-v1` bundles the Lean runtime. Include the
public header and link the pkg-config package or CMake target named in its
manifest. No Lean installation or worker thread is needed in the application.

Start a task on the process main thread with a zero-initialized handle. For the
example package, `lbc_pulse_late_poll(handle, &fd)` returns `lbc_pulse_OK` if
the result is ready, or `lbc_pulse_PENDING` and a descriptor otherwise.
Watch that descriptor for readability in your event loop. Do not read or
close it: `lbc_pulse_late_take(&handle, &value)` collects the result and
releases the descriptor. Call `lbc_pulse_late_close(&handle)` if you stop
waiting. Cancellation requests cooperation from Lean; it doesn't block the
event loop waiting for the task to finish. The component library stays loaded
for the process lifetime so a late Lean completion cannot call unloaded code.

For a stream, `_start` opens the cursor without requesting an item. Call
`_pull` once, wait for readiness if needed, then call `_take`. An item leaves
the cursor idle until your next request. `END` and a typed pull failure close
it automatically; call `_close` when you stop early. A Lean `Except.error`
returned **as an item** is still an item, not a failed pull. Typed errors have
their own output slot; `IO_ERROR` can carry an owned UTF-8 message. Use the
generated disposal functions for owned buffers and results before reusing
their output slots. An alias of a consumed handle returns `CLOSED`.

For a declared resource, zero-initialize the output slot. A successful call
returns one lease; use the generated `_retain` operation for a second lease,
`_same` to test object identity, and `_release` when done. Assigning the C
struct copies a reference to the *same lease*. Once a task starts, you can
release your input immediately: Lean keeps its own reference for as long as
the task needs it. A typed start or step error may itself return an owned
resource. The [two-package consumer](../../tests/fixtures/resource-tasks/consumer.c)
shows the same object being mutated, returned, and released by different packages.

Pass `Nat` and `Int` as ordinary GMP `mpz_t` values. Initialize a direct
integer result or typed-error slot with `mpz_init` and clear it once with
`mpz_clear`. A pending or failed take does not overwrite the integer result.
For an `Except` result, zero-initialize the outer struct and use its generated
disposer; the package manages its active union member. Inputs are copied
before the start call returns. You can change or clear the original while
the task is pending. A negative `Nat` returns `INVALID`. Integer magnitudes
count in 64-bit words toward the 16 MiB input copy budget shared by the
call’s arguments; a result over 16 MiB also returns `LIMIT`.
The [installed C example](../../tests/fixtures/exact-task-integers/consumer.c)
shows both direct and nested integer results.

The [complete C program](../../tests/fixtures/c-lean-tasks/consumer.c) uses
`poll(2)` with the prepared package, including cancellation, failed starts,
typed stream failures, early exits and normal completion.

### Pass a callback to a Lean task

For a task that takes `UInt32 → IO UInt32`, create a typed C callback and
pass it to the generated start function. The task keeps its own reference.
On the process main thread, `_poll` and `_take` service waiting callbacks. A
single borrowed descriptor becomes readable for callback work, completion,
or runtime retirement. Wait for readability; do not read or close it.

For a standalone task package that marks a callback parameter `once`, a
second invocation does not enter your C function. If the failure escapes
Lean, the task's `_take` returns the component's `CALLBACK_ALREADY_INVOKED`
status, not `CALLBACK_ERROR`. Passing the same handle to another slot or
starting a new task gives it a separate allowance.

```c
#include <lbc_c_retained.h>
#include <errno.h>
#include <poll.h>

static lbc_c_retained_status twice(void *ctx, uint32_t n, uint32_t *reply,
                                   lbc_c_retained_callback_error *error) {
    (void)ctx; (void)error;
    *reply = 2 * n;
    return lbc_c_retained_OK;
}

lbc_c_retained_status call_factory(uint32_t *value, lbc_c_retained_callback_error *error) {
    lbc_c_retained_callback_uint32_to_uint32 callback = {0};
    lbc_c_retained_factory_handle task = {0};
    lbc_c_retained_status s =
        lbc_c_retained_callback_uint32_to_uint32_make(twice, NULL, NULL, &callback);
    if (s != lbc_c_retained_OK) return s;
    s = lbc_c_retained_factory_start(callback, false, &task);
    lbc_c_retained_callback_uint32_to_uint32_release(&callback);
    if (s != lbc_c_retained_OK) return s;

    int fd;
    while ((s = lbc_c_retained_factory_poll(task, &fd)) == lbc_c_retained_PENDING) {
        struct pollfd wait = {.fd = fd, .events = POLLIN};
        int n;
        do { n = poll(&wait, 1, -1); } while (n < 0 && errno == EINTR);
        if (n < 0) { s = lbc_c_retained_UNAVAILABLE; break; }
    }
    if (s == lbc_c_retained_OK) s = lbc_c_retained_factory_take(&task, value, error);
    if (task.id) lbc_c_retained_factory_close(&task);
    return s;
}
```

Zero-initialize the error output. A callback can return `callback_error_set`
with a numeric code, a UTF-8 diagnostic, and an optional payload and
destructor. The setter copies the diagnostic and takes ownership of the
payload only when it returns `CALLBACK_ERROR`. If the same error escapes Lean, `_take` returns `CALLBACK_ERROR`
and transfers that payload to you. Dispose the error with
`callback_error_dispose`. If Lean catches the error or throws a new one
with the same text, the bridge disposes the original payload. A factory
failure is `IO_ERROR`; a selected terminal task failure is `TASK_IO_ERROR`.
An ordinary returned `Except` is still a value.

The callback borrows its input for the duration of the call. Write a scalar
reply through the output pointer. For a string or byte reply, use the
generated `buffer_set` to copy your bytes; do not assign a stack pointer to
the output buffer. A `Nat` or `Int` reply is an already initialized
`mpz_ptr`: set its value, but do not initialize or clear it yourself.

`_make` takes responsibility for the context and its destructor only on
success. `_retain` creates another independent callback handle. `_release` drops
one handle; `_close` also revokes future calls, including calls from
already-started tasks. A callback may close itself: its current call can
finish, and its context destructor runs after it returns. Reentering a
different task is supported; trying to drive the same task recursively
returns `BUSY`. Callbacks must return normally. Use `CALLBACK_TRAP` to
retire the shared runtime; do not throw or `longjmp` across the C interface.

When mixing archive generations, load the newer bundled runtime. The old
runtime still runs completion-only APIs, but a retained task returns
`UNAVAILABLE` from `_start` without invoking a callback.

The [installed callback checks](../evidence/c-retained-tasks-20261122.json)
identify the archives, consumer sources and commands for an offline replay.

## Values and cleanup

Ordinary-source arrays use typed spans; records use generated structs. Both can nest. Inputs borrow your storage for one call. Packages exposing `Nat` or `Int` provide generated `_init` functions for their aggregate structs. Call `_init` before first use, then `_clear` to release the complete value, including nested integers, arrays and record fields. `_clear` resets fields to initialized empty values. Successful calls replace initialized copied outputs; failed conversions leave them unchanged. Packages without arbitrary integers, including Alpha above, use zero-initialized outputs and require clearing before reuse. Do not shallow-copy an owned output and clear both copies.

The package enforces a shared 16 MiB input/output conversion budget and a maximum type nesting of 32. See [copied arrays and records](../publish/c.md#copied-arrays-and-records) for the accounting rules. These limits do not bound the Lean algorithm's own allocations.

`Option` structs have `uint8_t has_value` and a typed `value` field. Set the flag to 0 for none or 1 for some; `Some Unit` still has flag 1 and payload 0. `Except` structs have `uint8_t is_ok`, `ok` and `error` fields. Set `is_ok` to 1 for success or 0 for a domain error. Only the selected payload is validated and passed to Lean. Initialize both payload fields before use and cleanup. A domain error is a returned value, not a failing C status. Products have `fst` and `snd` fields and preserve nesting. All three can contain supported primitives, arrays, copied records and each other. See the [installed compound checks](../evidence/native-compounds-20260920.md).

### Arrays and records

For an installed [Parcels package](../publish/c.md#copied-arrays-and-records),
save `parcels.c`:

```c
#include "parcels.h"
#include <stdio.h>

int main(void) {
    parcels_error error = {0};
    parcels_parcel input, output;
    parcels_parcel_init(&input);
    parcels_parcel_init(&output);
    mpz_t counts[2];
    mpz_init_set_ui(counts[0], 2);
    mpz_init_set_ui(counts[1], 7);
    input.label = (parcels_string){"Seeds", 5, NULL, NULL};
    input.counts = (parcels_array_nat_span){counts, 2, NULL, NULL};

    const parcels_status status = parcels_reverse(&input, &output, &error);
    if (status == PARCELS_STATUS_OK) {
        gmp_printf("%.*s: %Zd, %Zd\n", (int)output.label.length,
                   output.label.data, output.counts.data[0], output.counts.data[1]);
    } else {
        fprintf(stderr, "Lean call failed: %d\n", (int)status);
    }
    parcels_parcel_clear(&output);
    parcels_parcel_clear(&input);
    mpz_clear(counts[0]);
    mpz_clear(counts[1]);
    return status == PARCELS_STATUS_OK ? 0 : 1;
}
```

Compile with the package's CMake target or pkg-config flags, as listed in its
README. It prints `Seeds: 7, 2`. The input span borrows the two initialized
integers; clear those separately after the call. The returned record owns its
copied label and counts, and one record clear releases them.

Generated fields use snake_case; C/C++ keywords get a trailing underscore,
such as `char_`. The [installed collection checks](../evidence/native-collections-20260921.md)
cover ordinary-source and reviewed-IR archives, malformed inputs, independent
returned storage and allocation-failure cleanup.

### Lists

Prepared packages accept Lean `List T` as typed `<prefix>_list_<element>_span` values. Set `data` and `length` to borrow contiguous input elements for the call; returned spans own copied storage and use the same initialization and cleanup rules above. Lists preserve order, duplicates and nesting, and can contain the supported copied types. `List` and `Array` remain distinct in the contract and generated C names. The [installed List checks](../evidence/native-lists-20260920.md) cover both source paths. Lists also work as [callback and returned-closure payloads](#callbacks-and-returned-closures).

### Named aliases

Concrete Lean aliases retain public names as `<prefix>_<snake_name>_t` typedefs.
For example, `abbrev Count := UInt32` exports `sample_count_t`, which you can pass
to the generated functions as an ordinary `uint32_t`. The `_t` suffix keeps the
type name distinct from a function named `count`.

Aliases use their target's storage, validation and ownership rules. Aggregate
aliases provide `<alias>_init` and `<alias>_clear`; aliases of `Nat` and `Int` use
the packaged GMP `mpz_t`. Initialize owning values before use and clear them
afterward. An alias does not make an owning value safe to shallow-copy. Chains,
copied records and nested containers have
[installed acceptance](../evidence/native-aliases-20260921.md) on both build paths.

### Tagged variants

Concrete Lean inductives become structs with a `kind` field and a union of named
`cases`. Use the generated constructor constants and `_select` function. The
[variant example](../../tests/fixtures/onboarding/native-variants/Variants.lean)
can be called from this `main.c`:

```c
#include <variants.h>
#include <string.h>

int main(void) {
    variants_signal input, output;
    variants_signal_init(&input);
    variants_signal_init(&output);
    if (variants_signal_select(&input, VARIANTS_SIGNAL_KIND_DATA)
        != VARIANTS_STATUS_OK) return 1;
    input.cases.data.count = 41;
    input.cases.data.label = (variants_string){"ready", 5, NULL, NULL};

    variants_error error = {0};
    variants_status status = variants_next(&input, &output, &error);
    int failed = status != VARIANTS_STATUS_OK
        || output.kind != VARIANTS_SIGNAL_KIND_DATA
        || output.cases.data.count != 42
        || output.cases.data.label.length != 6
        || memcmp(output.cases.data.label.data, "ready!", 6);
    variants_signal_clear(&output);
    variants_signal_clear(&input);
    return failed;
}
```

`_init` initializes the first constructor. `_select` releases the current payload
and initializes the selected constructor, including any nested GMP integers.
It resets fields even when selecting the same constructor. An invalid selection
returns `INVALID_ARGUMENT` without changing the value. Read `kind` to choose the
active case; change it through `_select`, not direct assignment.

Only the active constructor's fields are read, copied and cleared. Empty
constructors remain distinct; `Unit` fields hold zero. `_clear` releases owned
storage and restores the initialized first constructor. Repeated clear is safe.
Do not shallow-copy an owned result. Clear an earlier result before reusing its
output slot, following the package's [cleanup rules](#values-and-cleanup).

Payloads may nest supported copied primitives, records, variants and containers.
Constructor fields use snake_case, with a trailing underscore for C keywords.
The [installed checks](../evidence/c-variants-20260921.md) cover plain C and C/GMP
archives on both source paths. Packages containing recursive types use the
graph API below. Variants that carry functions or resources use the
[resource-containing values](#resource-containing-values) API.

## Recursive copied values

A package containing recursive copied types exposes named structs and constructor
tags. Recursive fields use typed pointers or spans. `Nat` and `Int` use GMP,
which the prepared archive includes and links through CMake or pkg-config.

For the recursive acceptance package, this copies an empty branch through Lean:

```c
#include <recursive.h>

int main(void) {
    recursive_tree_t input, output;
    recursive_tree_t_init(&input);
    recursive_tree_t_init(&output);
    recursive_tree_t_select(&input, RECURSIVE_TREE_T_KIND_BRANCH);
    recursive_error error = {0};
    recursive_status status = recursive_tree(&input, &output, &error);
    recursive_tree_t_clear(&output);
    recursive_tree_t_clear(&input);
    return status != RECURSIVE_STATUS_OK;
}
```

Graph variants start without an active constructor. Call `_select` before filling
one; `_clear` restores that unselected state. Calls replace an initialized output
on success and preserve it on failure. Input pointer/span children are borrowed.
Returned roots own independent copies. Clear or select the root, never a borrowed
child view, and do not shallow-copy owned results. Inline returned values can be
owned by a caller-built parent and released when that parent is cleared.

Calls share limits of 128 levels, 262,144 visited nodes and 16 MiB native copied
storage across inputs and output. Host conversion storage has a separate 16 MiB
budget. Cycles, invalid fields and exceeded limits return `INVALID_ARGUMENT`.
Bridge allocation failures return `UNEXPECTED_ERROR`; GMP keeps its default
fatal allocation policy. Malformed native results retire the shared runtime,
but previously owned values remain clearable. See the
[C/GMP ownership rules](../evidence/gmp-recursive-conversions-20260923.md).

## Resource-containing values

Packages with `ownedValues` in their `lean-bridge-package.json` use a
session/result API. Their records have named fields, variants have named case
enums and payloads, and containers have typed spans, `has_value`, `is_ok`, or
`fst`/`snd`. Resources and returned Lean closures are opaque handles. This API
has different cleanup rules from the copied-value API above.

Open a `<prefix>_session`, then pass it to the generated functions. Each successful
call fills a typed output and a separate `<prefix>_result *` owner. Initialize
owner slots to `NULL`. Call `<prefix>_result_release(&owner)` when finished with
that output; failures preserve both output slots. Release any earlier owner before
reusing its slot. Copying a result struct does not create another owner.

Nested resources belong to the result lease. Use the generated resource `_retain`
function to obtain a new result owner when a handle must outlive its original
aggregate. Returned closures also provide `_retain` and typed `_call` functions.
Signature-specific `_host` descriptors accept synchronous C callbacks or existing
Lean closures. The package includes the callback adapter and shared runtime.

`Nat` and `Int` views use GMP `mpz_srcptr`. Initialize caller-owned integers with
`mpz_init`, populate them with `mpz_set`, and release them with `mpz_clear`.
Do not mutate or clear an integer borrowed from a result. CMake and pkg-config
link the bundled GMP library automatically. No Lean installation or producer
source is required.

Close the session with `<prefix>_session_close(&session)`. Resource calls then
reject, while copied result storage remains readable until its result owner is
released. Sessions, resources and results stay on their creating thread and
process; inherited handles reject after `fork`. Cleanup remains available after
runtime retirement.

Each public C conversion and native conversion has a separate cumulative 16 MiB
storage budget and 262,144-visit limit. Value depth is limited to 128 and native
transactions retain at most 4,096 references. Cycles, invalid fields, excessive
nesting and stale handles reject without publishing partial output. These limits
do not cap the Lean algorithm's working memory or every GMP allocation. GMP retains
its default fatal out-of-memory policy.

The [installed C caller](../../tests/fixtures/structured-types/owned-installed-values.c)
shows records, all variant constructors, nested containers, bounded recursive trees,
retained children, captured closures and cleanup. The
[author recipe](../publish/c.md#resource-containing-c-values) explains the explicit
resource and aggregate policy.

### Keep a function stored in a record

In the [Tariff package](../../tests/fixtures/onboarding/leased-closure-fields/Owned.lean),
`quote` is a Lean function that captures a base price. Copying the C struct
copies its handle, not its ownership. Use the generated copy function if a
record needs to outlive its owner:

```c
tariff_quotes_status price_for_two(tariff_quotes_session *session, uint32_t *price) {
    tariff_quotes_tariff_t tariff = {0}, copy = {0};
    tariff_quotes_result *original = NULL, *kept = NULL, *answer = NULL;
    tariff_quotes_status status = tariff_quotes_make_tariff(session, 40, &tariff, &original);
    if (status == TARIFF_QUOTES_OK)
        status = tariff_quotes_tariff_t_copy(session, &tariff, &copy, &kept);
    tariff_quotes_result_release(&original);
    if (status == TARIFF_QUOTES_OK)
        status = tariff_quotes_apply_tariff(session, &copy, 2, price, &answer); /* 42 */
    tariff_quotes_result_release(&answer);
    tariff_quotes_result_release(&kept);
    return status;
}
```

The handle belongs to its session. After its last lease is released, using
it returns `TARIFF_QUOTES_INVALID_ARGUMENT`. A C callback passed by function
pointer is different: its context is borrowed for the call. Putting it into a
returned record does not extend that borrow. See the [complete C client](../../tests/fixtures/structured-types/leased-closure-fields.c).

### Return a function-bearing record from a callback

The same package can export `exchangeTariff`. Lean constructs a tariff, asks
your callback for a replacement, then calls the returned tariff's `quote`
field. To return the incoming tariff unchanged, assign `*out = *incoming`
and leave `*owner` null. The bridge reads the reply before the borrow ends.
To return a newly constructed tariff, supply its result owner with the reply:

```c
static tariff_quotes_status replace_price(
    void *context, tariff_quotes_session *session,
    const tariff_quotes_tariff_t *incoming,
    tariff_quotes_tariff_t *out, tariff_quotes_result **owner
) {
    (void)incoming;
    uint32_t new_base = *(const uint32_t *)context;
    return tariff_quotes_make_tariff(session, new_base, out, owner);
}
```

The bridge releases a supplied reply owner on success **and on failure**.
Do not release it a second time. If your application needs the incoming
function after returning from the callback, use its generated `_retain`
operation while the borrow is live. Keep that separate owner until you have
finished using the function. After return, call the **retained handle**: the
original callback argument has expired, even if the retained owner is still
alive. To compare the two while both are live, use the type's generated
`_equal` function. C pointer equality compares handles, not Lean identities.
The [complete callback client](../../tests/fixtures/structured-types/tariff-exchange.c)
also shows reentry, invalid replies, and recovery from a nested callback failure.

### Return a Lean function directly from a callback

`flatQuote` calls your C callback with `base` and `units` and expects a number.
`stagedQuote` calls it with just `base` and expects a Lean function. Lean then
calls that function with `units`. The reply is a typed function handle from
the same session, not a C function pointer.

For example, a pricing callback can create a tariff and hand its function
and result owner back together:

```c
static tariff_quotes_status choose_quote(void *context, tariff_quotes_session *s,
        uint32_t base, tariff_quotes_pack_quote_argument0_t *out,
        tariff_quotes_result **owner) {
    (void)context;
    tariff_quotes_tariff_t tariff = {0};
    tariff_quotes_status status = tariff_quotes_make_tariff(s, base, &tariff, owner);
    if (status == TARIFF_QUOTES_OK) *out = tariff.quote;
    return status;
}
```

The bridge releases that owner after consuming the reply, even when the
callback fails. To return a function your application already owns, keep
its independent owner alive through the call, assign the handle to `*out`
and leave `*owner` null. Set the host callback's `recovery` pointer to a
live function of the same type before calling `stagedQuote`. Missing recovery
prevents the callback from running; on failure, the caller gets an error and
its output stays unchanged. See the [complete C client](../../tests/fixtures/structured-types/tariff-staged.c)
for construction, cleanup, and both reply forms.

### Transferred inputs

An export can consume a result owner instead of borrowing its input. Its generated
signature places a `<prefix>_result **` owner slot immediately after each
transferred value. The package manifest records those parameters under
`ownedValues.inputTransfers`.

For an `echoRecord` export with this contract, pass the owner beside the value:

```c
owned_aggregates_status status = owned_aggregates_echo_record(
    session, &input, &input_owner, &output, &output_owner);
```

Supply an owner from the same session that owns every resource in that argument.
Each transferred argument needs a distinct owner. Passing a child consumes its
entire owner, including siblings not passed to Lean. Use `_retain` or the generated
aggregate `_copy` beforehand if those values must remain usable independently.
Even an empty option or container needs its own result owner.

The adapter validates all arguments before moving any owner. Just before Lean
runs, it consumes all selected owners and sets their slots to `NULL`. A validation
failure leaves them unchanged. A callback error or result-conversion failure
after that point leaves them consumed, so check the owner slots even when the
call returns an error. Output values and output owners change only on success.

Old input views expire when the call returns. Callback reentry sees the owner
slots already cleared, while the original copied input storage remains readable
until the enclosing call returns. Independently retained owners remain usable.
Owner slots must not overlap each other, output values or output-owner slots.

The [installed transfer consumer](../../tests/fixtures/structured-types/owned-installed-transfers.c)
exercises records, all variant branches, empty containers, nested values,
recursive trees, transferred closures and callback failure. Transfer support is
available across the consumer profiles. See each language's ownership API for
its input syntax and alias rules.

### Borrowed results

A package can return a view whose lifetime depends on one input owner. Its
manifest records these declarations under `ownedValues.resultAnchors`. Pass the
anchor's `<prefix>_result *` immediately after that input. This argument is an
owner handle, not the pointer-to-pointer slot used for transfers.

The returned view expires when its anchor is released or consumed. Expiration
also reaches views borrowed from that view, including empty containers. Use
`<prefix>_result_validate(session, owner)` before reading a borrowed result's
fields. C field reads cannot perform that check automatically. Keep the result
owner until you finish with its storage, then release it even if it has expired.

Calls reject expired resource handles, including when another owner retains the
same resource. To keep a resource independently, call its generated `_retain`
operation while the view is valid. Aggregate `_copy` does the same for a complete
value. Compare resources with the generated `_equal` operation: two view handles
can refer to one resource while having different lifetimes.

For a package that declares `retainTicket`'s result borrowed from its first
argument, save `borrow.c`:

```c
#include "owned_aggregates.h"
#include <stdio.h>

int main(void) {
    owned_aggregates_session *session = NULL;
    owned_aggregates_result *root = NULL, *view_owner = NULL;
    owned_aggregates_result *kept_owner = NULL, *number_owner = NULL;
    owned_aggregates_ticket_t ticket = NULL, view = NULL, kept = NULL;
    mpz_t input;
    mpz_init_set_ui(input, 42);
    mpz_srcptr number = NULL;
    int result = 1;
#define CALL(expression) do { if ((expression) != OWNED_AGGREGATES_OK) goto cleanup; } while (0)
    CALL(owned_aggregates_session_open(&session));
    CALL(owned_aggregates_new_ticket(session, input,
        (owned_aggregates_scalar_string_t){"example", 7}, &ticket, &root));
    CALL(owned_aggregates_retain_ticket(session, ticket, root, &view, &view_owner));
    CALL(owned_aggregates_result_validate(session, view_owner));
    CALL(owned_aggregates_ticket_t_retain(session, view, &kept, &kept_owner));
    CALL(owned_aggregates_result_release(&root));
    if (owned_aggregates_result_validate(session, view_owner) != OWNED_AGGREGATES_CLOSED)
        goto cleanup;
    CALL(owned_aggregates_serial(session, kept, &number, &number_owner));
    gmp_printf("%Zd\n", number);
    result = 0;
cleanup:
    owned_aggregates_result_release(&number_owner);
    owned_aggregates_result_release(&kept_owner);
    owned_aggregates_result_release(&view_owner);
    owned_aggregates_result_release(&root);
    owned_aggregates_session_close(&session);
    mpz_clear(input);
    return result;
}
```

Compile with the installed package's pkg-config flags or CMake target. This prints
`42`: the borrowed view expires, while the explicitly retained resource survives.
The [author configuration](../publish/c.md#anchor-a-result-to-an-input) selects
which function results follow this rule.

### Methods and properties

Prepared packages can mark exports as methods or properties. Both use ordinary
C calls: pass the receiver immediately after the session. A property has no
other input. When a result borrows the receiver, pass its original result owner
immediately after it. A result borrowing another argument takes that argument's
owner instead. Releasing an unrelated receiver does not expire that result.

For a package exposing `retainTicket` as a receiver-borrowing method and `serial`
as a property, save `receiver.c`:

```c
#include "owned_aggregates.h"
#include <stdio.h>

int main(void) {
    owned_aggregates_session *session = NULL;
    owned_aggregates_result *root = NULL, *view_owner = NULL, *number_owner = NULL;
    owned_aggregates_ticket_t ticket = NULL, view = NULL;
    mpz_t input;
    mpz_init_set_ui(input, 42);
    mpz_srcptr number = NULL;
    int result = 1;
#define CALL(expression) do { if ((expression) != OWNED_AGGREGATES_OK) goto cleanup; } while (0)
    CALL(owned_aggregates_session_open(&session));
    CALL(owned_aggregates_new_ticket(session, input,
        (owned_aggregates_scalar_string_t){"example", 7}, &ticket, &root));
    CALL(owned_aggregates_retain_ticket(session, ticket, root, &view, &view_owner));
    CALL(owned_aggregates_serial(session, view, &number, &number_owner));
    gmp_printf("%Zd\n", number);
    CALL(owned_aggregates_result_release(&root));
    if (owned_aggregates_result_validate(session, view_owner) != OWNED_AGGREGATES_CLOSED)
        goto cleanup;
    puts("receiver released: view expired");
    result = 0;
cleanup:
    owned_aggregates_result_release(&number_owner);
    owned_aggregates_result_release(&view_owner);
    owned_aggregates_result_release(&root);
    owned_aggregates_session_close(&session);
    mpz_clear(input);
    return result;
}
```

Compile with the installed package's pkg-config flags or CMake target. It prints
`42`, then `receiver released: view expired`. Keep and release the view's owner
even after expiration. Explicitly retain a resource or copy an aggregate while
the view is valid if it must survive its receiver. The
[author configuration](../publish/c.md#export-methods-and-properties) selects
methods, properties and their lifetime rules.

### Callbacks containing resources

Set the generated `_host` descriptor's `call` and `context` fields for a C
callback, or set `closure` for an existing Lean closure. Do not set both.
Descriptors and host contexts live for the enclosing call only. A returned Lean
closure that captured a host callback cannot invoke it after that call ends.

Callback arguments are immutable views that expire when the callback returns.
A reply can borrow those arguments or storage kept in the context. Use the
generated `<type>_copy` function for callback-local records, containers or integers;
return its typed value and transfer its result owner through the callback's
`owner` output. The bridge releases that owner on success or failure. Use a
resource's `_retain` operation when returning a separately owned resource handle.
The enclosing call pins returned resources before releasing callback storage.

Each descriptor has a `REQUIRES_RECOVERY` macro. When it is `1`, supply a real
typed value through `recovery` before calling Lean. For example, a `Unit → Ticket`
callback needs an existing ticket because the bridge cannot invent a resource
if the callback fails. Other signatures can recover using real arguments or
constructors. Lean uses recovery only to finish cleanup; a failed call never
publishes that value as successful output.

Return the package's `OK` status on success. A nonzero callback status suppresses
later host invocations in that call and preserves the caller's output slots.
Malformed replies also fail without publishing partial ownership. Later independent
calls can succeed. Callback reentry is supported, and repeated invocations share
the enclosing call's conversion limits. Return normally; do not let C++ exceptions
or `longjmp` cross the callback boundary.

The [installed callback caller](../../tests/fixtures/structured-types/owned-installed-host-callbacks.c)
shows borrowed replies, owning copies, new resources, recursive values, reentry,
failure recovery and session closure during callbacks.

### Borrowed callback results

A returned Lean function can borrow its result from one of its own arguments.
The generated `_call` function then takes that argument's original result owner
immediately after the argument. Pass the argument owner, not the closure owner.
For example, a `Bool → Bundle → Bundle` closure whose result borrows its second
argument has this call shape:

```c
owned_aggregates_make_record_result_t_call(
    session, closure, false, &input, input_owner, &view, &view_owner);
```

Check the returned status before using `view`. Releasing or consuming
`input_owner` expires `view_owner` and all descendants borrowed from it. This
also applies when the function returns its captured data instead of `input`.
An unrelated closure or capture owner does not control that result's lifetime.
Copy the result or retain its resources while valid if they must outlive the
anchor. Release `view_owner` even after it has expired; do not free the view's
individual fields.

A host callback may return a borrowed argument. Leave its result-owner output
empty when returning borrowed storage, or supply the owner of an independent
copy. The bridge converts the reply before expiring the callback argument frame.
An escaped callback argument is invalid after the callback returns.

The [installed C probe](../../tests/fixtures/structured-types/owned-installed-callback-results.c)
covers these lifetimes, empty recursive values and failure cleanup. The
[combined probe](../../tests/fixtures/structured-types/owned-installed-callback-combinations.c)
also checks receiver borrows and ownership transfers.

## Exact integers

Prepared C packages expose Lean `Nat` and `Int` as GMP `mpz_t`, including array elements and record fields. The archive supplies GMP 6.3.0 and configures it through CMake and pkg-config. You do not install a separate dependency or construct limb buffers.

Initialize standalone integers with `mpz_init` or `mpz_init_set_str`, and release them with `mpz_clear`. Inputs use `mpz_srcptr`; outputs use `mpz_ptr` and must already be initialized. For a package exporting `Sample.echoNat (value : Nat) : Nat`, a call looks like this:

```c
#include <sample.h>

int main(void) {
    mpz_t input, output;
    mpz_init(input);
    mpz_init(output);
    mpz_setbit(input, 16384);
    sample_error error = {0};
    sample_status status = sample_echo_nat(input, output, &error);
    int failed = status != SAMPLE_STATUS_OK || mpz_cmp(input, output) != 0;
    mpz_clear(output);
    mpz_clear(input);
    return failed;
}
```

Negative `Nat` inputs return `INVALID_ARGUMENT`. `Int` preserves the sign. Calls can reuse initialized outputs, including the same integer as input and output. GMP integers are owning values: use `mpz_set` to copy, never struct assignment or `memcpy`. The [installed GMP checks](../evidence/c-gmp-20260919.md) cover both source paths, nested values, primitive callables and relocated packages.

The 16 MiB conversion limit still applies. GMP's default allocator aborts if its allocation fails; the bridge does not change its global allocation hooks. See [GMP allocation behavior](https://gmplib.org/manual/Custom-Allocation).

### Bounded integers

A Lean `Fin n` parameter or result uses the same GMP `mpz_t` as `Nat`. The header does not repeat the bound, so read it from the Lean signature or the package's `share/lean-bridge/component/binding-ir.json`. For `Library.mirror (value : Fin 10) : Fin 10`:

```c
mpz_t input, output;
mpz_init_set_ui(input, 3);
mpz_init(output);
library_error error = {0};
library_status status = library_mirror(input, output, &error); /* OK; output is 6 */
mpz_set_ui(input, 10);
status = library_mirror(input, output, &error); /* INVALID_ARGUMENT; output is still 6 */
mpz_clear(output);
mpz_clear(input);
```

A value at or above the bound, or a negative value, returns `INVALID_ARGUMENT` with an error message naming the bound. No argument is converted and Lean is not called, so outputs and caller-owned values stay unchanged and the next call works normally. `Fin 0` parameters reject every value. Bounds wider than 64 bits are compared exactly. Results are always below their bound.

Top-level parameters and results are supported, including inside `Array`, `List` and `Option` (for example `Array (Fin 10)` or `Option (List (Fin 10))`): every element is checked before Lean is called, an empty array or `none` is valid even for `Fin 0`, and a rejection names the parameter and the bound of the element that failed. Both ordinary-source and reviewed packages also check `Prod` and active `Except` branches, including arrays of products. Closed nonrecursive record and active variant fields retain their bounds through these containers. The [product reports](../evidence/native-fin-products-20261007/receipt.json), [Array reports](../evidence/native-fin-product-array-dispatch-20261007/receipt.json) and [field reports](../evidence/native-fin-records-20261007/receipt.json) record the installed C/C++ checks.

Fin arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks also retain their bounds. The [ordinary callback report](../evidence/native-fin-callbacks-20261008/receipt.json) and [reviewed callback reports](../evidence/reviewed-callback-fin-20261008/receipt.json) cover these directions.

Ordinary C/C++ host callbacks also accept Fin replies when the reply type has a Fin-free failure value, for example `Option (Fin 5)` or `Array (Fin 5)`. The [host-reply report](../evidence/native-fin-replies-20261008/receipt.json) records 81 C and 74 C++ installed checks, with the separate wrapper-only sanitizer results identified in the same receipt.

The C wrapper checks every active bounded leaf, and Lean independently reconstructs each Fin from a decidable proof. On rejection, the call preserves its first error, suppresses later host callbacks and leaves your output unchanged. Lean can continue internally with a typed Fin-free placeholder; previous effects are not rolled back. Bare Fin replies and reply shapes whose selected failure constructor requires a Fin remain rejected.

Callback `Subtype` uses the explicit typed-recovery API below. Checked records use the same recovery contract and have separate [hosted callback acceptance](../evidence/callback-checked-record-promotion-20261023.md); generic or recursive refined replies remain separate work.

## Callbacks and returned closures

Ordinary-source and compiler-checked reviewed C packages support synchronous callbacks and returned Lean closures across all nineteen primitives, arrays, Lists, options, results, products, acyclic records, variants and transparent aliases. Use the callback struct and closure functions declared in your package's public header. Their generated names distinguish each complete signature. Alpha's `transform` names above belong to that example, not every package.

A callback struct contains a typed `call` function pointer and a `context` pointer. Both must remain valid until the exporting Lean call returns. Callback arguments borrow storage for that invocation only. String and byte-array argument views have null `owner` and `release` fields; do not clear, retain or mutate the underlying buffers. To return such an argument unchanged, shallow-copy its borrowed view into `*out`. To return your own buffer, populate `owner` and `release`. The adapter copies and releases the result once, including on failure. Use null ownership fields for storage you retain.

Integer callbacks receive borrowed `mpz_srcptr` arguments and an already initialized `mpz_ptr` output. Assign with `mpz_set(out, value)` or GMP arithmetic. Do not initialize or clear that output yourself, and do not mutate or clear the borrowed arguments. The adapter releases its temporary integers after the callback returns.

Structured callbacks receive pointers to typed copied values. Every nested string,
byte buffer and span is borrowed and has null ownership fields. These views expire
when the callback returns. Fill the initialized output's active fields, using
`mpz_set` for nested integers and generated `_select` helpers for variants. Do not
shallow-copy a struct containing GMP integers or owned storage. The adapter copies
the returned value into Lean and releases callback-owned storage even when the
callback reports an error. `None`, `Some(None)`, `Some(Unit)` and empty containers
remain distinct.

Return the package's `_STATUS_OK` on success. On failure, return a non-OK status and optionally fill the error code, message pointer and byte length. Keep that text valid until the callback returns. The adapter preserves the first failure through cleanup, suppresses further host callback invocations for that Lean call, and leaves the caller's output unchanged. Error messages use thread-local storage and are truncated to 1,023 bytes; copy them before the next failing call on that thread. C callbacks and release hooks must return normally. Do not unwind with `longjmp` or a C++ exception across Lean frames.

Returned closures own their captured Lean values. Call them on the creating thread, then pass the owning pointer's address to `_dispose`; it clears the pointer and repeated disposal is safe. Do not shallow-copy an owning pointer or use aliases after disposal. The adapter checks closure signatures and generation tokens. A Lean closure that retained a borrowed host callback fails after that borrow expires.

The creating thread's lifetime matters, not its operating-system ID. After that
thread exits, replacement threads cannot invoke its closures, even if the OS
reuses the same ID. Disposal still releases the owned capture.

Same-thread nested C/Lean calls are supported up to 64 active callable invocations. Each call has a 16 MiB conversion budget covering inputs, callback arguments/results and the final output. Closure leases share the runtime's 4,096-identity capacity. These limits leave the Lean algorithm's own memory use unbounded. The [installed C checks](../evidence/c-callables-20260918.md) cover conversion, failure recovery, expired callbacks and disposal on both source paths.

The [structured callable checks](../evidence/c-structured-callables-20260924.md)
cover acyclic signatures up to 32 types deep. Packages containing recursive
callback values use the graph API and limits described below. This copied-value
profile does not deliver results asynchronously. Functions stored in records and
callbacks that carry resources use the [resource-containing values](#resource-containing-values)
API, and tasks have [their own section](#wait-for-a-task-or-pull-a-stream).

The [hosted Fin matrix](../evidence/fin-native-hosted-20261010/receipt.json) also verifies ordinary-source and independently reviewed products, arrays of products, and plain record/variant fields on this host. It retains the original installed-package reports and does not extend the earlier reports' dispatch measurements.

### Checked values

A Lean `Subtype` parameter or result over a primitive base, such as `{ value : String // value.length > 0 }`, uses the base's usual type. The package runs the author's checked constructor from the export contract before the exported function; a rejected value fails the call with the same invalid-argument error as a `Fin` bound, with the message naming the parameter and constructor (`arg0 was rejected by Library.checkedWord`), and caller data stays unchanged. The exported function receives the constructed value, which a normalizing constructor may change. The package README names each constructor. These earlier checks cover top-level parameters and results; see the [installed checks](../evidence/native-subtype-20261007.md).

The separate [hosted nominal entry measurement](../evidence/nominal-subtype-entry-promotion-20261026.md) executes ordinary-source and reviewed-IR full and result-only C and C++ packages after source-free offline installation and relocation on Linux x64/glibc 2.39, above the declared 2.38 floor. Full C probes distinguish public entry, validator, the selected `plusOne` or `plusTwo` constructor, adapter and Lean source; invalid and inactive paths stop at their proper boundary, late failures preserve the earlier entries, and later valid calls recover. C++ executes the same consumers without claiming entry counters. Result-only packages explicitly record no constructor or source measurement. These instrumented probes do not change the unmodified installed-package support claim.

When a host callback returns a checked `Subtype`, the generated C descriptor has
a typed `recovery` pointer and a signature-specific
`PREFIX_CALLBACK_REQUIRES_RECOVERY` macro. Initialize the recovery value before
calling Lean and keep it alive for the whole call. The wrapper validates and
copies it before Lean or the callback runs. An invalid recovery returns
`INVALID_ARGUMENT` without invoking the callback. Lean independently applies
the selected constructor to the callback's actual result. Rejection preserves
the existing output, suppresses later callbacks in that call and leaves the
runtime usable. Recovery is an internal failure-path value, never successful
output. In C++, pass the callback through `with_recovery(callback, value)`.

The opposite direction needs no recovery: a returned Lean closure whose input
contains a selected `Subtype` checks that input before its closure body runs.
Rejected scalar, mixed or supported nested-container inputs preserve the output
and the same closure remains callable. Ordinary and independently reviewed
packages use the same exact constructor selections.

A checked record follows the same two directions. When a host callback replies
with a checked record such as `Interval`, the descriptor's typed `recovery`
points at an initialized generated record carrying only payload fields; the
wrapper validates and copies it before Lean or the callback runs, and Lean
applies the selected record constructor to the actual reply, running a checked
payload field's own constructor first (for `Weighted`, the `Positive` weight
before `mkWeighted`). A reply that fails either constructor returns
`INVALID_ARGUMENT`, counts the one callback invocation, preserves the output
and leaves later calls usable.

A checked record Lean produces for the host,
whether a callback argument or a returned closure's result, crosses as the
same generated record without proof fields. A returned Lean closure runs the
selected constructors on its checked-record arguments before its body, and a
record inside `Option`, `Array` or `Except` keeps the direction of its site.

The generated README and the [hosted callback checked-record matrix](../evidence/callback-checked-record-promotion-20261023.md)
describe the installed C and C++ acceptance and the separately executed
managed, language, CPAN, native PHP and WIT/WASI packages. PHP-Wasm remains
separate.

### Checked records and fixed indices

A checked record crosses the C boundary as one generated record containing only its runtime fields. For example, `Interval` carries `lo` and `hi` as GMP integers; `Sized 3` carries a typed span named `data`; `Bounded 0 101` carries a GMP integer named `value`. Initialize records and outputs with the package's generated helpers, borrow input buffers for the call, and clear owning results afterward. Do not supply Lean proof fields.

Each input site selects a safe Lean constructor. It can reject an unordered interval, an array of the wrong length or an out-of-range value. A normalizing constructor may sort its copied payload before the Lean function runs; it does not modify the caller's data. Lean-produced results return their payload fields without running an input constructor. A package with only a checked result needs no checked input.

The [top-level evidence](../evidence/checked-records-20261008/receipt.json) covers ordinary and independently reviewed inputs/results for `Interval`, `Sized 3` and `Bounded 0 101`. The [nested C/C++ archive](../evidence/nested-checked-record-native-20261016/index.json) adds a `Packet` with `Fin 10` and checked `Nat` subtype fields. Full packages cover direct and repeated inputs, arrays, Lists, options, products, both `Except` branches, enclosing record fields and active variant fields. Separate result-only packages return arrays and options of `Packet` without input constructors. Every input site keeps its own record and nested-field constructor.

Those four ordinary/reviewed and full/result-only selections reproduce complete packages from two author roots, install offline after author removal and replay the C11/GMP caller unchanged after physical relocation. Invalid graphs preserve caller data and the initialized output before a later valid call proves recovery. The local runs used Linux x64/glibc 2.36 and do not establish execution at the glibc 2.38 release floor. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-native.yml) requires the same four selections at that floor. [Inherited checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md) separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in C on both source routes. The retained full and result-only packages preserve aliases, arrays, options and active unions; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values and initialized outputs; recover on the next valid call; and return constructor-free copied results.

The [hosted zero-payload archive](../evidence/zero-payload-checked-record-native-20261021.md) covers proof-only `Witness`, Unit-bearing `Token`, plain empty `Marker`, options, arrays and active/inactive variant branches at copied parameters and results. `Witness` uses a named generated structure with one non-semantic `uint8_t` storage byte because C structures cannot have zero size. That byte is not a Lean field or proof. Full packages run the selected nullary Lean constructor, preserve rejected inputs and recover; result-only packages return the same proof-erased carriers without input-constructor metadata. The run passed on glibc 2.39 with a glibc 2.38 package floor.

Other recursive graph shapes, generic checked records, value-carrying receiver-dependent inherited fields, other index kinds, open dependent records, zero-payload callback forms, other recursive callback positions, owned positions, retained identity, cyclic host objects and other zero-payload shapes remain unreviewed.

### Recursive callbacks

Recursive callbacks receive borrowed graph values and fill an initialized owned
output. Use the generated `TYPE_copy` function to return or modify an independent
copy. It supports in-place copying and preserves the output on failure. Do not
shallow-copy the argument or its ownership fields. The adapter releases the
callback's output after copying it into Lean, including when the callback fails.

For the [publisher example](../publish/c.md#export-recursive-callbacks), save
`recursive-callables.c`:

```c file=c/recursive-callables.c
#include "structured.h"
#include <stdio.h>

static structured_status increment(void *context, const structured_tree_t *value,
    structured_tree_t *out, structured_error *error) {
    (void)context;
    structured_status status = structured_tree_t_copy(value, out, error);
    if (status == STRUCTURED_STATUS_OK && out->kind == STRUCTURED_TREE_T_KIND_LEAF)
        mpz_add_ui(out->cases.leaf.value, out->cases.leaf.value, 1);
    return status;
}

int main(void) {
    structured_tree_t input, output;
    structured_tree_t_init(&input);
    structured_tree_t_init(&output);
    if (structured_tree_t_select(&input, STRUCTURED_TREE_T_KIND_LEAF)
        != STRUCTURED_STATUS_OK) return 1;
    mpz_set_ui(input.cases.leaf.value, 42);

    /* This signature-specific name comes from structured.h. */
    structured_callbackf4488fe53adb351ea5ca callback = {increment, NULL};
    structured_error error = {0};
    structured_status status = structured_call_recursive(&input, &callback, &output, &error);
    int failed = status != STRUCTURED_STATUS_OK
        || output.kind != STRUCTURED_TREE_T_KIND_LEAF
        || mpz_cmp_ui(output.cases.leaf.value, 43)
        || mpz_cmp_ui(input.cases.leaf.value, 42);
    if (!failed) puts("43");
    structured_tree_t_clear(&output);
    structured_tree_t_clear(&input);
    return failed;
}
```

Compile using the installed archive's CMake target or pkg-config flags. The
program prints `43`; the input remains `42`. Returned recursive closures use the
same typed values and `_call`/`_dispose` ownership rules as other C closures.
Disposal invalidates the handle immediately; an active invocation keeps its own
reference until it returns. A new thread cannot invoke a closure whose creator
has exited, even if the operating system reuses its thread ID.

Recursive calls share the graph's 128-level, 262,144-node and 16 MiB native-copy
limits across arguments, callback values and results. Every container or
constructor edge counts toward the depth limit, so a tree level containing an
array consumes more than one edge. Host conversion has a separate 16 MiB budget.
The 64-active-call and 4,096-live-identity limits still apply. C and C++ headers
from the same release can be included in either order and share one runtime.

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
They cover both author routes.
These structural runs do not measure dispatch counts or establish hosted
release-floor acceptance.

### Subtypes in copied records

Ordinary-source and reviewed packages also accept primitive-base Subtype
fields in acyclic copied records and variants. Use the generated record and
active-case fields with each primitive's usual C representation, including
GMP integers where required; do not add proof fields.
Each input site keeps its selected Lean constructor. Two uses of the same record
can select different constructors and normalize the same payload differently.

Copied results expose values Lean has already constructed. They need no input
constructor selection, including in standalone result-only packages. The
[installed C/C++ checks](../evidence/nominal-subtype-native-acceptance-20261011.md)
cover repeated and nested records, active variants, transparent aliases,
structural containers, mixed `Fin` guards, 100-bit results and recovery after
rejection. C retains existing output and borrowed input on rejection. Keep the
generated initialization and cleanup calls described above.

The [nineteen-base C/C++ checks](../evidence/nominal-primitive-subtype-native-20261014/index.json)
extend these fields to all nineteen primitive bases, including signed and
heap-backed integers, floats, Unicode text, bytes and 64-bit native machine
words. Both source routes exercise per-site normalization, active variant
branches, caller snapshots and recovery after rejection in the full API.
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

The [hosted value-index matrix](../evidence/checked-record-value-index-matrix-promotion-20261020.md) retains ordinary-source and reviewed C packages for closed `Bool`, `String`, and `Nat` indexed records. Indices remain metadata; callers pass only the generated proof-free GMP payload fields.

### Type conversions

Profiles: C. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers C in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers C in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers C in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers C on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers C on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers C in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers C in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `uint8_t (zero)` (input, field, callback input); `void (no output)` (result, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | C inputs use zero; Unit results have no output argument. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `uint8_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `uint16_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `uint32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `uint64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `int8_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `int16_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `int32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `int64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `mpz_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact GMP 6.3.0 mpz_t; prepared archives include headers, a shared library, source and licenses. Initialize integers and copied records before use. Negative Nat inputs reject in scalar, field, array and callback positions. Inputs are borrowed; initialized outputs change only on success. Copy with mpz_set and finish standalone values with mpz_clear. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `mpz_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Signed exact GMP 6.3.0 mpz_t with the same initialization, borrowing and cleanup rules. Callback output integers are already initialized; assign with mpz_set without reinitializing or clearing them. No floating-point conversion. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `double` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `<prefix>_string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Length-delimited valid UTF-8, including embedded NUL. Invalid UTF-8 is rejected before the Lean call. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `<prefix>_bytes` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied uninterpreted bytes. Clear owned C outputs; C++ vectors own their data. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `<prefix>_array_<type>_span` (input, result, field); `Typed borrowed/owned C span` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Typed data/length spans. Inputs borrow caller storage; generated clear releases every owned nested output element. Do not shallow-copy an owned result. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Typed spans preserve all nineteen copied primitive elements, order, duplicates, empty and nested arrays and records. Input storage is borrowed; returned dynamic payloads own independent copies. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `Generated struct with uint8_t has_value and typed value` (input, result, field); `Typed C value with has_value` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Flag 0 selects none; 1 selects some, including Unit or another none. Other flag values reject. Initialize all fields; generated clear releases owned results. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `Generated struct with uint8_t is_ok, typed ok and error` (input, result, field); `Typed C value with is_ok and success/error fields` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | is_ok=1 selects ok; 0 selects error. Only the selected payload crosses into Lean, but initialize both fields for cleanup. Domain errors return values with successful boundary status. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `Generated struct with typed fst and snd` (input, result, field); `Nested typed C product` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | fst/snd retain arity, types and binary nesting. GMP packages supply recursive init/clear; other packages use zero initialization and clear-before-reuse. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `<prefix>_<record>` (input, result, field); `Named typed C struct` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated structs and deep clear functions. Packages exposing Nat/Int require the generated _init before first use; other packages use zero-initialized outputs. Empty records contain a placeholder byte; Lean constructors/accessors preserve compiler layout. Ordinary-source inputs/results/fields keep inherited parent subobjects in their generated named fields (for example to_base), with the parent's own struct nested inside. Keep overlapping-parent layouts exactly as generated. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Named structs preserve source field meanings, including empty and single-field records. Keyword fields gain a trailing underscore. Generated init/clear functions manage nested GMP values. Failed conversions preserve the initialized output and release partial owners. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `<prefix>_<snake_name>_t typedef of copied target storage` (input, result, field); `C typedef for its copied target` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Transparent target storage and validation. Aggregate aliases supply init/clear helpers; Nat/Int use initialized GMP mpz_t. Copy and cleanup rules follow the target. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `struct with named constructor tags and a union of payload fields; mpz_t for Nat/Int` (input, result, field); `Named C tagged union and constructor helpers` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use named KIND constants with init/select/clear. Select releases the active payload and initializes the chosen case, including nested GMP integers; invalid selections leave the value unchanged. Empty cases and Unit fields remain distinct. Results own independent storage. GMP calls replace initialized output values; plain C requires clearing a prior owned result before reuse. Failed calls preserve the supplied output slot. Never assign kind directly or shallow-copy owned values. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `opaque resource pointer` (result) | Ordinary source: Not audited. Reviewed IR: Not audited (input, field, callback input, callback result); Generator inspected (result) | Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `generated typed callback struct` (input) | Ordinary source: Installed checks passed (input); Not audited (result, field, callback input, callback result). Reviewed IR: Installed checks passed (input); Not audited (result, field, callback input, callback result) | Host context and function pointer borrow the synchronous call. Primitive arguments use the checked C value representations. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `<prefix>_list_<element>_span` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrow contiguous input data for one call; returned spans own independent copies. Preserve order, duplicates and nesting. List and Array have distinct generated types. Follow package initialization and deep-clear rules. Nested buffers are borrowed with null ownership fields. Fill initialized callback outputs; use mpz_set for integers and generated variant selectors. Owned results are copied into Lean and released even on failure. Returned closures retain captured values; invalid inputs/results and expired leases preserve caller outputs. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `uint32_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. The shared C boundary rejects out-of-range values before calling Lean. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `uint64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `int64_t` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `GMP mpz_srcptr (C) or boost::multiprecision::cpp_int (C++) checked against the declared bound` (input); `GMP mpz_ptr (C) or cpp_int (C++) below the declared bound` (result); `GMP integer (C) or cpp_int (C++) checked against the field's closed bound` (field); `GMP mpz values for arguments to returned Lean closures and Lean-produced arguments to host callbacks, constrained by the declared Fin bound` (callback input); `Ordinary source: GMP mpz values for Lean-produced leased-closure results and checked host replies inside the tested Fin-free-containment shapes, below the declared Fin bound` (callback result); `Reviewed IR: GMP mpz values for leased-closure results produced by Lean, below the declared Fin bound` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use Nat values with their declared closed bounds through arrays, lists, options, products and active Except branches. Every present constrained leaf is checked; empty or absent Fin 0 containers remain valid. Record and active variant fields keep Nat values and exact closed bounds. Constraints also apply inside their structural containers; an inactive Fin 0 branch is not constructed or read. In the ordinary-source C/C++ inherited-parent checks, a parent record's Fin 10 field keeps its bound in the child. Ordinary source: Earlier callback evidence covers arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks. Ordinary C/C++ host-produced replies retain Fin bounds inside Option, Array, List, tested nested containers, products, records and active Except/variant branches when the selected failure value contains no Fin inhabitant. A rejected reply preserves the first boundary error, suppresses later host callbacks and leaves caller output unchanged. Lean may continue with a typed Fin-free containment value; earlier effects are not rolled back and no default Fin is substituted. Bare Fin replies and selected failure constructors needing a Fin remain refused, as do callback Subtype and checked records. This report does not establish reviewed host replies, other native hosts, recursive or generic refined replies, asynchronous or retained callbacks, or installed dispatch counters. Record and active variant fields keep Nat values and exact closed bounds. Constraints also apply inside their structural containers; an inactive Fin 0 branch is not constructed or read. Reviewed IR: Fin arguments to returned Lean closures, Lean-produced closure results and Lean-produced arguments to host callbacks. Native host-produced refined replies are not established by this evidence; callback-result coverage here means results produced by Lean. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `GMP mpz_t, const char and uint8_t spans or cpp_int, std::string and std::vector<uint8_t>, checked by the exported Lean validator and constructed by the adapter before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `the base value projected from the proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `declared primitive's host value in generated C structs or C++ records and variants across nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean with an explicit typed recovery` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In C/C++, checked fields retain the declared primitive's public host type across all nineteen tested bases. C structs use fixed-width scalars, GMP integers and length-aware string/byte spans with explicit ownership; C++ values use fixed-width scalars, boost::multiprecision::cpp_int, std::string and std::vector<uint8_t>. Unit, Bool, Char, floats and native words keep their ordinary generated representations. Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked. Rejection preserves caller values and later valid calls succeed. C also preserves existing output payloads, tags and ownership on rejection. Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages. Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In C/C++, checked fields retain the declared primitive's public host type across all nineteen tested bases. C structs use fixed-width scalars, GMP integers and length-aware string/byte spans with explicit ownership; C++ values use fixed-width scalars, boost::multiprecision::cpp_int, std::string and std::vector<uint8_t>. Unit, Bool, Char, floats and native words keep their ordinary generated representations. Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked. Rejection preserves caller values and later valid calls succeed. C also preserves existing output payloads, tags and ownership on rejection. Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages. GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor. In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover. Host callback results require the generated typed recovery descriptor in C or with_recovery in C++; the recovery is checked before invocation and is never successful output. Returned Lean closures validate selected Subtype inputs before invoking their body. Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. |
| `Checked records and closed Nat indices` | `Borrowed generated C record with GMP integer and typed-span payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Generated C Witness carrier with one non-semantic uint8_t storage byte; Token keeps its Unit byte and Marker remains a distinct ordinary empty record; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Initialized generated C record with owning GMP and span payloads; clear after use; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Initialized generated C Witness carrier with one non-semantic uint8_t storage byte; Token keeps its Unit byte and Marker remains a distinct ordinary empty record; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Nested generated C Packet record with initialized GMP digit and word fields inside Holder and the active Choice branch; no proof fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `proof-free generated C structs or C++ value objects validated by the selected constructors when passed to returned Lean closures; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `proof-free generated C structs or C++ value objects returned by host callbacks with an exact typed recovery value; checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101. Input constructors validate cross-field predicates or normalize values inside Lean without changing caller input. Results expose payload fields, not proofs. A standalone result-only package works without any checked input. The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as ordinary GMP integers in C and cpp_int values in C++. The generated adapter applies the exact constructor selected for Packet and its nested Word field through direct and repeated parameters, Array, List, Option, Product, Except, Holder.packet and the active Choice.packet.value branch. C callers initialize and clear generated records and owning results; C++ callers use Packet values, vectors, optionals, products, results, Holder and Choice. Rejected inputs leave the complete caller graph and existing C output unchanged, and later valid calls recover. Array and Option results contain proof-free Packet payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields. The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads. Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results. Standalone result-only packages expose the same results without checked-input metadata. Proof-only Witness crosses as a nominal empty carrier; C uses one non-semantic uint8_t storage byte solely to give the structure a legal nonzero size, while C++ uses an empty structure. Token keeps its Unit field, plain empty Marker remains an ordinary empty record, and Option presence, arrays, and the active or inactive Mark branches remain distinct. Full packages validate nullary checked constructors and exact rejection and recovery. Result-only packages project Lean-produced proof-erased values without input-constructor metadata. The proof-free host value carries bound and below as payload fields. Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result. Standalone result-only packages expose Lean-produced results without checked-input metadata. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101. Input constructors validate cross-field predicates or normalize values inside Lean without changing caller input. Results expose payload fields, not proofs. A standalone result-only package works without any checked input. The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as ordinary GMP integers in C and cpp_int values in C++. The generated adapter applies the exact constructor selected for Packet and its nested Word field through direct and repeated parameters, Array, List, Option, Product, Except, Holder.packet and the active Choice.packet.value branch. C callers initialize and clear generated records and owning results; C++ callers use Packet values, vectors, optionals, products, results, Holder and Choice. Rejected inputs leave the complete caller graph and existing C output unchanged, and later valid calls recover. Array and Option results contain proof-free Packet payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. C uses generated checked-record structs and callback recovery pointers; C++ uses generated value types and with_recovery. Recovery is validated before callback entry and is never successful output. Returned Lean closures apply nested-field constructors before the enclosing record constructor. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the bound and Fin payload through the profile's ordinary Nat representation. The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary. Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. |
| `Recursive copied structures` | `Named structs, constructor tags, typed borrowed children and GMP integers` (input, result, field); `Named C structs, constructor tags, borrowed recursive inputs and owned GMP-backed replies` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Initialize outputs and select named constructors before filling their fields. Success replaces the initialized output; failure preserves it. Borrow input pointer/span children. Clear only owning result roots, not nested views; do not shallow-copy owners. GMP retains its default fatal allocation policy. Callback arguments borrow initialized values for the call. Use generated TYPE_copy or initialized fields for owned replies, never shallow-copy GMP values or owners. The adapter releases replies on success and failure. Failed calls preserve outputs. Returned closures retain independent captures and require explicit disposal. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete function; generated struct per alias-named record (GMP integers in C, cpp_int in C++)` (signature); `Concrete reviewed function over named structs and List/Option aliases` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. An alias-named instantiation is one monomorphic host record type per alias; no type argument crosses at runtime. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Reviewed packages select finite applications from the authored Binding IR. Reviewed generic records retain each alias's name and compiler-resolved origin. Call the generated concrete function with the named record, List or Option value; no runtime type argument crosses the boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Reviewed record specializations fix the implicit type to a closed record or List/Option alias before compilation. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs. Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. |
| `Optional parameter with default` | `Generated arity-selection macro over a stable full-arity function` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `typed { has_value, value } carrier; Option remains a separate nested carrier` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | typed { has_value, value } carrier; Option remains a separate nested carrier. Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations. Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. |
| `IO α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `generated owned closure pointer` (result) | Ordinary source: Not audited (input, field, callback input, callback result); Installed checks passed (result). Reviewed IR: Not audited (input, field, callback input, callback result); Installed checks passed (result) | Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

These names come from the prepared Alpha package's `lean_alpha.h`. Fallible functions return `lean_alpha_status` and write their result through an output parameter. Read that output only after `LEAN_ALPHA_STATUS_OK`.

| Lean type | C type | Conversion rules |
| --- | --- | --- |
| `Bool` | `bool` | Boolean from `<stdbool.h>`. |
| `UInt32` | `uint32_t` | Full unsigned 32-bit range. Validate wider or signed application values before casting. |
| `String` | `lean_alpha_string` | UTF-8 `data` plus byte `length`; no NUL terminator is required. |
| `ByteArray` | `lean_alpha_bytes` | `const uint8_t *data` plus byte `length`. |
| `Array UInt32` | `lean_alpha_array_uint32_span` | `const uint32_t *data` plus element `length`, not a byte count. |
| `Payload` | `lean_alpha_payload` | Field-preserving struct. Call `lean_alpha_payload_clear` on the returned copy. |
| `Box` | `lean_alpha_box *` | Opaque owned resource; dispose with `lean_alpha_box_dispose`. `identity` returns a borrowed `const lean_alpha_box *`. |
| `UInt32 → UInt32` callback | `lean_alpha_transform` | Typed function pointer plus context; writes the result and returns a status. Both must remain valid throughout the synchronous call. |
| Returned Lean closure | `lean_alpha_owned_transform *` | Call with `lean_alpha_owned_transform_call`; release with `lean_alpha_owned_transform_dispose`. |

Input buffers may borrow application storage for the call. Returned buffers carry package-provided cleanup; use their generated `clear` functions, not `free`.

## Types, errors, and cleanup

Alpha's scalar values use `uint32_t`. Strings, bytes, and arrays pair a pointer with an explicit length; a string need not be null-terminated. `round_trip` returns copied buffers, toggles `enabled`, and increments `count`. `lean_alpha_with_callback` calls the host callback with the input plus one, then adds one to its result: `40 → 41 → 43 → 44` in the example.

Check each status before reading an output. Error messages carry `message_length`; the example prints them with `fwrite` instead of assuming a terminator.

Call `lean_alpha_payload_clear` on returned payloads. The input's borrowed stack buffers need no clear call. Dispose `Box` and returned callables with their pointer-to-pointer functions; disposal clears the owning pointer. The pointer returned by `identity` is borrowed from the original box. Never dispose it separately or use it after the owner is released.

## Troubleshooting

- If CMake cannot find `LeanBridgeAlpha`, pass the extracted package root through `CMAKE_PREFIX_PATH`, not the archive filename or its parent.
- Link the `LeanBridge::Alpha` target so the consumer receives the generated include paths and required libraries.
- Keep both native libraries together in the package's `lib` directory. If the loader reports a missing glibc symbol version, use the supported native platform.

### Named generic records

A prepared package exposes each closed alias-named generic record as a generated
struct. Use the installed header's field types and cleanup functions, and call
the concrete exported function without passing a Lean type argument. Different
aliases retain different names, including aliases of the same Lean application.

The [reviewed package checks](../evidence/reviewed-instantiations-20261008/receipt.json)
cover direct record exports and nine specializations over records, List and Option
aliases. They preserve compiler-resolved fields and alias origins through
source-free offline installation. These reviewed checks do not cover inherited,
recursive, indexed or refined generic records, or instance dictionaries over records.

### Inherited records

A parent is a nested struct member, such as `to_base`, with its own generated type.
Use the installed header's layout, including when several Lean parents share fields.
The installed `GenericInheritance` fixture initializes a child like this:

```c
genericinheritance_nat_child child;
genericinheritance_nat_child_init(&child);
mpz_set_ui(child.to_base.base, 4);
mpz_set_ui(child.child, 7);
/* Pass &child to genericinheritance_grow with an initialized output. */
genericinheritance_nat_child_clear(&child);
```

The [installed inheritance checks](../evidence/inherited-records-20261008/receipt.json)
cover ordinary-source packages: 2010 C checks for plain single, multiple, multilevel
and overlapping parents, including a parent `Fin 10` field; 2011 C checks for
closed generic aliases with universe and phantom arguments. Both fixtures reproduce
archives from two builds and install offline after deleting author/build files.
Reviewed inheritance and configured function specializations over inherited records
remain unverified. See the [complete C consumer](../../tests/fixtures/generic-inheritance-consumers/c.c)
for calls, output cleanup and arbitrary-precision values.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers C on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the C build-and-publish guide](../publish/c.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Package authors and acceptance

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/c.md).
