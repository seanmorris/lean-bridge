# C# and .NET

Install a prepared NuGet package and call its generated C# API. The archive includes the compiled Lean component and shared runtime. Consumers need .NET, not Lean, Node, a C compiler, or handwritten conversions.

## Use a prepared release

### Prerequisites

Use the .NET 8 SDK on x86-64 Linux with glibc 2.38 or newer. Check your machine with `dotnet --list-sdks`, `uname -m`, and `ldd --version`. The [support contract](../consumer-support.v1.json) records the tested platform.

Follow [Use a prepared release](receive-package.md) to obtain and authenticate the archive. Put it in a local directory and set `LEAN_BRIDGE_NUGET` to that directory's absolute path. No public NuGet feed is assumed.

### Call an ordinary Lean package

The package's README names its NuGet coordinate, generated namespace, and functions. The `Aurora` acceptance package uses `Acme.Aurora` version `2.0.0-rc.1` and exposes `LeanBridge.Aurora.Api`. These example coordinates identify a locally built archive, not a published NuGet.org package.

Create `Consumer.csproj`:

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Acme.Aurora" Version="[2.0.0-rc.1]" />
  </ItemGroup>
</Project>
```

Save `Program.cs` beside it:

```csharp
using System;
using System.Numerics;
using LeanBridge.Aurora;

Console.WriteLine(Api.EchoNat(BigInteger.One << 200));
Console.WriteLine(Api.EchoText("Lean λ🌿"));
Console.WriteLine(string.Join(", ", Api.Matrix(new uint[] { 1, 2, 3 })[1]));
```

Restore from the prepared archive directory, then build and run:

```sh
dotnet restore Consumer.csproj --source "$LEAN_BRIDGE_NUGET"
dotnet build Consumer.csproj --configuration Release --no-restore --disable-build-servers
dotnet bin/Release/net8.0/Consumer.dll
```

Nat and Int use `BigInteger`. Fixed-width numbers use their corresponding C# numeric types. Strings preserve Unicode and embedded NUL; invalid UTF-16 throws. Arrays and Lists use `T[]`, byte arrays use `byte[]`, and copied Lean records become sealed C# records. Calls copy nested values; changing a returned array cannot change the input. Unit arguments use `default(Unit)` and Unit results return `void`.

Null strings, arrays and records, negative Nat inputs, and oversized input copies throw before invoking the Lean function. Managed input copying has a 16 MiB accounting budget. Native copying shares a separate 16 MiB budget across inputs and outputs, including array slots and record storage. These budgets do not bound every managed allocation or Lean working memory. An oversized result throws after Lean returns. Generated code releases temporary input buffers and native results on failure. Native library hashes and runtime compatibility are checked automatically when loading. See the [author guide](../publish/nuget.md#build-an-ordinary-lean-project) for admitted signatures.

### Check an interval before using it

The [Intervals example](../../integrations/guarantees/intervals/Intervals.lean)
calculates the distance between two endpoints. You can call `Api.Width`
directly. If you're editing a table of intervals and want to flag mistakes
before calculating any widths, use `WidthsInput.TryCreate` instead.

Use the project above with the local `intervals` package at version
`[1.0.0]` in place of `Acme.Aurora`. Enable nullable reference types with
`<Nullable>enable</Nullable>` in the property group. Save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Intervals;
using LeanBridge.Intervals.Checked;

Interval[][] rows = [[new Interval(3, 10)]];
if (!WidthsInput.TryCreate(rows, out var saved, out var problem))
{
    Console.WriteLine(problem.Code ?? problem.Kind.ToString());
    return;
}

rows[0][0] = new Interval(3, 20);
Console.WriteLine($"Saved width: {saved.Call()[0][0]}"); // 7
Console.WriteLine($"Current width: {Api.Widths(rows)[0][0]}"); // 17
```

Try reversing the original endpoints to `new Interval(10, 3)`. Lean rejects
the interval. The reason is `interval.reversed`, and `problem.Path` is
`[0, 0, "hi"]`: the upper endpoint in the first cell of the first row.
Positions start at zero. A negative endpoint can't represent a Lean natural
number, so it produces a `Conversion` issue instead. A copy over the managed
limit produces a `Budget` issue.

`TryCreate` checks the arguments without calculating widths. `Create`
performs the same check but throws `ValidationException` with an `Issue`
on failure. Both save a copy of the supplied data. `Call` runs the ordinary
operation on that copy, including its input checks.

Hover over `Api.Width` in a C# editor that reads XML documentation.
The theorems about constructing an interval are separate from the theorem
about its width. The package includes the XML next to the assembly.

### Read the proof statements offline

You can look up the statements behind `Api.Width` without running the
package. In a .NET 8 console project, save this as `Program.cs`:

```csharp
using System;
using System.IO.Compression;
using System.Linq;
using System.Text.Json;

using var package = ZipFile.OpenRead(args[0]);
var entry = package.GetEntry("lean-bridge/component/binding-ir.json")
    ?? throw new InvalidOperationException("No component interface in this package.");
using var stream = entry.Open();
using var api = JsonDocument.Parse(stream);
var width = api.RootElement.GetProperty("declarations").EnumerateArray()
    .Single(d => d.GetProperty("name").GetString() == "width");
var metadata = width.GetProperty("source").GetProperty("extensions");
foreach (var claim in metadata.GetProperty("lean-lang.org/checked-claims").EnumerateArray())
{
    Console.WriteLine(claim.GetProperty("theorem").GetString());
    Console.WriteLine(claim.GetProperty("notation").GetString());
    var axioms = JsonSerializer.Serialize(claim.GetProperty("axioms"));
    Console.WriteLine($"Axioms: {axioms}");
}
```

Run it with the authenticated Intervals archive:

```sh
dotnet run -- "$LEAN_BRIDGE_NUGET/intervals.1.0.0.nupkg"
```

Read `Intervals.ordered` from left to right. The arrow means that **if**
the constructor returns an interval, **then** its endpoints are ordered.
`Intervals.accepts` describes when construction succeeds, `Intervals.keeps`
checks that the endpoints are preserved, and `Intervals.distance` describes
the calculation. Two entries list `propext`, Lean's axiom that logically
equivalent propositions are equal. This reads the package's evidence.
It doesn't rerun Lean.

This example reads the interface for a copied component. Packages that
call your C# classes put their interface at `lean-bridge/binding-ir.json`
and can ship without any selected theorems.

### Choose a C# input check

| What you're passing | What the check does | What still waits for the call |
|---|---|---|
| A copied value with a generated `Checked` factory | Checks the arguments and saves a copy | Runs the operation and checks the result fits the copy limits |
| A borrowed or transferred object | `InputChecks` checks the live owner without moving it | Checks ownership again and performs any transfer |
| A callback with a fallback | Checks the fallback without calling your delegate | Invokes the delegate and checks its reply |
| An application object or a stream | Use the binding or cursor directly | The object must stay usable and the binding must stay open |

The ordinary methods remain available. Look for a factory on the specific
operation. Checking an argument for one function doesn't qualify it for
another. The [examples and installation results](../../integrations/guarantees/consumers/README.md)
cover both authoring routes on .NET 8 for Linux x86-64.

### Reserve seats

The [Capacity example](../../integrations/guarantees/consumers/Capacity.lean)
uses Lean's `UInt32`. In C# both arguments are ordinary `uint` values.
Use the local `capacity` package at version `[1.0.0]`.

```csharp
using System;
using LeanBridge.Capacity;

uint seats = Api.Reserve(10, Api.EmptyVan());
Console.WriteLine($"Seats reserved: {seats}");
```

Ten people want a ride in an eight-seat van, so this prints
`Seats reserved: 8`. The documentation for `Reserve` points to
`Capacity.fits`, which proves the reservation can't exceed the
available seats. Any two `uint` values are valid inputs. There's
no separate input check.

### Check a table of groups

The [Parties example](../../integrations/guarantees/consumers/Parties.lean)
also uses `uint`, but each group must include a leader. Use the local
`parties` package at version `[1.0.0]`. How many guests does each leader bring?

```csharp
using System;
using LeanBridge.Parties.Checked;

uint[][] sizes = [[4, 1], [3, 8]];
if (RowsInput.TryCreate(sizes, out var groups, out var problem))
{
    uint[][] guests = groups.Call();
    Console.WriteLine($"Guests in the last group: {guests[1][1]}");
}
else if (problem.Path is [int row, int column])
{
    Console.WriteLine($"Check row {row + 1}, column {column + 1}.");
}
else
{
    Console.WriteLine(problem.Kind);
}
```

The last group has seven guests and one leader. Replace `8` with `0`
and the check reports `Check row 2, column 2.` We add one to each index
because the person reading the table counts from one.

### Call synchronous IO

A NuGet release marked `native-dotnet-io-v1` exposes ordinary C# methods.
Call them on the process main thread. They finish before returning; do not
wrap them in `Task.Run`. For example, the Journal package writes a file and
reads it back in that order:

```csharp
using System;
using LeanBridge.Journal;

Api.Store("state.txt", "ready");
Console.WriteLine(Api.Read("state.txt")); // ready

var result = Api.Choose(false, false, "detail"); // returned Result<string, uint>
Console.WriteLine(result.Error);               // 37
try { Api.Choose(true, false, "detail"); }
catch (DeclaredError<Result<string, uint>> e)
{
    Console.WriteLine(e.Declaration);   // Journal.choose
    Console.WriteLine(e.Payload.Error); // 37
}
```

A file error throws `LeanIOException` (a `System.IO.IOException`) with the
Lean declaration and message. Neither a declared error nor a file error
stops later calls. Null inputs, invalid UTF-16, negative `Nat`, and inputs
over the copy budget are rejected before Lean runs. The package includes
and loads the matching native runtime; no scheduler or interop setup is
needed. See [how to export this API](../publish/nuget.md#export-synchronous-io)
and the [installed results for both load orders](../evidence/dotnet-sync-io-20261122.json).

### Pull items synchronously

Use ordinary `foreach` for an immediate Lean iterator. For example, the Dials
package opens a cursor on the process main thread and pulls one value each
time the loop advances:

```csharp
using System;
using LeanBridge.Dials;

foreach (var n in Api.Sequence(4)) {
    Console.WriteLine(n);
    if (n == 1) break;
}
```

This prints `0` and `1`. Hover over `Sequence` in your editor. The
tooltip explains that the cursor is single-use. To start again, call
`Api.Sequence(limit: 4)` to open a new cursor.

`break`, exhaustion, and leaving the loop through an exception close the
cursor. Use `using var cursor = Api.Sequence(4);` if you call `MoveNext()`
yourself. The cursor is single-pass. If its item is an owned resource,
reading `Current` transfers that lease to you; dispose the item separately.
No `await` or event loop is involved. See the [installed C# checks](../evidence/native-sync-iterators-20261125.md#net).

### Let Lean call your C# class

Some packages import a class that your application implements. The package
README names the required members. For the Workshop example, provide a
public constructor, property, and two methods with these exact C# types:

```csharp
public sealed class Meter
{
    public Meter(uint level) => Level = level;
    public uint Level { get; set; }
    public uint Read() => Level;
    public Meter Identity() => this;
}
```

Open the generated binding on the process main thread. These are synchronous
calls; no event loop, handle registration, or additional runtime install is
needed. To try these examples, save the class above in `Meter.cs`. Start
`Program.cs` with `using System;` and paste in one example at a time. Use
the matching Workshop, Gauge, or Workers package. The three examples share
a namespace and are meant for separate projects.

```csharp
using var workshop = LeanBridge.Workshop.Api.BindHosts<Meter>();
var meter = workshop.Make(value: 7);
workshop.Update(box: meter, value: 42);
Console.WriteLine(meter.Level); // 42
```

When Lean propagates a C# member exception unchanged, the caller receives
the original exception object. If Lean handles it or maps it to a declared
`EIO` error, the caller sees that outcome instead. `Dispose` closes this
binding, not the C# object. If another package still binds the same nominal
kind, it can keep using the object. After the last binding closes, Lean
references retained under the old binding are stale.

A package can also take or return a record containing your C# objects.
The [Gauge example](../evidence/dotnet-host-record-fields-20261126.md)
returns a `Pair<Meter>`. Its `Lead` and `Spare` properties are the
application's meters; `ReferenceEquals` can compare them. Its `Sample`
property is a copied `byte[]`, so modifying it does not alter the record.
Use `using` on each returned record. Disposing the record releases its
references without disposing the meters. A live record can still be read
after the binding closes.

Try changing a meter and a sample in the Gauge package:

```csharp
using var gauge = LeanBridge.Workshop.Api.BindHosts<Meter>();
var meter = new Meter(7);
using var pair = gauge.CreatePair(meter);
using var flipped = gauge.Flip(pair);
meter.Level = 42;
flipped.Sample[0] = 99;
Console.WriteLine(flipped.Lead.Level); // 42
Console.WriteLine(flipped.Sample[0]);  // 7
```

`Flip` reads the meter and saves its level in the sample. You still share
the meter, so changing its level is visible through `Lead`. Reading
`Sample` gives you a new array each time. Editing one copy leaves the
saved reading alone.

If a package exports a function that returns another Lean function, keep the
creating binding open while you use the result. For example, `Remember`
in Workshop captures one C# object and returns it when invoked with another:

```csharp
using var workshop = LeanBridge.Workshop.Api.BindHosts<Meter>();
var first = workshop.Make(7);
var second = workshop.Make(11);
using var remember = workshop.Remember(first);
Console.WriteLine(ReferenceEquals(first, remember.Invoke(second))); // True
```

`Invoke` runs synchronously on the process main thread. Dispose the function
to release its capture, or dispose the binding to revoke all its functions.
If a member disposes the function during its own call, that call can finish;
later calls throw `ObjectDisposedException`. Prefer `using`. For an abandoned
function, the finalizer queues cleanup; the next binding call or an explicit
`LeanBridge.Workshop.Api.DrainHostCloses()` on the owner thread processes it.

See [publishing a host contract](../publish/nuget.md#import-an-application-owned-c-class)
for the Lean side of the example.

A package can also carry your class through a Lean worker. Use the same
binding inside the owner loop. For example, the Workshop worker package
returns the original `Meter` to its callback:

```csharp
LeanBridge.Workshop.LeanRuntime.Run(async () =>
{
    using var workshop = LeanBridge.Workshop.Api.BindHosts<Meter>();
    var meter = workshop.Make(7);
    var returned = await workshop.Relay(meter, m => { m.Level++; return m; });
    Console.WriteLine(ReferenceEquals(meter, returned)); // True
    Console.WriteLine(meter.Level);                     // 8
});
```

Use the binding for any task or stream whose signature carries your class.
Workers with only copied values stay on `Api`. Closing a binding cancels its
pending work and invalidates streams created with it, even ones you haven't
started reading. It leaves other bindings and your C# object alone. See the
[installed worker results and package receipts](../evidence/dotnet-worker-packages-20261124.md).

### Await tasks and pull streams

For a `native-dotnet-task-v1` package, start the application with
`LeanRuntime.Run` on the process main thread. It supplies one event loop for
all installed Lean task packages. Callers use ordinary `await` and
`await foreach`; they don't need native handles, polling, or a Lean toolchain.
For example, this is a complete `Program.cs` for the Pulse package:

```csharp
using System;
using System.Threading;
using System.Threading.Tasks;
using LeanBridge.Pulse;

using var stop = new CancellationTokenSource();
LeanRuntime.Run(async () =>
{
    byte[] result = await Api.Bytes(new byte[] { 1, 2, 3 }, stop.Token);
    Console.WriteLine(result.Length); // 3

    await foreach (var item in Api.Series(false, false, "first").WithCancellation(stop.Token))
        Console.WriteLine(item.IsError ? item.Error : item.Value.ToString()); // first, then 73
});
```

This prints `3`, `first`, and `73`. The label `first` is an error
**value** returned by Lean. It doesn't end the stream. To see a failure
that stops the loop, change the call to
`Api.Series(fail: true, paused: false, label: "first")`. The next pull
after the label throws `DeclaredError<ushort>` with payload `413`.

Hover over `Bytes` and `Series` to compare when the work starts.
Calling `Bytes` starts the task. Calling `Series` creates a sequence,
but Lean doesn't open the stream until the first pull.

A task can be awaited more than once. Canceling its token cancels delivery
and asks Lean to stop; a worker that ignores cancellation cannot deliver a
late result. A stream opens on its first pull, never prefetches another item,
and closes on exhaustion, `break`, cancellation, or `DisposeAsync`.
If you cancel while `MoveNextAsync()` is waiting, the reader wakes with your token.
You don't have to dispose the cursor to trigger cleanup, and the worker can't deliver a late item.
Leaving `Run` closes outstanding deliveries. A canceled await raises
`OperationCanceledException` with the supplied token.

Start calls and pulls on the owner thread. Normal `await` inside `Run`
returns there; don't start a Lean operation inside `Task.Run` or after
opting out of the context with `ConfigureAwait(false)`. An OS error opening
a task or stream raises `LeanIOException`; an explicitly selected terminal
`IO.Error` raises `TaskIOException`. A typed `EIO` failure raises
`DeclaredError<T>`, while a returned `Except` stays a `Result<T,E>`.
See [exporting tasks and pull streams](../publish/nuget.md#export-tasks-and-pull-streams)
and the [installed .NET results](../evidence/dotnet-tasks-20261122.json).

### Let a Lean task call C#

Some standalone task parameters permit one call per registration. If Lean
tries again and propagates the refusal, `await` throws the generated
`CallbackAlreadyInvokedException`; its `Declaration` identifies the Lean
operation. The second attempt never
enters your delegate, even if the first invocation threw. Passing the same
delegate to another parameter or task gives it a new allowance.

Pass a synchronous delegate to a task that requests a callback. The worker
waits for its reply; your delegate runs on the same main thread as the rest
of the Lean application. The Feedback package, for example, can call back
into a synchronous Lean function:

```csharp
using System;
using LeanBridge.Feedback;

LeanRuntime.Run(async () =>
{
    uint value = await Api.Once(20, n => 2 * Api.Plain(n));
    Console.WriteLine(value); // 42

    using var suffix = RetainedCallback.Create<string, string>(s => s + "!");
    Console.WriteLine(await Api.RepeatCall("ready", suffix.Callback)); // ready!!
});
```

A task holds its delegates until it settles or is canceled. Use a plain
delegate for that lifetime. Use `RetainedCallback.Create` when you also want
to revoke it yourself or share one registration across packages. Disposing a
registration during a call lets that invocation finish; later invocations
throw `ObjectDisposedException`. Canceling one task doesn't revoke another
task's use of the same delegate.

A callback can call a second Lean task and return its result with
`LeanRuntime.Await(otherTask)`. This runs the owner loop until the other task
finishes. Don't block the owner on `.Result` or `.Wait()`, or pass an
`async void` delegate. Waiting on the task that invoked the current callback
is rejected. If mixing older archives with a callback-capable package, start
`Run` from the latter so nested waits are available. Use ordinary `await`
everywhere the caller is asynchronous.

Lean may catch an exception from a delegate. If Lean propagates the original
error, C# receives the same exception object and original stack. A replacement
error is a Lean error even if its message matches. Canceling the operation's
token cancels the task; a callback throwing its own `OperationCanceledException`
faults it. A catchable fatal CLR fault such as `OutOfMemoryException` retires
the shared Lean runtime, including other components that use it. See the
[installed callback checks and archive hashes](../evidence/dotnet-retained-tasks-20261122.json).

### Share a Lean resource across packages

If two packages export the same Lean resource, a value from one passes directly
to the other. Here Desk issues a ticket and Depot uses it in a task.
`Retain()` gives you an independently disposable lease on the same ticket;
it does not copy the underlying object.

```csharp
using System;
using Desk = LeanBridge.LeaseDesk.Api;
using Depot = LeanBridge.LeaseDepot.Api;
using LeanBridge.LeaseDepot;

LeanRuntime.Run(async () =>
{
    using var ticket = Desk.Issue(40);
    using var spare = ticket.Retain();
    using var result = await Depot.Revisit(ticket, count => count + 2);
    ticket.Dispose();
    Console.WriteLine(Desk.Count(result));         // 42
    Console.WriteLine(result.SameResource(spare)); // True
});
```

Use `using` for each returned lease, including each stream item and each
resource-valued `DeclaredError<T>.Payload`. Ending a stream closes the cursor,
not items already handed to you. Another await of the same task returns the
same wrapper, not a new lease. A stream borrows its input on the first pull,
so keep it open until then. Once an operation has started, disposing the
input does not revoke the worker's reference. Resource operations, including
`Dispose`, run on the process main thread. Reusing a closed wrapper throws
`ObjectDisposedException`.

NuGet brings the matching CLR type along with the component. For example,
import `LeanBridge.Resources.Shared` to name `Ticket`. Catch the declaring
package's error type: `Depot.Checked` throws
`LeanBridge.LeaseDepot.DeclaredError<Ticket>`. Even if a second resource definition has the same full name,
it is a distinct CLR type. If you intentionally reference both incompatible
definitions, use `var` or a C# assembly alias to distinguish them. See
[exporting a shared resource](../publish/nuget.md#export-a-shared-lean-resource)
and the [installed resource checks and archive hashes](../evidence/dotnet-resource-leases-20261122.json).

### Arrays and records

Lean `Array T` uses a typed C# `T[]`, including nested arrays and arrays of
records. Each copied Lean record becomes a named sealed C# record with typed,
init-only properties. Empty and single-field records retain their own types.

For the `Lean.Collections` acceptance package, reference its prepared NuGet
archive using the local-feed steps above and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Collections;

uint[][] input = { new uint[] { 1, 2, 3 }, Array.Empty<uint>() };
uint[][] reversed = Api.ArrayReverseUint32(input);
Console.WriteLine(string.Join(", ", reversed[1])); // 3, 2, 1
reversed[1][0] = 99;
Console.WriteLine(string.Join(", ", input[0])); // 1, 2, 3

Pair pair = Api.RecordMake();
Console.WriteLine(pair.First); // 42
Console.WriteLine(pair == new Pair(42, "\ufeff🌱\0")); // True
```

Returned arrays own independent storage. Records compare nested contents by
value, including arrays; different record types remain distinct. C# arrays
themselves retain their language equality behavior. See
[comparing copied values](#comparing-copied-values) and the
[installed collection checks](../evidence/dotnet-collections-20260922.md).

### Recursive values

Prepared recursive NuGet packages have installed acceptance on both authoring paths. The generated API
uses named records and variant cases, including direct and mutual recursion.
Arrays and Lists still use typed arrays. Consumers do not supply native pointers,
constructor numbers, or serialized JSON.

The local `Lean.Recursive` test package exposes `LeanBridge.Recursive.Api`.
Reference its prepared archive and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Recursive;

Spine input = new SpineNext(new SpineLeaf(42));
Spine copy = Api.Spine(input);
Console.WriteLine(copy == input); // True
Console.WriteLine(ReferenceEquals(copy, input)); // False
Console.WriteLine(Api.Grow(copy) is SpineNext(SpineNext(SpineLeaf(42)))); // True
Console.WriteLine(Api.Marker(new MarkerUnit(default)) is MarkerUnit); // True
Console.WriteLine(Api.Units(new Unit[3]).Length); // 3
```

Calls reject cycles, null payloads, and malformed branches. Arguments and results
share limits of 128 nested values, 262,144 visited values, and 16 MiB of native
copies, with a separate 16 MiB conversion-storage budget. These limits do not
bound every CLR allocation or Lean working memory. An oversized result throws
after Lean returns; temporary buffers and native outputs are released.

Native assets load automatically after input validation. Modified libraries
fail their hash checks. Malformed native output retires the shared runtime;
ordinary input and allocation failures remain recoverable. See
[recursive callback values](#recursive-callback-values) for callbacks and
returned closures. For structures containing resources, use the
[ownership profile](#resource-containing-values).

### Find a cycle in a tree

A branch can contain other branches. What if a branch contains itself?
Following its children would take you back to the same branch forever.
In the local `recursive` package, use `TreeInput.TryCreate` to find the
link that closes the loop before calling Lean.

```csharp
using System;
using LeanBridge.Recursive;
using LeanBridge.Recursive.Checked;

var children = new Tree[1];
var root = new TreeBranch(children);
children[0] = root;

if (!TreeInput.TryCreate(root, out _, out var issue))
{
    Console.WriteLine($"{issue.Kind}: {string.Join(" → ", issue.Path!)}");
}

children[0] = new TreeBranch([]);
var saved = TreeInput.Create(root);
children[0] = root;
var copy = (TreeBranch)saved.Call();
Console.WriteLine(((TreeBranch)copy.Children[0]).Children.Length);
```

The first line prints `Conversion: Children → 0`. The first child points
back to its parent. We replace it with an empty branch and save the tree.
Even after we put the loop back in the original, the saved child still has
zero children. That's why the last line prints `0`.

The check covers the input. A function that adds another branch can still
produce a result that's too deep to copy back.

### Check a rule inside a nested record

In the `mutualcheckedrecords` example, an envelope can hold another
envelope. Each has a `Mode` field. Lean uses `Fin 3`, so the only valid
modes are 0, 1, and 2. The inner envelope below has mode 3.

```csharp
using System;
using LeanBridge.Mutualcheckedrecords;
using LeanBridge.Mutualcheckedrecords.Checked;

var inner = new Envelope(10, 3, Option<Step>.None);
var outer = new Envelope(40, 2, Option<Step>.Some(new StepMore(inner)));

if (!FirstInput.TryCreate(outer, out _, out var issue))
{
    Console.WriteLine($"{issue.Code}: {issue.Path![^1]} must be below {issue.Bound}");
}

var simple = new Envelope(40, 2, Option<Step>.None);
Console.WriteLine(FirstInput.Create(simple).Call());
Console.WriteLine(SecondInput.Create(simple).Call());
```

The first line prints `validation.fin: mode must be below 3`. Inspect
`issue.Path` to find which envelope failed. A negative number would fail
earlier, while converting the C# value to a Lean natural number.

Why do the next lines print `41` and `42`? The
[Lean constructors](../../tests/fixtures/onboarding/mutual-checked-records/MutualCheckedRecords.lean)
apply different rules to the same field. `First` accepts values below 100
and adds one. `Second` accepts values below 90 and adds two. The saved
input keeps the original 40. Each call starts from that number, so checking
before calling doesn't add the adjustment twice.

### Resource-containing values

Install the prepared ownership-profile NuGet package using the same local-feed
steps. Its generated resource and returned-closure classes implement
`IDisposable`. Records, arrays, Lists, options, results, tuples, and recursive
variants can contain these wrappers without exposing native pointers.

For the [Owned package](../publish/nuget.md#export-resource-containing-values),
save this as `Program.cs`:

```csharp
using System;
using System.Numerics;
using LeanBridge.OwnedAggregates;

using var ticket = Api.NewTicket(BigInteger.One << 200, "registration");
var input = new Bundle(ticket, Option<Ticket>.None, Array.Empty<Ticket>(),
    Array.Empty<Ticket>(), new Payload(-1, new byte[] { 0, 255 }));

Ticket? kept = null;
var output = Api.CallbackRecord(input, borrowed => {
    kept = borrowed.Primary.Retain();
    return borrowed;
});
using var returned = output.Primary;
using var retained = kept ?? throw new Exception("Callback did not run");
Console.WriteLine(Api.Serial(returned));
Console.WriteLine(Api.Serial(retained));
```

Callback arguments borrow their resources until the callback returns. Call
`Retain()` inside the callback to create an independent owner. The returned
record owns new wrappers; dispose each resource or closure wrapper when done.
Copying a C# record or array shares its existing wrappers and does not call
`Retain()`. Resource leaves compare wrapper identity.

Calls, closure invocation, and retention require the creating thread.
`Dispose()` on another thread queues native release for the creator's next call
or thread exit. Finalizers only queue releases. Creator-thread exit releases
native owners even when the managed `Thread` and wrappers remain reachable.
An expired borrow or disposed wrapper rejects further calls.

Returned closures expose typed `Invoke`, `AsCallback`, `Retain`, `IsClosed`,
and `Dispose`. Pass `AsCallback` to another Lean function without converting
the closure into an untyped delegate. Host callbacks are synchronous; async
delegates reject before execution. If a callback's result has no safe default,
use `OwnedCallbacks.WithRecovery(callback, recoveryValue)`. A thrown callback
exception keeps its identity and stack after native cleanup; the recovery value
is not returned to the caller.

Conversions share depth 128, 262,144 visits, and separate 16 MiB native and
accounted managed-storage limits across arguments, callbacks, and results.
The package automatically loads its verified Lean libraries and private GMP.
Compatible owned and copied packages share one runtime. Calls in a forked child
reject, including a package first used in that child. Execute a fresh program
before calling Lean there. Function results can borrow a declared input owner;
see the whole-value API below. The [async package profile](#await-tasks-and-pull-streams)
supports copied payloads and [direct resource leases](#share-a-lean-resource-across-packages), not these resource-containing aggregates.

#### Consuming inputs

An author can mark an argument as transferred. The generated XML documentation
names each consuming argument. Packages without result anchors accept ordinary
C# values. For that transfer-enabled `Owned` fixture, save this as `Program.cs`:

```csharp file=dotnet/owned-transfers.cs
using System;
using LeanBridge.OwnedAggregates;

using var original = Api.NewTicket(42, "task");
using var kept = original.Retain();
using var received = Api.RetainTicket(original);
if (!original.IsClosed || Api.Serial(received) != 42 || Api.Serial(kept) != 42)
    throw new Exception("Transfer did not preserve the retained reference.");
Console.WriteLine("transferred");
```

To find out whether you can hand over the ticket, insert this line
immediately before `Api.RetainTicket(original)` in the example above:

```csharp
InputChecks.RetainTicket(original);
```

The check throws if you can't transfer the ticket. It doesn't move the
ticket or run a callback. A successful check tells you the ticket is usable
now. The actual call checks again, so closing the ticket between the two
calls still prevents the transfer.

Validation and snapshot preparation finish before the Lean call. At handoff,
every alias sharing the input's resource lease becomes closed. Sibling resources
from the same returned aggregate share that lease, so transferring one closes
the others. `Retain()` creates an independent owner that survives the transfer.
Copied fields keep their values.

Two consuming arguments cannot share a resource lease. Callback arguments are
borrowed; retain a callback resource before passing it to a consuming argument.
Validation failures preserve the input's ownership. A callback exception or
result-conversion failure after handoff leaves the input consumed.

The [installed transfer checks](../evidence/owned-dotnet-transfers-20260929.md)
cover both authoring paths, offline installation and runtime-only relocation.

#### Results borrowed from an input

Packages with input-anchored results return `Value<T>` for resource-containing
values, including empty arrays and variants. `Get()` checks the complete owner
before exposing its value. Keep the `Value<T>` alive while using resource views
returned by `Get()`.

`Get()`, `Share()`, `Retain()`, and equality keep their whole owners alive until
the operation returns or throws, including temporary receiver expressions.
This does not extend the lifetime of resource views after the operation.

For the borrowed-result `Owned` fixture, save this as `Program.cs`:

```csharp file=dotnet/owned-borrows.cs
using System;
using LeanBridge.OwnedAggregates;

using var original = Api.NewTicket(42, "task");
using var borrowed = Api.RetainTicket(original);
using var kept = borrowed.Retain();
original.Dispose();
if (!borrowed.IsClosed)
    throw new Exception("The borrowed result outlived its original owner.");
Console.WriteLine(Api.Serial(kept.Get()));
```

The same operation name can have a different ownership rule in a different
package. In this one, `Api.RetainTicket` returns a borrowed view. Insert these
lines before `original.Dispose()` to see why the independent copy matters:

```csharp
InputChecks.RetainTicket(borrowed);
try
{
    InputChecks.TransferTicket(borrowed);
}
catch (LeanBridgeException error) when (error.Status == 1)
{
    Console.WriteLine("A borrowed ticket can't be transferred.");
}
InputChecks.TransferTicket(kept);
```

You can borrow the view again, but only an owner can transfer a ticket.
The last check succeeds and leaves `kept` open.

`Share()` adds a disposal guard for the same owner. Disposing its last guard
expires borrowed results and their descendants. `Retain()` creates independent
ownership. Raw resource views have their own `Retain()` method for an independent
resource. Their `Equals()` and `SameIdentity()` methods compare native identity
and reject expired views. Whole values and resources cannot be dictionary keys.

`Api.CopyValue(value)` creates an owner when the managed type identifies one Lean
shape. Array and List can share the same C# array type, so use a declaration-
selected factory for those shapes: `Api.CopyEchoArrayResult(values)` or
`Api.CopyBundleArg2(values)`. These factories copy values without calling the
named Lean function.

Anchor and consuming parameters require `Value<T>`. Consuming calls hand off the
original owner, including an empty value's owner. They close shared aliases and
borrowed descendants before a reentrant callback runs. Borrowed results cannot
be consumed directly; use `Retain()` first. Validation failures preserve inputs;
failures after handoff leave them consumed.

#### Callback results borrowed from an argument

A returned Lean closure can borrow its result from one of its own arguments.
Its typed `Invoke` requires a `Value<T>` for that argument. The result follows
the argument's original owner, even when the closure returns captured data.
Closing the last shared owner, transferring it, or exiting its creating thread
expires the result and its borrowed descendants, including empty values.

For the [callback-result Owned package](../publish/nuget.md#anchor-a-callback-result-to-its-argument),
save this as `Program.cs`:

```csharp file=dotnet/owned-callback-results.cs
using System;
using LeanBridge.OwnedAggregates;

using var ticket = Api.NewTicket(42, "example");
var value = new Bundle(ticket.Get(), Option<Ticket>.None,
    Array.Empty<Ticket>(), Array.Empty<Ticket>(), new Payload(0, new byte[0]));
using var original = Api.CopyValue(value);
using var closure = Api.MakeRecord(value);
using var borrowed = closure.Get().Invoke(false, original);
using var kept = borrowed.Retain();
Console.WriteLine(Api.Serial(borrowed.Get().Primary));

original.Dispose();
if (!borrowed.IsClosed)
    throw new Exception("The callback result outlived its original owner.");
Console.WriteLine(Api.Serial(kept.Get().Primary));
```

This prints `42` twice. `Retain()` or `Api.CopyValue(borrowed.Get())` creates
independent ownership while the borrow is valid. The wrapper checks its owner
on `Get()`; the bridge does not implicitly retain it for later use.

Host delegates still receive ordinary borrowed payloads. Their result type,
`CallbackResult<T>`, accepts either a raw `T`, or a whole `Value<T>` through an
implicit conversion. The bridge validates and converts the reply before the
callback's borrowed arguments expire. It does not dispose a supplied owner.
With host callbacks enabled in that package, this `Program.cs` prints `42` twice:

```csharp file=dotnet/owned-callback-replies.cs
using System;
using LeanBridge.OwnedAggregates;

using var ticket = Api.NewTicket(42, "example");
var value = new Bundle(ticket.Get(), Option<Ticket>.None,
    Array.Empty<Ticket>(), Array.Empty<Ticket>(), new Payload(0, new byte[0]));
using var whole = Api.CopyValue(value);
using var rawReply = Api.CallbackRecord(value, borrowed => borrowed);
using var wholeReply = Api.CallbackRecord(value, borrowed => whole);
whole.Dispose();
Console.WriteLine(Api.Serial(rawReply.Get().Primary));
Console.WriteLine(Api.Serial(wholeReply.Get().Primary));
```

`OwnedCallbacks.WithRecovery(callback, recoveryValue)` accepts either reply
form too. Expired whole replies and uninitialized `default(CallbackResult<T>)`
reject. Call `Retain()` inside the callback to keep one of its borrowed resources.

An anchored native closure's `AsCallback` preserves its native type and identity;
it does not produce a raw-input host delegate. Pass it directly to the generated
native-callback overload. Functions, receiver methods, and returned closures
provide typed overloads for combinations of native closures and host delegates.
Host callbacks remain synchronous and call-scoped.

#### Methods and properties

When the package declares receiver exports, its resource-containing results
use nominal owners such as `TicketValue : Value<Ticket>`. Call methods on the
owner and read properties directly. `Share()` and `Retain()` preserve the
nominal owner type, including calls through a `Value<Ticket>` reference.

For the receiver-enabled `Owned` package, save this as `Program.cs`:

```csharp file=dotnet/owned-receivers.cs
using System;
using LeanBridge.OwnedAggregates;

using var original = Api.NewTicket(42, "example");
Console.WriteLine(original.Serial);

using var borrowed = original.RetainTicket();
using var independent = borrowed.Retain();
original.Dispose();
if (!borrowed.IsClosed)
    throw new InvalidOperationException("The borrowed result must expire with its owner.");

Console.WriteLine(independent.Serial);
```

This prints `42` twice. The exported `RetainTicket()` method returns a borrow
in this package; the bridge's `Retain()` operation creates an independent owner.
The package's generated signatures and ownership documentation distinguish them.

Properties are read-only C# properties, not zero-argument methods. A property
returning Lean `Unit` has C# type `Unit`; ordinary Unit-returning functions and
methods return `void`. A property on a whole record owner is separate from a
record field: `owner.Primary` calls Lean, while `owner.Get().Primary` reads the
underlying record's field.

Members check their original owner on every call and keep it alive until the
call returns or throws. Consuming methods close shared aliases at the Lean
call boundary. A result anchored to another argument follows that argument's
lifetime, not the receiver's. Raw resource views expose only members that do
not consume or anchor their receiver. Static `Api` functions remain available.

### Named aliases

Copied Lean aliases use their target's C# values. A `Count` alias of `UInt32`
accepts and returns `uint`; an alias of a copied record uses that record class.
Alias chains and aliases nested in arrays, Lists, options, results and record
fields retain their conversion rules. Aliased `Nat` still rejects negative
`BigInteger` values, while aliased `Int` accepts them.

C# `using` aliases are local to source files, so a NuGet assembly cannot export
them as named types. The package keeps Lean alias names, original targets, and
chains in `lean-bridge/dotnet/binding-manifest.json`, its README and XML API
documentation. Its method and record-field documentation names the original
contract types. No wrapper objects or consumer configuration are required.

For the `Lean.Aliases` acceptance package, reference its prepared NuGet archive
and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Aliases;

uint count = Api.Make(); // Lean Count = AU32 = UInt32
Console.WriteLine(Api.Increment(count)); // 42, Lean OtherCount = UInt32
uint[][] rows = { new uint[] { 1, 2, 3 }, Array.Empty<uint>() };
Console.WriteLine(string.Join(", ", Api.ReverseRows(rows)[0])); // 3, 2, 1
```

`Rows` retains its `Array (List Count)` contract even though C# uses `uint[][]`.
Returned arrays own independent copies. Alias names are not new CLR identities;
for example, the assembly does not declare a `LeanBridge.Aliases.Count` type.
The [installed alias checks](../evidence/dotnet-aliases-20260921.md) cover both
source paths, exact diagnostics, conversion cleanup, and SDK-free execution.

### Lists

Lean `List T` uses `T[]` in C# inputs, results and record fields. The adapter copies every element, preserves order and duplicates, and returns independent arrays. Lists can nest with arrays, records, `Option`, `Except`, and binary products. List and Array remain distinct in the Lean signature and Binding IR, even though both use C# arrays.

For the `Lean.Lists` acceptance package, reference its prepared NuGet archive and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Lists;

uint[] input = { 1, 2, 2, 3 };
uint[] reversed = Api.ReverseUint32(input);
Console.WriteLine(string.Join(", ", reversed)); // 3, 2, 2, 1
reversed[0] = 99; // input still contains 1, 2, 2, 3
Console.WriteLine(Api.ReverseUint32(Array.Empty<uint>()).Length); // 0
```

Pass an array, not `List<T>` or another `IEnumerable<T>` implementation. Null arrays and invalid nested payloads throw. Existing copy budgets and the 32-level type limit apply. The adapter checks native sequence lengths, missing buffers, and alignment before allocating an output array or reading elements. [Installed List checks](../evidence/dotnet-lists-20260920.md) cover both source paths, compiler rejections, cleanup failures, and deployments with no SDK. Lists also work in [structured callbacks](#structured-callback-values).

### Options, results, and products

Ordinary-source and reviewed NuGet packages support `Option`, `Except` and binary products, including mixtures with arrays, Lists, and copied records. The package generates readonly C# value types `Option<T>` and `Result<T, E>`; products use native `(A, B)` tuples. Nested products retain their binary structure.

For the `Lean.Compounds` acceptance package, use its prepared NuGet archive as the project dependency and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Compounds;

var present = Api.OptionUint32(Option<uint>.Some(42));
Console.WriteLine(present.Value); // 42

var nested = Option<Option<Unit>>.Some(Option<Unit>.None);
Console.WriteLine(Api.Classify(nested)); // 1, distinct from outer None
Console.WriteLine(Api.TupleUint32((1, 2))); // (2, 1)

var result = Api.Duplicate(Option<byte[]>.None);
if (result.IsError)
    Console.WriteLine(result.Error); // empty
```

`Option<T>.None` and `default(Option<T>)` mean absence. `Some(default(Unit))` means a present Unit; `Some(Option<U>.None)` preserves the inner absence. Read `Value` only when `IsSome` is true. A null reference payload inside `Some` still fails the payload's conversion rules.

Lean `Except E T` uses `Result<T, E>.Ok(value)` or `.Err(error)`. Check `IsOk` or `IsError`, then read `Value` or `Error`. Domain errors return `Err`; load and conversion failures throw exceptions. An inactive payload property throws `InvalidOperationException`. `default(Result<T, E>)` has no branch and is rejected at the boundary. The wrappers compare active payloads by value, including nested arrays, and support safe `ToString()` calls in every state.

Calls copy array contents even when an option, result, or tuple contains them. Returned arrays do not alias the input or each other. The existing 16 MiB conversion budgets and 32-level type limit also apply to compounds. [Compound acceptance](../evidence/dotnet-compounds-20260920.md) covers installed packages, compiler rejections, runtime-only deployment, and separately instrumented cleanup checks. Compounds also work in [structured callbacks](#structured-callback-values). Resource-containing aggregates use the [ownership profile](#resource-containing-values).

### Tagged variants

Concrete copied Lean inductives use an abstract record and one sealed record per
constructor. Construct and pattern-match the named cases; you do not supply a
numeric tag or a native layout. Constructor and property names use PascalCase.
Trailing underscores remain when they distinguish source names.

For the `Lean.Variants` acceptance package, install its prepared NuGet archive
using the local-feed steps above and save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Variants;

var value = new SignalData(42, "ready");
Signal result = Api.Next(value);
Console.WriteLine(result switch
{
    SignalIdle => "Idle",
    SignalStopped => "Stopped",
    SignalData(var count, var label) => $"{count}: {label}",
    SignalMarker => "Marker",
    _ => throw new InvalidOperationException("Unknown constructor")
});
```

Run `dotnet run --no-restore`. Cases can contain all nineteen primitives,
copied records, arrays, Lists, options, results, products, and other admitted
variants. Only the active case is converted. Empty cases and cases carrying
`Unit` remain distinct. Null cases, active null fields, and unrecognized derived
records reject before Lean runs.

Returned arrays own independent storage. Record properties are init-only, but
their array elements remain mutable. Generated records compare nested contents
by value and retain constructor identity. The existing
32-level type bound and 16 MiB native copy budget apply. Failures release
scoped scratch buffers and native outputs. See the
[installed variant checks](../evidence/dotnet-variants-20260921.md).
See [recursive values](#recursive-values) for recursive families. Acyclic variants also work in [structured callbacks](#structured-callback-values). Variants that carry resources use [resource-containing values](#resource-containing-values).

### Comparing copied values

Generated records, named variant cases, `Option`, and `Result` compare payloads
structurally, including nested arrays and tuples. Equal values have equal hash
codes, so independently copied values work in dictionaries and hash sets.
Different record types and variant constructors stay distinct. `None`,
`Some(None)`, `Ok`, and `Err` also stay distinct. Floating-point comparisons follow
.NET equality: NaNs compare equal, as do positive and negative zero.

Direct C# arrays and tuples keep their language equality behavior. Use
`StructuralComparisons.StructuralEqualityComparer` to compare their nested
contents. For the `Lean.Compounds` package, save this as `Program.cs`:

```csharp
using System;
using System.Collections;
using LeanBridge.Compounds;

var first = Option<byte[]>.Some(new byte[] { 0, 255 });
var second = Option<byte[]>.Some(new byte[] { 0, 255 });
Console.WriteLine(first == second); // True

var left = (new uint[] { 1, 2 }, new byte[] { 0, 255 });
var right = (new uint[] { 1, 2 }, new byte[] { 0, 255 });
Console.WriteLine(StructuralComparisons.StructuralEqualityComparer.Equals(left, right)); // True
```

Arrays remain mutable. Do not change a value's contents while it is a dictionary
key or hash-set member. Comparison does not relax conversion rules: an active
null payload still fails when passed to Lean.

### Callbacks and returned Lean functions

Ordinary-source and compiler-checked reviewed packages accept synchronous callbacks and returned functions across all nineteen primitives and acyclic copied values. Callbacks use typed `Func<...>` delegates, or `Action<...>` for a Unit result. Parameters and results retain their ordinary C# mappings, including `BigInteger` and `Rune`. No native pointer or marshalling code appears in your application.

For the Aurora acceptance package, add these calls to `Program.cs`:

```csharp
Console.WriteLine(Api.CallWord(40, value => value + 1)); // applies twice: 42
using var addTwo = Api.MakeWord(2);
Console.WriteLine(addTwo.Invoke(40));                  // 42
Console.WriteLine(Api.CallWord(40, addTwo.Invoke));    // 44
```

Host callbacks borrow the enclosing call. The adapter keeps delegates alive while Lean uses them and supplies independent managed copies of strings, bytes, and exact integers. You may retain those copied arguments. Lean must not retain the host function; invoking an expired borrow throws. Nested synchronous calls are supported up to 64 active native callable invocations.

A callback exception returns to the C# caller as the same exception object, with its original stack, after native cleanup. Later callbacks in that failed Lean call do not run. Task-returning delegates do not match the generated signatures. The adapter rejects `async void` delegates, including multicast entries, before invoking them. Callbacks must finish their work synchronously; do not start detached work that uses a borrowed Lean function.

Returned functions use `LeanClosure<TDelegate>`. Call `Invoke` on the thread that created the closure. `Dispose` is idempotent, can run on another thread, and defers native release until an active invocation finishes. All aliases, including a saved `Invoke` delegate, reject calls after disposal. Keeping that delegate keeps the lease alive. `IsClosed` reports explicit disposal; finalization releases abandoned leases as a fallback. Use `using` for deterministic cleanup.

The runtime shares a capacity of 4,096 closure identities. Each call has a 16 MiB conversion budget; the limit does not bound Lean's own allocations. Calls in a forked child require starting a fresh process. This callable profile does not carry recursive payloads or resources or deliver results asynchronously: see [recursive callback values](#recursive-callback-values), [resource-containing values](#resource-containing-values) and [tasks and streams](#await-tasks-and-pull-streams). The [installed callable checks](../evidence/dotnet-callables-20260919.md) record exact values, exceptions, ownership and source-free execution.

If a record contains a leased Lean function, retain the function if it must
outlive the record's original wrapper. For example, in the
[Tariff package](../evidence/dotnet-function-fields-20261126.md):

```csharp
var tariff = Api.MakeTariff(40);
using var quote = tariff.Quote.Retain();
tariff.Quote.Dispose();
Console.WriteLine(Api.ApplyTariff(new Tariff(quote), 2)); // 42
```

A package that declares `TariffInput` also accepts a function you write in
C#. For example, the delegate below reads the current fee on each call:

```csharp
uint fee = 40;
var input = new TariffInput(units => units + fee);
Console.WriteLine(Api.ApplyTariffWithHostFields(input, 2)); // 42
fee = 5;
Console.WriteLine(Api.ApplyTariffWithHostFields(input, 2)); // 7
```

You can reuse the input, but each call only borrows the delegate until it
returns. If Lean sends that function back, invoking it later throws without
calling your delegate. Pass a leased Lean function instead when the returned
record needs a callable that outlives the call. Passing a `Tariff` to the
same method preserves that lease; the new input wrapper does not own it.

When Lean passes a function directly to your callback, the function is
borrowed until your callback returns or throws. Call `Retain()` **inside**
the callback if you need to invoke it later. In the Tariff example,
`quote.SameIdentity(lease)` compares the underlying Lean function while
both wrappers are live. Keeping the lease does not extend the borrow:
after return, invoking or comparing the borrowed wrapper throws, while
the lease still works until you dispose it. See the
[C# client](../../tests/fixtures/structured-types/tariff-incoming.cs).

### Structured callback values

The prepared `Lean.Structured` NuGet package uses typed `Func` delegates for
arrays, Lists, nested options, results, binary tuples, copied records, named
variants, and aliases. These shapes also work in returned function arguments,
results, and captured values. Install the archive using the local-feed steps
above, then save this as `Program.cs`:

```csharp
using System;
using LeanBridge.Structured;

var rows = new[] { Option<string>.None, Option<string>.Some("original") };
var copied = Api.CallArray(rows, values =>
{
    values[1] = Option<string>.Some("copied");
    return values;
});
Console.WriteLine(copied[1].Value);
Console.WriteLine(rows[1].Value == "original");

using var captured = Api.MakeArray(rows);
rows[1] = Option<string>.Some("changed after capture");
Console.WriteLine(captured.Invoke(true, Array.Empty<Option<string>>()).Length);
```

Run `dotnet run --no-restore`. The [installed checks](../evidence/dotnet-structured-callables-20260924.md)
cover both build paths. Callback inputs and results own independent
managed storage, including nested arrays. You may keep a callback argument
after the call returns. `None`, `Some(None)`, and `Some(Some(default(Unit)))`
remain distinct; `Result` retains success and error branches. Aliases use their
target's C# type. Exceptions propagate after scoped buffers and native results
are released. Use `using` to dispose returned closures.

The 16 MiB per-call copy budget and 32-level acyclic type bound still apply.
[Recursive callback payloads](#recursive-callback-values) use the finite-graph
projection below. Resource-containing aggregates use the [ownership profile](#resource-containing-values). Host
callbacks borrow the call and must finish synchronously.

### Find out why a callback failed

The [CallbackSubtypes example](../../tests/fixtures/onboarding/callback-subtypes/CallbackSubtypes.lean)
asks a C# function for a positive number. Lean also needs a valid fallback
so it can finish unwinding a failed call. The caller gets the error, not the
fallback.

Use the local `callbacksubtypes` package at version `[1.0.0]` with nullable
reference types enabled. In this example, the fallback is valid, but the
callback returns zero.

```csharp
using System;
using System.Numerics;
using LeanBridge.Callbacksubtypes;
using LeanBridge.Callbacksubtypes.Checked;

var handler = new WithRecovery<Func<BigInteger, BigInteger>, BigInteger>(
    number => number - 1, Recovery: 1);
if (!CallHostInput.TryCreate(handler, out var input, out var problem))
{
    Console.WriteLine(problem.Code ?? problem.Kind.ToString());
    return;
}

try
{
    Console.WriteLine(input.Call());
}
catch (LeanBridgeException error) when (error.Issue is not null)
{
    Console.WriteLine(error.Issue.Code);
}
```

Lean passes `1` to the callback. Subtracting one gives zero, so this prints
`validation.callback.result`. Change the subtraction to addition and the
call returns `2`. Now set `Recovery: 0`. You'll see
`validation.callback.recovery` before the callback runs.

`TryCreate` saves a copy of the data, including the fallback. It keeps the
delegate itself, so a variable the callback reads can change between calls.
If the callback throws, you get the original C# exception.

The same package can return a Lean function. Use `using` to release it:

```csharp
using var positive = Api.MakeClosure(1);
try
{
    positive.Invoke(0);
}
catch (ValidationException error)
{
    Console.WriteLine(error.Issue.Code); // validation.closure.argument
}
Console.WriteLine(positive.Invoke(3)); // 3
```

Run the function on the thread that created it. A rejected argument
doesn't close the function. Calling it after disposal throws
`ObjectDisposedException`.

### Recursive callback values

Save this example as `Program.cs` in a project that references the prepared
`Lean.Structured` package:

```csharp
using System;
using LeanBridge.Structured;

var original = new TreeLeaf(19);
var changed = Api.CallRecursive(original, tree => tree is TreeLeaf leaf
    ? new TreeLeaf(leaf.Value + 1)
    : tree);
Console.WriteLine(((TreeLeaf)changed).Value);

using var choose = Api.MakeRecursive(original);
Console.WriteLine(((TreeLeaf)choose.Invoke(true, changed)).Value);
Console.WriteLine(((TreeLeaf)choose.Invoke(false, changed)).Value);
```

The output is `20`, `19`, then `20`. Callback inputs and results have independent
copied storage. `TreeBranch.Children` is a typed array, and transparent aliases
keep the underlying C# value type.

Callbacks use synchronous `Func` or `Action` delegates and expire when their
exported call returns. Returned `LeanClosure` values expose `Invoke`, `IsClosed`,
and `Dispose`; `using` releases the native identity deterministically. A closure
runs on its creating thread and process. Disposal during an active call defers
release until the call returns. Callback exceptions retain their object identity
after conversion storage is released.

Conversions allow 128 value levels, 262144 visited nodes, a 16 MiB native-copy
budget, and a separate 16 MiB conversion-storage budget. Native reentry allows 64
active calls, and owned closures share 4096 identity slots. These bounds do not
limit all CLR allocations or Lean working memory. Invalid copied inputs and
depth/node limits raise `ArgumentException`; native allocation or identity-arena
exhaustion raises `OutOfMemoryException`. Those errors allow subsequent calls.
Malformed native output retires the runtime.

When a synchronous host callback returns a selected `Subtype` or checked record,
pass a generated `WithRecovery<TDelegate, TResult>` containing the delegate and
one valid proof-free result value. Checked records keep their generated nominal
record type; no proof field crosses the boundary. The package validates the
recovery before application execution. Lean uses it only to finish cleanup when
the callback's actual reply fails the selected constructor; it is never returned
as successful output. A returned `LeanClosure` validates selected `Subtype` and
checked-record arguments before invoking Lean and remains open after rejection.

The [required remaining-host workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/callback-checked-record-remaining.yml)
builds ordinary-source and independently reviewed NuGet packages, deletes the
author source, installs the package offline, runs 30 independent C# checks, then
replays the deployed assembly on an SDK-free .NET 8 runtime.

Resource-containing aggregates, callable identities inside copied containers,
retained host callbacks, asynchronous delivery, and post-fork calls are not part
of this projection.

The [installed acceptance record](../evidence/dotnet-recursive-callables-20260926.md)
includes both source paths, fault injection, typed callers, and SDK-free execution.

### Alpha interoperability example

The following example consumes `LeanBridge.Alpha.0.0.0.nupkg`. Its fixture API is separate from the ordinary packages above and also demonstrates identity-bearing resources.

## Create the application

Create an empty directory and save these two files inside it.

`Consumer.csproj`:

```xml file=dotnet/Consumer.csproj
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="Program.cs" />
    <PackageReference Include="LeanBridge.Alpha" Version="0.0.0" />
  </ItemGroup>
</Project>
```

`Program.cs`:

```csharp file=dotnet/Program.cs
using LeanBridge.Alpha;

static void Check(bool condition, string message)
{
    if (!condition) throw new Exception(message);
}

using var box = new Box(42);
Check(box.Read() == 42 && ReferenceEquals(box.Identity(), box), "Box identity");
Console.WriteLine($"Box: {box.Read()}");

var payload = Alpha.RoundTrip(new Payload(
    true, 41, "Lean λ", new byte[] { 0, 255 }, new uint[] { 0, uint.MaxValue }));
Check(!payload.Enabled && payload.Count == 42 && payload.Label == "Lean λ"
    && payload.Bytes.Span.SequenceEqual(new byte[] { 0, 255 })
    && payload.Values.Span.SequenceEqual(new uint[] { 0, uint.MaxValue }), "Payload");
Console.WriteLine($"Payload count: {payload.Count}");

var callback = Alpha.WithCallback(40, value => value + 2);
Check(callback == 44, "Callback result");
Console.WriteLine($"Callback: {callback}");

using var adder = Alpha.MakeAdder(2);
Check(adder.Invoke(40) == 42, "Returned callable");
Console.WriteLine($"Callable: {adder.Invoke(40)}");

try
{
    Alpha.WithCallback(40, _ => throw new InvalidOperationException("callback marker"));
    throw new Exception("Callback failure was accepted");
}
catch (InvalidOperationException error) when (error.Message == "callback marker") { }

adder.Dispose();
adder.Dispose();
box.Dispose();
box.Dispose();
try
{
    box.Read();
    throw new Exception("Closed Box was accepted");
}
catch (DisposedResourceException) { }
try
{
    adder.Invoke(40);
    throw new Exception("Closed callable was accepted");
}
catch (DisposedResourceException) { }
Console.WriteLine("Errors and cleanup: passed");
```

## Restore and run

Set the path to your authenticated package directory, then run these commands from the application directory:

```sh
export LEAN_BRIDGE_NUGET=/absolute/path/to/nuget-package-directory
dotnet restore Consumer.csproj --source "$LEAN_BRIDGE_NUGET" --ignore-failed-sources
dotnet build Consumer.csproj --configuration Release --no-restore --disable-build-servers
dotnet bin/Release/net8.0/Consumer.dll
```

Expected output:

```text
Box: 42
Payload count: 42
Callback: 44
Callable: 42
Errors and cleanup: passed
```

### Bounded integers

A Lean `Fin n` parameter or result is a `System.Numerics.BigInteger`, the same as `Nat`. For `Library.mirror (value : Fin 10) : Fin 10`, `Mirror(3)` returns `6`. `Mirror(10)` throws `ArgumentException` with the message `arg0 is not below its Fin 10 bound`. A negative value throws `ArgumentOutOfRangeException`, as it does for `Nat`. The package checks the bound before it calls Lean, so caller data is unchanged and a later valid call still works. `Fin 0` parameters reject every value, and bounds wider than 64 bits are compared exactly. XML documentation remarks on each method and the package README state the bound.

Both ordinary-source and reviewed-IR packages support Fin through Array/List/Option/Prod/Except compositions, including nonrecursive, nongeneric record and active variant fields. C# products use binary tuples and Except uses generated Result; arrays and lists use typed arrays. Every present bounded leaf is checked. Empty containers, absent options and inactive branches are valid with Fin 0 payload types; a present Fin 0 value is rejected. These runs do not establish callback, recursive, generic, indexed or inherited Fin-field support. See the [structural Fin checks](../evidence/fin-dotnet-hosted-20261008/receipt.json), [scalar checks](../evidence/native-fin-hosts-20261006.md) and [container checks](../evidence/native-fin-containers-20261006.md).

The separate [scalar entry-counter receipt](../evidence/dotnet-fin-dispatch-20261009/receipt.json) records ordinary-source and reviewed-IR NuGet packages after source removal, offline installation and relocation. Rejected `Mirror`, `Impossible`, and `Label` calls entered neither the Lean source nor its C adapter. Valid calls, including those after rejected ones, entered their own source and adapter once. Both consumers passed 2,022 checks on .NET SDK 8.0.424 and runtime 8.0.30 with GDB 13.1 on x86-64 Linux and a glibc 2.36 package floor. The measurement instruments process memory without changing the generated loader or deployed files. It covers these top-level scalar calls, not nested refinements or other platforms.

## Values and cleanup

The [hosted Fin matrix](../evidence/fin-native-hosted-20261010/receipt.json) also verifies ordinary-source and independently reviewed products, arrays of products, and plain record/variant fields on this host. It retains the original installed-package reports and does not extend the earlier reports' dispatch measurements.

### Checked records

Prepared packages expose checked Lean records as generated records containing
only runtime payload fields. Pass those fields without proofs. Lean runs the
constructor selected for each parameter; it can reject or normalize the input.
A rejected call leaves your record unchanged and names the parameter and
constructor. Results contain copied payloads with proofs erased.

The [installed checked-record tests](../evidence/checked-record-native-promotion-20261011.md)
cover ordinary-source and independently reviewed packages, including packages
that only return checked records. They test `Interval`, `Sized 3`, and
`Bounded 0 101`. Nested records, callbacks, owned values, and general dependent
payloads are not included.

The [nested checked-record archive](../evidence/nested-checked-record-dotnet-20261016/index.json) adds a generated `Packet` with a `Fin 10` digit and checked `Nat` subtype word. Full packages check direct and repeated parameters, arrays, Lists, options, tuples, both `Result` branches, enclosing record fields and active variant fields. Separate standalone result-only packages return arrays and options without input-constructor metadata. Ordinary source and independently reviewed IR each reproduce the complete NuGet package from two author roots, remove author sources before offline restore, replay unchanged callers after relocating the installation, and run again after deleting consumer sources. Rejected graphs stay unchanged and later valid calls recover. These archived runs use .NET SDK 8.0.424 and shared framework 8.0.30 on Linux x64/glibc 2.36 with 64-bit machine words. The [recurring workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-dotnet.yml) checks the same four selections on Ubuntu 24.04 with the glibc 2.38 floor. [Inherited checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md) separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in C# on both source routes. The retained full and result-only NuGet packages preserve aliases, arrays, options, and active variants; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free copied results. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned forms, retained identity, and cyclic host objects remain outside this evidence.

The [hosted zero-payload archive](../evidence/zero-payload-checked-record-dotnet-20261021.md) adds proof-only `Witness`, Unit-bearing `Token`, plain empty `Marker`, options, arrays, and both `Mark` branches in all four ordinary/reviewed full/result-only NuGet routes. `Witness` is a nominal non-null zero-component C# record. Full packages run the selected nullary constructor, reject null without changing caller values and recover on the next call; result-only packages project the same proof-erased carriers without constructor metadata.

### Checked values

Independently reviewed packages support top-level primitive-base `Subtype`
parameters and results. The [reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md)
ran twelve exports with 2,024 checks. They verify constructor selection,
normalization, rejection recovery, and replay after moving the installed package.
Error messages use the parameter names in the reviewed API. These earlier runs cover top-level parameters and results and did not measure
dispatch counts.

A Lean `Subtype` parameter or result over a primitive base, such as `{ value : String // value.length > 0 }`, uses the base's usual type. The package runs the author's checked constructor from the export contract before the exported function; a rejected value fails the call with the same invalid-argument error as a `Fin` bound, with the message naming the parameter and constructor (`arg0 was rejected by Library.checkedWord`), and caller data stays unchanged. The exported function receives the constructed value, which a normalizing constructor may change. The package README names each constructor. These earlier checks cover top-level parameters and results; see the [installed checks](../evidence/native-subtype-20261007.md).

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
Retained or asynchronous refined callbacks
remain pending. The [hosted owned-Subtype matrix](../evidence/owned-subtype-promotion-20261023.md) covers one selected `Nat` Subtype field in the tested acyclic `Bundle` owner on both source routes. Host input is validated before ownership transfer; rejection keeps ownership with the caller. Leased or retained results preserve the owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs and owned Subtype callback positions remain separate work. Owned checked-record fields have [separate acceptance](../evidence/owned-checked-record-promotion-20261025.md). The structural-container runs above do not
measure dispatch counts or establish hosted release-floor acceptance.

### Subtypes in copied records

Use the generated C# record or sealed case with its runtime payload fields.
`Nat` Subtype fields use `BigInteger`; callers supply no proofs. The package runs
the constructor selected for each input site, so two methods can accept the
same record type while applying different checks or normalization.

For the full `Nominalsubtypes.Api` fixture package, save this as `Program.cs` in
the consuming project:

```csharp
using System;
using System.Numerics;
using LeanBridge.Nominalsubtypes;

var item = new Envelope(new BigInteger(40), new BigInteger(2));
Console.WriteLine(Api.First(item));                  // 41
Console.WriteLine(Api.Second(item));                 // 42
Console.WriteLine(Api.Nested(new Pair(item, item))); // 4142
Console.WriteLine(Api.Echo(item).Payload);           // 41
Console.WriteLine(item.Payload);                    // 40, unchanged
```

`First` selects `NominalSubtypes.plusOne`; `Second` selects
`NominalSubtypes.plusTwo`. Their limits differ: a payload of 100 rejects in
`First`, while 90 rejects in `Second`. An `ArgumentException` identifies the
field path and selected constructor. The `Digit` field retains its `Fin 3`
bound. Negative `Nat` values, null payloads and malformed cases also reject.
A failed call preserves the caller's values and allows later valid calls.

Copied results project the values Lean already constructed. Packages that only
return these values need no input constructors; their generated API omits the
checked-input methods.

The [installed C# checks](../evidence/nominal-subtype-dotnet-20261012.md)
cover ordinary-source and independently reviewed full/result-only packages,
including aliases, nested containers, and active variant cases. They ran on
.NET SDK 8.0.424 and shared framework 8.0.30, Linux x64/glibc 2.36, after offline
NuGet installation, installed-tree relocation, and removal of consumer sources.

The [nineteen-base C# checks](../evidence/nominal-primitive-subtype-dotnet-20261015/index.json)
cover all nineteen primitive bases in copied records, variants, aliases and
constructor-free results. The full packages check each site's constructor and
normalization, active variants, exact rejection paths, unchanged caller values
and recovery after rejection. Both author routes reproduce complete NuGet
packages, install offline after author removal, replay after relocation, and run
again after deleting consumer sources. Standalone result-only packages omit
input constructor selections. These checks use 64-bit machine words, .NET SDK
8.0.424 and shared framework 8.0.30 on Linux x64/glibc 2.36.

The
[hosted C# workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-dotnet.yml)
repeats the four source/API selections. Retained or asynchronous refined callbacks, recursive owned graphs, owned callback positions, recursive and dependent Subtypes, plus generic Subtypes beyond the closed `GenericNat` alias, still need
separate acceptance.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

The [hosted value-index matrix](../evidence/checked-record-value-index-matrix-promotion-20261020.md) retains ordinary-source and reviewed NuGet packages for closed `Bool`, `String`, and `Nat` indexed records. Indices remain metadata; callers pass only generated proof-free C# records with `BigInteger` payloads.

### Type conversions

In the [interval example](#check-an-interval-before-using-it), `Api.Widths` checks the endpoints and calculates the width in one call. Use `WidthsInput.TryCreate` to check the input now and calculate later. If you use named arguments, [compare parameter names](../lean/existing-package.md#migrate-named-arguments) before upgrading.

Profiles: C#. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

For NuGet's native delivery profiles, see [synchronous IO and typed errors](#call-synchronous-io), [tasks and streams](#await-tasks-and-pull-streams), [retained C# callbacks](#let-a-lean-task-call-c), and [shared resources](#share-a-lean-resource-across-packages). These profiles are separate from the general audit rows below.

Tested scope for C#: [checked records](../reference/type-evidence.md#checked-records-dotnet), [Subtypes](../reference/type-evidence.md#subtypes-dotnet), [dependent signatures](../reference/type-evidence.md#dependent-signatures-dotnet), [explicit null](../reference/type-evidence.md#explicit-null-dotnet) and [proof erasure](../reference/type-evidence.md#proof-erasure-dotnet). Each linked block states the hosted acceptance and what remains outside it.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `Unit` (input, field, callback input); `void` (result, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass default(Unit); Unit results return void. Unit fields and array elements use the generated Unit value type. Pass default(Unit); Unit callback results use Action and return void. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `byte` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `ushort` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `uint` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `ulong` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `sbyte` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `short` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `long` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Arbitrary-precision BigInteger. Negative input throws; zero and multi-limb magnitudes copy without floating-point conversion. Exact System.Numerics.BigInteger; negative Nat inputs and callback results throw. Copied arguments and captured values remain independent. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Signed arbitrary-precision BigInteger with exact sign and magnitude. Signed exact System.Numerics.BigInteger; no fixed-width or floating-point narrowing. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `double` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `string` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Strict Unicode conversion preserves embedded NUL. Invalid UTF-16 input throws; null is not an empty string. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `byte[]` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied byte arrays with independent returned storage. Null is rejected. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `T[]` (input, result, field); `T[] with independently copied contents` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Recursive copied T[] values, including jagged arrays and arrays of records. Input scratch and deep native outputs are released on failure. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Typed T[] preserves every primitive, element order, empty and nested arrays and records. Returned mutable storage is independent. Null arrays, invalid nested values and oversized copies reject without retaining scratch. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `Option<T>` (input, result, field); `Option<T>.None or Option<T>.Some(value)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated readonly record struct with None and Some factories, IsSome/IsNone and guarded Value. `default(Option<T>)` is None; Some(None) and Some(Some(Unit)) remain distinct. Active null reference payloads reject. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `Result<T, E>` (input, result, field); `Result<T, E>.Ok(value) or Result<T, E>.Err(error)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean `Except E T` uses `Result<T, E>.Ok(value)` or `.Err(error)`. IsOk/IsError select guarded Value/Error. `default(Result<T, E>)` has no branch and rejects at the boundary. Domain errors return Err; bridge failures throw exceptions. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `(A, B) (nested binary products)` (input, result, field); `C# (A, B) tuples (nested binary products)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly two statically typed C# tuple elements, preserving binary nesting. Inputs are copied; returned arrays own independent storage. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `Generated sealed record` (input, result, field); `Generated sealed C# record` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated sealed C# records preserve declared fields through compiler-owned constructors and accessors. Arrays inside returned records are independent copies. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Named sealed C# records preserve declared typed fields through init-only properties, constructors, deconstruction and with expressions. Empty and one-field records remain distinct. Records compare nested payloads structurally and hash consistently; floating equality follows .NET NaN and signed-zero semantics. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `CLR target value; named Lean contract in installed metadata and XML docs` (input, result, field); `CLR target value without an extra wrapper` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Aliases add no wrapper identity or consumer configuration. CLR signatures keep exact widths, BigInteger, Rune, typed arrays and copied records. Nat rejects negatives despite sharing BigInteger with Int. Unit results return void; nested Option/Result presence and existing copy budgets remain unchanged. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `abstract C# record with sealed named constructor records` (input, result, field); `Abstract record with named sealed constructor records` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Construct and pattern-match named case records without numeric tags or unmanaged layouts. Empty cases and Unit payloads stay distinct. Inputs and outputs contain independent copied storage. Only the active payload is converted; invalid native tags reject before union reads. Scoped scratch disposal and native output guards release partial conversions on errors. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `Ticket` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass a live Ticket from the same runtime. Preserve the owner while borrowing and release each owned result once. Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `Func<...> / Action<...>` (input); `PackQuoteArgument0Closure` (result); `TariffInput delegate` (field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Typed synchronous Func/Action delegates borrow the call. Exceptions preserve their original object and stack after cleanup. Async void delegates reject before execution. Register the host function before use. A returned callable holds a lease whose validity depends on its registration. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `T[]` (input, result, field); `T[] with independently copied contents` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Typed C# arrays preserve empty Lists, order, duplicates and nesting. Returned arrays and mutable payloads own independent storage. Null arrays and invalid payloads reject; native lengths, missing buffers and alignment are checked before output allocation or reads. Scratch and native output cleanup runs on conversion failure. Generated values preserve option presence, domain branches, constructor identity and independent storage. Scoped owners retain callback result buffers through native copying. Callback exceptions propagate after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `System.Text.Rune` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. Rune preserves supplementary characters; System.Char alone cannot. System.Text.Rune stores one Unicode scalar, including NUL and supplementary code points. Surrogates are rejected by its constructor. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `ulong` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. ulong for the 64-bit compiled Lean target; all bits are preserved. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `long` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. long for the 64-bit compiled Lean target; signed endpoints are preserved. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `System.Numerics.BigInteger checked against the declared bound` (input); `BigInteger below the declared bound` (result); `System.Numerics.BigInteger checked against the field's closed bound` (field); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use BigInteger values with exact closed bounds. Arrays and Lists use typed arrays, products use binary tuples, Option uses generated None/Some, and Except uses generated Result. Named record and active variant fields retain their bounds. Empty, absent and inactive Fin 0 payloads are valid; every present Fin 0 value is rejected. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `BigInteger, string and byte[], checked by the exported Lean validator and constructed by the adapter before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `the base value projected from the proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `corresponding C# primitive value in generated sealed records and active case records across all nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean with an explicit typed recovery` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. [Tested scope](../reference/type-evidence.md#subtypes-dotnet) |
| `Checked records and closed Nat indices` | `Generated record with BigInteger and BigInteger[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal non-null zero-component C# Witness record; Token keeps its generated Unit property and Marker remains a distinct zero-component record; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated record with BigInteger and BigInteger[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal non-null zero-component C# Witness result; Token keeps its generated Unit property and Marker remains a distinct zero-component record; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Generated sealed Packet record with BigInteger Digit and Word fields nested inside Holder and ChoicePacket; no proof field; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `generated proof-free record values checked by the selected constructor in returned-closure inputs; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `generated proof-free record values from a host callback checked by Lean through an explicit typed recovery; checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. [Tested scope](../reference/type-evidence.md#checked-records-dotnet) |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. [Tested scope](../reference/type-evidence.md#dependent-signatures-dotnet) |
| `Recursive copied structures` | `Named records and sealed constructor cases; typed arrays, Option<T>, Result<T, E> and tuples` (input, result, field); `Named sealed C# records and constructors, typed arrays, synchronous Func/Action delegates and owned LeanClosure values` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated records and cases preserve direct and mutual recursion. Typed arrays remain mutable; calls return independent copied storage. Cycles, null payloads and malformed branches reject. Conversions enforce 128 value levels, 262,144 visited values and separate 16 MiB native-copy and scratch/output budgets. Native outputs and partial input allocations are released on failure. Recursive records, variants and aliases retain typed C# representations and independent copied storage. Callback scopes retain reply buffers until native copying finishes. Exceptions retain their identity after cleanup. Malformed native output retires the runtime. Owned closures defer disposal during active calls, and finalizers release abandoned identities. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete static C# method for each configured specialization` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature); `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. [Tested scope](../reference/type-evidence.md#proof-erasure-dotnet) |
| `Optional parameter with default` | `Generated no-argument overload plus the full typed overload` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `nullable T; Option<T> remains explicit None/Some` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. [Tested scope](../reference/type-evidence.md#explicit-null-dotnet) |
| `IO α` | `Bound method on the registered Box` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Observe the operation in call order. Handle an IO failure separately from a returned domain value. Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | `Reject returning a faulted Task` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Check the declared failure of the operation before using its result. A task can also fail later. Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | `DeclaredError<Box>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Read the typed payload at the failing stage. Keep a returned error value distinct from an exception or status failure. Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | `Task<Box>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Drive the host scheduler or poll the operation until it settles. Check the result before accessing its value. Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | `Box` (input, result, callback input, callback result); `Meter` (field) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Register the host implementation before calling. Preserve object identity, including aliases in record fields. Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `PackQuoteArgument0Closure` (input, field, callback input, callback result); `LeanClosure<TDelegate>` (result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Keep the captured state alive while invoking the closure. A retained callable must be released according to the package contract. `LeanClosure<TDelegate>` owns a captured Lean function. Use Invoke, IsClosed and Dispose; all delegate aliases share its lifetime. Invocation requires the creating thread. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | `CancellationToken` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Request cancellation while work is pending. Account for cleanup before releasing the binding. Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | `Disposable Dials cursor with MoveNext()` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Read one item at a time. Distinguish exhaustion from an empty item and close the cursor on early exit. Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | `IAsyncEnumerable<Box>` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Request the next item only after the previous pull settles. Observe terminal errors and release the stream on early exit. Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

These mappings describe the prepared Alpha NuGet package's `LeanBridge.Alpha` namespace.

| Lean type | C# type | Conversion rules |
| --- | --- | --- |
| `Bool` | `bool` | Native Boolean value. |
| `UInt32` | `uint` | Full unsigned 32-bit range. Use `checked` when converting signed or wider application values. |
| `String` | `string` | Encoded as UTF-8 across the native boundary; `null` is rejected. |
| `ByteArray` | `ReadOnlyMemory<byte>` | Accepts a `byte[]`; `Payload` copies it and exposes read-only memory. |
| `Array UInt32` | `ReadOnlyMemory<uint>` | Accepts a `uint[]`; `Payload` copies the elements. |
| `Payload` | `Payload` | Sealed record with get-only properties and copied buffers. |
| `Box` | `Box` | `IDisposable` resource; `Identity()` returns the same wrapper. Use `using`. |
| `UInt32 → UInt32` callback | `Transform` | Generated `uint Transform(uint value)` delegate; runs synchronously. |
| Returned Lean closure | `OwnedTransform` | `IDisposable` resource with `Invoke(uint)`; use `using`. |

It does not map Lean arbitrary-precision integers to `uint` or automatically turn a Lean function into a .NET `Task`.

### Values and resource ownership

Lean `UInt32` maps to C# `uint`. The public API also copies `bool`, UTF-8 strings, byte sequences, and unsigned integer sequences. `Payload` copies incoming buffers; its `Bytes` and `Values` properties expose `ReadOnlyMemory<T>`.

Alpha's `RoundTrip` flips `Enabled` and increments `Count`, preserving the label and buffers. `WithCallback` calls your delegate with the input plus one, then adds one to its result: `40 → 41 → 43 → 44`. Callbacks run synchronously. `MakeAdder(2)` returns a Lean callable that adds two.

`Box` and `OwnedTransform` implement `IDisposable`. Use `using` so exceptions also release them. `Box.Identity()` returns the same managed wrapper. Repeated disposal is harmless; subsequent calls raise `DisposedResourceException`. The example closes both resources early to check that behavior.

## Errors and troubleshooting

These notes apply to the Alpha example above.

- An exception thrown by your callback propagates back as the original .NET exception. The example handles `InvalidOperationException`.
- Other reported Lean/native failures raise `LeanBridgeException` or its generated subclasses. Catch the specific failure your application can handle.
- If restore cannot find `LeanBridge.Alpha`, check that the source directory contains the original `LeanBridge.Alpha.0.0.0.nupkg` and the project requests version `0.0.0`.
- A native-library load error can indicate an unsupported architecture, an older glibc, or a missing packaged library. Inspect the original archive and the platform requirements. Do not substitute arbitrary system Lean libraries.
- For the Alpha fixture, leave `LEAN_BRIDGE_NATIVE_ROOT` unset; it overrides the packaged native-library location. Ordinary NuGet packages always load their supplied native assets and do not use this override.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers C# on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the C# / .NET build-and-publish guide](../publish/nuget.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Author, publish, and verify

Continue in the [build-and-publish workflow](../publish/nuget.md). Maintainers run the [installed consumer checks](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/nuget.md).
