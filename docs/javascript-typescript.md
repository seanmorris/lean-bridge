# JavaScript and TypeScript

Install a prepared npm package and import its public functions. The examples use `onboarding-small@1.0.0`, which exports `add` and `isEmpty`, in Node.js, a browser, React, and module workers. Application consumers need no Lean, Lake, or C compiler.

## Use a prepared release

Use Node 22.22 or newer for all commands below, including the Vite 8.2.1 examples. The TypeScript examples use 5.9.3. Browser visitors need neither Node nor Lean.

Choose a setup: [JavaScript on Node](#javascript), [TypeScript on Node](#typescript), [plain browser JavaScript](#use-the-package-in-a-browser), or [React](#react). The React example also includes [browser workers](#browser-workers).

## Install from a registry

If the publisher has released the component and its runtime dependency to your configured registry, install only the component. Run this from your application directory, replacing the example coordinate with the publisher's package name and exact version:

```sh
npm install --save-exact --ignore-scripts --no-audit --no-fund \
  @your-org/your-component@1.0.0
```

npm resolves the declared runtime dependency. Keep the application's lockfile. Use the installed package's name and exports in your imports; the programs below use `onboarding-small`. No public registry publication of that example package is assumed.

For a release supplied as local archives, use the next two steps instead. Both archives go through one installation command; loading the runtime remains automatic.

## Install a local archive release

Use this option when the publisher supplies package files instead of a registry coordinate.

### Verify the handoff

For a local archive release, [Use a prepared release](consume/receive-package.md#verify-the-local-npm-receipt) explains how to verify the supplied receipt and select its two archives. Keep `LEAN_BRIDGE_RUNTIME_ARCHIVE` and `LEAN_BRIDGE_COMPONENT_ARCHIVE` set to their absolute paths.

The component archive supplies its generated module, TypeScript declarations, metadata, and binary. The runtime archive satisfies its exact `@lean-bridge/runtime` dependency.

### Install the exact archives

For the local archive option, each setup below creates its own application directory and `package.json`. After creating those files, run this command from that directory:

```sh
npm install --ignore-scripts --no-audit --no-fund \
  "$LEAN_BRIDGE_RUNTIME_ARCHIVE" "$LEAN_BRIDGE_COMPONENT_ARCHIVE"
```

Installing both archives together satisfies the component's runtime dependency. `--ignore-scripts` disables installation lifecycle scripts. In the browser and React setups, npm also installs the development dependencies declared by that setup's `package.json`.

## JavaScript

For a local threaded-task release, install the component and runtime archives together as above. Import the component by its package name. A task call returns a native Promise with a `cancel()` method; an iterator supports `for await…of` and closes on `break`. Synchronous companion functions still return synchronously. Node and cross-origin-isolated browsers can run the package. On the web, serve the page with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` and serve the worker and Wasm assets under that isolation policy. The application needs no compiler or scheduler setup. See the [installed consumer example](../tests/fixtures/javascript-wasm-task-runtime/public-consumer.mjs).

When a threaded package returns a Lean resource, call `dispose()` when you're finished with that handle. Passing it to a task does not give up your handle: the worker keeps its own reference. Use `retain()` for a second independently disposable handle and `same(other)` to compare the underlying Lean objects. A resource received in an iterator element or typed error payload is yours to dispose, too. The [two-package consumer](../tests/fixtures/javascript-wasm-resource-tasks/calls.mjs) shows the complete lifetime, including cancellation.

Create a Node.js application:

```sh
mkdir lean-javascript-example
cd lean-javascript-example
npm init --yes
npm pkg set type=module
```

Run the [registry](#install-from-a-registry) or [archive](#install-the-exact-archives) installation command, then save `index.mjs`:

```js file=javascript/index.mjs
/**
 * Call the installed Lean component from Node JavaScript.
 *
 * @file
 */
import { add, isEmpty } from "onboarding-small";

const result = { sum: String(add(100n, 23n)), empty: isEmpty(""), nonempty: isEmpty("Lean") };
if(result.sum !== "123" || !result.empty || result.nonempty)
{
	throw new Error("Unexpected Lean result");
}
console.log(JSON.stringify(result));
```

```sh
node index.mjs
```

Expected output:

```text
{"sum":"123","empty":true,"nonempty":false}
```

The import initializes the runtime and loads the component before the module body executes. Calls are synchronous after loading. `add` returns a `bigint`; `isEmpty` returns a `boolean`. Convert a `bigint` to a decimal string before JSON serialization.

Both functions return copied primitives, so no disposal step is required. Imports in one JavaScript realm share the runtime module.

### Pass a record with a mathematical constraint

In the separate `checkedrecords` example, `width({ lo: 3n, hi: 10n })` returns `7n`. Swap the endpoints and the call throws. Both objects have the same TypeScript shape. The package calls a Lean constructor to check the relationship between their values.

[See how dependent types enforce the rule](concepts/dependent-types.md).

### Find the rejected field

The [intervals example](../integrations/guarantees/intervals/Intervals.lean) names the field that failed its check. After installing the example’s npm archives, try this in a JavaScript module:

```js
import { width, widths } from "intervals";

const valid = { lo: 3n, hi: 10n };
const reversed = { lo: 10n, hi: 3n };

try {
  widths([[], [valid, valid, reversed]]);
} catch (error) {
  if (error.kind !== "validation" || error.code !== "interval.reversed") {
    throw error;
  }
  console.log(error.argument, error.path); // 0, [1, 2, "hi"]
}

console.log(width(valid)); // 7n
```

Count from zero. The error points into the first argument, then the second row, the third interval, and its upper endpoint. Calling `width(reversed)` directly gives the shorter path `["hi"]`. The application chooses how to explain the problem to the user.

The package doesn’t include either endpoint in the error. Its `parameters` object is empty here. A fixed `Fin` limit can appear as a decimal string in `parameters.bound`.

New npm builds report `validation.rejected` when a checked record’s constructor returns `none` without a [specific label](lean/existing-package.md#name-a-rejected-input). Older packages may have only an error message. Don’t interpret the number 5 in that message as a failed input check. Missing fields, copy limits, and runtime failures need separate handling.

### Check inputs before calling a function

Suppose you want to enable a button only when the user enters a valid interval. Import `width` from the package’s `checked` entry. The regular `width` import still accepts ordinary objects.

```js
import { width } from "intervals/checked";

const form = { lo: 3n, hi: 10n };
const result = width.tryCreate(form);
if (result.ok) {
  // The user changes the form after you checked it.
  form.hi = 1n;
  console.log(width(result.value)); // 7n, using the original endpoints
} else {
  console.error(result.error);
}
```

`tryCreate` copies and checks the arguments without running `width`. A successful result contains a **token**: an object that lets you call this function with that copy. To use the new form values, check them again. If you prefer an exception on failure, use `width.create(form)`.

The token belongs to one function in one loaded package. You can reuse this interval token, but you can’t copy it, send it to a worker, or pass it to `widths`. Send the original data and check it in the worker instead.

This also works in plain JavaScript. For example, `width(structuredClone(result.value))` throws even if you never changed the endpoints. The function recognizes the original token by its identity, not by its fields. If two parts of your app load separate copies of the package, pass the endpoints between them instead of the token.

The package checks all arguments together. For example, if the second argument is an index into a list of a given length, the token also keeps that length. When you use the token, Lean can check the original inputs again. A constructor that adjusts an input always starts from the original, never from its own previous result.

For packages that only copy data, look for synchronous functions with a constraint on an input. A constraint on the return value alone doesn’t create a checked input. If an older compiled component asks for a rebuild, ask the author for a fresh build of the component and its npm archives.

#### Check a resource before transferring it

Suppose a ticket belongs to a reservation. You can check whether you can transfer the ticket without giving it up. Here `api` is the reservation package and `checked` is its `/checked` entry.

```js
const ticket = api.newTicket(42n, "reservation");
const transfer = checked.transferTicket.create(ticket);
console.log(api.serial(ticket)); // 42n: the ticket is still yours.
const moved = checked.transferTicket(transfer);
try {
  console.log(ticket.disposed); // true: the transfer used the original ticket.
  console.log(api.serial(moved)); // 42n
} finally {
  moved.dispose();
}
```

Checking copies ordinary fields, such as a list of prices, but keeps a reference to each resource. If two fields refer to the same ticket, they still do after the check. A rejected check leaves the ticket with you.

The package checks ownership again when you use the token. A second transfer fails, as does a read after you close the owner of a borrowed ticket. If you need an independent ticket, call `retain()` while the original is still valid, then check that copy.

#### What if the function takes a callback?

`create` checks that you can pass a callback to Lean. It doesn’t run the callback to find out what it returns. The package checks the reply when Lean asks for it. Use a synchronous function. A promise can’t serve as its reply.

Here’s how that works in the `callables` example package. `twiceNat` calls your function twice, using the first reply as the input to the second call.

```js
import { twiceNat } from "callables/checked";

let calls = 0;
const pending = twiceNat.create(3n, value => {
  calls++;
  return value + 1n;
});
console.log(calls);             // 0
console.log(twiceNat(pending)); // 5n
console.log(calls);             // 2
```

If the first reply is negative, the package rejects it and skips the second call. Some callbacks require a fallback value so Lean can finish cleaning up after a failure. For example, in `callbacksubtypes`, pass `withRecovery(value => value, 1n)` to `callHost.create`. Lean checks that the fallback is positive before issuing a token. A missing or invalid fallback produces `validation.callback.recovery`.

For example, suppose your callback is the second argument and returns a ticket record with a number where Lean expects a `bigint`. The error tells you where to look:

- `code: "validation.callback.result"` identifies the callback’s return value.
- `argument: 1` identifies the second argument, counting from zero.
- `path: ["result", "payload", "count"]` points to the `count` field inside `payload`.

If the callback throws, you get the original exception. If you call a function returned by Lean with the wrong field type, look for `validation.closure.argument` instead. When Lean rejects a relationship between fields, the path may identify the whole record. If the check can’t identify a single argument, `argument` is `null`.

Keep borrowed callbacks inside the call. A token doesn’t give Lean permission to run them later. A transfer that already happened before a callback failed still counts. Keep a separate copy with `retain()` if you need to retry.

### Synchronous Lean IO

Install the component normally. Its declared dependency loads the shared
runtime; application code imports only the component. Once the module is
loaded, calls return immediately. A returned Lean `Except` is data
(`{ ok: value }` or `{ error: value }`); a thrown `EIO` is a generated error
class whose `payload` preserves that same shape. Catching a declared error
does not discard previously updated Lean state.

For example, the [Ledger package](publish/npm.md#export-synchronous-lean-io)
can either return or throw a decision with identical contents:

```js
import { add, read_total, choose, EIO_Ledger_choose } from "@example/ledger-io";

add(2);
console.log(choose(false, false, "retry")); // { error: 4000000000 }
try {
  choose(true, false, "retry");
} catch (error) {
  if (!(error instanceof EIO_Ledger_choose)) throw error;
  console.log(error.payload);              // { error: 4000000000 }
}
console.log(read_total());                 // 2
```

An ordinary `IO.Error` throws `IOError` with Lean's message. Invalid arguments
are rejected before the call changes state. A synchronous callback can call
another installed component and catch its declared error. If the callback
throws a JavaScript exception, the caller receives the same exception and
both packages remain usable.

An unexpected trap **inside a bridge component** retires every package using
that runtime instance. Catching the trap inside a callback does not make the
suspended call safe to resume. Discard the instance and its leases; don't
retry on the same heap. A Node worker or a dedicated browser module worker
has its own runtime. Retiring the worker's instance leaves the parent’s
runtime and its existing objects usable. See the [worker isolation checks](evidence/javascript-wasm-callback-io-retirement-20261123.md).

### Iterate without a Promise

When a package exports an immediate Lean iterator, use ordinary `for…of`.
Each demand calls Lean once. A `break`, an exception in the loop body, or
exhaustion closes the cursor. Nothing runs in the background.

```js
import { sequence } from "@example/pulls";

for (const value of sequence(10)) {
  console.log(value);
  if (value === 1) break; // prints 0 and 1; Lean finalizes the cursor here
}
```

If you use `.next()` manually, call `.return()` in a `finally` block, even
if you never pulled a value. Check `done`, not `value === undefined`: Lean
can yield `Unit` as an item. When a factory declares an error, the factory
call throws it; a declared step error is thrown by `next()`
or the loop. A yielded `Except.error` is still a value. Close worker-owned
cursors **inside the worker** before asking the parent to terminate it.

The [package author’s guide](publish/npm.md#export-an-immediate-iterator)
shows the Lean declarations behind this example.

### Pass application objects to Lean

Some packages export `withHosts` because their Lean functions call methods on
objects that your application owns. Supply the classes once, then call the
bound functions. The package loads its runtime; you do not pass it a Wasm
module, a pointer, or a table of handles.

```js
import { withHosts } from "@lean-bridge/workshop-host-example";

class Box {
  constructor(level) { this.level = level; }
  read() { return this.level; }
  identity() { return this; }
}

const workshop = withHosts({ Box });
try {
  const box = workshop.make(7);            // an actual Box
  workshop.update(box, 12);
  console.log(box.read());                 // 12
  console.log(workshop.identity(box) === box); // true
} finally {
  workshop.dispose();
}
```

The example uses the [Workshop handoff](publish/npm.md#export-functions-that-call-javascript-objects).
In TypeScript, `make` and `identity` return your class's instance type.
If a method throws and Lean propagates the same error unchanged, the caller
catches the original JavaScript value. If Lean maps it to a declared `EIO`
failure, the caller catches the package's error class with its typed payload.
A returned Lean `Except` is a value (`{ok: …}` or `{error: …}`), not a throw.
The binding belongs to the JavaScript agent that supplied the classes. A
module worker supplies its own classes. The synchronous Workshop above
returns its values directly.

If a package returns a Lean function, you can call it like any other JavaScript
function. In the [worker example](../tests/fixtures/javascript-threaded-host-functions/Workshop.lean),
`remember` captures one `Box`. Both a direct call and a task callback give
you that same instance back, even when you pass a different box:

```js
const workshop = withHosts({ Box });
try {
  const original = new Box(7), other = new Box(7);
  const remember = workshop.remember(original);
  try {
    console.log(remember(other) === original);                // true
    console.log((await workshop.map_box(other, remember)) === original); // true
  } finally {
    remember.dispose();
  }
} finally {
  await workshop.dispose();
}
```

The factory and the returned function are synchronous; only the task needs
`await`. Keep the creating binding alive while using the function. Disposing
the binding revokes its functions, not another package's. Disposing a function
during one of its own calls lets that call finish and rejects subsequent calls.

A **threaded** package can also call those members from a Lean task or
cursor. Your method still runs on the JavaScript owner, with the original
object as its receiver. With the [threaded Workshop](../tests/fixtures/javascript-threaded-host/Workshop.lean)
and the same `Box` class:

```js
const workshop = withHosts({ Box });
try {
  const box = await workshop.start(7);
  console.log(await workshop.work(box, n => n + 1)); // 8
  for await (const item of workshop.open_cursor(box)) {
    console.log(item === box); // true
    break;                     // closes the Lean cursor
  }
} finally {
  await workshop.dispose();
}
```

Use one live binding per threaded component. Disposing it stops new calls,
cancels its outstanding operations, and waits for native cleanup. Other
components on the heap remain usable. Calling `withHosts` prepares the Lean
component: your first call can take an application object, and you can also
dispose the binding without calling any exports. A host member's original thrown value
and a retained callback failure are different: the callback rejects with
`JavaScriptCallbackError` and exposes the original value as `cause`.

### Pass a record containing application objects

When a synchronous npm package exports a record constructor, use that constructor
on the same JavaScript agent as the binding. For example, Gauge's `Pair` holds
two application meters, bytes, and a natural number:

```js
import { Pair, withHosts } from "@example/gauge-records";

const gauge = withHosts({ Box: Meter });
const left = new Meter(7), right = new Meter(4);
const input = new Pair(left, new Uint8Array([1]), 42n, right);
try {
  const flipped = gauge.flip(input);
  try {
    console.log(flipped.lead === right); // true: the original instance
    console.log(flipped.sequence);       // 43n
  } finally {
    flipped.dispose();
  }
} finally {
  input.dispose();
  gauge.dispose();
}
```

The record owns a copy of its bytes. Each byte getter returns a fresh
`Uint8Array`; changing it cannot change the record. An object getter returns
the original JavaScript instance instead. Disposing the record releases its
references and makes its getters unusable; it does not invalidate a meter
you already retrieved. The returned record can also outlive its binding.
TypeScript infers `Pair<Meter>` from the constructor arguments.

### Answer a callback from a Lean task

A threaded npm package can ask your application for a value while its Lean
task is running. Pass a function; it runs on the JavaScript event loop that
started the task and can return either the value or a Promise for it.
For example, with the [Relay package](publish/npm.md#build-a-threaded-npm-handoff):

```js
import { worker, JavaScriptCallbackError } from "@example/lean-relay";

const job = worker(21, n => n * 2);
try {
  console.log(await job); // 42
} catch (error) {
  if (!(error instanceof JavaScriptCallbackError)) throw error;
  console.error(error.phase, error.cause);
}
```

If a callback throws or rejects and Lean propagates that error, `cause` is
the original JavaScript value. `phase` distinguishes the task factory from
the worker. Lean can instead catch the error and return a normal result.
To stop waiting, call `job.cancel()`. A successful cancellation rejects the
job and discards late callback replies; it does not cancel unrelated work
started by your JavaScript function. Browser pages using this pthread profile
require cross-origin isolation.

If the package declares a **one-shot callback**, you still pass a normal
function. If Lean requests that registration a second time, your function
doesn’t run again. If Lean propagates the refusal, the task rejects with
`JavaScriptCallbackError` and `error.cause.code === "callback-already-invoked"`.
A failed first call still counts. Passing the same function to another task
creates a separate registration.

A package can also ask for an instance of a class you supplied to `withHosts`.
For example, the [Workshop task](../tests/fixtures/javascript-threaded-host-callbacks/Workshop.lean)
passes its `Box` directly to your callback. The callback can return that same
instance or a replacement:

```js
const original = new Box(7);
const replacement = new Box(11);
const result = await workshop.map_box(original, box => {
  if (box !== original) throw new Error("unexpected box");
  return replacement;
});
console.log(result === replacement); // true
```

Neither object needs a bridge wrapper or a release call. If the callback
returns an object of the wrong class, the task reports a
`JavaScriptCallbackError` whose `cause` is a `TypeError`.

Two Lean workers on the same runtime can wait for JavaScript replies at once,
including calls from different packages. A third callback attempt raises a
Lean IO error before invoking JavaScript. The two outstanding calls can
still finish; the slot becomes available when a worker receives its reply.

## TypeScript

Create a separate Node.js application and install the compiler:

```sh
mkdir lean-typescript-example
cd lean-typescript-example
npm init --yes
npm pkg set type=module
npm install --save-dev --ignore-scripts --no-audit --no-fund typescript@5.9.3
```

Run the [registry](#install-from-a-registry) or [archive](#install-the-exact-archives) installation command, then create `index.ts`:

```ts file=typescript/index.ts
/**
 * Call the installed Lean component with strict generated types.
 *
 * @file
 */
import { add, isEmpty } from "onboarding-small";

const sum: bigint = add(20n, 22n);
const empty: boolean = isEmpty("");
if(sum !== 42n || !empty) throw new Error("Unexpected Lean result");
console.log(JSON.stringify({ sum: sum.toString(), empty }));
```

Create `tsconfig.json`. The optional `input.ts` and `typecheck.ts` files appear below:

```json file=typescript/tsconfig.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noImplicitAny": true,
    "skipLibCheck": false,
    "outDir": "dist"
  },
  "include": ["index.ts", "input.ts", "typecheck.ts"]
}
```

```sh
npx tsc --project tsconfig.json
node dist/index.js
```

The program prints `{"sum":"42","empty":true}`. TypeScript resolves declarations from the installed package.

If a bundler handles your imports, use `"module": "ESNext"` and `"moduleResolution": "Bundler"` instead. Keep `strict` on and `skipLibCheck` off so TypeScript checks the package declarations, too.

New packages that expose `Symbol.dispose` include a reference to its TypeScript definitions. If an older package reports that `dispose` is missing from `SymbolConstructor`, add `"lib": ["ES2022", "DOM", "ESNext.Disposable"]` to the example above. This tells TypeScript about the symbol. It doesn’t add runtime support. You can call `dispose()` directly to release a resource.

### Read the constraints in your editor

In the [dependent index example](lean/existing-package.md#export-a-direct-value-dependent-fin-parameter), `mirror` counts backward from the last index. With eight positions numbered 0 through 7, `mirror(8n, 2n)` returns `5n`.

Hover over `mirror` to see the [Lean author’s description](../integrations/guarantees/mirror/DependentFin.lean), the source location, and the rule for each argument. These screenshots show Monaco reading the installed `dependentfin` package’s TypeScript declarations. No Lean plugin is required.

![Hovering over mirror shows two bigint arguments, the Lean source location, the return type, and when the call throws.](images/typescript-hover.png)

Move the cursor to the second argument to see its constraint. Both arguments are `bigint` values, so TypeScript also accepts `mirror(8n, 8n)`. The package rejects that call at runtime because the index must be smaller than the bound.

![Signature help highlights the second argument, value, and explains that it must be nonnegative and below bound.](images/typescript-signature.png)

With the [policy package](../demos/lean-policy/README.md) installed, type `ev` between the braces in `import { } from "@lean-bridge/policy"`. IntelliSense suggests `evaluate` and shows the same description you see when you hover over the function.

### Check rejected types

Optionally save `typecheck.ts`:

```ts file=typescript/typecheck.ts
/**
 * Compile intentionally invalid calls to check the generated declarations.
 *
 * @file
 */
import { add, isEmpty } from "onboarding-small";

// Compiled but never executed: these errors check the generated declarations.
// @ts-expect-error Nat inputs use bigint.
add(20, 22);
// @ts-expect-error String inputs do not accept numbers.
isEmpty(0);
// @ts-expect-error Nat outputs are not JavaScript numbers.
const wrongResult: number = add(20n, 22n);
void wrongResult;
```

Run `npx tsc --project tsconfig.json` again, but do not execute `dist/typecheck.js`. If the generated declarations start accepting one of these invalid calls, TypeScript reports an unused `@ts-expect-error` directive.

## Values and cleanup

Packages can accept synchronous JavaScript functions and return callable Lean functions. Arguments and results use the same primitive and copied-value mappings as ordinary calls, including recursive records and variants. Callbacks must return a value immediately; returning a Promise is an error.

A callback is borrowed for its enclosing call. Lean cannot invoke it after that call ends. A returned Lean function owns a runtime lease: call `dispose()` when finished, or use TypeScript's `using` syntax. `disposed` reports its state; aliases share the same lease, and repeated disposal is harmless. The runtime also supplies `Symbol.dispose` and queued finalizer cleanup.

For example, a package exporting `makeAdder : UInt32 → (UInt32 → UInt32)` can be used from a file:

```js
import { makeAdder } from "your-package";

const addSeven = makeAdder(7);
try {
  console.log(addSeven(35)); // 42
} finally {
  addSeven.dispose();
}
```

The runtime preserves callback exceptions after Lean releases its call frame. Calls allow up to 64 nested frames, 1,024 live borrowed callbacks, 1,024 owned Lean functions, and 16 MiB of copied payloads per call. A Wasm trap prevents further calls in that runtime. Each worker has its own runtime; functions and leases cannot be transferred with `postMessage`.

For a Lean `Char` parameter, pass a string containing one Unicode scalar, such as `"a"`, `"🌱"`, or `"\0"`. A `Char` result uses the same representation. Empty strings, unpaired UTF-16 surrogates, and strings containing multiple scalars throw `TypeError`. TypeScript declares these values as `string`; the generated API checks the scalar constraint at runtime. See [characters and text](reference/types.md#floating-point-text-and-bytes).

### Structured callbacks

Callbacks and returned functions can accept arrays, Lists, options, results,
tuples, records, variants, aliases, and finite recursive values. Use plain objects
and arrays with the generated TypeScript types. Each crossing makes an independent
copy, including values captured by a returned Lean function.

For the `structured` package in the [publisher example](publish/npm.md#export-structured-callbacks),
save `structured-callbacks.mjs`:

```js
import { callRecord, makeRecord, callRecursive } from "structured";

const input = {
  text: "copied",
  rows: [{ tag: "none" }],
  count: 1n,
  nested: { tag: "some", value: { ok: [3n, undefined] } },
};
const changed = callRecord(input, value => ({ ...value, count: value.count + 1n }));
const captured = makeRecord(changed);
try {
  changed.text = "changed after capture";
  const result = captured(true, input);
  console.log(result.text);
  console.log(result.count.toString());
} finally {
  captured.dispose();
}
const leaf = callRecursive({ kind: "leaf", value: 19n }, tree => tree);
console.log(leaf.kind);
```

Run `node structured-callbacks.mjs`. It prints `copied`, `2`, and `leaf` on separate
lines. Browser, React, and worker imports use the same generated functions.

Structured calls allow 128 value edges, 262,144 copied value slots, and 16 MiB of
copied slots and payloads per enclosing call. Callback inputs, replies, and the
final result all count toward that call's budget. Cycles, malformed properties,
invalid tags, and over-budget copies reject; a valid call can follow rejection.
Native corruption or a Wasm trap retires the shared runtime. A callback's original
thrown value survives cleanup, including `throw undefined`.

Primitive and structured exports can share a package and runtime. Callables and
resource identities cannot be fields or elements of copied values. A callback
borrow expires when its enclosing synchronous call returns. A [threaded
task](#answer-a-callback-from-a-lean-task) uses a different contract: it
retains its callback and can await a JavaScript reply.

[Installed structured-callback checks](evidence/npm-structured-callables-20260925.md)
cover both source paths in Node, strict TypeScript and three browser engines,
including React and workers. The test executes the example above from the
original installed archives after deleting the producer's source and build.

`Fin n` leaves use `bigint` in callback arguments and replies. The
[ordinary browser checks](evidence/browser-callback-fin-20261008/receipt.json)
cover pages, React and workers in Chromium, Firefox and WebKit, including
host-produced `Fin 3` and `Fin 5` replies, returned closures, rejected bounds,
disposal, and recovery. The
[reviewed Node checks](evidence/reviewed-callback-fin-20261008/receipt.json)
cover bounds 3, 5, and 10; the R2 fixture also checks a host-produced `Fin 3`
reply. TypeScript checks the generated declarations; the installed Node package
provides the runtime checks. The
[hosted reviewed browser checks](evidence/reviewed-callback-fin-browser-hosted-20261028/index.json)
cover reviewed packages in Chromium, Firefox and WebKit pages, React and dedicated workers.

For top-level `Fin n` arguments, both public JavaScript calls and direct compiled
runtime calls reject values outside `0 <= value < n`. The
[scalar rejection checks](evidence/npm-scalar-fin-rejection-20261007.md) cover
Node and browser calls. A separate
[compiled Node source-entry probe](evidence/scalar-fin-source-entry-20261008/receipt.json)
records every call across six private ABIs: all 15,286 rejected calls stop before
entering the Lean function, and 15,298 valid calls enter it. The probe uses
instrumented packages, including valid controls and recovery calls. Its counters
measure Node execution, not browser or native-host execution.

[Scalar and container entry checks](evidence/wasm-fin-entry-20261009.md) also
cover ordinary-source and independently reviewed packages in Node, strict
TypeScript, browser pages, React and workers. They count Wasm adapter entries
in unmodified packages and Lean source entries in separately instrumented
packages. Invalid calls, valid controls, and recovery are checked in both modes.

### Owned resources inside structured values

The `javascript-wasm-owned-v1` package profile supports identity-bearing values
inside records, arrays, Lists, options, results, and recursive values. Authors
select this profile through an [explicit ownership policy](publish/npm.md#build-owned-value-npm-packages).
It is separate from the copied-value mappings below; it does not reinterpret
resources as plain copied objects.

For packages without anchored results, resource wrappers expose `dispose()`,
`disposed`, and `retain()`. Repeated references to the same live resource preserve
JavaScript identity. Dispose each owned wrapper when finished. `retain()` gives
you an independent lease that must also be disposed. Returned function leases
follow the same cleanup rules.

Callback resource arguments are borrowed for that call. They expire when the
callback returns; call `retain()` inside the callback if you need a longer-lived
reference. A disposed, expired, or forged wrapper is rejected before calling
Lean. Application exceptions retain their identity through callback cleanup.
Resource wrappers belong to their runtime realm and cannot be sent between
workers with structured cloning.

The [installed-package checks](contributing/testing.md#javascript-ownership-transport-and-generated-apis)
cover Node, strict TypeScript, Chromium, Firefox, WebKit, React and workers.
Copied and owned packages built against the same runtime share its dependency
automatically. Import order does not require configuration. Closing an owned
API releases that component's leases without closing other loaded packages.

### Borrowed results and whole-value owners

When a package declares results borrowed from an input parameter, its owned
results use `LeanValue<T>`. This includes resources, returned functions, and
structured values containing them. Copied scalar results stay ordinary values.

`get()` reads the payload. `share()` adds a root to the same owner, while
`retain()` creates an independent owner. Closing the last shared root, or
consuming that owner, expires its borrowed descendants. Empty arrays, Lists,
and `None` follow the same rule.

With `api` imported from a package whose `retainTicket` borrows from its input:

```js
const owner = api.newTicket(42n, "door");
const borrowed = api.retainTicket(owner);
const independent = borrowed.retain();
try {
  console.log(api.serial(borrowed)); // 42n
  owner.dispose();
  try {
    borrowed.get();
  } catch (error) {
    if (!borrowed.disposed) throw error;
    console.log("expired");
  }
  console.log(api.serial(independent)); // 42n
} finally {
  borrowed.dispose();
  independent.dispose();
  owner.dispose();
}
```

Pass whole owners to anchored and consuming parameters. Other parameters
accept payloads or their whole owners. A returned function is called through
`owner.get()(arguments)`; its results use the same generated value types.

To construct an owned aggregate from JavaScript data, use
`copyValue(payload, { resultOf: "exportName" })` or
`copyValue(payload, { parameterOf: ["exportName", 0] })`. The selector names an
exported owned type. TypeScript checks its payload shape. This also lets an
empty array acquire an owner before it is passed to a borrowing function.

Nested resource views do not keep their whole owner alive. Their `retain()`
method creates an independent `LeanValue`. Compare resource identity with
`view.equals(otherView)`, including views obtained from different owners.
Returned functions can also borrow results from their own arguments.

The experimental Ticket and YAML adapters let you
[borrow a child View](concepts/ownership.md#borrow-a-child-view). For
example, you might need a Ticket's label only if its serial number matches
a search. Read the serial number first and ask Lean for the label only
on a match. The [Ticket lookup](../demos/ticket-views/README.md#read-a-label-by-serial-number)
releases the borrow on both paths.

If a later callback needs to call Lean with that child, use `retain()`
before closing the scope and dispose the retained owner after the callback.
If the callback only needs the fields, `snapshot()` gives it a plain
object that stays usable after the runtime closes. For a full scan,
[compare a collection snapshot with individual reads](concepts/ownership.md#individual-reads-and-full-scans).

In the [dictionary prototype](architecture/cross-language-authoring.md#what-a-caller-could-request),
an author can select dictionary operations for a specific argument or
result. A regular array of pairs keeps its order and duplicate keys.
A dictionary needs one value per key, so a duplicate causes the call to
fail. The [YAML edit example](concepts/ownership.md#borrow-a-child-view)
shows how to preview a change while keeping the original sequence open.

In a browser, keep live Views in their [original worker](concepts/ownership.md#keep-a-view-in-its-worker).
The experimental Ticket and YAML clients expose asynchronous methods.
Send a snapshot to the page when it needs to display the result.

When a generated record exposes a **leased function field**, use `retain()`
if you need the function after closing the original handle. For example, in
the [Tariff package and its five clients](evidence/npm-function-fields-20261126.md):

```js
const tariff = api.makeTariff(40);
const quote = tariff.quote.retain();
tariff.quote.dispose();
try {
  console.log(quote(2)); // 42
} finally {
  quote.dispose();
}
```

Passing a plain JavaScript function to a call-scoped callback parameter
doesn't give it that lifetime. Putting it into a returned record doesn't
extend the borrow: calling it later fails before JavaScript enters the callback.

You can also supply a plain function *inside* a record. For example,
`api.applyTariff({ quote: units => units + 7 }, 35)` returns 42.
The function may read current application state or call Lean again during
that call. If Lean returns the record through `echoTariff`, the returned
field cannot call that JavaScript function later.

### Borrowed callback results

Pass the selected argument as a whole owner, without calling `get()` on it.
The callback returns another whole owner. Its payload can contain resources,
records, or finite recursive values, including empty values.

With `api` imported from a package whose `makeRecord` returns a
`Bool → Bundle → Bundle` function that borrows its second argument:

```js
const ticket = api.newTicket(42n, "callback");
const input = api.echoRecord({
  primary: ticket.get(), spare: { tag: "none" }, peers: [], history: [],
  payload: { count: 7n, bytes: new Uint8Array([42]) }
});
const closure = api.makeRecord(input);
const view = closure.get()(false, input);
const retained = view.retain();
try {
  console.log(api.serial(view.get().primary)); // 42n
  input.dispose();
  console.log(view.disposed); // true
  console.log(api.serial(retained.get().primary)); // 42n
} finally {
  for (const value of [retained, view, closure, input, ticket]) value.dispose();
}
```

Releasing the selected argument's last shared root, or consuming that owner,
expires the result and its borrowed descendants. This rule holds even when the
closure returns captured data. TypeScript requires the selected argument's whole
owner and preserves generated receiver methods on the returned owner.

A host callback may return its borrowed payload or a whole owner of the declared
result type. The bridge converts the reply before the callback frame expires;
escaped argument views expire when the callback returns. Callback-result
lifetimes do not permit asynchronous callbacks or retained host callbacks.

### Methods and properties

When the author marks an export as a method or property, call it on the generated
whole-value owner. TypeScript names these owners, such as `TicketValue` and
`BundleValue`. Properties are read-only. `share()` and `retain()` preserve the
owner's member types.

For a package with a `serial` property and a receiver-borrowing `retainTicket`
method:

```js
const owner = api.newTicket(42n, "door");
const borrowed = owner.retainTicket();
const independent = borrowed.retain();
try {
  console.log(borrowed.serial); // 42n
  owner.dispose();
  try {
    console.log(borrowed.serial);
  } catch (error) {
    if (!borrowed.disposed) throw error;
    console.log("expired");
  }
  console.log(independent.serial); // 42n
} finally {
  borrowed.dispose();
  independent.dispose();
  owner.dispose();
}
```

A method's result can borrow from its receiver or another argument. The result
follows the declared original owner. A consuming method invalidates its
receiver's shared roots and borrowed descendants before Lean runs.

Resource views returned by `get()` expose members that neither consume nor
borrow from the receiver. For example, `owner.get().serial` reads the property;
`owner.retainTicket()` needs the whole owner. A view expires when its owner does.

Use `copyValue(payload, { receiverOf: "methodName" })` to create an independent
receiver from a payload. For method exports, `parameterOf` indexes the remaining
arguments, excluding the receiver. Named function exports remain available too.
The package manages its shared runtime in both forms.

### Consuming inputs

An argument declared `transfer` consumes its shared result owner. Every alias
and sibling handle from that owner becomes unusable before Lean runs, including
inside callbacks. Validation failures leave the inputs usable. A failure after
handoff does not restore them.

Call `retain()` first if you need an independent lease. For an API whose
`retainTicket` export declares its argument as a transfer:

```js
const original = api.newTicket(42n, "door");
const kept = original.retain();
let returned;
try {
  returned = api.retainTicket(original);
  console.log(original.disposed); // true
  console.log(api.serial(kept)); // 42n
  console.log(api.serial(returned)); // 42n
} finally {
  original.dispose();
  kept.dispose();
  returned?.dispose();
}
```

A consuming aggregate in a package without borrowed results or receiver members
can contain handles from several owners. Repeated
references within one argument are allowed. Two consuming arguments cannot
share an owner; retain a separate lease for the second argument. Callback
arguments are borrowed and must be retained before passing them to a consuming
export. Consuming function arguments require returned Lean function leases,
not ordinary JavaScript functions. TypeScript checks that distinction.
Packages with borrowed results or receiver members require one whole owner per
consuming argument.
Use `copyValue` to gather payload views into an independent aggregate first.

### Subtypes inside containers

Ordinary-source and reviewed packages also accept checked `Subtype` leaves
inside `Array`, `List`, `Option`, products, and `Except`. Use the base value
inside each generated host container listed in the conversion table. The package
runs the selected Lean constructor for each present leaf; absent options, empty
containers, and inactive branches need no value or proof. Accepted normalization
reaches the Lean export. Rejection leaves the caller's input unchanged, and a
subsequent valid call can use the same package.

The [installed structural checks](evidence/structural-subtype-promotion-20261011.md)
cover primitive `Nat`, `String` and `UInt8` bases, mixed `Fin`, transparent
aliases with distinct constructor choices, and one closed `List` specialization.
They cover both author routes in Node, browser pages, React and workers.
These local runs do not measure dispatch counts or establish hosted release-floor
acceptance. Retained or asynchronous refined callback signatures remain separate work. Owned Subtypes have
the narrower installed boundary described next.

The separate [hosted constructor/source-entry measurement](evidence/nominal-subtype-entry-promotion-20261026.md) replays instrumented ordinary-source and reviewed-IR full and result-only packages. Full packages record public JavaScript entry, the selected validator and constructor, the direct component adapter and Lean source in Node, strict TypeScript, pages, React and workers across Chromium, Firefox and WebKit. Result-only packages record explicit entry nonmeasurement. These test probes do not add counters to unmodified releases or change their installed support.

### Subtypes in owned records

Ordinary-source and independently reviewed npm packages accept the tested
acyclic owned record whose resource fields accompany a copied payload field of
type `{ count : Int // 0 ≤ count }`. JavaScript and TypeScript supply `count`
as a `bigint`; no proof object crosses the boundary. The tested exports borrow,
explicitly retain, or transfer the record. The exact Lean constructor selected
for each export checks the input before dispatch or ownership movement. A
rejected retain or transfer leaves the owner usable. A successful transfer
consumes only the selected owner; retained siblings remain usable. Results
expose the existing `bigint` payload without a proof field.

The [installed owned-Subtype checks](evidence/owned-subtype-javascript-acceptance-20261020.md)
reproduce the runtime and component archives, remove author and build sources,
install offline, and execute Node, strict TypeScript, static pages, React Strict
Mode and dedicated workers. Chromium, Firefox and WebKit each run every browser
profile three times while external requests are blocked, then dispose the
resource and close the component.

The [retain, transfer, and relocation checks](evidence/owned-subtype-javascript-transfer-acceptance-20261020.md)
repeat both author routes from a physically relocated installation and cover
borrowed aliases, explicit retention, transfer preflight, rejection recovery,
selective consumption, and disposal.

This acceptance is specific to borrowed, retained and transferred acyclic
owned records. Owned callbacks, recursive owned mirrors, generic records, and
non-JavaScript hosts require their own installed evidence.

### Subtypes in copied records

Node, browser pages, React and workers accept primitive-base Subtype fields
in the tested acyclic copied records and tagged variants. Use each primitive's
host representation with the generated fields or tags. The package selects the checked Lean constructor
at each input site, so two exports using the same record can normalize its
payload differently. Only the active variant case runs its constructors.
Rejected inputs remain unchanged and later valid calls still work.

Copied outputs project their existing Lean payloads. They do not select or run
an input constructor, and the caller neither supplies nor receives proof fields.
This also applies to a package that only returns these values.

The [installed nominal checks](evidence/nominal-subtype-npm-acceptance-20261011.md)
cover ordinary-source and reviewed packages on Node 22.23.2 with strict
TypeScript, including aliases, mixed `Fin` guards, repeated record fields, and
100-bit results. The [installed browser checks](evidence/nominal-subtype-browser-promotion-20261014.md)
add the same source routes and API modes in Chromium 151.0.7922.34, Firefox
153.0 and WebKit 26.5. They cover source-free page, React production/strict
and worker builds, missing-asset recovery, remounts, pending unmounts, worker
restarts, and disposal. Both component and shared-runtime archives reproduce
from independent author roots before offline installation.

The [Node checks](evidence/nominal-primitive-subtype-npm-20261014/index.json) and
[browser checks](evidence/nominal-primitive-subtype-browser-20261014/index.json)
cover all nineteen primitive bases in copied records and variants. Fields use
their ordinary host representations: `undefined` (`void`
in TypeScript) for `Unit`, `boolean` for `Bool`, `bigint` for `UInt64`, `Int64`,
`Nat` and `Int`, `string` for `String` and `Char`, and `Uint8Array` for
`ByteArray`. The remaining fixed-width integers, floats and wasm32 machine
words use `number`. Each input site keeps its selected constructor and
normalization. Results project existing Lean payloads without constructor
choices, including in result-only packages.

Both author routes reproduce packages from independent source trees, install
offline and replay Node and strict TypeScript callers after relocation. Browser
pages, React production/Strict Mode and dedicated workers run source-free
bundles in Chromium, Firefox and WebKit. They check missing-asset recovery,
React remounts and pending unmounts, and worker restart and disposal. The
[npm CI workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-npm.yml) and
[browser CI workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-browser.yml)
require both routes and API modes and retain the original package records.

For other targets, see the [per-language checks](reference/types.md#subtype-checks-across-nineteen-primitive-bases). These record and variant checks do not establish support for callback, owned, recursive, or dependent Subtypes.

The [hosted generic-Subtype matrix](evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

For the separate [synchronous IO package profile](#synchronous-lean-io), see
the [ordinary and reviewed npm install checks](evidence/javascript-wasm-sync-io-20261123.md).
They cover Node and Chromium; the cross-profile table below does not include
these local IO results.

### Type conversions

In the [interval example](#check-inputs-before-calling-a-function), `width` checks the endpoints and calculates the width in one call. Use `width.tryCreate` to check the input now and calculate later.

Profiles: Node JavaScript, TypeScript, Browser, React, Worker. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

Tested scope for Node JavaScript, TypeScript, Browser, React, Worker: [checked records](reference/type-evidence.md#checked-records-javascript-typescript), [Subtypes](reference/type-evidence.md#subtypes-javascript-typescript), [dependent signatures](reference/type-evidence.md#dependent-signatures-javascript-typescript), [explicit null](reference/type-evidence.md#explicit-null-javascript-typescript) and [proof erasure](reference/type-evidence.md#proof-erasure-javascript-typescript). Each linked block states the hosted acceptance and what remains outside it.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `undefined` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | The JavaScript value is undefined. Generated TypeScript uses void in every position. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `boolean` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `bigint` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `bigint` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `bigint` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact nonnegative bigint, including 16,385-bit samples; conversion budgets apply. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `bigint` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact signed bigint, including 16,385-bit samples; conversion budgets apply. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | IEEE binary32 projected as number; preserves NaN classification, infinities and signed zero. Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | IEEE binary64 projected as number; preserves NaN classification, infinities and signed zero. Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied UTF-8 text, including BOM, NUL and supplementary characters. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `Uint8Array` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied Uint8Array; no view into Lean memory. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `ReadonlyArray<T> (supported copied elements)` (input, result, field); `ReadonlyArray<T> (ordinary dense Array)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Dense data arrays, recursively; holes, accessors, extra properties and cycles reject. Record elements and nested byte buffers are independent copies. No Wasm views or disposal. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `{ readonly tag: "none" } \| { readonly tag: "some"; readonly value: T }` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact own tags preserve none, some Unit and every nested option. Null and omitted payloads reject. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `{ readonly ok: T } \| { readonly error: E }` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one own data property selects ok or error, including Unit payloads. IR arguments are [success, error]; a domain error returns a value. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `readonly [A, B] (nested binary products)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact dense ordinary arrays preserve two-element arity and source product nesting. Typed arrays, holes and flattened products reject. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `Named readonly interface; copied plain object` (input, result, field); `Named readonly interface (plain JavaScript object)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Node JavaScript / TypeScript: Encoding copies exactly the declared own data fields. Results own independent records, arrays and byte buffers. No disposal or Wasm memory access. Ordinary-source Node inputs/results/fields keep inherited parent subobjects in their declared named fields (for example toBase), with the parent's own record value nested inside. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Encoding copies exactly the declared own data fields. Results own independent records, arrays and byte buffers. No disposal or Wasm memory access. Browser / React / Worker: Encoding copies exactly the declared own data fields. Results own independent records, arrays and byte buffers. No disposal or Wasm memory access. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Named TypeScript alias with the target’s ordinary JavaScript value representation` (input, result, field); `Resolved target type with a named TypeScript alias` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Compiler-authenticated names, targets and chains. Runtime validation and copied ownership follow the target; no wrapper, coercion or loss of exact primitive semantics. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `Named readonly discriminated union: { kind: "caseName", ...fields }` (input, result, field); `Named tagged readonly union (plain JavaScript object)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact own data fields and a kind discriminator. Empty constructors remain distinct; Unit fields remain present. Return values are independent copies. Getters, inherited/extra/symbol fields, unknown constructors and malformed payloads reject. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `Ticket (LeanLease)` (input, result, callback input, callback result); `Bundle.primary: Ticket` (field) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Keep a Ticket alive with retain() and release each owned reference with dispose(). Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `Synchronous JavaScript function` (input); `Callable callback lease (LeanLease)` (result); `TariffInput.quote (callable) or Tariff.quote (callable lease)` (field); `Callable callback` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrowed until the outer call returns. A Promise result is rejected; the first thrown value is preserved. Pass a function matching the generated call signature. An exported callback lease also provides retain() and dispose(). Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `ReadonlyArray<T> (ordinary dense Array)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Preserve order, duplicates and every nesting level. Lists and Arrays remain distinct in the IR. Returned arrays and mutable payloads are independent copies. Dense own data elements only; holes, accessors, extra fields, typed arrays and cycles reject. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, not one UTF-16 code unit or one grapheme cluster. NUL and supplementary characters are preserved; empty strings, multiple scalars, unpaired surrogates and non-strings are rejected without coercion or normalization. TypeScript uses string with runtime validation. Exactly one Unicode scalar in a string; surrogates and multiple scalars reject. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 32-bit compiled Lean target, 0..4294967295. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Unsigned number in the range of the 32-bit compiled Lean target. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `number` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 32-bit compiled Lean target, -2147483648..2147483647. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Signed number in the range of the 32-bit compiled Lean target. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | Node JavaScript / TypeScript: `bigint checked as 0 <= value < n before Wasm dispatch` (input); `bigint checked as 0 <= value < n after Wasm return` (result); `bigint checked against the declared bound in copied fields and aliases` (field); `bigint checked against the declared bound in callback arguments` (callback input); `bigint checked against the declared bound in callback results` (callback result); `The target's Nat representation, checked against the copied field's declared Fin bound` (field); Browser / React / Worker: `bigint checked as 0 <= value < n before Wasm dispatch` (input); `bigint checked as 0 <= value < n after Wasm return` (result); `The target's Nat representation, checked against the copied field's declared Fin bound` (field); `bigint checked against the declared bound in callback arguments` (callback input); `bigint checked against the declared bound in callback results` (callback result); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Node JavaScript / TypeScript: The public value is bigint. JavaScript validates Nat and the strict upper bound before dispatch and after return; the compiled adapter entry independently fails a direct call with an out-of-bound input before the typed wrapper or source runs. Copied nominal fields keep their bigint representation. JavaScript and typed Lean constructors validate their bounds, including through container aliases and finite recursive values. Callback arguments and replies keep bigint leaves, including in copied fields, aliases and recursive values. JS validates both directions; compiled Lean independently checks host replies and closure inputs before constructing proof-carrying values. Callback errors unwind with valid typed recovery values and leave later calls usable. Use bigint leaves with the declared closed bound. Public JavaScript and raw compiled adapters reject invalid inputs, and later valid calls remain usable. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Reviewed R1 callback arguments and Lean-produced results; R2 additionally validates the npm-only Fin 3 host-produced reply. Strict TypeScript checks declarations; Node provides the runtime observations. Browser / React / Worker: The public value is bigint. JavaScript validates Nat and the strict upper bound before dispatch and after return; the compiled adapter entry independently fails a direct call with an out-of-bound input before the typed wrapper or source runs. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Ordinary callback arguments and results in the named browser profile, including host-produced Fin 3 and Fin 5 replies, returned closures, bound rejection, disposal and recovery through public and raw runtime calls. Use bigint leaves with the declared closed bound. Public JavaScript and raw compiled adapters reject invalid inputs, and later valid calls remain usable. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `host type of the declared primitive, checked by the compiled Lean constructor before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `host type of the declared primitive, projected from a proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `declared primitive's host value in copied record and variant fields across nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values validated by the selected constructor when passed to returned Lean closures` (callback input); `base values returned by host callbacks through withRecovery(callback, recovery) and validated by Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. [Tested scope](reference/type-evidence.md#subtypes-javascript-typescript) |
| `Checked records and closed Nat indices` | Node JavaScript / Browser / React / Worker: `Object with bigint and bigint[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Owned empty JavaScript Witness object; TypeScript exposes Readonly<Record<PropertyKey, never>>, Token keeps tag: undefined and Marker remains a distinct empty object; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Copied object with bigint and bigint[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Owned empty JavaScript Witness object; TypeScript exposes Readonly<Record<PropertyKey, never>>, Token keeps tag: undefined and Marker remains a distinct empty object; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Nested Packet object with bigint digit and word payload fields; no proof fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `proof-free JavaScript record objects validated by the selected constructors when passed to returned Lean closures; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `proof-free JavaScript record objects returned by host callbacks through withRecovery(callback, recovery); checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result); TypeScript: `Generated structural record type with bigint and bigint[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Owned empty JavaScript Witness object; TypeScript exposes Readonly<Record<PropertyKey, never>>, Token keeps tag: undefined and Marker remains a distinct empty object; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated structural record type with copied bigint and bigint[] fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Owned empty JavaScript Witness object; TypeScript exposes Readonly<Record<PropertyKey, never>>, Token keeps tag: undefined and Marker remains a distinct empty object; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Nested Packet object with bigint digit and word payload fields; no proof fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `proof-free JavaScript record objects validated by the selected constructors when passed to returned Lean closures; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `proof-free JavaScript record objects returned by host callbacks through withRecovery(callback, recovery); checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. [Tested scope](reference/type-evidence.md#checked-records-javascript-typescript) |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. [Tested scope](reference/type-evidence.md#dependent-signatures-javascript-typescript) |
| `Recursive copied structures` | `Named recursive readonly types; ordinary objects and arrays` (input, result, field); `Named recursive TypeScript types (finite plain objects and arrays)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Preserves constructor/field order, aliases and all copied containers. Shared subtrees copy independently; ancestor cycles reject. Output receipts require exact, disjoint, owned buffers. Invalid results or traps retire the shared runtime; bounded conversion failures recover. Callback and captured values preserve constructor identity, Option presence and independent mutable storage. Original exceptions survive cleanup. Borrowed host callbacks expire when the enclosing call returns; returned Lean functions own disposable leases. Cycles, invalid fields and over-budget values reject; native corruption retires the shared runtime. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | Node JavaScript / TypeScript: `Concrete function; named readonly interface per alias-named record` (signature); `Concrete reviewed function over named readonly interfaces and List/Option aliases` (signature); Browser / React / Worker: `Concrete function over named record, List and Option aliases` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Node JavaScript / TypeScript: Each configured type application becomes a distinct monomorphic export. The unspecialized Lean declaration is absent from the package. An alias-named instantiation is one monomorphic host record type per alias; no type argument crosses at runtime. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Reviewed packages select finite applications from the authored Binding IR. Reviewed generic records retain each alias's name and compiler-resolved origin. Call the generated concrete function with the named record, List or Option value; no runtime type argument crosses the boundary. Browser / React / Worker: Import a concrete export and pass the package's named record, List or Option value. Each alias keeps its descriptor identity; no runtime type argument crosses the boundary. Array fields keep their copied array representation. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | Node JavaScript / TypeScript: `Concrete host signature with no runtime type argument` (signature); Browser / React / Worker: `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Node JavaScript / TypeScript: Lean elaboration supplies configured type arguments. They have no host runtime representation and are not replaced with null or any. Reviewed record specializations fix the implicit type to a closed record or List/Option alias before compilation. Browser / React / Worker: Lean supplies the configured type argument before compilation. Call the concrete function with its value only, without a type token or placeholder. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | Node JavaScript / TypeScript: `Concrete host signature with the Lean-selected instance dictionary erased` (signature); Browser / React / Worker: `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Node JavaScript / TypeScript: Lean synthesizes the selected dictionary before compilation. The host receives the resulting concrete callable and cannot substitute a dictionary. Browser / React / Worker: Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. [Tested scope](reference/type-evidence.md#proof-erasure-javascript-typescript) |
| `Optional parameter with default` | `Optional argument with the Lean-declared default` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `null or T; Option remains a separately tagged none/some value` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. [Tested scope](reference/type-evidence.md#explicit-null-javascript-typescript) |
| `IO α` | `(box: Box) => Box` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Workshop.identity returns the same host object synchronously. An IO failure throws IOError. Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | `IterableIterator<number> (throws EIO_Pulls_checked)` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | The checked iterator factory throws EIO_Pulls_checked with a string payload on declared failure. Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | `EIO_Pulls_checked \| Step_Pulls_checked` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Catch the generated error class for the failing phase: factory or iterator step. Read its payload separately from successful values. Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | `Promise<Box> & { cancel(): boolean }` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Await Workshop.start for its result. Task failures reject the promise. Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | `Registered Box instance` (input, result, callback input); `Pair<Box>.lead and Pair<Box>.spare: Box` (field); `Box \| PromiseLike<Box>` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the Box constructor to withHosts. Methods and callbacks exchange instances of that class, not plain object copies. Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `Callable closure` (input, callback input, callback result); `Callable function with dispose(), disposed and Symbol.dispose` (result); `TariffInput.quote (callable) or Tariff.quote (callable lease)` (field) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | The generated interface specifies the arguments and result. Release a returned closure lease with dispose(). Explicitly leased Lean function. Aliases share disposal; active invocations retain their pin until return. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | `cancel(): boolean` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Call cancel on the pending task. The boolean reports the cancellation request; await settlement separately. Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | `IterableIterator<number> & { return(): IteratorResult<number> }` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pulls.sequence returns a synchronous iterator. Call return() when stopping early. Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | `AsyncIterableIterator<Box> & { return(value?: unknown): Promise<IteratorResult<Box>> }` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | open_cursor yields the registered Box instance. Await next() before pulling again; await return() to release a pending pull. Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Checked Subtypes

You pass the base value to a checked `Subtype` parameter: a `string`, `bigint`,
`number`, or `Uint8Array`, as specified by the generated declaration. You do not
construct a proof object. Compiled Lean runs the package author's selected
constructor before calling the export. Rejection throws; if the constructor
normalizes an accepted value, the export receives that normalized value.
Results expose the subtype's base value.

Use the same generated exports in Node, browser pages, React and workers.
There is no extra consumer-side validator to install. For a reviewed API,
the review selects each constructor and Lean Bridge checks it against fresh
Lean compilation. A publisher changing that choice can change the API's
accepted inputs and normalization.

[Installed reviewed browser checks](evidence/reviewed-subtype-browser-promotion-20261010.md)
cover top-level parameters and results over `String`, `Nat`, `Int`, `ByteArray`
and `UInt8`, including React lifecycle changes, worker restart, and missing-Wasm
recovery. Later structural checks add [containers](#subtypes-inside-containers) and
[record fields](#subtypes-in-copied-records). Retained or asynchronous refined callback signatures remain unsupported.

### Scalar package example

These mappings apply to the ordinary pure-function npm packages in Node.js, browsers, React, and workers. JavaScript and TypeScript use the same runtime values. `onboarding-small` uses `Nat`, `String`, and `Bool`; the [scalar reference](reference/types.md) covers the other supported exports.

| Lean type | JavaScript / TypeScript | Conversion rules |
| --- | --- | --- |
| `Unit` | `undefined` / `void` result | Pass `undefined` for a unit argument; no result value needs cleanup. |
| `Bool` | `boolean` | Pass `true` or `false`, not `0` or `1`. |
| `UInt8` | `number` | Integer from `0` through `255`. |
| `UInt16` | `number` | Integer from `0` through `65535`. |
| `UInt32` | `number` | Integer from `0` through `4294967295`. |
| `UInt64` | `bigint` | Integer from `0n` through `2n ** 64n - 1n`. |
| `Int8` | `number` | Integer from `-128` through `127`. |
| `Int16` | `number` | Integer from `-32768` through `32767`. |
| `Int32` | `number` | Integer from `-2147483648` through `2147483647`. |
| `Int64` | `bigint` | Integer from `-(2n ** 63n)` through `2n ** 63n - 1n`. |
| `USize` | `number` | Integer from `0` through `4294967295`. The compiled Lean target is wasm32, including on 64-bit Node and browser hosts. |
| `ISize` | `number` | Integer from `-2147483648` through `2147483647`. Inputs outside the compiled wasm32 range are rejected before narrowing. |
| `Nat` | `bigint` | Nonnegative arbitrary-precision integer. Use `42n`, not `42`. |
| `Int` | `bigint` | Arbitrary-precision integer of either sign. |
| `Float32` | `number` | Rounds to IEEE single precision; NaN, infinities, and negative zero are accepted. |
| `Float` | `number` | IEEE double precision; NaN, infinities, and negative zero are accepted. |
| `String` | `string` | Copied as UTF-8. Embedded NUL is allowed; unpaired UTF-16 surrogates are rejected. |
| `Char` | `string` | Exactly one Unicode scalar. Supplementary characters and NUL are allowed; empty strings, multiple scalars, and unpaired surrogates are rejected. |
| `ByteArray` | `Uint8Array` | Inputs and results are copied, not views into the Lean heap. |

The bindings validate integer types and ranges before calling Lean. Text, bytes, and arbitrary-precision integer payloads have a 16 MiB per-value copy limit. Use decimal strings when serializing `bigint` values to JSON; converting to `number` can lose precision.

The copied-value component path accepts primitives, concrete copied aliases, nested arrays and Lists, copied records, concrete tagged variants (including bounded recursive values), `Option`, `Except`, nested products, and synchronous functions with primitive or copied arguments and results. Copied values, callbacks, and returned functions can share one component. Resource-containing values use the [owned-value profile](#owned-resources-inside-structured-values). `IO` and `Task` exports are not part of this component path: they use the [synchronous IO](#synchronous-lean-io) and threaded-task packages described under [JavaScript](#javascript). Prepared profiles, including Alpha, have their own generated APIs. The [runtime reference](consumers.md) identifies those packages; a mapping in another profile does not add exports to this one.

### Nested arrays

An exported Lean function taking `Array (Array Nat)` accepts a JavaScript array
of arrays of `bigint`. Generated TypeScript uses
`ReadonlyArray<ReadonlyArray<bigint>>`. The same mapping applies recursively to
all nineteen primitive types, including `Uint8Array` for each `ByteArray` value.
Pass ordinary dense arrays for `Array`; typed arrays are only used for `ByteArray`.

Arrays and byte buffers are copied in both directions. Returned values share no
storage with inputs or the Lean heap and need no disposal. Holes, extra fields,
getters, cycles, and incorrectly typed elements are rejected. Limits are 32 container
levels and a cumulative 16 MiB of slot storage and copied payloads across all
arguments and the result. A result that exceeds the limit throws `RangeError`;
the runtime releases partial output and remains usable.

The installed-package checks cover ordinary Lean source and independently
reviewed IR in Node, strict TypeScript, browser pages, React and workers. See the
[array execution evidence](evidence/npm-arrays-20260920.md). Arrays can also contain
[copied records](#copied-records), options, results and products. Callables and
resources are not admitted as array elements.

### Lists

Lean `List α` uses an ordinary JavaScript array and TypeScript `ReadonlyArray<T>`.
Pass `[]` for the empty list. For `List Nat`, pass values such as `[0n, 42n]`.
The adapter preserves order, duplicates, and every nesting level. Lists can contain
all nineteen primitives, arrays, acyclic copied records, options, results, and products.
These values can also contain Lists.

Both `List α` and `Array α` use host arrays, but remain distinct in the package's
Binding IR. A reviewed contract must match the Lean declaration's constructor.
Consumers do not construct cons cells or handle Lean pointers. Returned arrays and
their copied contents own independent storage and need no disposal.

Lists share the copied-container rules above: dense own data elements, no typed
arrays, getters, extra properties or cycles, at most 32 nesting levels, and a
16 MiB copy budget across the call. Oversized results throw instead of returning
a truncated list. A valid call can follow a budget rejection.

[Installed List checks](evidence/npm-lists-20260920.md) cover both source paths in
Node, strict TypeScript, Chromium, Firefox and WebKit, including React and workers.
C and C++ also have [installed List adapters](evidence/native-lists-20260920.md),
as do [Python](evidence/python-lists-20260920.md) and
[Rust](evidence/rust-lists-20260920.md), plus
[C#](evidence/dotnet-lists-20260920.md) and
[Java/Kotlin](evidence/jvm-lists-20260920.md), along with
[Ruby](evidence/ruby-lists-20260921.md) and
[Perl](evidence/perl-lists-20260921.md) and
[native PHP](evidence/php-native-lists-20260921.md) and
[PHP-Wasm](evidence/php-wasm-lists-20260921.md) and
[WIT/WASI](evidence/wit-lists-20260921.md).
Lists cannot contain callbacks or resources. A component can export both copied
Lists and synchronous callbacks, including callbacks that take or return Lists.

### Copied records

Lean structures become named TypeScript interfaces with readonly fields and plain
JavaScript objects. Fields may contain any supported primitive, nested arrays and Lists,
options, results, products, copied variants, or other acyclic copied records. Empty and single-field
structures work too.

Pass every declared field as an own data property. Missing or extra fields,
getters, symbols, custom prototypes, and cycles are rejected; plain objects with
a null prototype are accepted. Returned records, arrays, and byte buffers own
independent copies and need no disposal.

The transport shares a 16 MiB budget across copied slots and payloads in all
arguments and the result, with at most 32 container levels. A result-budget
failure clears partial output and leaves the runtime usable. Lean-generated
constructors and field accessors handle the compiler's record representation.

Both source paths have [installed record checks](evidence/npm-records-20260920.md)
in Node, strict TypeScript and three browser engines, including React and workers.
Closed generic records use the named specializations below. Node's inherited-record
mapping has separate installed checks below. Dependent checked records have
hosted acceptance for top-level parameters and results; see [type conversions](#type-conversions). Recursive copies use the graph transport described below.
Records cannot contain callbacks or resources. A component can export both copied
records and synchronous callbacks with copied record arguments and results.

### Named generic specializations

Import the concrete functions and record types the package exports. The author
selects the Lean type arguments before compilation, so you pass ordinary values
without a runtime type argument. A named `Box Nat` instantiation, for example,
uses an object such as `{ value: 3n, count: 1n }`. Its `Box String` counterpart
uses a string for `value`. Each alias keeps its own name in the package descriptor.

The [hosted Node and TypeScript checks](evidence/generic-record-npm-hosted-20261008/receipt.json)
cover direct record exports and nine configured functions over record, List and
Option aliases in two namespaces. Two author builds reproduce the archives. The
harness deletes both author roots and build staging before offline installation,
then runs Node without compilers on its PATH. Strict TypeScript checks the
installed declarations with `skipLibCheck` disabled. The direct and specialized
consumers pass 1010 and 1019 checks, respectively, including recovery after
invalid inputs. This record fixture has an implicit type argument, but no
instance dictionary.

The [installed browser checks](evidence/generic-record-browser-20261008/receipt.json)
cover nine configured specializations over named records, separate namespaces,
List aliases, and Option aliases, plus records with Array fields. The same
installed npm package runs in browser pages, React effects and dedicated workers
in Chromium, Firefox and WebKit. React runs in both production and Strict Mode;
the checks also exercise worker disposal and recovery after an asset-load failure.

This browser evidence covers ordinary Lean-source packages and implicit type
arguments. It does not establish instance-dictionary specialization or reviewed-IR
browser packages. The hosted Node record checks above supply the source-deletion
and compiler-free evidence that the [earlier local run](evidence/generic-record-specializations-20261007.md)
did not establish.

Reviewed packages also expose named generic records and concrete functions over
record, List and Option aliases. Import the generated interfaces and functions;
pass ordinary values without type tokens. Interfaces with identical fields remain
structurally assignable in TypeScript, even when their Lean aliases have different
names. The [reviewed package checks](evidence/reviewed-instantiations-20261008/receipt.json)
exercise both direct record exports and nine composed specializations in Node and
strict TypeScript after deleting the author sources and builds. These checks do
not establish reviewed-browser execution or instance dictionaries over the records.

The browser inventory's reproduction command is reconstructed from its fixture
and configuration. Its original queue records times and result, not that command.

### Inherited records in Node

Pass the parent as a nested object under its generated field name, such as `toBase`.
For the installed `GenericInheritance` fixture, the package's `grow` function takes:

```javascript
const grown = api.grow({ toBase: { base: 4n }, child: 7n });
// grown is { toBase: { base: 5n }, child: 14n }.
```

Here `api` is the imported package namespace. Its generated `NatChild` interface
names `toBase: NatBase` and `child: bigint`. Keep the parent object intact; a flattened
`{ base: 4n, child: 7n }` input rejects. Results contain independent copies and need
no disposal. Phantom type arguments add no runtime fields.

The [installed inheritance checks](evidence/inherited-records-20261008/receipt.json)
cover three direct exports over closed aliases with universe and phantom arguments.
Node performs 1005 checks and 1006 rejections; strict TypeScript checks the installed
declarations with `skipLibCheck: false`. Two builds reproduce the package archives;
installation runs offline after deleting the author sources and builds. These are
ordinary-source Node checks, not browser, React, worker, reviewed-inheritance or
configured function-specialization acceptance.

### Checked records and fixed indices

A checked record is an object containing its runtime fields. `Interval` accepts `{ lo: 2n, hi: 5n }`; `Sized 3` accepts `{ data: [1n, 2n, 3n] }`; `Bounded 0 101` accepts `{ value: 75n }`. The package's TypeScript declarations name these structural record types. Do not add proof fields or pass numbers where the declaration requires `bigint`.

The package runs the safe Lean constructor selected for that input site. It checks predicates and fixed lengths before the Lean function runs. A constructor can normalize its copy, such as sorting an array, without changing your object. Results contain copied payload fields from a record Lean has already constructed. A result-only package works without an input constructor.

The [installed browser checks](evidence/checked-record-browser-promotion-20261011.md) cover ordinary and independently reviewed packages in Node, browser pages, React, and workers across Chromium, Firefox, and WebKit. Both source routes also pass as standalone result-only packages. Strict TypeScript uses `skipLibCheck: false`; the installed Node tree is moved and tested again with the same callers. Browser checks cover remounts, worker restarts, failed-asset recovery, and unmounting while loading. The [earlier Node evidence](evidence/checked-records-20261008/receipt.json) remains available separately.

The [hosted value-index archive](evidence/checked-record-value-index-browser-promotion-20261019.md) extends those top-level parameter and result cells to closed `Bool`, `String`, and `Nat` indices on both source routes. Indices remain compile-time metadata: pass only the declared payload fields. The retained packages cover both booleans, `"ab"`, the empty string, `"λ🌱"`, zero, and `340282366920938463463374607431768211457`. Full packages contain checked inputs and proof-free results; standalone result-only packages expose the same eight result producers without input-constructor metadata. Open or opaque indices, noncanonical spellings, malformed Unicode scalar text, changed index kinds, and omitted or changed reviewed instantiations are rejected. The required [workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/checked-record-value-index-browser.yml) rebuilds ordinary/reviewed full and result-only packages and runs Node, strict TypeScript, Chromium, Firefox, and WebKit page, React, and worker consumers on its weekly default-branch slot or manual dispatch.

The [nested checked-record archive](evidence/nested-checked-record-browser-20261016/index.json) extends both author routes through direct and repeated parameters, `Array`, `List`, `Option`, products, `Except`, an enclosing record field, an active variant field, and constructor-free `Array` and `Option` results. Its `Packet` object has `digit: bigint` for `Fin 10` and `word: bigint` for a checked `Nat` subtype. Each input site retains its own `Packet` and nested `word` constructor, including normalizing choices. All four full/result-only selections reproduce both npm archives, install offline after author removal, replay after relocation, and run in Node, strict TypeScript, pages, React, and workers. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-browser.yml) rebuilds that matrix.

The npm mapping is established for those exact acyclic shapes. [Inherited checked-record acceptance](evidence/inherited-checked-record-promotion-20261018.md) separately covers the tested proof-free `Span → Ticket → Stamped` chain. Other index kinds inside nested, inherited, or recursive checked-record shapes; generic recursive records; value-carrying receiver-dependent fields; open dependent or zero-payload records; and owned positions remain unverified. Every other consumer profile has its own installed archive for the same tested copied boundary; no host's evidence is borrowed for npm. The [cross-target author guide](lean/existing-package.md#export-a-record-with-proof-fields) links each archive and keeps their runtime-specific limits separate.

The [recursive checked-record acceptance](evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in Node, strict TypeScript, pages, React and workers on both source routes. The retained full and result-only packages preserve aliases, `Array` and `Option` carriers, and active branches; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free copied results. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned positions, retained identity, and cyclic host objects remain separate work.

### Checked records across callback boundaries

Synchronous callbacks use the same proof-free objects and generated TypeScript
types. Wrap a host callback whose result contains a checked record with
`withRecovery(callback, value)`. The recovery has the callback's exact result
shape and is validated before Lean or the callback runs. Lean applies the
selected nested-field and record constructors to the actual reply. A rejected
reply preserves the first error, suppresses later callbacks in that call, and
leaves later calls usable; the recovery is never successful output.

Records Lean supplies to a host callback, or returns from a leased Lean
closure, contain payload fields only. A returned closure validates
host-supplied checked-record arguments before its body. The tested option,
result and array containers retain that direction, and `Weighted` runs its
selected positive-`Nat` field constructor before its record constructor.

The [hosted callback checked-record matrix](evidence/callback-checked-record-promotion-20261023.md)
covers ordinary-source and independently reviewed Node JavaScript, strict
TypeScript, browser-page, React, and worker packages in Chromium, Firefox and
WebKit. Retained or asynchronous checked-record callbacks remain separate work.
[Owned checked records](#owned-checked-records) have separate acceptance.

### Tagged variants

Lean's concrete inductive sums become plain objects with a `kind`
discriminator and the selected constructor's fields:

```ts
type Signal =
  | { readonly kind: "idle" }
  | { readonly kind: "marker"; readonly value: void }
  | { readonly kind: "data"; readonly count: number; readonly label: string };

const input: Signal = { kind: "data", count: 42, label: "ready" };
```

Generated packages supply their own named types. Switch on `kind` to narrow a
result. Empty constructors retain distinct names; an explicit Unit field must
be present with value `undefined`. Extra fields, inherited fields, getters, and
unknown constructor names reject. Returned objects and buffers are independent
copies and need no disposal.

Variants compose with records, arrays, Lists, options, results, and products.
The same copied-value budgets apply. `kind` is reserved for the discriminator.
Generic, indexed, proof-bearing, and identity-bearing variants remain
unsupported by this npm profile. Both source paths have
[installed variant checks](evidence/npm-variants-20260921.md) across Node,
TypeScript, browsers, React and workers.

### Named aliases

Concrete Lean aliases become exported TypeScript aliases. Their values use the
target type's normal JavaScript representation:

```lean
abbrev Count := UInt32
abbrev Counts := List Count
def increment (value : Count) : Count := value + 1
```

The generated package exports `type Count = number` and
`type Counts = ReadonlyArray<Count>` when those aliases appear in its public API.
Call `increment(41)` with no wrapper or conversion function. Runtime validation
still checks the UInt32 range. Aliases can target copied records, variants,
arrays, Lists, options, results and products, and can reference other aliases.
Returned objects and buffers remain independent copies.

Both `abbrev` and concrete type-valued `def` declarations retain their source
names and targets. Reviewed IR must match them, even when two aliases have the
same underlying primitive. Long alias chains use a finite type graph and add no
value depth. Generic aliases and aliases containing callbacks
or resources need further adapter work. The
[installed alias checks](evidence/npm-aliases-20260921.md) cover both source paths
in Node, TypeScript and all three browser engines, including React and workers.

### Recursive values

Recursive Lean types produce named recursive TypeScript types. Use ordinary
objects and arrays, with the same constructor names and fields as Lean:

```lean
inductive Tree where
  | leaf (value : Nat)
  | branch (children : List Tree)

def echo (value : Tree) : Tree := value
```

```ts
type Tree =
  | { readonly kind: "leaf"; readonly value: bigint }
  | { readonly kind: "branch"; readonly children: ReadonlyArray<Tree> };

const tree: Tree = {
  kind: "branch",
  children: [{ kind: "leaf", value: 42n }],
};
```

The generated package supplies `Tree`; callers do not recreate it. Mutually
recursive types, copied record wrappers, aliases, arrays, Lists, options,
results, and products compose. Shared subtrees return as independent copies.
Host cycles reject, including cycles across two different nominal types.

Graph-backed calls allow 128 value edges and 262,144 value slots. They share a
16 MiB copied-slot and payload budget across all arguments and the result.
These limits exclude Lean's working memory. Oversized results fail without
returning a prefix, and the runtime remains usable. Malformed native results
or traps retire the shared runtime. Native allocation receipts provide cleanup
without following returned pointers.

Both author paths have [installed recursive checks](evidence/npm-recursive-20260922.md)
in Node, strict TypeScript, Chromium, Firefox and WebKit, including React and
workers. All seventeen consumer profiles support recursive copied values in
ordinary inputs, results, and fields. npm also supports recursive values in
[callbacks and returned functions](#structured-callbacks).

### Options, results, and products

`Option α` uses `{ tag: "none" }` or `{ tag: "some", value: T }`.
`some ()` retains its `value: undefined` property. Nested options keep every tag:
`none`, `some none`, and `some (some ())` are three distinct values.

`Except ε α` uses `{ ok: T }` for success or `{ error: E }` for failure.
Pass exactly one branch as an own data property, even when its payload is Unit.
An error branch is a returned value, not a JavaScript exception. The generated
TypeScript declarations narrow on `tag` or on `"ok" in result`.

`α × β` uses a two-element ordinary array and a readonly TypeScript tuple.
Products keep their Lean nesting: `(UInt32 × String) × Bool` becomes
`readonly [readonly [number, string], boolean]`, not a flat three-element array.

These values can nest with arrays, Lists, and acyclic records. They are copied, need no
disposal, and share the 32-container-depth and cumulative 16 MiB copy limits.
Missing or extra properties, accessors, sparse tuples, and invalid tags fail
before Lean runs. Plain and null-prototype objects are accepted for tagged values.
See the [installed compound checks](evidence/npm-compounds-20260920.md) for both
source paths in Node, strict TypeScript and Chromium, Firefox and WebKit pages,
React, and workers. Native and PHP-Wasm profiles also support these constructors;
their consumer guides describe the host representations.

### Validate numeric inputs

The installed Wasm runtime preserves arbitrary-precision `Nat` values as nonnegative `bigint`. The acceptance checks include values beyond `2^64` and 4,096-bit integers.

For user-entered text, save this validator as `input.ts` in the TypeScript application:

```ts file=typescript/input.ts
/**
 * Validate user input before calling the installed Lean component.
 *
 * @file
 */
import { add } from "onboarding-small";

/** Parse nonnegative decimal inputs without narrowing Lean natural numbers. */
export function addInput(leftText: string, rightText: string): bigint
{
	if(!/^\d+$/.test(leftText) || !/^\d+$/.test(rightText))
	{
		throw new RangeError("Enter nonnegative whole numbers.");
	}
	const left = BigInt(leftText);
	const right = BigInt(rightText);
	return add(left, right);
}
```

Invalid text throws `RangeError` before invoking Lean. The sum has no fixed-width integer bound; the runtime's copy limit still applies. The React and worker example applies the same text checks in its shared `lean.ts` helper. Use `sum.toString()` for display or JSON.

## Use the package in a browser

The browser uses the same imports as Node.js. If your package has a [checked entry](#check-inputs-before-calling-a-function), keep its tokens on the page that created them. For example, save the endpoints of an interval in browser storage and check them again after a reload. Saving the token itself won’t preserve the check.

Create a separate application directory:

```sh
mkdir lean-browser-example
cd lean-browser-example
```

Save `package.json`:

```json file=browser/package.json
{
  "name": "lean-browser-guide",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "vite build",
    "preview": "vite preview --host 127.0.0.1"
  },
  "devDependencies": { "vite": "8.2.1" }
}
```

Run the [registry](#install-from-a-registry) or [archive](#install-the-exact-archives) installation command, then add these files.

`index.html`:

```html file=browser/index.html
<!doctype html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lean browser example</title></head>
  <body>
    <h1>Call a Lean package</h1>
    <output id="result" role="status">Loading Lean component...</output>
    <script type="module" src="./main.js"></script>
  </body>
</html>
```

`main.js`:

```js file=browser/main.js
/**
 * Display a result from the installed Lean component.
 *
 * @file
 */
const output = document.querySelector("#result");
try
{
	const { add, isEmpty } = await import("onboarding-small");
	const sum = add(20n, 22n);
	const empty = isEmpty("");
	if(sum !== 42n || !empty) throw new Error("Unexpected Lean result");
	output.textContent = `Sum: ${sum}. Empty string: ${empty}.`;
	output.dataset.status = "ready";
} catch(error)
{
	output.textContent = `Could not load Lean: ${String(error)}`;
	output.dataset.status = "error";
}
```

The dynamic import lets the page display loading and failure states. Package initialization is asynchronous; exported calls are synchronous after it resolves.

`vite.config.js`:

```js file=browser/vite.config.js
/**
 * Keep the compiled runtime and component assets under the deployment prefix.
 *
 * @file
 */
import { defineConfig } from "vite";

export default defineConfig({
	base: "/consumer-example/"
	, build: { target: "esnext", assetsInlineLimit: 0 }
});
```

```sh
npm run dev
```

Open the printed local URL at `/consumer-example/`. The page displays `Sum: 42. Empty string: true.`

### Build and serve browser assets

For either the plain browser application or the React application below:

```sh
npm run build
npm run preview
```

Deploy the whole `dist` directory, including its generated binary assets. Set Vite's `base` to the deployed prefix, including a GitHub project Pages prefix when applicable. The server should return `.wasm` files as `application/wasm`. Load the page through HTTP, not a `file:` URL.

If you know every Lean package the production app will load, including lazy imports, we strongly recommend [specializing the shared runtime](concepts/shared-runtime.md#specialize-a-browser-build). This optional Vite build step reduces the first download. Keep the default runtime if the app can discover new packages after deployment.

## React

The checked-in React application includes editable inputs, mount/unmount controls, loading and error states, and a module-worker example. It pins React, Vite, and TypeScript.

Set the checkout path, then copy the complete fixture into a new application directory:

```sh
export LEAN_BRIDGE_CHECKOUT=/absolute/path/to/lean-bridge
mkdir lean-react-example
cp -R "$LEAN_BRIDGE_CHECKOUT/tests/fixtures/component-consumer/." lean-react-example/
cd lean-react-example
```

Run the [registry](#install-from-a-registry) or [archive](#install-the-exact-archives) installation command, then `npm run dev`. Open the printed URL at `/consumer-example/`. The initial result is `Sum: 42. Empty string: true.` Change the numbers or text and click Calculate. Unmount removes the result component; Mount restores it using the same loaded package.

The copied application imports the installed public package. It needs no compiler, repository runtime module, private symbol, or hand-written binary loader.

### Load from an effect

A dynamic import allows the component to display loading and failure states. This effect skips the state update if its owner has already unmounted:

```tsx
import { useEffect, useState } from "react";

export function LeanSum() {
  const [message, setMessage] = useState("Loading Lean component...");

  useEffect(() => {
    let active = true;
    import("onboarding-small").then(api => {
      if (!active) return;
      setMessage(`Sum: ${api.add(20n, 22n)}`);
    }).catch(error => {
      if (active) setMessage(`Could not load Lean: ${String(error)}`);
    });
    return () => { active = false; };
  }, []);

  return <p role="status">{message}</p>;
}
```

React development StrictMode runs an extra effect setup and cleanup. ESM shares the import across those effects; the retired effect skips its update. The cleanup flag does not cancel initialization or a synchronous Lean call. The runtime remains available to other consumers in the page.

If an effect creates a ticket or another resource, release it with `dispose()` in that effect’s cleanup. For example, when a user edits a form, a result for the old inputs might arrive after the new ones. Ignore that result and release its ticket. Calling `close()` instead can shut down a component that another part of the page still uses.

For a threaded package, a task *can* be canceled. Keep its original return
value in a ref before awaiting it; the promise returned by `.then()` is not
the cancelable handle. If the component owns the work, call `cancel()` from
effect cleanup and handle the task's `operation-cancelled` rejection. Other
components can keep using the shared runtime. Breaking out of `for await`
closes that async iterator, not the whole binding.
The [mounted Workshop example](../tests/fixtures/javascript-threaded-host/react-delivery.mjs)
exercises both operations through button clicks and unmount.

For editable inputs, validate the [numeric range](#validate-numeric-inputs) and include submitted input in the effect's dependency list. Keep browser-only computation in the effect instead of importing it from a server-rendered module.

### Configure the React build

The copied fixture includes this Vite configuration, which retains both binaries and emits module workers:

```ts
/**
 * Keep the runtime and component as explicit browser assets, including workers.
 *
 * @file
 */

import { defineConfig } from "vite";

export default defineConfig({
	base: "/consumer-example/"
	, build: { target: "esnext", assetsInlineLimit: 0 }
	, worker: { format: "es" }
});
```

Use the shared [build and deployment steps](#build-and-serve-browser-assets). This fixture's build also type-checks the main-thread and worker programs separately.

## Browser workers

The React application's Start worker button sends its current inputs to `lean-worker.ts`. A module worker runs calls on its own JavaScript thread and loads its own runtime. It shares neither component objects nor runtime memory with the page.

The addition example demonstrates loading and ownership. Worker startup costs more than this single addition; use a worker when computation would delay page interaction.

### Send inputs and return results

The worker source uses the fixture's local `lean.ts` helper to load the installed public API and validate inputs:

```ts
/**
 * Execute the same installed component in a separate JavaScript realm.
 *
 * @file
 */

import { calculate, loadLean } from "./lean";
import type { Inputs } from "./lean";

self.addEventListener("message", async (event: MessageEvent<Inputs>) => {
	try
	{
		const api = await loadLean();
		self.postMessage({ ok: true, result: calculate(api, event.data) });
	}
	catch(error)
	{ self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) }); }
});
```

[`lean.ts`](../tests/fixtures/component-consumer/lean.ts) imports `onboarding-small` and returns `{ sum: string, empty: boolean }`. The page sends `{ left: "20", right: "22", text: "" }`. Decimal strings also work with JSON; browser `postMessage` itself can copy `bigint` through structured cloning.

Create the worker through a source-relative URL so Vite discovers and bundles it:

```ts
const worker = new Worker(new URL("./lean-worker.ts", import.meta.url), {
  type: "module",
});

worker.onmessage = event => {
  if (event.data.ok) console.log(event.data.result);
  else console.error(event.data.error);
};
worker.onerror = event => console.error(event.message);
worker.postMessage({ left: "20", right: "22", text: "" });
```

This example installs the message listener *before* loading Lean, so the page can post immediately. If you use static imports that await runtime startup, have the worker send a `ready` message after installing its listener; send the first request in response. A worker's constructor returning does not mean the application handler is ready.

Send the data you want to check, not a checked token. For instance, send `{ lo: 3n, hi: 10n }` and call `width.create` inside the worker. A structured clone of a token loses its identity. A live resource such as a ticket belongs to the runtime that created it. Send the fields needed to create a new ticket instead, and dispose of it in the worker.

### Terminate the worker with its owner

In React, create the worker inside an effect and terminate it during cleanup:

```tsx
useEffect(() => {
  const worker = new Worker(new URL("./lean-worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = event => setResult(event.data);
  worker.onerror = event => setResult({ ok: false, error: event.message });
  worker.postMessage(input);
  return () => {
    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
  };
}, [input]);
```

Termination stops that worker without waiting for its current computation and discards its runtime. Other workers and the page continue independently. A string or Boolean result needs no additional disposal.

The runnable fixture creates a new worker for each submitted input, so a retired worker cannot publish a result for newer input. For a long-lived worker handling overlapping requests, include a request ID and match replies before applying them. Terminate the worker when its application owner finishes.

## Diagnose an install or call failure

| Symptom | Action |
| --- | --- |
| npm fetches `@lean-bridge/runtime` | Install both verified archives together and compare their versions with the receipt. |
| TypeScript rejects a numeric argument | Use `bigint` instead of casting away the generated type check. |
| `JSON.stringify` rejects the result | Convert the `bigint` to a string first. |
| `Unsupported component private ABI` | Rebuild the component and use its exact runtime dependency. |
| Browser import fails | Inspect component and runtime requests in the network panel. |
| Assets return 404 after deployment | Match Vite's `base` to the deployment prefix and upload the complete `dist` directory. |
| A corrected asset still fails to load | Reload the page; failed ESM initialization can remain cached in that page. |
| A component leaves while loading | Ignore its pending result in effect cleanup, or terminate its worker when the work should stop. |

### Do I manage the shared runtime?

No. The component declares its exact runtime dependency, npm resolves it, and the generated import initializes it. Application code imports only the component's public API.

The local archive recipe supplies the runtime tarball alongside the component because that handoff does not depend on a registry copy. Both go through one install command; the application code stays the same.

[Combine Lean packages](concepts/shared-runtime.md) explains compatible runtime sharing and separate worker instances. [Types and values](reference/types.md) and [Ownership and cleanup](concepts/ownership.md) cover the call boundary.

## Owned checked records

[Hosted owned checked-record acceptance](evidence/owned-checked-record-promotion-20261026-aligned.md) covers Node JavaScript, TypeScript, browser pages, React and dedicated workers on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the JavaScript and TypeScript build-and-publish guide](publish/npm.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](lean/existing-package.md).

### Check the author's exact package

Repository checks live in [Contributing](contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](publish/npm.md).
