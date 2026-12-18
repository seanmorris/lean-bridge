# WIT and WASI

### Value-indexed checked records

Closed `Bool`, `String`, and `Nat` indices are compile-time metadata; they do
not become WIT fields. Pass only the generated record's payload fields. `Nat`
payloads use exact little-endian `list<u32>` limbs, including values wider than
64 bits. Full components apply the selected Lean constructor at each input
site, preserve rejected caller values, and recover on the next valid call.
Results and standalone result-only components expose the same payload records
without proof fields or checked-input metadata.

The [hosted installed acceptance](../evidence/checked-record-value-index-wit-promotion-20261020.md)
covers ordinary and independently reviewed packages, full and result-only
APIs, offline installation, source-free caller replay, and physical relocation
through Wasmtime 42.0.1 at the glibc 2.38 package floor.

### Subtypes in copied records

Use the generated WIT record fields and active variant case to pass a `Subtype`
inside a copied record, variant, alias or nested container. A checked field
takes its primitive's WIT value: the `unit` enum for `Unit`, `bool`, `u8` to
`u64` and `s8` to `s64` for fixed-width integers, exact little-endian `list<u32>`
limbs for `Nat` including values wider than 64 bits, a sign-and-limbs record for
`Int`, `f32` and `f64`, `string`, `list<u8>` for `ByteArray`, `char`, and `u64`
or `s64` for `USize` and `ISize` because the tested packages run on a 64-bit
native host. Do not supply proof fields. Each input site retains the author's
selected checked Lean constructor, including different normalizing choices for
the same record. Only the active case runs its constructors. Rejection preserves
your inputs; a later valid call can use the same package. Copied results project
existing Lean values without an input constructor selection.

The [original nominal checks](../evidence/nominal-subtype-wit-promotion-20261013.md)
cover Nat fields, aliases, mixed Fin guards and constructor-free results. The
[expanded installed checks](../evidence/nominal-primitive-subtype-wit-20261015/index.json)
cover all nineteen primitive bases: `Unit`, `Bool`, unsigned and signed
fixed-width integers, `Nat`, `Int`, `Float32`, `Float`, `String`, `ByteArray`,
`Char`, `USize` and `ISize`.

Ordinary-source and independently reviewed packages,
including standalone result-only APIs, reproduce complete archives from two
author roots, install offline after deleting those roots, and execute one
compiled public C caller before and after relocating the installation. Caller
compilation inputs are removed before execution. Generated package sources
remain installed.

Calls cross the actual Component Model adapter, which requires
the packaged native Lean host with 64-bit machine words. The full API checks
per-site constructor selection and normalization, fixed-width wrapping, signed
zero, refused non-finite floats, Unicode scalars, embedded NUL text, binary
bytes, active branches, mixed `Fin` guards, host-level shape and encoding
refusals, exact rejection paths, caller snapshots and recovery. The runs use
Wasmtime 42.0.1 and wasm-tools 1.245.1 on Linux x64/glibc 2.36 with an explicit
2.36 package floor; the retained archive records a 2 GiB memory floor and a
local load-admission ceiling of 8.

The [required WIT workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-wit.yml)
runs those four selections on the pinned Wasmtime 42.0.1 C API. The local
archive does not establish its hosted glibc 2.38 result. Retained or asynchronous refined callbacks, owned callback positions, recursive graphs, dependent Subtypes, generic Subtypes beyond the closed `GenericNat` alias,
plus constructor/source entry counts, remain separate work.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

## Use a prepared release

### Ordinary project packages

An ordinary `wit-wasi` release includes generated WIT, a Component Model binary, a Wasmtime 42.0.1 embedding library and the compiled native Lean runtime. Use it on Linux x86-64 with glibc 2.38 or newer. You do not install Lean or Wasmtime separately.

Packages containing resources use the [typed ownership-aware API](#packages-containing-resources).
The copied-value Cobalt example below uses Wasmtime's public value types.

When linking a native application with the SDK's pkg-config file, put the executable
in `bin/` next to the SDK's `lib/` directory. Move those directories together.
An application deployed separately needs its own library search path.

For the Cobalt example, [authenticate the release](receive-package.md), then extract its original archive:

```sh
export COBALT_WIT_ARCHIVE=/absolute/path/to/cobalt-api-2.0.0-rc.1-wit-wasi.tar.gz
mkdir cobalt-example
cd cobalt-example
tar -xzf "$COBALT_WIT_ARCHIVE"
export COBALT_WIT_PACKAGE="$PWD/cobalt-api-2.0.0-rc.1-wit-wasi"
```

Save this as `main.c`. These are Wasmtime's public value types; the package handles native Lean loading and conversion:

```c file=wit-wasi/ordinary.c
#include "cobalt_wasmtime.h"
#include <stdio.h>

static int report(wasmtime_error_t *error)
{
    if (!error) return 0;
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    fprintf(stderr, "%.*s\n", (int)message.size, message.data);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    return 1;
}

int main(void)
{
    cobalt_wasmtime *session = NULL;
    if (report(cobalt_wasmtime_open(&session))) return 1;
    wasmtime_component_val_t input = {
        .kind = WASMTIME_COMPONENT_U32, .of.u32 = 42
    };
    wasmtime_component_val_t output = {0};
    int failed = report(cobalt_wasmtime_call(
        session, "echo-u32", &input, 1, &output));
    if (!failed) {
        printf("%u\n", output.of.u32);
        wasmtime_component_val_delete(&output);
    }
    cobalt_wasmtime_close(session);
    return failed;
}
```

Compile your application with a C compiler and pkg-config, then run it:

```sh
export PKG_CONFIG_PATH="$COBALT_WIT_PACKAGE/lib/pkgconfig"
mkdir -p "$COBALT_WIT_PACKAGE/bin"
cc main.c $(pkg-config --cflags --libs cobalt-api-wit) -o "$COBALT_WIT_PACKAGE/bin/cobalt-example"
"$COBALT_WIT_PACKAGE/bin/cobalt-example"
```

The program prints `42`. It calls `echo-u32` through the embedded component. The archive also contains the same bytes as `component/cobalt-api.wasm`. Custom Wasmtime hosts can load that file and call `cobalt_wasmtime_link` to supply its native imports.

Keep the installed libraries together. Arguments borrow caller-owned Wasmtime values for one call; results own independent storage and remain valid after the session closes. Delete results with `wasmtime_component_val_delete` and errors with `wasmtime_error_delete`. An error leaves the result unchanged. Each session belongs to one calling thread; separate sessions share the native Lean runtime.

At load time, the host checks the loaded native adapter, Lean component, shared
runtime and Wasmtime libraries against its recorded sizes and SHA-256 hashes.
It rejects a conflicting package already loaded under the same library name,
instead of calling that package's implementation. Keep installed library files
unchanged while loading hosts. After `fork`, inherited hosts reject calls and
session opens. A newly loaded host also checks already-loaded WIT hosts and
rejects an inherited host process, before opening a Wasmtime engine. Use `exec`
to start a fresh consumer process.
See the [installed library-isolation checks](../evidence/wit-host-isolation-20260924.md).

`Unit` uses a single-case WIT enum in all positions. `Nat` uses least-significant-first `u32` limbs, with an empty list for zero. `Int` adds a `negative` flag. Trailing zero limbs and negative zero are rejected. Arrays and records copy recursively; strings preserve UTF-8 and embedded NUL. Empty records use a single-case enum. The adapter caps conversion work at 16 MiB, and canonical-ABI scratch memory at 64 MiB. The session helper resets successful calls and replaces trapped stores before reuse. Custom embeddings must discard trapped instances. These limits do not bound the Lean algorithm's working memory.

See the [ordinary installed acceptance](../evidence/native-wit-20260914.md) for the exercised types and failure paths.

### Run an async application with guest-owned objects

If your receipt lists `native-wit-object-task-v1`, extract the whole archive. Build your object provider against the `owner` world in `wit/deps/objects.wit` and your application against the `application` world in `wit/`. Its `run: async func() -> s64` can await Lean futures, read streams, and call synchronous operations on the same objects.

If the package includes a `registrations` world, build a third component for it. That component defines the application’s callback resources and can call back into the synchronous Lean API. For example:

```sh
./bin/workshop-run objects.wasm callbacks.wasm application.wasm
```

Without a callback provider, pass just `objects.wasm application.wasm`. For a package that exports only an object task, your application imports the object interface and the task interface; it needs no synchronous Lean functions. The archive README and launcher usage text give the input order. The launcher prints the signed result. There is no event loop for you to run and no SDK dependency on the deployment machine.

In this launcher, malformed values in a synchronous call are boundary errors, not Lean `IO` or `EIO` results. For example, passing an `Int` with a trailing zero limb to `shift` stops the command with `invalid WIT argument or conversion limit: shift`. If the defining guest itself traps while releasing the staged argument, the command reports that trap instead.

The same application can hold a byte-array future while awaiting an object future. The installed `wit/object-tasks.wit` gives each result type. An `own<box>` result retains the guest object's identity. A `list<u8>` value is a copy: you can reuse the input buffer as soon as the factory returns, even if the worker is still pending.

### Use two worker packages in one application

Set `WORKSHOP` and `GAUGE` to the extracted directories of two compatible `native-wit-object-task-v1` releases. Each contains `lib/lean-bridge-wit-async-peer.so` and a `bin/lean-bridge-wit-run` executable. Use the executable from either package:

```sh
"$WORKSHOP/bin/lean-bridge-wit-run" "$WORKSHOP" "$GAUGE" -- objects.wasm workshop-callbacks.wasm application.wasm
```

If both packages declare a callback interface, supply both providers. For
example, with Gauge first:

```sh
"$GAUGE/bin/lean-bridge-wit-run" "$GAUGE" "$WORKSHOP" -- \
  objects.wasm gauge-callbacks.wasm workshop-callbacks.wasm application.wasm
```

Each callback resource belongs to its defining provider. Canceling a Gauge
reader does not revoke Workshop’s registration for the same object.

After `--`, pass the shared object provider first, one callback provider for each package that needs one (in package argument order), and your application last. In the first command only Workshop needs a callback provider. Your application imports each package’s public WIT interfaces and exports one `run: async func() -> s64`. The runner services their futures and streams together. You don’t supply a scheduler.

When building the application, put the defining `objects.wit` in your WIT dependencies **once**. Keep each release’s public interfaces in its own dependency directory. The [example application world](../../tests/fixtures/static-host-workers/async-peer-world.wit) includes Workshop’s application world and imports Gauge’s API and task interface. The original `box` type comes from the same defining instance on both sides.

Use matching host contracts, runtime identities and worker-adapter versions. Install only trusted native packages. A synchronous-only object archive uses a [different runner protocol](#share-a-guest-owned-object-between-synchronous-packages); it cannot substitute for a worker package in this command.

### Call synchronous IO

If the receipt lists `native-wit-object-io-v1`, the application supplies the objects. Build one Wasm component for the `owner` world in `wit/deps/objects.wit`, and a separate component for the `application` world in `wit/`. The first component defines the resources and their methods. The second imports those same resource types and the compiled Lean API, and exports `run: func() -> s64`.

For a package named `workshop`, extract the whole archive and run:

```sh
./bin/workshop-run objects.wasm application.wasm
```

The command prints the signed result of `run`. It loads its own adjacent libraries; the deployment machine needs neither the Wasmtime SDK nor Lean. An owned error resource can be inspected through its defining interface just like an owned success value. The `api.wit` result types specify which operations return an ordinary value and which can fail.

If a Lean function captures one of your objects and returns a callable, the
factory returns an **owned WIT resource**. For example, `remember(box)` produces
a `remember-function`. Call its `invoke(other-box)` method to get an owned
reference to the original box. Your component bindings manage the handle;
there is no integer to pass around. Drop the function when finished, or call
`close()` to revoke it while you still hold it. A later `invoke` then returns
`err(closed)`; a failure inside a live function returns `err(failed(...))`.
The [independent guest example](../../tests/fixtures/static-host-workers/installed-functions.wat.in)
exercises both cases through the public WIT interface.

The following instructions describe the separate package profile for synchronous IO **without** application-defined host objects.

A `native-wit-io-v1` package uses the same extraction and `pkg-config` workflow
as the ordinary package above. Calls run synchronously. A `BaseIO` export
returns its WIT value directly. A fallible `IO` or `EIO` export returns a WIT
`result`: the outer error is an `IO.Error` message or the declared `EIO` payload.
If the function itself returns an `Except`, that value has a separate inner
result. For example, `ok(err(37))` means Lean returned `Except.error 37`;
`err(err(37))` means Lean threw `Except.error 37`. Neither case is a Wasmtime trap.

The generated `*_wasmtime_call` checks arguments before entering Lean.
Delete successful results with `wasmtime_component_val_delete`; they can
outlive the session. A boundary error leaves the result slot unchanged and
returns a `wasmtime_error_t *` to delete. A guest trap can occur **after** an
effect already took place. The host retires an invalid shared runtime; do not
retry the call automatically.

If you own the Wasmtime store, use `*_wasmtime_link` to register the native
imports and `*_wasmtime_call_instance` to invoke exports. Pass the store and
its matching instance, and initialize `bool discard_store = true`. Dispose
of the store if the call reports that it trapped. A raw Wasmtime call that
bypasses this guard cannot run the native effect. The component uses its
native host's OS permissions, not a standalone WASI filesystem.

### Pull a synchronous sequence

In the installed WIT, a synchronous factory returns its own cursor resource.
For example, `sequence(1)` opens a cursor without asking Lean for an item.
Call `next-sequence` with a borrow of that cursor: the first call yields
`some(0)`, the second yields `none`. There is no poll handle or event loop.
A fallible factory or pull returns a WIT `result`; a failure is not exhaustion.
A yielded `Unit` is `some(unit)`, not `none`.

Use your generated component bindings to drop the owner on early exit. In the
supplied C embedding, call the package's `_wasmtime_drop` on the returned
resource **before** deleting its C value. Wasmtime's value destructor alone
frees the box, not the resource. Closing the session finalizes any remaining
cursors. Keep each cursor in the store that opened it; wrong-kind and
foreign-store pulls are rejected without advancing Lean. The [C consumer](../../tests/fixtures/wit-sync-io/cursor.c)
shows both a private session and one attached to an application-owned store.

### Share a guest-owned object between synchronous packages

If the published interface includes a structure containing guest objects, use
its WIT resource constructor and getters. For example, `pair` borrows the two
boxes supplied to its constructor and keeps its own leases. Its byte and
natural-number fields are copied. A box returned by `pair.spare()` is a new
owner of the *same* guest box: you can drop the pair and pass the box to a
second package that imports its defining interface. Drop the box when done.
The [installed guest example](../evidence/wit-host-record-fields-20261126.md)
exercises this sequence against the two archives below.

Extract both verified `native-wit-object-io-v1` archives. Each must contain `lib/lean-bridge-wit-peer.so`. Use the `bin/lean-bridge-wit-run` supplied by either release. For example, Workshop can return a box, Gauge can change it, and Workshop can read the new value through the same box:

```sh
"$WORKSHOP/bin/lean-bridge-wit-run" "$WORKSHOP" "$GAUGE" -- objects.wasm application.wasm
```

Pass **installed directories**, not archives. Package order does not change resource identity. The runner accepts up to 16 distinct synchronous APIs with the same defining object contract and compatible runtimes. Load only trusted packages: their adapters contain native code. The two Wasm guests receive the public interfaces, not access to the native adapters.

For the application build, place the shared `objects.wit` once in `wit/deps/`. Copy Workshop's `api.wit` and `application.wit` into `wit/deps/workshop/` and Gauge's `api.wit` into `wit/deps/gauge/`. Include their published worlds in `wit/world.wit`:

```wit
package example:meters;

world meters {
  include lean-bridge:workshop/application@1.0.0;
  include lean-bridge:gauge/consumer@1.0.0;
}
```

Workshop's application world already imports the defining guest and exports `run: func() -> s64`. Gauge contributes its public operations. Build with your usual component bindings, then check the resulting binary with `wasm-tools component targets wit --world meters application.wasm`. Deployment needs neither wasm-tools nor Lean. For futures and streams, use the [async package launcher](#run-an-async-application-with-guest-owned-objects).

### Await a Lean task

A release marked `native-wit-task-v1` bundles a Wasmtime component, its native Lean runtime, and a typed C header. Extract the archive and put its `lib/pkgconfig` directory on `PKG_CONFIG_PATH`. The following program calls `Meter.immediate` from the example package; it does not need Lean, an engine installation, or a Wasmtime value converter.

```c
#include <meter_wasmtime.h>

int main(void) {
    meter_wit_session *session = NULL;
    meter_wit_task_immediate task = {0};
    meter_wit_state state;
    uint32_t answer = 0;
    if (meter_wit_open(&session) != meter_wit_OK) return 1;
    int ok = meter_wit_start_immediate(session, 41, &task) == meter_wit_OK
          && meter_wit_await_immediate(session, task, &state, &answer) == meter_wit_OK
          && state == meter_wit_READY && answer == 42;
    meter_wit_close(&session);
    return ok ? 0 : 1;
}
```

Create `"$METER_WIT_PACKAGE/bin"`, then build with `cc main.c $(pkg-config --cflags --libs meter-wit) -o "$METER_WIT_PACKAGE/bin/main"`; `METER_WIT_PACKAGE` is the extracted package directory. The SDK links with a run path of `$ORIGIN/../lib`, so the executable must sit in `bin/` next to the SDK's `lib/`. Open and use the session on the process main thread. `await` blocks that thread; if another task or a UI needs to run there, use the generated `poll` function instead. A pending poll returns a descriptor to register with your event loop. Do not read or close it. When it becomes readable, poll the task again.

Each task delivers at most one value. Cancel stops delivery and returns whether this request won; it need not stop the Lean worker immediately. Drop a task to free its slot, or close the session to release all outstanding tasks. A session has 256 resource slots, including completed tasks not yet dropped. Packages that pass Lean objects reserve space for delivery; a borrow temporarily uses a slot. If a start returns `LIMIT`, drop owners you no longer need before retrying. A copied task refers to the same resource; it becomes stale on drop and cannot be used in another session. Returned strings are independent of the task and session; dispose them with the generated `string_dispose` function.

For a Lean `ByteArray`, pass a generated `byte_view`: a pointer to `const uint8_t` plus a byte count. You can reuse your input as soon as start returns. Initialize a returned `bytes` or a result containing bytes to `{0}`, read its `.data` and `.size`, then call its generated dispose function. The bytes remain yours if you drop the task or close the session. Use the state or result tag to distinguish an empty byte array from an error or the end of a cursor; never use `strlen`.

The generated signature tells you where a failure can occur:

| What Lean did | What the installed caller receives |
| --- | --- |
| An `IO` or `EIO` factory threw before returning a task | `start` returns `START_ERROR` and writes the message or typed error to its failure output. No task was created. |
| A task returned `Except.error e` as its value | `await` returns `OK` with state `READY`. Its value has `ok == false` and contains `e` in its `error` field. |
| A worker reported a declared terminal `IO.Error` | `await` or `poll` returns `OK` with state `FAILED` and writes the message to its failure output, leaving the value untouched. The next observation is `CLOSED`. |

Zero-initialize outputs that can own strings. Dispose them with the generated function before reusing the slot. A declared failure does not retire the session. The [installed consumer](../../tests/fixtures/wit-task-package/effects.c) exercises all three cases.

The WIT interface exposes nominal task resources with typed start, poll and cancel operations. This profile is not the canonical Component Model `future<T>` or `stream<T>`. See [publishing a task package](../publish/wit-wasi.md#export-asynchronous-tasks) for the admitted Lean types.

### Await a canonical future from a Wasm application

If the release receipt says `native-wit-canonical-task-v1`, use the WIT world and launcher in the archive. This profile is for a Wasm guest; `native-wit-task-v1` above is for a host using the typed task-resource API.

Check the worlds in `wit/application.wit`. If it declares a `callback-provider`
world, follow the [two-component callback instructions](#use-a-guest-owned-callback-with-a-canonical-future).
For a package that takes copied values, use one application component:

1. Extract the whole archive. Use `wit/application.wit` as your guest’s world. Implement its `run: async func() -> s64` export and compile your application to a Component Model binary.
2. Call the imported Lean functions by their WIT names. An infallible factory returns `future<T>`. An `IO` or `EIO` factory returns `result<future<T>, E>`: handle the error or await the future. Other tasks can complete while it is pending.
3. Run the included executable. For the `latches` package:

```sh
./bin/latches-run /path/to/application.wasm
```

Read nested results from the outside in. For the [`phase` example](../../tests/fixtures/wit-task-package/effects.lean), the type is `result<future<result<u32, string>>, string>`. An outer error means **no task started**. An inner error means **the worker failed**. The two errors can carry exactly the same message. A Lean function that returns an ordinary `Except` instead gives you that tagged value; its error branch is not a runner failure.

Cancel a pending **read** if you want to stop waiting but might read the same future later. Drop the **reader** if you no longer want its result. If the Lean task is still pending, the launcher releases it and asks its worker to cancel. A worker that ignores cancellation may still finish or perform a side effect; its late result cannot reach the discarded reader. The [installed example](../evidence/wit-canonical-async-20261124.md#drop-a-standalone-future-while-its-worker-is-parked) exercises all three cases.

The command prints the signed 64-bit result of `run`. A trap or incompatible component exits nonzero. Keep `bin/` and `lib/` together when moving the package. You do not need Lean, a Wasmtime installation, or a custom host adapter. This is a Linux x86-64 runner, not a browser or standalone WASI command. See the [application and installed-package checks](../evidence/wit-canonical-async-20261124.md#run-a-prepared-wit-package).

### Read a canonical stream from a Wasm application

Lean `ByteArray` appears as `list<u8>` in a canonical world. Pass and receive bytes directly, including empty lists, NULs and non-UTF-8 data. Once a factory returns, you can reuse the input buffer: a pending future or stream retains its own bytes. In `stream<result<list<u8>, list<u8>>>`, the tag distinguishes a binary item from a binary step error. An empty item is not end-of-stream.

Use the same `bin/<name>-run` launcher. Call the factory and check its outer result, if it has one. Opening a stream creates a cursor; it does not request the first item. Read with your guest’s Component Model stream API. The launcher calls Lean’s `next` on demand, with at most one outstanding pull per reader.

For example, `feed` returns `result<stream<result<result<s64, string>, u16>>, u32>`:

| Outcome | Meaning |
| --- | --- |
| Factory error (`u32`) | No stream was opened. |
| Item (`result<s64, string>`) | Lean returned an ordinary item. Its string error variant does not end the stream. |
| Step error (`u16`) | The cursor failed while advancing. This is the last element. |
| End without an element | The cursor was exhausted normally. |

When both the item and the terminal error can carry text, check the tags,
not the message. In `stream<result<result<u32, string>, string>>`,
`ok(err("boom"))` is an ordinary item: read again. `err("boom")` is the
last element. The [installed guest](../../tests/fixtures/wit-cursor-io/application.wat)
receives both from the same cursor.

Cancel a pending **read** to stop waiting; you can read again later. Drop the **reader** to close the cursor on early exit and discard outstanding delivery. A read that already reached Lean may have started work; cancelling the read does not roll it back. The [installed stream checks](../evidence/wit-canonical-async-20261124.md#consume-a-compiled-pull-cursor-as-a-stream) exercise both cases.

Dropping the reader also requests cancellation of a pending Lean pull.
That request is cooperative: the cursor can close before the worker
stops. A worker that ignores cancellation can finish a side effect, but
its late item is not delivered. The [worker-side observations](../evidence/wit-canonical-async-20261124.md#observe-cancellation-inside-the-lean-worker)
show both outcomes. Unlike a standalone future, a stream also runs the
cursor's close operation when the reader is dropped.

### Use a guest-owned callback with a canonical future

If the extracted archive's `wit/application.wit` has both a
`callback-provider` world and an `application` world, build two guest
components. The provider owns the captured application state and implements
the generated retain and invoke operations. The application gives a task a
borrow of that callback and reads the returned future. Run them in this order:

```sh
./bin/budget-run provider.wasm application.wasm
```

You can drop your own callback reference as soon as the task starts. Starting
two tasks with the same callback gives each its own allowance. Dropping one
reader does not revoke the callback for the other task. When the result is an
error, match the generated variant: `callback-already-invoked` has no payload;
a guest or Lean error with that same message is a different case. The launcher
handles dispatch on the Wasmtime store owner; the application does not poll a
native descriptor or supply a scheduler.

The [example provider](../../tests/fixtures/native-callback-budget/canonical-provider.wat)
exports a constructor for its own captures; the [sibling-task application](../../tests/fixtures/native-callback-budget/canonical-siblings.wat)
uses one registration for three tasks and drops the middle reader.

### Give a task a host callback

For a `ByteArray → IO ByteArray` callback, the argument is a borrowed `byte_view` valid during that invocation. You may return the argument or a subspan as the reply: the adapter copies it before releasing the argument. Do not retain its pointer. The [binary callback example](../../tests/fixtures/wit-pollable-bytes/consumer.c) also shows how a rejected factory callback differs from a rejected worker callback.

[Meter.through](../../tests/fixtures/wit-task-package/retained-phase.lean) takes a Lean function of type `UInt32 → IO UInt32`. In the installed C package, register a function with that signature and pass its handle to the task. The function runs on the store's main thread, during `poll` or `await`. The Lean worker never calls into your C context from a worker thread.

```c
#include <meter_wasmtime.h>

static bool add_one(void *context, uint32_t argument, uint32_t *reply,
                    meter_wit_text *error) {
    (void)context; (void)error;
    *reply = argument + 1;
    return true;
}

int main(void) {
    meter_wit_session *session = NULL;
    meter_wit_callback_uint32_to_uint32 fn = {0};
    meter_wit_task_through task = {0};
    meter_wit_through_errors errors = {0};
    meter_wit_state state;
    uint32_t value = 0;
    if (meter_wit_open(&session) != meter_wit_OK) return 1;
    int ok = meter_wit_make_callback_uint32_to_uint32(session, add_one, NULL, NULL, &fn) == meter_wit_OK
          && meter_wit_start_through(session, false, false, fn, &task) == meter_wit_OK
          && meter_wit_drop_callback_uint32_to_uint32(session, &fn) == meter_wit_OK
          && meter_wit_await_through(session, task, &state, &value, &errors) == meter_wit_OK
          && state == meter_wit_READY && value == 12;
    meter_wit_through_errors_dispose(&errors);
    meter_wit_close(&session);
    return ok ? 0 : 1;
}
```

Dropping your registration after start is safe: the task holds its own reference. To refuse **future invocations**, use `revoke_callback_…` instead. If you supply a context destructor, it runs after the last reference and after any active invocation returns. Registrations belong to one session. A callback may drive a different task on that session; waiting on its own task returns `BUSY`.

To reject a call, set the error byte span and return `false`. The host copies text replies and errors before releasing the callback context; an input span can be returned directly. For a callback-bearing task, start returns the task before running the Lean factory. Observe `FACTORY_FAILED` for a Lean factory error, `FAILED` for a declared worker failure, or `FACTORY_CALLBACK_FAILED` / `WORKER_CALLBACK_FAILED` for a host rejection. A returned Lean `Except.error` is still a `READY` value. Inspect the state, not the message.

If a pollable package declares a one-call callback, the second attempt does
not enter your callback. Observe `CALLBACK_ALREADY_INVOKED`; it carries no
error payload. The allowance is per parameter of each task, not per callback
registration. Reusing the same registration in a new task starts a fresh
allowance.

### Pull an asynchronous sequence

The [Meter example](../../tests/fixtures/wit-task-package/cursors.lean) exposes a feed that produces one item per request. Pass an open main-thread session to this function. It prints each integer, skips items that carry a text error, and drops the cursor on exit.

```c
#include <meter_wasmtime.h>
#include <inttypes.h>
#include <stdio.h>

int print_feed(meter_wit_session *s, uint8_t mode, uint32_t limit) {
    meter_wit_cursor_feed cursor = {0};
    uint32_t start_error = 0;
    meter_wit_status rc = meter_wit_open_feed(s, mode, limit, &cursor, &start_error);
    if (rc == meter_wit_START_ERROR) fprintf(stderr, "open: %" PRIu32 "\n", start_error);
    if (rc != meter_wit_OK) return 1;

    int result = 1;
    meter_wit_feed_value item = {0};
    for (;;) {
        meter_wit_state state;
        uint16_t failure = 0;
        rc = meter_wit_next_feed(s, cursor, &state, &item, &failure);
        if (rc != meter_wit_OK) break;
        if (state == meter_wit_END) { result = 0; break; }
        if (state == meter_wit_FAILED) fprintf(stderr, "pull: %u\n", (unsigned)failure);
        if (state != meter_wit_ITEM) break;
        if (item.ok) printf("%" PRId64 "\n", item.value);
        meter_wit_feed_value_dispose(&item);
    }
    return meter_wit_drop_feed(s, &cursor) == meter_wit_OK ? result : 1;
}
```

`next` blocks the calling thread. In an event loop, call `request_feed`, then `poll_feed`. A `PENDING` observation supplies a borrowed readiness descriptor. When it becomes readable, poll again. Neither opening the cursor nor polling an idle cursor starts work. If a pull already owns the next delivery, another `request` or `next` returns `BUSY` without consuming it.

If the Lean pull can throw an `IO.Error`, the generated native header adds
`STEP_IO_FAILED`. This state delivers an owned error message, not an item
or an end-of-stream signal. Read it once and dispose it with the package's
`string_dispose`; the next request returns `FINISHED`. A domain-specific
step failure uses `FAILED`, even if its payload is also a string. See the
[native caller](../../tests/fixtures/wit-cursor-io/consumer.c) for both cases.

`ITEM` can carry either arm of a returned Lean `Except`; you can request another item after either. `END` means the cursor was exhausted normally. After exhaustion or a terminal failure, another request returns `FINISHED`. Drop the cursor if you break early. Closing the session also releases pending and never-requested cursors. A borrowed descriptor expires on delivery, cancellation, drop or session close.

An unexpected runtime failure wakes a parked `await` with `UNAVAILABLE`. Close the session to release its owners. A Lean worker that ignores cancellation can keep the runtime alive until that worker finishes; it cannot publish another item to the closed session.

### Pass a Lean object between task packages

If two packages use the same Lean resource declaration and runtime, their generated headers accept each other's values. For example, Depot issues a `depot_wit_lease_ticket`. Pass it directly to `peer_wit_start_bump` to update that Ticket in Peer. Depot will see the new count. The sessions remain separate; a task or cursor from one session cannot be polled in another.

Put both packages' `lib/pkgconfig` directories on `PKG_CONFIG_PATH`. Create an application directory with `bin/` and `lib/`, and link each package's `lib/*.so*` files into that `lib/`. Then build the [two-package example](../../tests/fixtures/wit-task-package/leases.c) with `cc leases.c $(pkg-config --cflags --libs depot-wit peer-wit) -o app/bin/leases`. Each SDK links with a run path of `$ORIGIN/../lib`, so one executable finds both packages' libraries only through that shared `lib/`. The headers and shared libraries come from the releases. The consumer needs no Lean compiler or Wasmtime SDK.

A task input is a borrow. Its result, an iterator item, and a typed failure can each hand back a separately owned Ticket. Initialize each output to zero; call `drop_lease_ticket` once for every owner you receive. To keep another owner, call `retain_lease_ticket`; assigning the C struct only copies the same lease. An owned Ticket outlives its session. `same_lease_ticket` compares object identity, not field values.

Once `start` succeeds, you can drop your Ticket even if the worker is still waiting. Lean keeps the object it needs. Cancelling the task stops delivery to the caller; it does not undo mutations or guarantee that the worker has stopped. Closing the session invalidates its borrowed readiness descriptors.

If the shared runtime retires, every package returns `UNAVAILABLE` for new work, even from a session that was idle when the failure occurred. A callback already on the stack can return, but its reply will not reach the worker. Drop the callback, task and Ticket owners you hold, then close their sessions. If a store trapped, close that session directly. Opening another session in the same process does not restart the runtime.

### Packages containing resources

An ownership-aware package ships named C records, variants, sequences and opaque
resource handles in its `<package>_wasmtime.h` header. Call those typed functions;
you do not construct Wasmtime values. Every exported call and returned Lean
closure invocation still crosses the bundled Component Model binary.

The `owned-values` example contains the `owned_aggregates_wasmtime` API. After
authenticating and extracting `owned-values-1.2.3-wit-wasi.tar.gz`, save this as
`main.c`:

```c
#include "owned_aggregates_wasmtime.h"
#include <stdio.h>

int main(void)
{
    owned_aggregates_wasmtime_session *session = NULL;
    owned_aggregates_wasmtime_result *ticket_owner = NULL, *number_owner = NULL;
    owned_aggregates_wasmtime_ticket_t ticket = NULL;
    mpz_t input;
    mpz_init_set_ui(input, 42);
    mpz_srcptr output = NULL;
    int status = owned_aggregates_wasmtime_session_open(&session);
    if (!status) status = owned_aggregates_wasmtime_new_ticket(
        session, input,
        (owned_aggregates_wasmtime_scalar_string_t){"ticket", 6},
        &ticket, &ticket_owner);
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, ticket, &output, &number_owner);
    if (!status) gmp_printf("%Zd\n", output);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&ticket_owner);
    owned_aggregates_wasmtime_session_close(&session);
    mpz_clear(input);
    return status ? 1 : 0;
}
```

Compile using the package's metadata:

```sh
export OWNED_WIT_PACKAGE=/absolute/path/to/owned-values-1.2.3-wit-wasi
export PKG_CONFIG_PATH="$OWNED_WIT_PACKAGE/lib/pkgconfig"
mkdir -p "$OWNED_WIT_PACKAGE/bin"
cc main.c $(pkg-config --cflags --libs owned-values-wit) -o "$OWNED_WIT_PACKAGE/bin/owned-example"
"$OWNED_WIT_PACKAGE/bin/owned-example"
```

The program prints `42`. pkg-config supplies the host and bundled GMP; the host
loads Lean and Wasmtime automatically. CMake consumers can use the package and
target named in `lean-bridge-package.json`. Both methods support relocation.

Inputs borrow their values for one call unless the export declares a transfer.
Each returned value has a result owner
that owns its copied storage and resource leases. Initialize owner slots to
`NULL`, release each owner once, and use generated retain/copy helpers when a
value must outlive its original owner. Failure leaves output slots unchanged.
Copied storage survives session close until its result owner is released;
resource operations require an open session on the creating thread.

Callbacks use typed descriptors from the header. Their arguments expire when
the callback returns. Retain a resource inside the callback to keep it. Reply
owners transfer to the adapter and are released after conversion, including on
failure. Reentrant calls use separate Wasmtime stores. Closing a session during
a callback defers destruction until the active calls unwind.

The archive includes GMP 6.3.0 headers, its shared library, corresponding source
and licenses. `Nat` and `Int` use exact GMP integers. The host verifies the loaded
component, both Lean runtime libraries, GMP and Wasmtime against its receipt.
Conflicting dependencies reject before calls. After `fork`, inherited calls and
cleanup return a process error; start a fresh consumer with `exec`.

This API does not expose raw Wasmtime handles or custom caller-owned stores.
The supplied component requires its native host, not a standalone WASI runtime.
This resource profile has no retained or asynchronous host callbacks; see [give a task a host callback](#give-a-task-a-host-callback).

### Borrowed results

An export can return a value whose lifetime follows one input owner. Its generated
function takes that owner's handle beside the input. Releasing or consuming the
owner expires the borrowed result, including nested resource views, empty arrays
and absent options. `result_validate` checks the entire result's lifetime.

The `owned-borrows` example declares `retainTicket` as a borrowed-result export.
The generated `ticket_t_retain` helper instead creates independent ownership.
Save this as `main.c`:

```c
#include "owned_aggregates_wasmtime.h"
#include <stdio.h>

int main(void)
{
    owned_aggregates_wasmtime_session *session = NULL;
    owned_aggregates_wasmtime_result *root = NULL, *view_owner = NULL;
    owned_aggregates_wasmtime_result *kept_owner = NULL, *number_owner = NULL;
    owned_aggregates_wasmtime_ticket_t ticket = NULL, view = NULL, kept = NULL;
    mpz_t input;
    mpz_init_set_ui(input, 42);
    mpz_srcptr number = NULL;
    int status = owned_aggregates_wasmtime_session_open(&session);
    if (!status) status = owned_aggregates_wasmtime_new_ticket(
        session, input,
        (owned_aggregates_wasmtime_scalar_string_t){"ticket", 6}, &ticket, &root);
    if (!status) status = owned_aggregates_wasmtime_retain_ticket(
        session, ticket, root, &view, &view_owner);
    if (!status) status = owned_aggregates_wasmtime_ticket_t_retain(
        session, view, &kept, &kept_owner);
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, view, &number, &number_owner);
    if (!status) gmp_printf("%Zd\n", number);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&root);
    if (!status) {
        if (owned_aggregates_wasmtime_result_validate(session, view_owner)
            == OWNED_AGGREGATES_WASMTIME_CLOSED) puts("expired");
        else status = 1;
    }
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, kept, &number, &number_owner);
    if (!status) gmp_printf("%Zd\n", number);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&kept_owner);
    owned_aggregates_wasmtime_result_release(&view_owner);
    owned_aggregates_wasmtime_session_close(&session);
    mpz_clear(input);
    return status ? 1 : 0;
}
```

Compile with `pkg-config --cflags --libs owned-borrows-wit` as above. It prints
`42`, `expired`, then `42`: the view expires with its source; the independently
retained resource remains usable. Use a generated typed `_copy` helper to retain
an entire record or collection. Resource `_equal` helpers compare canonical
identity, not view addresses.

Release every returned result owner, including expired borrowed results. A result
owner manages its copied storage but does not extend the source owner's lifetime.
Borrowing from another borrowed result preserves the whole chain of lifetimes.
If a callback releases or consumes the anchor, active calls keep storage pinned
until they return but cannot publish a result from that expired anchor.

WIT uses owned handles for returned resources. The bundled host carries the
original native owner through the Component Model call and checks it before
publishing results. Those transport handles do not extend the source lifetime.

### Results borrowed from a callback argument

A returned Lean closure can borrow each invocation's result from one of that
invocation's explicit arguments. Pass the selected argument's original result
owner beside its typed value. The private closure handle and values captured by
the outer export are not callback arguments and cannot serve as the anchor.

The host validates the owner before entering the component and again before
publishing the result. Releasing or consuming that owner expires the result and
all transitive descendants; the result's storage owner and WIT transport handles
do not extend it. Release the returned storage owner after use, including after
expiry. Retain a resource or use its generated typed copy helper while the view
is valid to create independent ownership.

For host callbacks, a reply may contain a raw typed value with no result owner,
or a value paired with an owned result. The adapter copies the reply before the
callback's argument frame expires and releases a supplied reply owner after
conversion. Packages built without host callback descriptors still support
native Lean closures and the same callback-local lifetime checks.

The installed acceptance covers ordinary source and reviewed IR, with and
without host callbacks and combined with transfers, result anchors and receiver
exports. Every case is compiled, installed without producer sources, run through
the public pkg-config API, relocated and run again. See the
[installed callback-result evidence](../evidence/owned-wit-callback-result-packages-20261003.md).

### Methods and properties

Methods and read-only properties use typed functions in the WIT contract and
public C header. Pass the receiver first, followed by the remaining arguments.
The manifest retains each member's Lean owner, kind and receiver type. The
package's native host carries the original owner through every Component Model
call, including calls on resource-containing records and recursive values.

A receiver-anchored result takes the receiver's original result owner. A result
anchored to another argument takes that argument's owner instead. This
`owned-receivers` example calls `chooseTicket` on one ticket but borrows its result
from a second ticket. Save it as `main.c`:

```c
#include "owned_aggregates_wasmtime.h"
#include <stdio.h>

int main(void)
{
    owned_aggregates_wasmtime_session *session = NULL;
    owned_aggregates_wasmtime_result *receiver_owner = NULL, *source_owner = NULL;
    owned_aggregates_wasmtime_result *view_owner = NULL, *kept_owner = NULL;
    owned_aggregates_wasmtime_result *number_owner = NULL;
    owned_aggregates_wasmtime_ticket_t receiver = NULL, source = NULL;
    owned_aggregates_wasmtime_ticket_t view = NULL, kept = NULL;
    mpz_t input;
    mpz_init_set_ui(input, 42);
    mpz_srcptr number = NULL;
    int status = owned_aggregates_wasmtime_session_open(&session);
    if (!status) status = owned_aggregates_wasmtime_new_ticket(
        session, input,
        (owned_aggregates_wasmtime_scalar_string_t){"receiver", 8},
        &receiver, &receiver_owner);
    mpz_set_ui(input, 99);
    if (!status) status = owned_aggregates_wasmtime_new_ticket(
        session, input,
        (owned_aggregates_wasmtime_scalar_string_t){"source", 6},
        &source, &source_owner);
    if (!status) status = owned_aggregates_wasmtime_choose_ticket(
        session, receiver, source, source_owner, &view, &view_owner);
    owned_aggregates_wasmtime_result_release(&receiver_owner);
    if (!status) status = owned_aggregates_wasmtime_ticket_t_retain(
        session, view, &kept, &kept_owner);
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, view, &number, &number_owner);
    if (!status) gmp_printf("%Zd\n", number);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&source_owner);
    if (!status) {
        if (owned_aggregates_wasmtime_result_validate(session, view_owner)
            == OWNED_AGGREGATES_WASMTIME_CLOSED) puts("expired");
        else status = 1;
    }
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, kept, &number, &number_owner);
    if (!status) gmp_printf("%Zd\n", number);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&kept_owner);
    owned_aggregates_wasmtime_result_release(&view_owner);
    owned_aggregates_wasmtime_session_close(&session);
    mpz_clear(input);
    return status ? 1 : 0;
}
```

Compile with `pkg-config --cflags --libs owned-receivers-wit`. It prints `99`,
`expired`, then `99`. Releasing the receiver leaves the result usable; releasing
the selected source expires it. The independently retained ticket remains usable.
`serial` is a read-only property getter that returns a copied `Nat`.

Consuming methods take the receiver's owner slot by address and clear it at the
handoff to Lean. The old owner becomes invalid and its borrowed descendants
expire. A raw C resource handle denotes canonical identity; an independent owner
can keep that identity usable. Do not read copied storage from a consumed owner.
Methods, properties and Unit-valued getters also work in packages without
callbacks or borrowed results; those packages return independent result owners.

### Consuming inputs

A consuming parameter takes its value and a pointer to its result-owner slot.
The adapter validates every argument and its owner before transferring ownership.
At handoff, it sets all consuming owner slots to `NULL` before Lean runs, including
before a callback can reenter the package. A failure before handoff preserves the
owners. A later failure leaves them consumed and does not publish output values.

For the `owned-transfers` example, save this as `main.c`:

```c
#include "owned_aggregates_wasmtime.h"
#include <stdio.h>

int main(void)
{
    owned_aggregates_wasmtime_session *session = NULL;
    owned_aggregates_wasmtime_result *input_owner = NULL;
    owned_aggregates_wasmtime_result *output_owner = NULL, *number_owner = NULL;
    owned_aggregates_wasmtime_ticket_t input = NULL, output = NULL;
    mpz_t number;
    mpz_init_set_ui(number, 42);
    mpz_srcptr serial = NULL;
    int status = owned_aggregates_wasmtime_session_open(&session);
    if (!status) status = owned_aggregates_wasmtime_new_ticket(
        session, number,
        (owned_aggregates_wasmtime_scalar_string_t){"ticket", 6},
        &input, &input_owner);
    if (!status) status = owned_aggregates_wasmtime_retain_ticket(
        session, input, &input_owner, &output, &output_owner);
    if (!status && input_owner != NULL) status = 1;
    if (!status) status = owned_aggregates_wasmtime_serial(
        session, output, &serial, &number_owner);
    if (!status) gmp_printf("%Zd\n", serial);
    owned_aggregates_wasmtime_result_release(&number_owner);
    owned_aggregates_wasmtime_result_release(&output_owner);
    owned_aggregates_wasmtime_result_release(&input_owner);
    owned_aggregates_wasmtime_session_close(&session);
    mpz_clear(number);
    return status ? 1 : 0;
}
```

Compile with `pkg-config --cflags --libs owned-transfers-wit` as above. The
program prints `42`. The name `retain_ticket` comes from this Lean example;
its author explicitly declared that export to consume its input. Generated
`_retain` and `_copy` helpers still create independent owners without consuming.

A transfer consumes the whole supplied owner, including sibling resource leases
not present in the selected value. Make an independent retain or copy first if
another caller needs to keep that value. Each consuming argument requires a
distinct owner from the same session. Do not read the original owner's copied
storage after the call returns. The adapter keeps that storage alive internally
until the active call and callbacks finish.

These rules apply to resource-containing records, variants, recursive values,
containers and returned Lean closures. The bundled WIT contract uses `own`
resources for consuming parameters and `borrow` resources for borrowed ones.
The package's native session performs the handoff; caller-owned Wasmtime stores
are not an alternative entry point.

### Arrays and copied records

`Array T` becomes a WIT `list<T>`. Nonempty Lean records become named WIT records
with their original field order and types. Empty records use the singleton
enum `empty`. A record name remains part of its WIT declaration even when another
record has the same fields.

Build arguments with Wasmtime's public list and record values. Record entries
must have the declared names, order and count. WIT labels use lowercase
kebab-case. Keywords such as `u8` and `char` use a percent escape in WIT source,
but runtime record entries use `u8` and `char` without the percent sign.
The package's `binding-manifest.json` records the field mapping.

Arrays and record fields retain all nineteen primitive mappings. Nested empty
arrays remain empty at their original depth; an empty record remains a value.
`Nat` and `Int` keep arbitrary precision, and `USize` and `ISize` use the native
Lean target's 64-bit range. Returned nested arrays, records and byte buffers
have independent storage, including repeated results from the same input.
Compare their field and element contents, not allocation addresses. Floating
point comparison should preserve the distinction between positive and negative
zero and handle NaNs explicitly.

The adapter rejects malformed boolean bytes, noncanonical integer signs,
misaligned buffers, overflowing counts and invalid field values before reading
them. Empty buffers do not dereference their pointers. Callers still supply
valid native backing storage; pointer checks cannot establish an arbitrary
allocation's size. The 32-level schema limit and 16 MiB conversion budgets apply.

The [collection acceptance record](../evidence/wit-collections-20260922.md)
covers both installed source paths, 24 nested Array levels, seven record types,
independent Lean field inspectors, reproducible archives and separate sanitizer
probes. Recursive copied records use the typed helpers described below.
These mappings also apply to acyclic callback arguments, replies and captured values.

### Options, results and products

Prepared packages from ordinary source and reviewed IR use WIT's `option<T>`,
`result<Success, Error>` and `tuple<A, B>` types. Products retain their binary
nesting. `Except Error Success` becomes `result<Success, Error>`; the error branch
is a normal returned value, separate from a failed bridge call.

The public Wasmtime C values keep each constructor explicit:

| Lean value | Wasmtime value |
| --- | --- |
| `Option.none` | `WASMTIME_COMPONENT_OPTION` with `.of.option = NULL` |
| `Option.some value` | `WASMTIME_COMPONENT_OPTION` with a non-null payload pointer |
| `Except.ok value` | `WASMTIME_COMPONENT_RESULT` with `.of.result.is_ok = true` and a payload |
| `Except.error error` | `WASMTIME_COMPONENT_RESULT` with `.of.result.is_ok = false` and a payload |
| `(first, second)` | `WASMTIME_COMPONENT_TUPLE` with exactly two ordered entries |

`Unit` remains the singleton enum `unit`, including inside a branch. It is not an
absent payload. For example, construct `some none` with two option values:

```c
wasmtime_component_val_t absent = {.kind = WASMTIME_COMPONENT_OPTION};
wasmtime_component_val_t present_absent = {
    .kind = WASMTIME_COMPONENT_OPTION,
    .of.option = wasmtime_component_val_new(&absent)
};
/* Borrow &present_absent for a call accepting Option (Option T). */
wasmtime_component_val_delete(&present_absent);
```

`wasmtime_component_val_new` transfers its argument's contents into a Wasmtime
allocation. Delete the outer value once; it owns its nested payloads. Do not
shallow-copy owned pointers into multiple values. Use
`wasmtime_component_val_clone` when both copies must own their storage.

These types compose with all nineteen primitives, arrays and acyclic copied
records. The compiled Lean target still uses 64-bit `USize` and `ISize`. Type
nesting stops at 32. Input validation, host conversion and native copying enforce
their conversion budgets; these do not bound all Lean or Wasmtime allocations.
The host validates branch payloads and tuple arity before Wasmtime copies them.
Caller-provided pointers must reference valid C storage for the call. Wasmtime's
allocation API does not provide recoverable out-of-memory errors.

The [compound acceptance record](../evidence/wit-compounds-20260920.md) includes
both installed source paths, malformed inputs, copy independence and trap
recovery. Callbacks preserve the same option, result and product constructors.

### Lean Lists

Prepared packages accept `List T` in parameters, results and record fields on
ordinary-source and reviewed-IR paths. WIT uses `list<T>` for both Lean Lists
and Arrays; the source IR and native C types retain their separate identities.
Empty sequences, order, duplicates and nesting are preserved.

Construct List arguments with Wasmtime's public list values. For the List
acceptance package, after opening a `lists_wasmtime` session:

```c
wasmtime_component_val_t input = {.kind = WASMTIME_COMPONENT_LIST};
wasmtime_component_vallist_new_uninit(&input.of.list, 3);
for (size_t i = 0; i < 3; ++i)
    input.of.list.data[i] = (wasmtime_component_val_t){
        .kind = WASMTIME_COMPONENT_U32, .of.u32 = (uint32_t)(i + 1)
    };
wasmtime_component_val_t output = {0};
wasmtime_error_t *error = lists_wasmtime_call(
    session, "reverse-uint32", &input, 1, &output);
wasmtime_component_val_delete(&input);
if (error) {
    wasmtime_error_delete(error);
} else {
    /* output contains 3, 2, 1 and owns its storage. */
    wasmtime_component_val_delete(&output);
}
```

Lists compose with every supported primitive, arrays, records, options, results
and binary products. `Nat` and `Int` elements retain arbitrary precision;
`USize` and `ISize` retain the native Lean target's 64-bit range. Results do not
share mutable storage with inputs or sibling results and survive session close.

The same 32-level type limit and conversion budgets apply. Callers must supply
valid Wasmtime C storage. The adapter rejects wrong element types, missing
buffers and excessive counts before Wasmtime copies them. A failed call leaves
the output slot unchanged; the session can accept the next valid call.
The [installed List checks](../evidence/wit-lists-20260921.md) cover both source
paths, nested values, copy limits and cleanup. Callbacks use the same WIT list values.

### Named copied aliases

Prepared packages preserve concrete Lean alias names and chains in both the WIT
source and compiled component. Function signatures, record fields and variant
payloads refer to
the original named types. The installed `binding-manifest.json` records their
Lean names and targets; the package README lists their WIT names.

For example, `abbrev Count := UInt32` produces a named WIT type backed by `u32`.
Pass a `WASMTIME_COMPONENT_U32` value to an export accepting `Count`. There is no
wrapper object or resource to create. An alias of `List Count` uses the same
Wasmtime list values described above, with `u32` elements.

Aliases preserve target checks and copying rules, including Option presence,
result branches, arbitrary-precision integers and independently owned outputs.
Lean `USize` and `ISize` use 64-bit values in this native profile. The existing
32-level type limit and conversion budgets still apply.

The [installed alias checks](../evidence/wit-aliases-20260921.md) cover ordinary
source and reviewed IR, including aliases used only as return types. Recursive
copied aliases use the typed helpers described below. Acyclic callback signatures
retain copied aliases, including nested aliases used only in callbacks.
Identity-bearing alias targets remain unsupported.

### Named copied variants

Prepared ordinary-source and reviewed-IR packages expose concrete Lean
inductives as named WIT variants. Each nonempty constructor has a named payload
record that preserves its fields and their order. Constructor numbers and Lean
object layouts stay private.

For the `Signal` family in the variant acceptance package:

| Lean constructor | WIT case | Wasmtime payload |
| --- | --- | --- |
| `Signal.idle` | `idle` | No payload, `.of.variant.val = NULL` |
| `Signal.stopped` | `stopped` | No payload, distinct from `idle` |
| `Signal.data count label` | `data(signal-data-fields)` | Record fields `count: u32`, `label: string` |
| `Signal.marker ()` | `marker(signal-marker-fields)` | Record field `value`, containing enum `unit` |

After opening a `variants_wasmtime` session, construct and call the Unit-bearing
case using the public Wasmtime API:

```c
wasmtime_component_val_t payload = {.kind = WASMTIME_COMPONENT_RECORD};
wasmtime_component_valrecord_new_uninit(&payload.of.record, 1);
wasm_name_new(&payload.of.record.data[0].name, 5, "value");
payload.of.record.data[0].val =
    (wasmtime_component_val_t){.kind = WASMTIME_COMPONENT_ENUM};
wasm_name_new(&payload.of.record.data[0].val.of.enumeration, 4, "unit");

wasmtime_component_val_t input = {.kind = WASMTIME_COMPONENT_VARIANT};
wasm_name_new(&input.of.variant.discriminant, 6, "marker");
input.of.variant.val = wasmtime_component_val_new(&payload);
wasmtime_component_val_t output = {0};
wasmtime_error_t *error = variants_wasmtime_call(
    session, "echo", &input, 1, &output);
wasmtime_component_val_delete(&input);
if (error) {
    wasmtime_error_delete(error);
} else {
    /* output owns its marker payload independently of input. */
    wasmtime_component_val_delete(&output);
}
```

The outer variant owns the transferred payload. Delete it once, without also
deleting the transferred local `payload`. Use `wasmtime_component_val_clone`
for an independent copy. Returned values survive session closure. Compare
constructor names and selected fields recursively, not pointer addresses.

Read the package's WIT file and `binding-manifest.json` for exact names.
Constructor and field names use lowercase kebab-case. WIT keywords use a `%`
escape in source, but Wasmtime discriminants and record names omit that escape.
Labels that cannot use kebab-case receive an unambiguous encoded spelling;
normalization collisions reject at build time.

Variants compose with aliases, arrays, Lists, records, options, results and
products, under the existing 32-level type limit and conversion budgets.
Unknown cases, absent or extra payloads, wrong field order, names and types
fail without changing the output slot. Caller pointers must still refer to
valid C storage. Recursive copied values use a separate bounded representation
described below. Acyclic variant callback payloads use these same constructors.
Identity-bearing fields still require separate ownership support.

The [installed variant checks](../evidence/wit-variants-20260921.md) cover both
source paths, empty and Unit cases, mixed integer/float payloads, a 257-case
family, malformed inputs, independent copies and recovery after failure.

### Recursive copied values

The builder now produces prepared WIT packages for recursive records and
variants, including mutually recursive types and their copied containers.
Both ordinary-source and reviewed-IR archives passed
[recursive acceptance](../evidence/wit-recursive-acceptance-20260924.md), including
[installation and independent rebuild checks](../evidence/wit-recursive-packages-20260924.md).
The [cross-package checks](../evidence/wit-recursive-composition-20260924.md)
exercise result lifetimes, shared-runtime retirement, mixed C/WIT consumers and
the executable example below on both source paths.

Use the package's generated `<prefix>_wasmtime.h` header. Its
`<prefix>_wasmtime_value_<export>` helpers accept named C values and call the
compiled Component Model binary. The helpers convert recursive values to finite,
typed WIT tables; callers do not assemble those tables. The manifest preserves
the original Lean types and records the transport mapping.

Inputs borrow caller-owned storage for one call. Initialize result aggregates
with their generated `_init` helper, then release successful results with their
`_clear` helper. Results own independent storage and remain valid after session
close. Clear a result before reusing its output slot. Use the generated named
constructor constants, not numeric tags or Lean object layouts.

For the `recursive` acceptance package, save this as `main.c`:

```c file=wit-wasi/recursive.c
#include "recursive_wasmtime.h"
#include <stdio.h>

static int report(wasmtime_error_t *error)
{
    if (!error) return 0;
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    fprintf(stderr, "%.*s\n", (int)message.size, message.data);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    return 1;
}

int main(void)
{
    recursive_wasmtime *session = NULL;
    if (report(recursive_wasmtime_open(&session))) return 1;
    recursive_spine_t leaf = {
        .kind = RECURSIVE_SPINE_T_KIND_LEAF, .cases.leaf.value = 71
    };
    recursive_spine_t grown;
    recursive_spine_t_init(&grown);
    int failed = report(recursive_wasmtime_value_grow(session, &leaf, &grown));
    recursive_wasmtime_close(session);
    if (!failed) {
        /* The result owns its storage even after the session closes. */
        failed = grown.kind != RECURSIVE_SPINE_T_KIND_NEXT
            || !grown.cases.next.value
            || grown.cases.next.value->kind != RECURSIVE_SPINE_T_KIND_LEAF
            || grown.cases.next.value->cases.leaf.value != 71;
        if (!failed) puts("next(leaf(71))");
    }
    recursive_spine_t_clear(&grown);
    return failed;
}
```

Set `PKG_CONFIG_PATH` to the extracted package's `lib/pkgconfig` directory, then
compile and run:

```sh
sdk=$(pkg-config --variable=prefix recursive-wit)
mkdir -p "$sdk/bin"
cc main.c $(pkg-config --cflags --libs recursive-wit) -o "$sdk/bin/recursive-example"
"$sdk/bin/recursive-example"
```

The program prints `next(leaf(71))`. The package loads its native Lean runtime
automatically; consumers install no separate Lean toolchain. Keep the package's
libraries installed alongside the application.

Conversion rejects cycles and enforces a depth limit of 128, 262,144 expanded
node visits and a 16 MiB copy budget. A limit error leaves the output unchanged
and the session usable. A malformed native result retires the shared runtime,
so later calls from every session fail. [Recursive callbacks](#recursive-callback-values)
use these same typed values. Resource-containing aggregates require separate
ownership support.

### Callbacks and returned Lean functions

Callable packages add a checked session API. Each callable signature has a WIT `resource function-*` type and an `invoke-function-*` export. Lean borrows host callbacks for one exporting call. Returned Lean functions remain available until you close their tokens or their session.

Use the package's generated header to register a callback, then call exports with `<prefix>_wasmtime_invoke`. A `<prefix>_wasmtime_value` contains either a copied Wasmtime value in `.value`, or a callable token in `.function`. For the installed `callables` example, a callback that adds one is:

```c
static wasmtime_error_t *add_one(void *data,
    const wasmtime_component_val_t *args, size_t count,
    wasmtime_component_val_t *out)
{
    (void)data;
    if (count != 1 || args[0].kind != WASMTIME_COMPONENT_U32)
        return wasmtime_error_new("Expected one u32");
    *out = (wasmtime_component_val_t){
        .kind = WASMTIME_COMPONENT_U32, .of.u32 = args[0].of.u32 + 1
    };
    return NULL;
}
```

After opening a `callables_wasmtime` session, register `add_one` with `callables_wasmtime_callback_create(session, "function-uint32-to-uint32", add_one, NULL, NULL, &token)`. Pass a copied `u32` and `{.function = token}` to `callables_wasmtime_invoke(session, "call-uint32", args, 2, &result)`. Check each returned error before using its output. Delete copied results with `wasmtime_component_val_delete(&result.value)`; close tokens with `callables_wasmtime_function_close(session, &token)`.

Returned Lean functions use the same token representation. To invoke one, call its matching `invoke-function-*` export with the token first, followed by its arguments. You can also pass a returned function to a Lean export expecting the same callback signature.

The callback borrows its arguments and transfers an independently owned result or error to the adapter. Do not return a shallow copy of a string or list argument; use `wasmtime_component_val_clone`. The adapter deletes the result and error, including a result populated before failure. Registration transfers callback data only on success. Its optional finalizer runs once after active calls finish; finalizers must not reenter their session.

Tokens belong to their creating session, thread and process. Closing a token zeroes that variable and invalidates its aliases. Calls already in progress retain their inputs until return. Closing the session during a callback waits for the outer call to return an error. Do not use a session after close. A failed component call replaces its store after nested calls unwind; surviving Lean functions and host callbacks remain usable.

Callable signatures support all nineteen primitives and copied arrays, Lists, records, options, results, products, variants and aliases, with one through sixteen arguments. Nested calls are limited to 64; each session holds at most 1,024 tokens and also uses the shared native identity registry. The acyclic adapter limits schema depth to 32 and conversion work to 16 MiB. [Recursive packages](#recursive-callback-values) supply typed C helpers and bounded node-table conversions. Nested functions, retained host borrows and asynchronous callbacks are rejected. If Lean captures a call-borrowed callback and invokes it later, that invocation fails.

Callable packages require the owning session API. Their `<prefix>_wasmtime_link` returns an error without changing a custom linker. Copied-only packages retain the custom-linker API shown above. The [installed callable checks](../contributing/testing.md#native-wit-callables) exercise both ordinary-source and independently reviewed packages.

### Structured callback values

Callbacks use the same public Wasmtime values as ordinary copied arguments and results. A returned record owns all its nested buffers. Clone a borrowed value before returning it, and delete each owned result once. Captured Lean values remain available after the caller deletes the original input. A copied invocation result remains valid after its closure and session close.

For a prepared release containing the publisher's [Structured example](../publish/wit-wasi.md#export-structured-callbacks), save this as `main.c`:

```c file=wit-wasi/structured.c
#include "structured_wasmtime.h"
#include <stdio.h>
#include <string.h>

static int report(wasmtime_error_t *error)
{
    if (!error) return 0;
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    fprintf(stderr, "%.*s\n", (int)message.size, message.data);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    return 1;
}

static wasmtime_error_t *echo_payload(void *data,
    const wasmtime_component_val_t *args, size_t count,
    wasmtime_component_val_t *out)
{
    (void)data;
    if (count != 1 || args[0].kind != WASMTIME_COMPONENT_RECORD)
        return wasmtime_error_new("Expected one Payload record");
    wasmtime_component_val_clone(&args[0], out);
    return NULL;
}

int main(void)
{
    structured_wasmtime *session = NULL;
    if (report(structured_wasmtime_open(&session))) return 1;
    structured_wasmtime_function callback = 0;
    int failed = report(structured_wasmtime_callback_create(session,
        "function-payload-to-payload", echo_payload, NULL, NULL, &callback));
    if (failed) { structured_wasmtime_close(session); return 1; }

    wasmtime_component_val_t input = {.kind = WASMTIME_COMPONENT_RECORD};
    wasmtime_component_valrecord_new_uninit(&input.of.record, 4);
    const char *names[] = {"text", "rows", "count", "nested"};
    for (size_t i = 0; i < 4; ++i) {
        wasm_name_new(&input.of.record.data[i].name, strlen(names[i]), names[i]);
        input.of.record.data[i].val = (wasmtime_component_val_t){0};
    }
    wasmtime_component_val_t *text = &input.of.record.data[0].val;
    text->kind = WASMTIME_COMPONENT_STRING;
    wasm_byte_vec_new(&text->of.string, 4, "echo");
    input.of.record.data[1].val.kind = WASMTIME_COMPONENT_LIST;
    input.of.record.data[2].val.kind = WASMTIME_COMPONENT_LIST;
    input.of.record.data[3].val.kind = WASMTIME_COMPONENT_OPTION;

    structured_wasmtime_value args[] = {{.value = input}, {.function = callback}};
    structured_wasmtime_value output = {0};
    failed = report(structured_wasmtime_invoke(session, "call-record", args, 2, &output));
    wasmtime_component_val_delete(&input);
    failed |= report(structured_wasmtime_function_close(session, &callback));
    structured_wasmtime_close(session);

    if (!failed) {
        const wasm_byte_vec_t *result = &output.value.of.record.data[0].val.of.string;
        printf("%.*s\n", (int)result->size, result->data);
    }
    wasmtime_component_val_delete(&output.value);
    return failed;
}
```

Compile against the extracted package:

```sh
export STRUCTURED_WIT_PACKAGE=/absolute/path/to/structured-1.0.0-wit-wasi
export PKG_CONFIG_PATH="$STRUCTURED_WIT_PACKAGE/lib/pkgconfig"
mkdir -p "$STRUCTURED_WIT_PACKAGE/bin"
cc main.c $(pkg-config --cflags --libs structured-wit) -o "$STRUCTURED_WIT_PACKAGE/bin/structured-example"
"$STRUCTURED_WIT_PACKAGE/bin/structured-example"
```

The program prints `echo` after releasing the input, callback and session. Its empty `rows` list, zero `Nat` and absent `nested` option remain distinct fields. For other packages, use the resource and export names in their WIT declarations and generated header.

Malformed nested replies and copy-limit errors leave the output unchanged. The session can accept a valid call afterward. The adapter owns both a callback's result and its error, including when the callback sets both before failing.

### Recursive callback values

Prepared recursive packages expose typed callbacks and returned functions in
`<prefix>_wasmtime.h`. Register a callback with the export's
`<prefix>_wasmtime_<export>_callbackN_create` helper. `N` is its zero-based
parameter position. Invoke a returned Lean function with the returning export's
`<prefix>_wasmtime_<export>_call` helper. The manifest lists these names under
`cHost.values`; callers do not need signature hashes or WIT node tables.

For a prepared release of the publisher's [recursive example](../publish/wit-wasi.md#export-recursive-callbacks),
save this as `main.c`:

```c file=wit-wasi/recursive-callables.c
#include "structured_wasmtime.h"
#include <stdio.h>

static int report(wasmtime_error_t *error)
{
    if (!error) return 0;
    wasm_name_t message;
    wasmtime_error_message(error, &message);
    fprintf(stderr, "%.*s\n", (int)message.size, message.data);
    wasm_name_delete(&message);
    wasmtime_error_delete(error);
    return 1;
}

static wasmtime_error_t *wrap(void *data,
    const structured_tree_t *value, structured_tree_t *out)
{
    (void)data;
    structured_tree_t branch = {.kind = STRUCTURED_TREE_T_KIND_BRANCH};
    branch.cases.branch.children.data = value;
    branch.cases.branch.children.length = 1;
    return structured_tree_t_wasmtime_copy(&branch, out);
}

int main(void)
{
    structured_wasmtime *session = NULL;
    if (report(structured_wasmtime_open(&session))) return 1;
    structured_wasmtime_function callback = 0, closure = 0;
    structured_tree_t wrapped = {0}, chosen = {0};
    uint32_t forty_two = 42;
    structured_tree_t leaf = {.kind = STRUCTURED_TREE_T_KIND_LEAF};
    leaf.cases.leaf.value.data = &forty_two;
    leaf.cases.leaf.value.length = 1;
    int failed = report(structured_wasmtime_call_recursive_callback1_create(
        session, wrap, NULL, NULL, &callback));
    if (!failed) failed = report(structured_wasmtime_value_call_recursive(
        session, &leaf, callback, &wrapped));
    if (!failed) failed = report(structured_wasmtime_value_make_recursive(
        session, &wrapped, &closure));
    structured_tree_t_clear(&wrapped);
    bool selected = true;
    if (!failed) failed = report(structured_wasmtime_make_recursive_call(
        session, closure, &selected, &leaf, &chosen));
    failed |= report(structured_wasmtime_function_close(session, &closure));
    failed |= report(structured_wasmtime_function_close(session, &callback));
    structured_wasmtime_close(session);

    if (!failed) {
        const structured_tree_t *child = chosen.cases.branch.children.data;
        failed = chosen.kind != STRUCTURED_TREE_T_KIND_BRANCH
            || chosen.cases.branch.children.length != 1 || !child
            || child->kind != STRUCTURED_TREE_T_KIND_LEAF
            || child->cases.leaf.value.length != 1
            || child->cases.leaf.value.data[0] != 42;
        if (!failed) puts("branch(leaf(42))");
    }
    structured_tree_t_clear(&chosen);
    return failed;
}
```

Compile against the extracted package, without a Lean toolchain:

```sh
export STRUCTURED_WIT_PACKAGE=/absolute/path/to/structured-1.0.0-wit-wasi
export PKG_CONFIG_PATH="$STRUCTURED_WIT_PACKAGE/lib/pkgconfig"
mkdir -p "$STRUCTURED_WIT_PACKAGE/bin"
cc main.c $(pkg-config --cflags --libs structured-wit) -o "$STRUCTURED_WIT_PACKAGE/bin/recursive-callables"
"$STRUCTURED_WIT_PACKAGE/bin/recursive-callables"
```

The program prints `branch(leaf(42))` after closing both functions and the session.
The closure captured an independent copy before `wrapped` was cleared. Its
result owns its storage independently of the closure.

Callbacks borrow immutable input values for their call. The generated
`<type>_wasmtime_copy` helper makes an owned reply; the adapter releases that
reply on success or failure. Never return pointers to local stack objects.
Callback data transfers only when registration succeeds, and its optional
finalizer runs once after active calls finish. Use fresh, zero-initialized
aggregate results. Release copied results with their `_clear` helper and tokens
with `<prefix>_wasmtime_function_close`.

Sessions and tokens belong to their creating thread and process. Stale,
wrong-session and wrong-signature tokens fail before execution. Closing a token
invalidates its aliases and defers active cleanup. The [recursive limits](#recursive-copied-values)
also apply to callback arguments, replies and captured values. Limits leave the
session usable; malformed native outputs retire the shared runtime.

For a host callback returning a selected `Subtype` or checked record, its
generated typed `*_callbackN_create` helper takes an additional pointer to one
valid proof-free result value. A checked record uses its generated C record;
there is no proof field. Registration owns a copy. The constructor is checked
before callback entry, so an invalid recovery cannot enter the callback. Lean
uses the recovery only when the callback's actual reply fails the selected
constructor; it is not successful output. Returned function helpers validate
selected `Subtype` and checked-record arguments before entering Lean and keep
the token usable after rejection.

The [required remaining-host workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/callback-checked-record-remaining.yml)
builds ordinary-source and independently reviewed WIT packages, removes the
author source, installs offline, compiles a 64-check public C caller, then
deletes its source and tools and repeats the relocated executable twice against
the authenticated library closure.

### Bounded integers

A Lean `Fin n` parameter or result uses the `Nat` representation: `list<u32>` little-endian limbs. The WIT text is the same with or without the bound. For `Library.mirror (value : Fin 10) : Fin 10`, calling `mirror` with `[3]` returns `[6]`. Calling it with `[10]` fails the Wasmtime call with an error whose message is `arg0 is not below its Fin 10 bound`, and the result slot is unchanged. The package checks the bound before it calls Lean, so caller data is unchanged and a later valid call still works. `Fin 0` parameters reject every value, and bounds wider than 64 bits are compared exactly. The package README lists each export's bounds.

Both ordinary-source and reviewed-IR packages support Fin in nonrecursive, nongeneric record and active variant fields, including Array/List/Option/Prod/Except compositions. Parameter and result bounds also survive pairs and active Except branches through Array/List/Option compositions. WIT record and variant fields use the ordinary Nat limb carrier; the generated adapter enforces the bound, which WIT text does not express. Every present bounded leaf is checked. Empty containers, absent options and inactive branches are valid with Fin 0 payload types; a present Fin 0 value is rejected. These runs do not establish callback, recursive, generic, indexed or inherited Fin-field support. See the [structural Fin checks](../evidence/fin-wit-records-20261008/receipt.json), [scalar checks](../evidence/native-fin-hosts-20261006.md) and [container checks](../evidence/native-fin-containers-20261006.md).

The separate [scalar entry-counter receipt](../evidence/wit-fin-dispatch-20261008/receipt.json) records ordinary-source and reviewed-IR Wasmtime host packages after source removal, offline installation and relocation of their local libraries. Rejected `mirror`, `impossible` and `label` calls entered neither the Lean source nor its C adapter. Valid calls, including those after rejected ones, entered their own source and adapter once. Both consumers passed 2,027 checks with the Wasmtime 42.0.1 C API and wasm-tools 1.245.1 on x86-64 Linux and a glibc 2.36 package floor. An `LD_PRELOAD` interposer counted the entries without changing the installed host. It covers these top-level scalar calls, not record or variant fields, containers or other platforms.

## Alpha prepared package

The Alpha package includes a WebAssembly Component Model adapter and a Wasmtime host. The exported `read-box` function enters the component, calls a typed native host import, and returns the value read from a real Lean `Box`.

The [hosted Fin matrix](../evidence/fin-native-hosted-20261010/receipt.json) also verifies ordinary-source and independently reviewed products, arrays of products, and plain record/variant fields on this host. It retains the original installed-package reports and does not extend the earlier reports' dispatch measurements.

### Checked records

Prepared packages expose checked Lean records as generated records containing
only runtime payload fields. Pass those fields without proofs. Lean runs the
constructor selected for each parameter; it can reject or normalize the input.
A rejected call leaves your record unchanged and names the parameter and
constructor. Results contain copied payloads with proofs erased.
A checked record with no runtime fields is rendered as a single-case enum, for
example `enum witness { empty }`, and a `Unit` field as `enum { unit }`. That is
the generator's WIT representation of an empty carrier, not a distinction in the
Lean type; such a value stays distinct from `option<witness>` and from any
absent or default value.

The [installed checked-record tests](../evidence/checked-record-native-promotion-20261011.md)
cover ordinary-source and independently reviewed packages, including packages
that only return checked records. They test `Interval`, `Sized 3` and
`Bounded 0 101`.

The [nested checked-record archive](../evidence/nested-checked-record-wit-20261016/index.json)
adds the acyclic `Packet`, `Holder` and `Choice` forms. The nested `Packet` is a
WIT record whose `Fin 10` digit and checked `Nat` word use canonical
little-endian `list<u32>` limbs. Installed components check direct and repeated
inputs, arrays, lists, options, products, both `Except` branches,
`Holder.packet`, and the active `Choice` packet field. Constructor-free results
return arrays and options containing `Packet` records without proof fields or
input-constructor metadata.

All four ordinary/reviewed and full/result-only selections reproduce complete
component archives from two author roots. After author removal, the public C
caller is compiled once, its source is removed, and the executable runs before
and after installation relocation, for two executions per selection. The
compiler-free runs use Wasmtime 42.0.1 and wasm-tools 1.245.1 on Linux
x64/glibc 2.36. Invalid nested fields preserve the complete Component Model
value tree and output sentinel, and a later valid call succeeds. The component
requires its packaged native Lean host; it is not a standalone WASI command.
[Inherited checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md)
separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs through WIT/WASI on both source routes. The retained full and result-only components preserve aliases, lists, options and active variants; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected value trees and output sentinels; recover on the next valid call; and return constructor-free copied values. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned positions, retained identity and cyclic host objects remain separate work.
The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-wit.yml)
rebuilds all four selections through the pinned Wasmtime host on Ubuntu 24.04.

### Checked values

Independently reviewed packages support top-level primitive-base `Subtype`
parameters and results. The [reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md)
ran twelve exports with 2,031 checks. They verify constructor selection,
normalization, rejection recovery and replay after moving the installed package.
Error messages use the parameter names in the reviewed API. These earlier runs cover top-level parameters and results and did not measure
dispatch counts.

A Lean `Subtype` parameter or result over a primitive base, such as `{ value : String // value.length > 0 }`, uses the base's usual type. The package runs the author's checked constructor from the export contract before the exported function; a rejected value fails the call with the same invalid-argument error as a `Fin` bound, with the message naming the parameter and constructor (`arg0 was rejected by Library.checkedWord`), and caller data stays unchanged. The exported function receives the constructed value, which a normalizing constructor may change. The package README names each constructor. These earlier checks cover top-level parameters and results; see the [installed checks](../evidence/native-subtype-20261007.md).

### Prerequisites

Use x86-64 Linux with glibc 2.38 or newer. The archive includes the Wasmtime 42 host, Wasmtime's shared library, and the native Lean libraries. Consumers do not need Lean, a C compiler, or a separately installed Wasmtime CLI.

Install `wasm-tools` only if you want to run the optional binary validation command. The [acceptance record](../evidence/wasi-consumer-acceptance.md) identifies the tested Wasmtime and wasm-tools versions.

## Obtain and extract the package

Request `lean-bridge-alpha-wasi-0.0.0.tar.gz` and [authenticate its release identity](receive-package.md) before extraction. Use an absolute archive path and a new application directory:

```sh
export LEAN_ALPHA_WASI_ARCHIVE=/absolute/path/to/lean-bridge-alpha-wasi-0.0.0.tar.gz
mkdir lean-alpha-wasi-example
cd lean-alpha-wasi-example
tar -xzf "$LEAN_ALPHA_WASI_ARCHIVE"
export LEAN_ALPHA_WASI_PACKAGE="$PWD/lean-bridge-alpha-wasi-0.0.0"
```

Keep these directories together:

```text
lean-bridge-alpha-wasi-0.0.0/
  bin/lean-alpha-wasi-host
  component/lean-alpha.component.wasm
  lib/
  wit/lean-alpha-adapter.wit
  wit/lean-alpha.wit
  share/lean-bridge-alpha/
```

## Run the component

Save this as `run.sh` beside the extracted package:

```sh file=wit-wasi/run.sh
#!/bin/sh
set -eu

package_root=${1:?Usage: sh run.sh /absolute/path/to/lean-bridge-alpha-wasi-0.0.0}
"$package_root/bin/lean-alpha-wasi-host"
"$package_root/bin/lean-alpha-wasi-host" \
  "$package_root/component/lean-alpha.component.wasm" 73
```

Execute it:

```sh
sh run.sh "$LEAN_ALPHA_WASI_PACKAGE"
```

Expected output:

```text
42
73
```

The first invocation discovers its component relative to the executable and supplies the default input `42`. The second provides the component path and input `73`. The command-line sample accepts an unsigned 32-bit input; validate application input before passing it to this host because its command-line parser does not reject every malformed or out-of-range value.

## Values and cleanup

### Retain a function field

A function field belongs to its result owner. Retain the function before
releasing that owner if you need it later. A host callback supplied for one
call does not acquire a longer lifetime just because Lean returns it inside
a record. See the [installed Wasmtime example](../evidence/wit-function-fields-20261126.md)
for the difference and the generated retain and release calls.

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
Retained or asynchronous refined callbacks, recursive owned graphs and owned Subtype callback positions remain unsupported. These local runs do not measure dispatch
counts or establish hosted release-floor acceptance.

### Type conversions

Profiles: WIT/WASI. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

Check the archive profile before using the table below. The prepared packages have separate installed checks for [synchronous IO](#call-synchronous-io), [typed task resources](#await-a-lean-task), [canonical futures](#await-a-canonical-future-from-a-wasm-application), [canonical streams](#read-a-canonical-stream-from-a-wasm-application), [native pull cursors](#pull-an-asynchronous-sequence), and [Lean objects shared between task packages](#pass-a-lean-object-between-task-packages). The Alpha audit rows do not describe these async profiles.

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers WIT/WASI in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers WIT/WASI in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers WIT/WASI on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers WIT/WASI on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `Single-case WIT enum { unit }` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages use a single-case enum, including inputs, results and fields. Unit uses an explicit single-case enum for callback inputs and results. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `u8` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `u16` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `u32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `u64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `s8` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `s16` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `s32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `s64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `list<u32> limbs` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages use least-significant-first u32 limbs. Empty limbs are zero; trailing zero limbs are rejected. Canonical least-significant-first u32 limbs; [] is zero. No fixed integer width; conversion budgets apply. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `record { negative: bool, limbs: list<u32> }` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages use a negative flag and least-significant-first u32 limbs. Negative zero and trailing zero limbs are rejected. Signed canonical u32 limbs; negative zero is rejected. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `f32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary f32 calls preserve binary32 rounding, NaN classification, infinities and signed zero. Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `f64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages validate UTF-8 before Wasmtime copies it, preserving embedded NUL. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `list<u8>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages copy byte lists with independent returned storage. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `list<T>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages check and copy every nested element. Conversion budgets count Wasmtime slots and native scratch. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. WIT `list<T>` preserves every primitive element, nested arrays and records, empty rows, order and duplicates. Nat and Int retain arbitrary precision; USize and ISize use the native 64-bit range. Wasmtime output lists have independent storage, including sibling copies. Invalid values, noncanonical boolean/sign bytes, missing or misaligned buffers and excessive counts reject before reads or allocation. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `option<T>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | None is an absent option payload. Some Unit contains the singleton unit enum; Some None contains another option value. Presence is preserved at every nesting level. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `result<Success, Error>` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | WIT result arguments are [success, error], reversing Lean Except error/success parameters. Both branches contain typed payloads, including Unit. Domain errors remain separate from bridge-call failures. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `tuple<A, B> (nested binary products)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly two ordered WIT tuple entries preserve binary nesting and per-position types. All compounds compose with copied arrays and acyclic records. Conversion accounts for slots and payloads with a 16 MiB limit; C callers supply valid borrowed storage. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `Generated WIT record (empty: single-case enum)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Ordinary packages use WIT field order and compiler-owned Lean accessors. Empty records use a single-case enum; returned values remain valid after closing the session. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Named WIT records retain original field names, order and types. Empty records use the singleton enum empty. WIT source escapes keyword fields, while runtime fields use ordinary labels without percent signs. Missing, extra, reordered and wrongly typed fields reject. Returned nested fields own independent copies and survive session closure; compare contents rather than addresses. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Named WIT alias; ordinary target Wasmtime value` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Text WIT and the compiled component preserve original alias names and chains, API references and record fields. The manifest and README document target mappings; callers use ordinary Wasmtime values without wrapper resources. Native target conversions, branch presence, independent result ownership, 64-bit USize/ISize and existing copy budgets remain unchanged. An alias whose WIT name conflicts with a function receives an alias- prefix; other duplicate or reserved type names reject. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `Named WIT variant with named constructor payload records` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Constructor names and selected record fields preserve identity, order, empty cases and Unit payloads. Named aliases and all nineteen primitive payloads compose with admitted copied containers. Native USize and ISize are 64-bit. Input tags, payload presence, exact fields and scalar ranges reject before native entry; results own independent copies and survive session close. Only the selected native payload is read. Use WIT names, not Lean constructor numbers or pointer identity. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `borrow<function-*> through a session token` (input) | Ordinary source: Installed checks passed (input); Not audited (result, field, callback input, callback result). Reviewed IR: Installed checks passed (input); Generation rejected (result, field, callback input, callback result) | The adapter checks the session, generation and signature before borrowing a callback for one Lean call. Failures return an owned Wasmtime error. The Alpha executable adapter does not expose this type. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `list<T> (owned Wasmtime component values)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Canonical WIT lists preserve empty sequences, order, duplicates and nesting; Lean List and Array retain distinct IR and native types. Public Wasmtime values borrow inputs and return independent owned copies, including nested branches, fields and bytes. Delete results with wasmtime_component_val_delete; they remain valid after closing the session. Preflight rejects wrong element types, missing buffers, excessive counts and invalid branches before Wasmtime copies input. Errors leave the output slot unchanged; trapped stores are replaced before reuse. Callback and captured values preserve named constructors, Option presence, active errors, exact integers and independent storage. The generated host owns replies through the native copy. Borrowed host callbacks expire with their call; returned Lean functions own explicitly closeable, session-bound resources. Active closure release is deferred. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `char` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. A Unicode scalar value, including NUL and supplementary values; surrogates reject. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `u64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Unsigned u64 for the 64-bit compiled Lean target. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `s64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Signed s64 for the 64-bit compiled Lean target. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `list<u32> little-endian limbs checked against the declared bound` (input); `list<u32> limbs below the declared bound` (result); `list<u32> little-endian limbs checked against the field's closed bound` (field); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use `list<u32>` Nat limbs with the exact closed bound, including inside Array/List/Option/Prod/Except compositions, plain records and active variant fields. Empty containers, absent options and inactive Fin 0 branches are valid; present Fin 0 values are rejected. Rejections preserve caller values and name the failing path and bound. A Fin field uses the Nat carrier, a `list<u32>` of little-endian limbs. Generated records and the active variant payload keep each field's closed bound through Array/List/Option/Prod/Except compositions. Empty, absent and inactive Fin 0 payloads are valid; every present Fin 0 value is rejected. WIT's carrier text does not encode the bound. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `the WIT value of each tested primitive base (the unit enum, bool, u8/u16/u32/u64, s8/s16/s32/s64, little-endian 'list<u32>' Nat limbs, the signed Int limb record, f32/f64, string, 'list<u8>' bytes, char, and u64/s64 for the 64-bit native USize/ISize), checked and constructed by the selected Lean constructor across all nineteen tested primitive bases; also in generated structural containers, acyclic records and active variant cases` (input); `the corresponding WIT primitive value projected from the proof-backed Lean result across all nineteen tested bases; also in generated structural containers, acyclic records and active variant cases` (result); `corresponding WIT primitive value in named record fields and active variant payloads across all nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean with an explicit typed recovery` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In WIT, checked nominal values preserve all nineteen tested primitive representations through the Component Model adapter and its 64-bit native Lean host: the unit enum for Unit; bool; u8, u16, u32 and u64; s8, s16, s32 and s64; exact little-endian `list<u32>` limbs for Nat; a record of sign and limbs for Int; f32 and f64 including signed zero; string with embedded NUL; `list<u8>` for ByteArray; char as a Unicode scalar; and u64/s64 for USize/ISize. Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record, fixed-width wrapping, float negation, text and byte extension and the tested character replacement. The host rejects wrong kinds, malformed fields, non-canonical limbs, negative zero, surrogates and invalid UTF-8 before Lean runs. Rejected refinements leave caller values unchanged; a later valid call succeeds. Copied results project existing Lean values and require no input constructor selection. In WIT, checked nominal values preserve all nineteen tested primitive representations through the Component Model adapter and its 64-bit native Lean host: the unit enum for Unit; bool; u8, u16, u32 and u64; s8, s16, s32 and s64; exact little-endian `list<u32>` limbs for Nat; a record of sign and limbs for Int; f32 and f64 including signed zero; string with embedded NUL; `list<u8>` for ByteArray; char as a Unicode scalar; and u64/s64 for USize/ISize. Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record, fixed-width wrapping, float negation, text and byte extension and the tested character replacement. The host rejects wrong kinds, malformed fields, non-canonical limbs, negative zero, surrogates and invalid UTF-8 before Lean runs. Rejected refinements leave caller values unchanged; a later valid call succeeds. Copied results project existing Lean values and require no input constructor selection. GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor. In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover. .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery. Recovery is validated before application execution and is never successful output. Returned Lean closures validate selected Subtype inputs before invoking their body. Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. |
| `Checked records and closed Nat indices` | `WIT record with list<u32> natural-number limbs and lists of limb lists; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; WIT enum witness { empty } following the generator empty-carrier convention; Token keeps tag: unit and Marker remains a distinct empty enum; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `WIT record with list<u32> natural-number limbs and lists of limb lists; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; WIT enum witness { empty } following the generator empty-carrier convention; Token keeps tag: unit and Marker remains a distinct empty enum; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `WIT record with list<u32> digit and word fields nested inside a Holder record and the packet case of a Choice variant; no proof field; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `generated proof-free record values checked by the selected constructor in returned-closure inputs; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `generated proof-free record values from a host callback checked by Lean through an explicit typed recovery; checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Component Model Packet is a WIT record whose Fin 10 digit and checked Nat Subtype word are canonical `list<u32>` limbs. A Holder record nests Packet, and the packet case of Choice carries it in its active branch. Generated WIT adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site. Rejected calls preserve the complete caller value tree and output sentinel, and later valid calls recover. Packet arrays and options returned by Lean contain proof-free WIT records without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Closed Bool, String and Nat indices remain authenticated metadata rather than WIT record fields. Generated records expose Nat payloads such as `count`, `size` and every `EmptySized.data` element as exact little-endian `list<u32>` limbs. Full components exercise exact per-site constructors, malformed-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only components expose the same copied records without checked-input metadata. Proof-only Witness follows the generator's WIT empty-carrier convention as enum witness { empty }; this is a representation choice, not a Lean semantic distinction. Token remains record token { tag: unit }, Marker uses its own empty enum, option presence, list length and Mark branches remain explicit. Full component packages validate the nullary checked constructor and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata. The proof-free host value carries bound and below as payload fields. Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result. Standalone result-only packages expose Lean-produced results without checked-input metadata. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Component Model Packet is a WIT record whose Fin 10 digit and checked Nat Subtype word are canonical `list<u32>` limbs. A Holder record nests Packet, and the packet case of Choice carries it in its active branch. Generated WIT adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site. Rejected calls preserve the complete caller value tree and output sentinel, and later valid calls recover. Packet arrays and options returned by Lean contain proof-free WIT records without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record. Recovery is checked before callback entry or application execution and is never successful output. Returned Lean closures apply the selected record and nested field constructors before their body. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the bound and Fin payload through the profile's ordinary Nat representation. The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary. Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. |
| `Recursive copied structures` | `Named C records and tagged unions through generated Wasmtime helpers; finite typed WIT tables` (input, result, field); `Named C records and tagged unions, typed borrowed callbacks and session-owned function tokens` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Inputs borrow named C storage for one call; results own independent copies. Initialize and clear result slots with generated helpers. Limit errors preserve outputs and session usability. Malformed native results retire the shared runtime; earlier results remain readable and clearable after all sessions close. Generated typed C helpers copy recursive constructors, records and aliases through finite WIT node tables. The manifest keeps original Lean signatures and proof metadata separate from transport. Fresh output slots remain unchanged on error. Callback reply owners live through the Lean copy and are released on success or failure. Returned functions capture independent values; copied results survive function and session closure. Malformed native results retire the shared runtime; depth and size limits remain recoverable. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete WIT export for each configured specialization` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature); `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs. Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. |
| `Optional parameter with default` | `Named omission export beside the stable full-arity WIT function` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `WIT option<T>; source HostNull and Option remain separate nested layers` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | `WIT option<T>; source HostNull and Option remain separate nested layers`. Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations. Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. |
| `IO α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | The Alpha executable adapter does not expose this type. Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `own<function-*> through a session token` (result) | Ordinary source: Not audited (input, field, callback input, callback result); Installed checks passed (result). Reviewed IR: Generation rejected (input, field, callback input, callback result); Installed checks passed (result) | Explicit session-owned lease; invoke through the matching typed export. Active disposal is deferred; copied aliases expire together. The Alpha executable adapter does not expose this type. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | The Alpha executable adapter does not expose this type. Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | The Alpha executable adapter does not expose this type. Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

The executable adapter only exposes `read-box: u32 -> u32`. The package also includes a broader WIT description; the availability column distinguishes those declarations from operations you can call through this adapter.

| Lean type | WIT type | Availability and conversion rules |
| --- | --- | --- |
| `UInt32` | `u32` | Executable input and result of `read-box`; full unsigned 32-bit width. The command-line parser still needs application-side validation. |
| `Bool` | `bool` | Declared in the broader `payload` record; not exposed by the executable adapter. |
| `String` | `string` | Text in the WIT projection; not exposed by the executable adapter. |
| `ByteArray` | `list<u8>` | Byte sequence in the WIT projection; not exposed by the executable adapter. |
| `Array UInt32` | `list<u32>` | Unsigned integer sequence in the WIT projection; not exposed by the executable adapter. |
| `Payload` | `record payload` | Copied fields in the WIT projection; `round-trip` is not exported by this adapter. |
| `Box` | `resource box` | Declared in WIT. The executable host creates and disposes a native box internally; it does not return a resource to the caller. |
| `UInt32 → UInt32` callback or returned Lean closure | No callable value mapping | Omitted from the WIT projection and executable adapter. |
| `Nat` or `Int` | Not exposed by the Alpha adapter | Alpha's resource-oriented WIT projection rejects these signatures. Ordinary copied-value packages use the lossless limb representations described above. |

The `result<u32, bridge-error>` on the broader WIT `box.read` method describes its declared failures. It is not the return type of the executable `read-box`, which returns `u32`.

### What the component executes

The packaged adapter exports `read-box: u32 -> u32` and imports `lean-read-box: u32 -> u32`. The supplied host implements that import by constructing a native Lean `Box`, reading it, and disposing it before returning through the component call.

`wit/lean-alpha.wit` describes the broader generated Alpha API. The executable adapter currently exposes the `read-box` entry point. The presence of record and resource declarations in the WIT projection does not make those operations available through this adapter.

Run the adapter with the packaged host. Loading only the component in an arbitrary WASI runtime will leave its native Lean import unresolved. The package's native libraries also retain the Linux and glibc requirements listed above. Callbacks and returned callables need additional Component Model adapter work.

The host owns its Wasmtime instance and native resources for one process invocation. It closes the Lean box inside the import and releases the Wasmtime objects before exiting. A failed component load, import, or call prints a diagnostic and exits nonzero; the shell example stops on that failure.

### Validate and troubleshoot

With the tested wasm-tools version installed, validate the binary independently:

```sh
wasm-tools validate --features component-model \
  "$LEAN_ALPHA_WASI_PACKAGE/component/lean-alpha.component.wasm"
```

- **A glibc symbol or shared library is missing:** check the platform profile and preserve the archive's `bin/` and `lib/` layout.
- **The component file cannot be opened:** keep `component/` beside `bin/`, or pass the component's absolute path explicitly.
- **An import cannot be resolved in another runtime:** use the packaged host, which supplies `lean-read-box` with the required type and native Lean implementation.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers WIT/WASI on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the WIT / WASI build-and-publish guide](../publish/wit-wasi.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Acceptance checks

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/wit-wasi.md).
