# Roadmap

Lean Bridge turns a Lean library into packages you can install with familiar tools. The next release review covers the generated APIs, build reproducibility, runtime costs, and cleanup after interrupted calls.

## Available today

Library authors can [adapt a Lean library](lean/existing-package.md) and [build packages for other languages](publishing.md). Application developers can [install a prepared release](consume/receive-package.md) without installing Lean.

The [interactive demos](../demos/) use generated npm packages. The [adoption guide](concepts/adoption.md) shows three ways to use them:

- Replace a calculation. Split a coupon and try a partial return in the [checkout](../demos/lean-discount/), or inspect an install order in the [dependency editor](../demos/lean-topological-sort/).
- Keep your current implementation. The [checkout comparison](../demos/lean-discount/differential/README.md) installs the Lean reference only during development and saves a small replay when the results disagree.
- Check another solver’s answer. The [gate assignment demo](../demos/lean-matching/) checks a proposed assignment and a certificate that no larger assignment exists.

The project has tested the release archives in clean applications across 17 language and runtime configurations. The [cross-language test plan](architecture/cross-language-authoring.md) lists the checks for each family of Lean types.

## Recursive generics, dictionaries and Views

On 30 December 2026, Sean approved the [type identity design](architecture/cross-language-authoring.md#portable-type-identity)
and implementation plan. On Linux x86-64, local builds passed copy,
dictionary, and live View checks in Node.js, strict TypeScript, C11,
C++20, Rust, Python, Ruby, Perl, .NET, Java, Kotlin, and WIT/WASI through
Wasmtime. These experiments leave existing release APIs and installation instructions unchanged.

The installed Wasm package passed the recursive tree and dictionary
tests in a browser page, a React component, and a dedicated worker.
Chromium, Firefox, and WebKit ran both authoring routes. The installation
review tracks copies, dictionaries, and live Views separately for each of
17 profiles on two authoring routes. All 102 entries now have passing
installed examples. The wider review of failure recovery, memory use,
and performance remains open.

For a React list of 128 leaves, 18 sessions checked 16,200 DOM updates.
Borrowing a child had the lowest median time for one item. Taking a
snapshot had the lowest median for 16 and 128 items in every browser
and route. The measurements end when React commits the DOM change.
They exclude layout and paint.

A second Ruby and Perl study checked 108 timing processes and 36
lifecycle processes. Borrowing won every single-leaf comparison.
One snapshot won all 36 Ruby scans and 65 of 72 Perl scans. A copy
won the other seven. The independent replay also passed the checks,
with 68 Perl scans favoring a snapshot. These results describe the
tested workloads. Application budgets remain open.

The [View objects guide](concepts/ownership.md#view-objects) explains
when a child expires, how to retain it, and when to take a snapshot.

### Scoped Views in JavaScript and TypeScript

The [Ticket and YAML examples](concepts/ownership.md#borrow-a-child-view)
share lifetime checks for borrowed children. Callers can reuse a child,
retain it independently, or copy its data.

For eight reads of one Ticket, the [local comparisons](../demos/ticket-views/README.md#local-measurements)
measured median speedups of 2.67–2.80× in Node and 2.00–3.00× in Chromium,
Firefox, and WebKit when callers reused the child. For a 32-key YAML
mapping, a View was faster for one key and a copy was faster for all 32.

A separate Linux experiment generated live operations for seven selected
results. When a caller closed the parent, borrowed children expired and
retained children stayed usable. Rejected edits preserved the original.
The [ownership guide](concepts/ownership.md#when-to-copy-a-collection)
compares reading a single child with taking a snapshot of the whole tree.

### Installed Node.js and TypeScript clients

For both routes, the Node.js client and the independently compiled
strict TypeScript client ran the copy, dictionary, and View suites in
both import orders. Each installation moved before the tests ran.
Each client could still use the 26 original copy operations. TypeScript
rejected 35 invalid uses across the three suites.

With a 128-leaf tree already in Lean, borrowing a child had the lowest
median for reading the last leaf. Taking one snapshot had the lowest
median for a full scan. The timings include closing borrowed children.
The measurements tracked the Node.js process and the separate View
process through shutdown.

### Generated browser companions

The browser experiment generated JavaScript and TypeScript interfaces from
the installed Wasm packages. Both ordinary exports and independently
reviewed interfaces passed the same checks in all three engines. Each run
included 63 successful checks and 79 expected rejections.

When a React component remounted before a worker replied, the client
discarded the delayed response. After a timeout retired the worker and
its handles, a replacement worker returned the expected value.
The [ownership guide](concepts/ownership.md#keep-a-view-in-its-worker)
explains how cancellation and cleanup work.

### Installed browser package

The [browser View example](concepts/ownership.md#browser-view-sessions)
reads a child from a recursive tree. The installed npm package runs
the Lean code in WebAssembly. Each authoring route produced identical
archives in two clean builds.

Each page, React component, and worker tested 26 copy operations,
5 dictionary operations, and 7 live View sites. Each run ended with
zero live handles and no outstanding copy allocations. All three
engines refused an altered Wasm file before initialization.

The React test closed the old session on remount and rendered only the
current result. The worker test sent a snapshot to the page, terminated
the worker with an open root, and ran the suites in a new worker.
Browser reflection can invoke Proxy traps. Use plain records and arrays
for dictionary inputs.

For a scan of 128 leaves, moving the same child reads from 128 serial
requests into one worker request reduced the median in all six tests.
Taking a single snapshot was faster still. These are local observations.

### Native installation checks

The C, C++, and Rust callers exercised 26 copy operations, the selected
dictionary conversions, and seven live View operations. Each program
loaded the copy and View libraries in both orders. In each run the two
libraries shared one Lean runtime. Both ordinary exports and reviewed
interfaces passed these checks on Linux x86-64.

The [ownership guide](concepts/ownership.md#native-view-lifetimes)
shows when a child needs its own owner. The review also tracks recovery from faults,
cleanup, and performance for each host.

### Installed Python wheels

Two clean builds of each authoring route produced identical wheels for
that route. After removing the build directories, the installer placed
the wheels in isolated environments and moved each environment before
running the client. CPython 3.11.16 and 3.12.14 each passed 895 checks
per route and library order on Linux x86-64. The client used glibc 2.39.
A separate run on glibc 2.36 was diagnostic. The [Python release guide](consume/python.md)
still requires glibc 2.38 or newer.

The client exercised 26 copies, 5 dictionary operations, and 7 live View
sites. Closing a root invalidated its borrowed children. Retained children
survived, and a callback could raise an exception without leaving a View
pinned. The [ownership guide](concepts/ownership.md#python-view-sessions)
covers cleanup and thread restrictions in these experimental wheels.

### Installed Ruby and Perl packages

The [Ruby gem](concepts/ownership.md#ruby-view-sessions) passed 2,323
checks per route and library order on Ruby 3.3.12 and 3.1.2. Its Fiddle
binding depends on the Linux x86-64 calling convention for View tokens.
The gem keeps the libraries loaded. In the original shutdown test, all
600 processes using the gem exited normally. In a control that unloaded
the libraries, 112 of 600 processes ended with a signal.

The [Perl distribution](concepts/ownership.md#perl-view-sessions)
passed 493 checks per route and library order on threaded and unthreaded
builds of Perl 5.36.3 and 5.38.2. Those versions are compatibility test
targets. The installer compiled the XS adapter against each interpreter,
removed the build tree, and moved the installation before running the
client. A separate shutdown test verified that calling `exit` inside
a visit callback left the session free to close.

Both packages use the installed Linux SDK. Each exercised 26 copy
operations, 5 dictionary operations, and 7 live View sites.

### Installed .NET, Java, and Kotlin packages

Separate C#, Java, and Kotlin callers exercised 26 copy operations,
5 dictionary operations, and 7 live View sites on both authoring routes.
Each caller ran with both library load orders on Linux x86-64.

The .NET 8 caller restored its package from a local NuGet feed and
passed 2,247 checks per route and order. The Java 22 and Kotlin 2.2.0
callers each installed the same route's JAR in a fresh Maven repository.
After the repository moved, Java passed 116 checks and Kotlin passed 124
before warmup. Both rejected an SDK from the other route.

The [managed View examples](concepts/ownership.md#managed-view-sessions)
show how to close a handle on the thread that opened it. Each caller
caught an exception inside a visit, let Lean unpin the View, and then
raised the same exception again.

### WIT and Wasmtime

The installed WIT/WASI component uses native Lean imports on Linux x86-64.
With Wasmtime 42.0.1, both routes passed 3,905 checks per library order
across four callers. Before calling Lean, the host rejected invalid
indices, cycles, and rows that no path from the root could reach. Two
references to the same valid child produced independent copies.

A [Wasmtime session](concepts/ownership.md#wasmtime-sessions) keeps the
compiled component and creates a fresh store for each call. The tests
checked that successful calls reset temporary memory and that a trapped
call left the next store usable. These results cover the local embedding.
A standalone WASI command would need its own implementation and tests.

### Implementation milestones

A tree can contain an `Entries Tree` field. The compiler has to recognize
the same tree when it follows that field. Whether callers can look up its
entries by key depends on a separate choice by the author.

| Milestone | Status | Evidence and remaining work |
| --- | --- | --- |
| M1. Record compatibility | Passed | Existing clients ran against the rebuilt baseline from a new installation directory. |
| M2. Identify concrete Lean types | Passed | The experimental checker represented 18 of 23 declarations and rejected 5. It distinguishes `Chain Nat` from `Chain String` and rejects unbounded growth. |
| M3. Preserve public names | Passed | Ordinary and reviewed inputs agreed on 26 declarations and 43 concrete types. Source checks covered 17 profiles. |
| M4. Test copies | Passed on Linux | Installed Node.js, strict TypeScript, and C11 callers preserved public wrappers and recovered after rejected calls. |
| M5. Verify dictionaries | Passed on Linux | Ten selected input or result positions matched the reviewed signatures. Ordinary pairs kept their order and duplicate keys. |
| M6. Test generated Views | Passed for the selected cases | Four Linux installations passed lifetime and edit checks. Both Ticket and YAML routes passed page, React, and worker tests in three browser engines. |
| M7. Evaluate transport | Complete | Across 320 paired measurements, removing wrappers saved no bytes on the wire and gave no consistent speedup. The packages retain the wrappers and the limit of 128 value levels. |
| M8. Check all 17 consumer profiles | In progress | All 34 combinations of profile and authoring route passed installed copy, dictionary, and View tests. The remaining review checks host limits, fault recovery, performance, and memory. |

Two native builds of each route produced identical archives with the
same toolchain. The tests ran offline after the build directories were
removed.

### Installed PHP clients

The [PHP View example](concepts/ownership.md#php-view-sessions)
shows how to keep a snapshot after closing the session.
Strict and weak callers exercised 26 copy operations, 5 dictionary
operations, and 7 View sites on both routes.

On 64-bit Linux, PHP 8.5.10 and 8.2.36 each passed 1,829 checks per mode,
route, and library order. The FFI client retains a temporary owner and
returns from the native call before invoking PHP. The client released
that owner even when the callback called `exit(9)`, exhausted memory,
or threw an uncaught exception. The direct FFI callback controls still
left the context busy.

The separate 32-bit package ran on PHP 8.4.1 in PHP-Wasm 0.1.0 under
Node.js. Each route passed 2,402 checks, including 369 expected refusals.
The tests covered loading at startup and through `dl()`. Load the
extensions before a visit. Loading one inside a visit stopped the Wasm
instance. A request refresh can keep native state alive. Headless
Chromium 151 matched all 2,402 checks per route in a secure browser
context. A separate recovery test produced two outcomes after unbounded
recursion. In one run, a refresh returned the same exit error. In another,
the browser harness marked the instance lost and skipped the refresh.
Replace the instance after a fatal error.

### PHP extension diagnostics

A separate Zend extension for PHP 8.5.10 covered 6 operations and 2 View
sites on Linux x86-64. Each route passed 262 checks per typing mode. The
extension let the native visit finish before propagating a memory error,
so the library could unpin the View. In 19 of 47 calls, PHP converted
a weak caller's argument where a strict caller received a type error.

The extension could crash at shutdown even if the script never opened a
session. In a replay with both installed packages, 81 of 400 processes
ended with a signal when PHP unloaded the extension. With the linker
flag `-z nodelete`, the extension stayed loaded and all 400 processes
finished normally. These checks cover single requests on the command
line. Long-running servers and the full Zend interface remain untested.

## In progress

### Lean compiler upgrade

We’re testing Lean 4.37.1 with the browser, threaded, PHP-Wasm, and native runtimes. The [browser runtime and all 21 gallery proof checks passed](https://github.com/seanmorris/lean-bridge/actions/runs/52120374219/job/161163608878). We rebuilt the gallery packages, and [both L4YAML packages passed their build and installation checks](https://github.com/seanmorris/lean-bridge/actions/runs/52139932503). We still need to compare independent builds and verify the remaining installed packages in their host languages. Existing release receipts still identify the compiler that produced them.

### Library pilots

The checkout examples use `@lean-bridge/discount` in JavaScript, `lean-bridge/discount` in PHP, and `lean-bridge-discount` in Python. We tested local archives, not public registry listings.

The [L4YAML pilot](../integrations/l4yaml/README.md) compared an installed Python wheel with the upstream indexed parser on 12 inputs. All results matched, including five errors. The local npm package, `@lean-bridge/l4yaml`, matched those same results.

Five of seven additional examples exposed a problem with how L4YAML 0.6.0 writes complex keys. A list used as a key could come back as a different data structure. The pilot includes two fixes submitted upstream and checks the output by reading it back. The installed Python and npm packages and the browser bundle passed all seven examples, including a second pass over each result.

The [adoption guide](concepts/adoption.md#try-l4yaml) uses fixed examples to show how a missing bracket, an alias, or a second document changes the result. In the separate [YAML demo](../demos/lean-yaml/), you can type your own input and compare a live edit with the original using L4YAML 0.7.0.

**L4YAML upgrade review.** Keep the demo on 0.7.0. A local test of
[NASA JPL’s integration revision](https://github.com/nasa-jpl/L4YAML/commit/94150639e46ae891ca609d8e195138548af0dc36)
passed all 14 complex-key cases without the two local writer patches.
The ordinary and indexed readers agreed on 132 block scalars. The
integration revision corrected 24 reads compared with our pin.

The writer can still lose trailing line feeds. For example, a literal
block with the `|+` header and one blank line reads as a single line
feed. The writer emits `|` and the same blank line. Reading that text
returns an empty string. Both normalization checks refused all 32
changed values. The installed Wasm clients matched native results on
185 inputs in Chromium, Firefox, and WebKit. Repeat the round trips
before dropping the patches or changing the pin.

The proposed writer change preserved all 1,566 selected scalar values
in a separate trial. The original writer changed 495. All 306 focused
tests passed. Two demo outputs lost a redundant blank line. Three other
examples changed scalar types with either writer.

The bridge also added a second line feed between documents. Its
read-back check refused 36 of 48 streams even with the proposed
writer. Reusing the final line feed let all 48 streams round-trip.
Both installed Wasm View routes matched the expected results on
1,799 inputs in Node.js, Chromium, Firefox, and WebKit. The Python
wheel matched all 1,727 indexed results on CPython 3.11 and 3.12
with glibc 2.41.

The writer fix remains a local draft. The
[upstream contribution guide](https://github.com/nasa-jpl/L4YAML/blob/94150639e46ae891ca609d8e195138548af0dc36/AGENTS.md)
calls for a full suite build and a check that names in the documentation
resolve to Lean declarations. That check failed after the focused build.
Complete both checks before submitting the patch. Keep the current pin
until a reviewed upstream revision passes the same installed tests.

Testing more YAML inputs exposed two problems in the shared Wasm runtime. Converting a string to a list could add an extra character, and packages using `Float.pow` could fail to load. With both fixes, the installed npm package matched native Lean on 24 documents across three operations. Before changing Lean versions, repeat those checks without the [temporary string patch](architecture/patches.md).

In the [role editor](../demos/lean-policy/), a denial on a parent role overrides a direct grant. The [installed npm and Python packages](../demos/lean-policy/README.md) agreed on 18 policies, including cycles, conflicting rules, and invalid role IDs. The host still authenticates the user and enforces the decision.

### Editor support

The [TypeScript prototype](../integrations/guarantees/README.md) adds theorem links, assumptions, and runtime checks to three checkout functions. It checks the installed files before generating a local declaration snapshot. Regenerate it after changing dependencies.

The [gallery](../demos/) now uses [Lean parameter names](lean/existing-package.md#name-the-arguments-in-an-npm-package) or the names in a reviewed API. For example, Dijkstra’s `prepare(offsets, targets, weights)` names all three inputs. In a comparison of 70 exported functions across 21 demos, 66 signatures gained new parameter names. Every function kept the same number of arguments.

The role policy pilot passed 18 checks with a freshly installed npm package.

TypeScript now shows [parameter constraints and source locations](javascript-typescript.md#read-the-constraints-in-your-editor) in the editor. The [interval example](concepts/dependent-types.md#the-constructor-keeps-both-endpoints) shows why a proof about the input check differs from a proof about the calculation. Authors can [select theorems for each](lean/existing-package.md#connect-a-theorem-to-an-export). You can now [inspect an npm function offline](concepts/auditable-claims.md#inspect-an-installed-function).

The [offline inspector](reference/cli.md#inspect-an-npm-function) now checks the binding and runtime identities listed in a package-set receipt. We tested both identities against eight npm installations. This check compares files without running the package or authenticating the publisher.

New npm builds can [identify a rejected field](javascript-typescript.md#find-the-rejected-field), even inside nested arrays. The interval example reports the row, column, and endpoint without including the customer’s values.

You can [check inputs before calling a function](javascript-typescript.md#check-inputs-before-calling-a-function). We’ve tested intervals, balanced journal entries, and budget splits in installed npm packages. You can also [check a resource before transferring it](javascript-typescript.md#check-a-resource-before-transferring-it). The package checks ownership again when you use the resource.

The npm packages [check callback replies](javascript-typescript.md#what-if-the-function-takes-a-callback) without running a callback in advance. We’ve tested numbers, records, and borrowed resources.

In Node.js, we [installed four examples](../integrations/guarantees/consumers/README.md) twice: once with the author’s export settings and once with a reviewed interface. Both versions rejected copied tokens, caught invalid callback replies, and accepted valid calls afterward.

All eight installations passed strict TypeScript checks with NodeNext and Bundler. We also checked hover text and parameter names for 70 functions across 21 gallery packages.

The [installed-package benchmark](../integrations/guarantees/consumers/benchmark/README.md)
compares an ordinary call with checking an input before the call. In
the interval example, the bridge requested five temporary buffers for
an ordinary call, ten for a separate check and call, and five when
reusing a checked copy. Each path calculated the width once.

The [npm audit](../integrations/guarantees/consumers/README.md#audit-rejected-npm-calls)
shows where each check runs. TypeScript flags a `number` where the
interval needs a `bigint`. The package checks the order of the endpoints
when the program runs.

Chromium, Firefox, and WebKit each ran the eight installed examples. We checked that a rejected input leaves the component usable and that borrowed values expire when you dispose of their owner.

In [React](javascript-typescript.md#load-from-an-effect), cleanup released tickets and prevented outdated results from replacing newer ones. [Browser workers](javascript-typescript.md#send-inputs-and-return-results) accepted copied data and rejected tokens and tickets from the page.

The [native PHP example](php.md#read-a-function-signature-in-your-editor) shows how to find the Lean rule behind a named argument. Both weak and strict callers rejected the wrong PHP type and a negative input where Lean requires a natural number.

The [PHP audit](../integrations/guarantees/consumers/README.md#audit-rejected-php-calls)
compares native PHP and PHP-Wasm on eight packages. It checks that
changing the loading mode or installing through Composer doesn't change
which inputs the package rejects.

You can also [check an interval before calculating its width](php.md#check-an-interval-before-calculating-its-width). The native FFI and PHP-Wasm examples identify the exact field in a nested list and accept the next valid input. The 32-bit example uses `BigInteger` to calculate a width of 4,294,967,296.

The [PHP callback example](php.md#check-a-callback-before-passing-it-to-lean) shows when a callback runs in native PHP and PHP-Wasm. You can check the fallback without calling your function. If the function later returns an invalid value, PHP tells you the reply failed.

For [PHP resource handles](php.md#consuming-inputs), editor hints identify the argument that keeps a borrowed result alive. The native and PHP-Wasm examples show when an alias stops working and how to keep a ticket with `retain()`.

The [native Alpha extension](php.md#native-php-ownership-and-errors) rejects numeric strings even when a caller disables strict typing. Tests cover constructors, callback inputs, and returned functions. PHP-Wasm has a separate set of checks.

The [Java](consume/java.md#check-an-interval-before-calculating-its-width)
and [Kotlin](consume/kotlin.md#check-an-interval-before-calculating-its-width)
examples show how to check an interval before using it. Attach the matching
Maven sources to see which theorems apply to construction and which apply
to the calculation. The [Java and Kotlin audit](../integrations/guarantees/consumers/README.md#audit-java-and-kotlin-calls)
compares errors the compiler catches with errors reported at runtime.

The ticket examples in [Java](consume/java.md#borrowed-results-and-whole-owners)
and [Kotlin](consume/kotlin.md#borrowed-results-and-whole-owners) show how
to read ownership rules in your editor. You can see which argument keeps a
result alive and when you need an independent handle.

The [Java](consume/java.md#which-value-did-lean-reject) and
[Kotlin](consume/kotlin.md#which-value-did-lean-reject) callback examples
show how to tell a bad fallback from a bad reply and how to correct an
argument without closing the function Lean returned.

The Timers examples show how the same task appears as a
[Java future](consume/java.md#await-tasks-and-consume-streams) and a
[Kotlin suspend function](consume/kotlin.md#await-tasks-and-consume-streams).
Both use the same JAR, and the editor shows the argument names and constraints.

In Workshop, [Java](consume/java.md#bind-an-application-owned-class) and
[Kotlin](consume/kotlin.md#bind-an-application-owned-class) pass a meter
to Lean. The editor explains which values fit the meter’s range and why
closing the binding leaves the meter usable.

The [Rust interval example](consume/rust.md#check-an-interval-before-calculating-its-width)
shows how to find a reversed pair of endpoints in a table. Rust keeps
the original values from changing while you use the checked input.
The [Rust audit](../integrations/guarantees/consumers/README.md#audit-rust-rejection-sites)
shows which mistakes the compiler catches and which ones Lean checks
when the program runs.

The [ticket example](consume/rust.md#check-a-transfer-before-committing-to-it)
shows when Rust can check a transfer without giving up a ticket. A
[borrowed result](consume/rust.md#borrowed-results) still expires when
you close its last owner.

The [Rust callback example](consume/rust.md#find-a-rejected-callback-value)
shows how to tell whether Lean rejected a fallback before a callback
ran or rejected the value the callback returned.

Rust’s [task guide](consume/rust.md#where-to-handle-an-error) distinguishes
a task that never started from one that finished and returned an error
as its result. The same distinction appears in the generated Rustdoc.

The [Rust object example](consume/rust.md#let-lean-call-your-rust-objects)
shows why names matter when two arguments have the same type. One meter
receives the call, and the returned dial keeps the other meter alive.

The [Rust record example](consume/rust.md#pass-a-record-containing-your-rust-objects)
shows which fields keep the original object alive and which return a copy.
You can read that distinction in the help for each getter.

For [recursive Rust values](consume/rust.md#recursive-values), the help
shows the argument names and explains which inputs you can reuse.

The [C seat reservation example](consume/c.md#reserve-seats-with-fixed-width-integers)
shows where to find the Lean theorem in an installed header and how to
call the function with ordinary C integers.

The [C group booking example](consume/c.md#check-group-sizes-before-booking)
shows how to check a group size now, use it later, and locate an empty
group in a table.

The [C interval example](consume/c.md#check-an-interval-before-calculating-its-width)
shows how to check the endpoints, keep a copy for later, and release it.
The header lists the theorems about building an interval separately from
the theorem about its width.

The [C ownership example](consume/c.md#transferred-inputs) shows how to
check a record before giving it to Lean. The header tells you whether
the function takes ownership or borrows the value.

The [C callback example](consume/c.md#find-out-why-a-callback-failed) shows
how to tell a bad fallback from a bad reply and locate a rejected value
inside a list.

For [recursive C values](consume/c.md#recursive-copied-values), the
header explains which inputs the function borrows and when to clear
the tree it returns.

The [C task and stream examples](consume/c.md#wait-for-a-task-or-pull-a-stream)
show how to wait for one result or request one item at a time. The
installed header explains when to close the handle and where to check
for callback errors.

The [C object examples](consume/c.md#supply-c-objects-to-lean) show
how Lean reads an application's meter. The header identifies which
handles you keep and how to call a function that Lean returns.

The [C++ interval example](consume/cpp.md#check-an-interval-before-using-it)
shows how to keep a checked copy of a value, move it to another owner,
and find the field that Lean rejected.
The [native header audit](../integrations/guarantees/consumers/README.md#audit-the-native-headers)
checks which mistakes the C, C++, and WIT clients can catch before
they run. For example, the C++ compiler rejects copies of a move-only
input. The running program checks whether its owner is still alive.

The [C++ seat reservation examples](consume/cpp.md#use-fixed-width-integers)
use ordinary 32-bit integers. One takes any group size. The other
identifies the row and column of a group with no members.

The C++ guide shows how to [check a ticket before giving it up](consume/cpp.md#transferred-inputs)
and [see when a borrowed ticket expires](consume/cpp.md#borrowed-results).
The check leaves the ticket with its owner and doesn't call application code.

The [C++ callback example](consume/cpp.md#find-out-why-a-callback-failed)
shows how to tell a bad fallback from a bad reply and locate an invalid
argument in a list passed to a function that Lean returned.

The [C++ chain example](consume/cpp.md#recursive-copied-values)
shows how to read a nested result and what happens if a link is missing.

The C++ examples show how to [stop a loop early](consume/cpp.md#iterate-without-a-dispatcher),
[tell a stream item from a failed request](consume/cpp.md#await-a-task-or-pull-a-stream),
and [pass a lambda to a task](consume/cpp.md#pass-a-callback-to-a-lean-task).
The generated header tells you how many times the task may call your
lambda when the author sets a limit.

The [C++ meter example](consume/cpp.md#pass-application-objects-to-lean)
shows which objects you can keep when a binding closes. A
[record](consume/cpp.md#keep-c-objects-in-a-lean-record) keeps its
meters alive. A function that calls back into Lean needs an open binding.
You can also [pass a meter to a task](consume/cpp.md#await-work-on-an-application-object)
and release your own pointer before the task finishes.

The [C# interval example](consume/dotnet.md#check-an-interval-before-using-it)
shows how to find a reversed pair of endpoints in a table. You can fix the
table without changing a calculation you saved earlier.
The [C# rejection audit](../integrations/guarantees/consumers/README.md#audit-rejected-calls-in-c)
distinguishes mistakes the compiler catches, such as passing a number
instead of an interval, from rules Lean checks when the code runs.
The [seat reservation examples](consume/dotnet.md#reserve-seats) show when
an ordinary C# integer is enough and when Lean checks an extra rule.

The C# guide shows how to [check a transfer](consume/dotnet.md#consuming-inputs)
before giving up a ticket. A [borrowed ticket](consume/dotnet.md#results-borrowed-from-an-input)
expires with its owner. An independent copy stays usable.

The [C# callback example](consume/dotnet.md#find-out-why-a-callback-failed)
shows how to tell whether Lean rejected a fallback before a callback ran
or a reply after it ran.

The [C# tree example](consume/dotnet.md#find-a-cycle-in-a-tree) shows which
child points back to a parent and how to keep a copy after fixing the loop.
The [nested record example](consume/dotnet.md#check-a-rule-inside-a-nested-record)
shows why two functions can apply different checks to the same C# record.

Compare a [C# cursor](consume/dotnet.md#pull-items-synchronously) with an
[asynchronous stream](consume/dotnet.md#await-tasks-and-pull-streams).
The tooltips explain when each opens and how to stop reading early.

The [C# class examples](consume/dotnet.md#let-lean-call-your-c-class) show
what happens to your objects when you close a binding. You can also
[read the interval proof statements offline](consume/dotnet.md#read-the-proof-statements-offline)
from the NuGet archive.

The [Python interval example](consume/python.md#check-an-interval-before-using-it)
shows how to find a reversed interval in a list of rows. It also shows how to
save a checked copy so an edit to the original list won't change the answer.
The [array examples](consume/python.md#arrays-and-records) explain how the
generated annotations handle mixed rows and deeply nested inputs.
The [Python rejection audit](../integrations/guarantees/consumers/README.md#audit-the-python-stubs)
shows why a type check alone isn't enough. Python treats `True` as an
integer, but the package rejects it as an interval endpoint.

The [Python ticket examples](consume/python.md#check-before-transferring-a-ticket)
show how to check a transfer without giving up the ticket. Compare a borrowed
view with a copy that stays usable after the original owner closes.

The [Python callback examples](consume/python.md#find-out-why-a-callback-failed)
show how to tell a bad fallback from a bad reply and how to reuse a Lean
function after it rejects an argument.

The Python guide also shows how to [find a cycle](consume/python.md#find-a-cycle-in-a-tree)
and [locate an invalid field](consume/python.md#check-a-rule-inside-a-nested-record)
several levels inside a record.

Python’s installed help explains when a [task starts](consume/python.md#await-a-lean-task),
where [callbacks run](consume/python.md#pass-a-callback-to-a-lean-task), and
how to close a [stream](consume/python.md#read-a-lean-stream) or
[iterator](consume/python.md#pull-from-a-synchronous-lean-iterator) if you stop early.

The [Python meter example](consume/python.md#bind-a-python-object-that-lean-calls)
shows which methods your class needs, how long a returned Lean function
can call them, and what happens to pending work when you leave the binding.

The [Ruby interval example](consume/ruby.md#check-an-interval-before-using-it)
shows how to save a checked copy and locate a rejected field. Compare the
[RBS signatures](consume/ruby.md#read-a-ruby-signature) in the ordinary and
reviewed gems: parameter names can change without changing call order.
The [seat index example](consume/ruby.md#check-a-seat-index) shows how to
read a rejection when another argument sets the limit.

Compare [transferring a ticket](consume/ruby.md#check-before-transferring-a-ticket)
with [borrowing one](consume/ruby.md#can-i-transfer-a-borrowed-ticket).
Both gems let you check the inputs while you still own the ticket.
The [Ruby audit](../integrations/guarantees/consumers/README.md#audit-ruby-signatures-and-errors)
compares the signatures with the installed methods and tests which
copies still work after a transfer.

The [Ruby callback example](consume/ruby.md#find-out-why-a-callback-failed)
shows how to tell whether Lean rejected a recovery value, a callback's
reply, or an argument passed to a function that Lean returned.
The [tree](consume/ruby.md#find-a-cycle-in-a-tree) and
[nested record](consume/ruby.md#check-a-rule-inside-a-nested-record)
examples show how Ruby reports a cycle or a field that breaks a Lean rule.

The [Ruby callback signatures](consume/ruby.md#read-a-callback-signature)
show when you can pass a block and how long Lean can use it.
The [cursor and task examples](consume/ruby.md#read-a-cursor-or-task-signature)
show how to tell whether to read one item at a time or wait for one result.
The [Ruby host examples](consume/ruby.md#supply-a-ruby-object-to-lean)
show how Lean uses your own classes. You can also
[read a theorem in an installed gem](consume/ruby.md#read-a-theorem-without-calling-lean)
without loading the native extension.

The [Perl audit](../integrations/guarantees/consumers/README.md#audit-rejected-perl-calls)
checks what happens when a caller passes the wrong type, a value that
breaks a Lean rule, or a ticket it no longer owns. We ran the same examples
on threaded and unthreaded builds of Perl 5.36.3 and 5.38.2.

For packages built in Docker or Nix, the [Perl installer](consume/perl.md)
compiles only the adapter that connects Perl to the compiled Lean library.
We’re checking those installations on the same four Perl configurations,
separately from packages that include a precompiled adapter.

The [Perl interval example](consume/perl.md#check-an-interval-before-using-it)
shows how to find a rejected endpoint in a nested array and reuse checked
inputs after editing the original data.
The [seat index example](consume/perl.md#check-a-seat-index) shows how to
identify the argument that sets a limit.
In the [group booking example](consume/perl.md#save-a-group-size-before-adding-a-guide),
run the same calculation twice to see why the checked copy keeps the
original number of visitors.

The [Perl ticket example](consume/perl.md#check-a-ticket-before-handing-it-off)
shows when a transfer closes the original ticket and how to check the
inputs without giving up ownership.
Compare [borrowing a ticket](consume/perl.md#can-i-transfer-a-borrowed-ticket)
with keeping an independent handle.

The [Perl callback example](consume/perl.md#find-out-why-a-callback-failed)
shows how to distinguish a bad recovery value from a rejected reply and
locate a rejected argument inside an array.
The [nested envelope example](consume/perl.md#check-a-rule-inside-a-nested-record)
traces a failed check through several records and shows what a checked
copy preserves.
The [Perl tree example](consume/perl.md#check-a-tree-before-saving-it)
shows why a repeated branch is fine, but a circular reference isn't.

The [Perl worker example](consume/perl.md#keep-a-worker-inside-its-host-binding)
shows how a callback updates a Perl object and when the host binding
needs to stay open.
The [Perl cursor example](consume/perl.md#tell-an-empty-item-from-the-end-of-a-stream)
distinguishes a single `undef` from the end of a stream.
The [Perl task example](consume/perl.md#tell-a-failed-task-from-an-error-it-returns)
shows how to handle a failure to start separately from an error returned
as data.

The [WIT interval example](consume/wit-wasi.md#inspect-an-interval-before-calling-lean)
shows where the component describes the record fields and where Lean
checks the relationship between them. You can now
[save a checked interval](consume/wit-wasi.md#save-a-checked-interval-for-later)
and measure it more than once. A rejected input identifies the field
to correct, even inside a list of lists.

The [seat example](consume/wit-wasi.md#find-the-limit-on-a-number)
shows how to tell whether a limit is fixed or comes from another
argument. The [group example](../integrations/guarantees/consumers/README.md#check-bounds-and-group-sizes-in-wit)
checks what happens when two functions apply different rules to
the same number.

The [two-package client](consume/wit-wasi.md#use-a-result-in-a-second-package)
passes a row's width from Intervals to Bounds. Both packages share one
Lean runtime, but each checks its own inputs.

The [ticket examples](consume/wit-wasi.md#check-a-ticket-before-handing-it-over)
show how to check ownership before a call. You can borrow a ticket
or hand it over. Only the second operation consumes its owner.

The [WIT callback example](consume/wit-wasi.md#tell-a-bad-fallback-from-a-bad-reply)
shows how to test a fallback without running your application code.
When a call fails, you can tell whether Lean rejected the fallback,
the callback's reply, or an argument to a returned function.

### Trying and checking installed packages

The [offline trial](../integrations/adoption/README.md) puts three examples in one Node.js project. Use the discount package for checkout, compare it with your own calculation in tests, or check an airport assignment from a separate solver.

You can [read the proofs](../integrations/adoption/README.md#read-a-guarantee) alongside the code that runs in each package. The trial checks that the package receipt and the proof record identify the same implementation.

We ran four [installed examples](../integrations/guarantees/consumers/README.md#inventory-the-installed-examples) on 17 language and runtime profiles. For each profile, we tested packages built from the Lean project’s exports and packages built with a reviewed interface. All 136 results matched their archives, receipts, and generated interfaces.

Some clients share the same files. Java and Kotlin, for example, installed the same Maven packages. You can [review their results separately](../integrations/guarantees/consumers/README.md#collect-the-results-of-an-installed-run). We also tested copies of all 96 package sets. The checks caught every missing receipt, outdated interface identifier, and single-byte change to an archive.

The [source check](../integrations/guarantees/consumers/README.md#inventory-the-installed-examples) caught four Maven packages whose export settings named PHP. We rebuilt them with the Maven settings and ran the Java and Kotlin examples again. All eight checks passed.

The [December 22 review](../integrations/guarantees/consumers/reviews/2026-12-22/README.md) combined packages from different stages of development. For the [December 23 review](../integrations/guarantees/consumers/reviews/8317eb3/README.md), we built all 96 package sets twice from one revision. Each pair produced identical files. All 136 client results matched those builds.

Rechecking the borrowing and transfer examples exposed a difference between building and using an npm package. Changing the Node patch version changed the runtime identity. CI now pins Node for those publication checks, and the examples report which tools differ. Consumers can still use the installed packages without matching the builder’s Node patch version.

You can [replay the review](../integrations/guarantees/consumers/reviews/8317eb3/README.md#replay-the-records) with Node.js. For example, the replay checks that the browser worker used the same components as the Node.js client and rejected the same invalid intervals.

The Perl client initially expected a compiled adapter. The packages included its source instead. After we corrected the installer, all eight packages worked on four Perl configurations without rebuilding the packages.

You can now [match installed packages to their build reports](../integrations/guarantees/consumers/README.md#match-all-17-clients-to-two-builds-of-each-package) across all 17 profiles. For example, the check catches a Java client and a Kotlin client using different builds of the same Maven package.

### Type conversions

The goal is to answer a practical question before you write any code: which values can you pass to a function, and what comes back? For example, a missing argument, a null value, and Lean’s `Option.none` can mean different things.

Each [language guide](consume.md) now links its conversion table to an interval example. You can [compare a direct call with a separate input check](concepts/auditable-claims.md#try-both-calls) and [look up the argument names](lean/existing-package.md#migrate-named-arguments) before changing packages.

### Faster builds in Docker or Nix

By default, Lean Bridge uses Docker when its daemon is running. Otherwise, it uses [native Nix on x86-64 Linux](lean/setup.md#select-the-build-backend). `lean-bridge publish` builds a package twice from clean checkouts, compares every file, and refuses packages built with locally installed tools.

The first build still compiles part of the toolchain. An npm package with tasks took about 18 minutes on two cores. We’re testing prebuilt Docker images for nine toolchains. Before we ship a digest, the checks must compare two clean Docker builds with two clean Nix builds, install the resulting packages, and exercise all 17 consumer configurations across the matrix. No release pins an image yet.

All 21 gallery packages [built in Nix and installed offline together](https://github.com/seanmorris/lean-bridge/actions/runs/51618466268/job/159548055070). Each example ran against its installed `@lean-bridge` package. The build packs both archives inside the engine, so all 21 packages share one runtime.

The host still supplies the browser runtime. The [gallery build](../demos/packages.md#rebuild) checks that the installed loader and Wasm match the files prepared for the current Lean version and patches.

### Performance and cleanup

For contributors, we’re measuring which build steps take the most time and whether running two Python versions together shortens a [CI run](contributing/testing.md#measure-individual-commands). We’ll compare the installed package results and memory use before changing the default.

We’re measuring startup separately from repeated calls, including calls that copy large integers, pass nested records, or invoke callbacks. The [benchmark guide](concepts/benchmarks.md) explains how to read the timings.

When two packages [share a runtime](concepts/shared-runtime.md), canceling a task in one package should leave the other usable. We’re checking that both packages release the resources they own, even when a callback fails or an application stops reading a stream early.

## Next: release review

Before publishing Lean Bridge, reviewers will compare independent builds, verify the exact archives used in the installation tests, and check the documentation against those results. Each supported type must work everywhere the guide advertises it, including in callback arguments and return values.

The [production release procedure](contributing/production-release.md) lists the approvals the project still needs. Library authors can already [publish their own packages](publishing.md).

## Research

**Counterexamples from ordinary use.** An application could check a conjecture against inputs it already processes. A failed check would save a candidate counterexample locally. Sharing it would require consent, and an independent Lean proof would establish whether the example disproves the conjecture.
