# A .NET caller for the installed M4 to M6 packages

**VO #2643 · 30 December 2026 · Linux x86-64**

A NuGet package, `VoGraph` 0.1.0, calls the verified M8 SDK of each authoring route through P/Invoke. The harness packs it from source into a local feed, and a caller project restores it from that feed alone into an empty package cache. Both routes passed all 26 copied operations, the 5 dictionary operations, and live Views at all 7 sites, in both library load orders, on the .NET SDK 8.0.424 with runtime 8.0.30. Each run made 2,247 checks, and the two routes agree on everything except their identities.

| M8 cell | Copies | Dictionaries | Live Views |
| --- | --- | --- | --- |
| .NET, NuGet, P/Invoke, ordinary | pass | pass | pass, on the owning thread |
| .NET, NuGet, P/Invoke, reviewed | pass | pass | pass, on the owning thread |

Three results shape how a .NET program can use the package:

- [The package serves one thread](#threads-and-await). The thread pool and the code after an `await` are other threads, and both are refused. A dedicated owning thread works.
- [An exception must not reach the package's frame](#exceptions-in-a-visit-block). The client catches it and throws it again afterwards. Without that the process stops.
- [An exit handler cannot clean up](#ending-the-process). `ProcessExit` runs on another thread. A program has to dispose before it returns.

## Using the package

Pack the client and point a project at the feed. The harness uses exactly this `nuget.config`, with no other source:

```xml
<configuration>
  <packageSources>
    <clear />
    <add key="local" value="../feed" />
  </packageSources>
</configuration>
```

```sh
dotnet pack package/VoGraph.csproj -c Release -o feed
dotnet build caller/Caller.csproj -c Release
```

```csharp
using System.Numerics;
using VoGraph;

var package = new Package("/path/to/installed/package");
var copies = new Copies(package);
var tree = new Dictionary<string, object?> { ["kind"] = "leaf", ["n"] = BigInteger.Pow(2, 70) };
var copied = copies.Call("tree", tree);

using var views = new Views(package);
using var root = views.Root(Views.Tree, tree);
var snapshot = views.Snapshot(root, "tree");
views.Visit(root, () => Console.WriteLine("the view is pinned here"));
```

Values cross as plain objects. A natural number is a `BigInteger`, text is a `string`, an array is an `object?[]`, an option is `null` or `Some`, a pair is a `Pair`, and a record or variant is a dictionary from field name to value, with the case of a variant under `"kind"`. `Values.Same` compares two values by structure.

Make every call from the thread that first opened the package, and dispose every `View` and the `Views` context on that thread before the program returns.

## Checks and refusals

| Caller | Checks | Refusals | Refused in .NET | Refused by the package |
| --- | ---: | ---: | ---: | ---: |
| [`CopiesSuite`](caller/CopiesSuite.cs), 26 operations | 645 | 93 | 76 | 17 |
| [`DictionariesSuite`](caller/DictionariesSuite.cs), 5 operations | 166 | 31 | 15 | 16 |
| [`ViewsSuite`](caller/ViewsSuite.cs), 7 sites | 1,003 | 225 | 16 | 209 |
| [`LayoutSuite`](caller/LayoutSuite.cs) | 369 | 0 | 0 | 0 |
| [`DisposalSuite`](caller/DisposalSuite.cs) | 32 | 3 | 0 | 3 |
| [`IsolationSuite`](caller/IsolationSuite.cs) | 24 | 14 | 3 | 11 |
| [`IsolationSuite.Dedicated`](caller/IsolationSuite.cs) | 8 | 3 | 1 | 2 |
| Total | 2,247 | 369 | 111 | 258 |

The harness runs each caller once per load order, copies first and Views first, and requires equal reports. The records are [ordinary](evidence/ordinary.json) and [reviewed](evidence/reviewed.json). They name no .NET version.

The package files in each record are the ones the [native control](../native/README.md) verified for that route: the offline verifier compares their digests with `native/evidence/ROUTE/release.json`. The deepest accepted values are the lines the C, JavaScript, PHP, and Ruby callers found: 63 steps for a tree, 62 for pairs, 42 for the outline, and 31 for the nested shape.

## The binding

[`package/`](package/) has no generated code. It reads the four installed C headers, works out each struct layout by the C rules for a 64-bit target, and calls the libraries through unmanaged function pointers. [`LayoutSuite`](caller/LayoutSuite.cs) compares the computed size, alignment, and 198 field offsets of all 53 types with `metadata/sizes.txt`, which the package's C compiler measured.

The View functions take a 32-byte token by value. P/Invoke passes a blittable struct by value as the platform's C compiler would, so .NET needs none of the stack-word workaround the Ruby gem uses. [`ViewsSuite`](caller/ViewsSuite.cs) changes one bit in each of the four words in turn: the package refused all 80 calls with a changed token.

The values are dynamic object graphs. A typed surface generated from the Binding IR, with a class per record, was not built.

## Value conversions in .NET

**Exact integers.** A natural number comes back as a `BigInteger`, up to 2^1280 here. The eight integer types from `sbyte` to `ulong` are accepted going in. Nothing else passes for a number: `1.0`, `1.0f`, `7m`, `"7"`, `'7'`, `true`, `null`, an enum value, an `nint`, and a struct with an implicit conversion to `int` are each refused in .NET.

**Strings.** A .NET `string` is UTF-16 and may hold a surrogate without its partner, which has no UTF-8 form. The default encoder would replace it with U+FFFD and change the value without a word. The client uses a strict encoder and refuses all four such strings tried.

**Null.** `null` is an absent option and nothing else. A null record, array, array element, number, string, pair, key, view, or operation name is refused in .NET before any native call.

**Dictionaries.** The client takes and returns pairs. Three .NET habits matter:

- Ordinal comparison follows UTF-16 code units, which puts U+10000 before U+E000. That is not the package's canonical order by scalar value. `Values.ScalarOrder` gives the canonical order.
- A `Dictionary` keeps all 22 test keys apart, and `ToDictionary` throws on plain pairs with a repeated key, so nothing is lost silently.
- A case-insensitive comparer treats `a` and `A` as one key. The package keeps them apart.

## Threads and await

The package gives itself to the first thread that opens it and answers status 5 to every other thread. [`IsolationSuite`](caller/IsolationSuite.cs) shows where that meets .NET:

| Caller | Copies | Opening a View context | An open View |
| --- | --- | --- | --- |
| A new `Thread` | status 5 | status 5 | refused in .NET |
| `Task.Run` | status 5 | status 5 | refused in .NET |
| The code after `await Task.Yield()` | status 5 | status 5 | refused in .NET |
| `Parallel.For` | served on the owning thread only | | |

In a console program the code after an `await` ran on a thread pool thread, so an `async` method loses the package at its first `await`. The client refuses a View call from another thread itself, because closing queued tokens needs the owning thread.

The pattern that works is in `IsolationSuite.Dedicated`: one dedicated thread opens the package before any other thread touches it, and every call is sent to that thread. From there it served a copy, a View call sent from the code after an `await`, and 32 thread pool tasks in turn. The main thread was then the stranger and got status 5.

## Exceptions in a visit block

`Views.Visit` pins a view while a block runs. .NET cannot unwind an exception through the package's frame. So the client's callback catches whatever the block throws, the package returns and unpins the view, and the client throws the same exception object again, with its original stack trace.

[`Faults`](caller/Faults.cs) shows the control. The same visit through `VisitUnguarded`, with nothing caught, never reached the caller's `catch`. .NET treated the exception as unhandled inside the package's frame and stopped the process with signal 6. The handler that ran first found the view still pinned: `vo_destroy` answered 7.

## Ending the process

| The program ends by | Process status | The handler ran on | `vo_destroy` there |
| --- | --- | --- | ---: |
| returning | exit 0 | another thread | not possible |
| disposing everything, then returning | exit 0 | another thread | already 0 before the return |
| `Environment.Exit(7)` | exit 7 | another thread | not possible |
| `Environment.Exit(9)` inside a visit block | exit 9 | another thread | not possible |
| `SIGTERM` inside a visit block | exit 143 | another thread | not possible |
| an exception nobody caught | signal 6 | the owning thread | 0 |
| an uncaught exception thrown inside a visit block | signal 6 | the owning thread | 0 |
| a stack overflow, inside a block or outside | signal 6 | no handler | |
| `Environment.FailFast` | signal 6 | no handler | |

`ProcessExit` ran on a thread that does not own the package, so a handler there can release nothing. A program that wants its owners closed has to dispose them before it returns, as the second row does. `UnhandledException` ran on the owning thread and could destroy the context, which shows that the guarded visit had left nothing pinned. A stack overflow stops a .NET process wherever it happens.

## Disposal and collection

`View` and `Views` are `IDisposable`. [`DisposalSuite`](caller/DisposalSuite.cs) shows that `using` closes a borrow and its owner at the end of the scope, that an exception unwinding past a `using` closes the owner, that a second `Dispose` does nothing, and that `Dispose` never throws. `Close` is the same act and reports a refusal.

`Dispose` on another thread cannot call the package. It queues the token, and the owning thread closes it at its next call. A finalizer does the same: 500 dropped roots were queued by their finalizers and closed at the next call, and a disposed `View` queued nothing. A borrowed child holds a reference to the `View` it was read from, so the collector cannot close a root whose child is in use.

## One switch, one route

`probe_open` is one agreement for the whole process. An open that the package refuses, from any caller, closes the copy operations for every caller until someone opens again. Open Views are unaffected. `Copies.Open` restores them.

Both routes name their libraries alike. Loaded second, the other route's libraries bind to the first route's graph module. Its copies and its Views were refused with status 5, and the refusal closed the first route's copies until it opened again.

## Unloading

The client never frees a library handle. [`Faults.Unload`](caller/Faults.cs) does the same work in two ways, 300 runs each per route:

| Script | Libraries still mapped at the end | Runs ended by a signal, ordinary | reviewed |
| --- | --- | ---: | ---: |
| The client as it is | all four | 0 | 0 |
| The control, which frees both handles | none | 0 | 0 |

The control did unmap the Lean runtime, and it still ended normally in all 600 runs. The same act ended 105 of 1,200 runs with a signal under PHP and 112 of 600 under Ruby. I did not find out why .NET differs. The count here is no evidence that unloading is safe.

## Caveats

- 64-bit Linux only. The client refuses to load elsewhere.
- One SDK, 8.0.424, and one runtime, 8.0.30, were tried. The caller sets `InvariantGlobalization`, so no culture-sensitive comparison was measured.
- The client binds an installed package by its path and ships no native files. A published NuGet package would carry them under `runtimes/`.
- The assembly built twice from the same sources in two directories was byte-identical. The `.nupkg` around it was not.
- An application with a synchronization context, such as a desktop UI, was not tried. There the code after an `await` returns to the context's thread.

## Replay

`bash run.sh check` verifies the recorded evidence with Node alone. `bash run.sh replay` installs both SDKs from their archives through the native control, packs the client, restores it offline, runs every caller again, and requires the same records. It took 100 seconds here on two low-priority CPUs with 100 unload runs.

A replay reads `ARCHIVES` (the directory that holds `ordinary1`, `reviewed1`, and `runtime.tgz`, default `/app/build/vo2645/archives`), `DOTNET`, `UNLOAD_RUNS` (default 100), `NODE`, and `WORK`. The two installed SDKs need 510 MB while it runs. The record was made with:

```
DOTNET=/app/.toolchains/dotnet/dotnet UNLOAD_RUNS=300 bash run.sh replay
```

Child processes run with core dumps disabled. No binary is stored here.

## Warmup

[Warm.cs](Warm.cs) checks a single leaf carrying a 4,097-bit natural number. Each run checks equality and zero outstanding native copies. Across four fresh processes the first call including package setup took 50 to 66 ms. After 256 warmup calls, the next 512 averaged 101 to 145 µs per call. These samples measure this fixture on a shared machine. [The recorded rows](evidence/timing.json) list route, caller, first library, nanoseconds for the first call and total nanoseconds for the 512 measured calls.

To repeat, export `WORK` as a new absolute directory and set `DOTNET` and `ARCHIVES` as above. Run `bash run.sh replay` then `python3 warm.py` with those variables still set. The separate warmup project restores the same assembly from each route's local NuGet feed. The [managed View examples](../../../../docs/concepts/ownership.md#managed-view-sessions) show a scoped C# caller alongside Java and Kotlin.

From the extracted ZIP, run `bash run.sh install` to verify and restore the archived feeds without packing the client again. To use other paths, set `NUGET_FEEDS` and `ARCHIVES`. The ZIP contains the two local feeds under `packages/ordinary` and `packages/reviewed`. NuGet gave the archives different digests. Both contained the same verified `VoGraph.dll`. The recorded archive hashes identify the included files. Rebuild checks compare the installed assembly.
