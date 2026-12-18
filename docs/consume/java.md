# Java

Install a prepared Maven JAR and call its generated Java API. The JAR carries the compiled Lean component and shared runtime. Consumers need Java, not Lean or handwritten native conversions.

## Use a prepared release

### Prerequisites

Use JDK 22 and Maven on x86-64 Linux with glibc 2.38 or newer. Check `java -version`, `javac -version`, `mvn -version`, and `ldd --version`; Maven must also run on JDK 22. The [support contract](../consumer-support.v1.json) records this JVM profile.

Follow [Use a prepared release](receive-package.md) to obtain and authenticate the package. Keep its POM and JAR together. No Maven Central publication is assumed.

### Call an ordinary Lean package

The package README names its Maven coordinate, Java package and functions. The local acceptance package uses `com.acme:maple-api:2.0.0-rc.1` and `org.leanbridge.maple.Api`. These coordinates identify a test archive, not a Maven Central release.

Install the original JAR and POM into your local Maven repository:

```sh
export LEAN_BRIDGE_MAVEN_RELEASE=/absolute/path/to/maple-release
export LEAN_BRIDGE_M2="$PWD/.m2"
mvn --batch-mode --quiet "-Dmaven.repo.local=$LEAN_BRIDGE_M2" \
  org.apache.maven.plugins:maven-install-plugin:3.1.4:install-file \
  "-Dfile=$LEAN_BRIDGE_MAVEN_RELEASE/archives/maple-api-2.0.0-rc.1.jar" \
  "-DpomFile=$LEAN_BRIDGE_MAVEN_RELEASE/archives/maple-api-2.0.0-rc.1.pom"
export LEAN_BRIDGE_JAR="$LEAN_BRIDGE_M2/com/acme/maple-api/2.0.0-rc.1/maple-api-2.0.0-rc.1.jar"
```

Maven downloads its install plugin on the first run. The Lean package comes from the supplied archives. Save `Example.java`:

```java
import java.math.BigInteger;
import org.leanbridge.maple.Api;

class Example {
    public static void main(String[] args) {
        System.out.println(Api.echoNat(BigInteger.ONE.shiftLeft(200)));
        System.out.println(Api.echoText("Lean λ🌿"));
        System.out.println(Api.matrix(new long[] {1, 2, 3})[1][2]);
    }
}
```

```sh
javac --release 22 -encoding UTF-8 -cp "$LEAN_BRIDGE_JAR" Example.java
java --enable-native-access=ALL-UNNAMED -cp ".:$LEAN_BRIDGE_JAR" Example
```

UInt8 and UInt16 use range-checked `int`; UInt32 uses range-checked `long`. UInt64, Nat and Int use `BigInteger`. Signed integers and floating-point values use their corresponding Java primitives. Arrays and Lists use typed Java arrays, ByteArray uses `byte[]`, and copied structures become Java records. Unit inputs use the generated `Unit.INSTANCE`; Unit results return `void`.

Calls copy nested inputs and outputs. Null, negative Nat, out-of-range unsigned values and malformed UTF-16 throw. Native input and output conversions share a 16 MiB budget; the Java input scratch budget is also bounded. An oversized result throws after Lean returns. Scoped native memory and deep owned results are released on failure. The loader checks bundled native hashes, shares a compatible runtime and removes its private extracted files at normal JVM shutdown.

### Bind an application-owned class

If a prepared package imports a JVM class, pass the matching public class to
its generated `Api.bindHosts`. For example, the Workshop fixture declares a
constructor, a read method, a mutable level and an identity method. Its Java
application can supply this class:

```java
public final class Meter {
    private long level;
    public Meter(long initial) { level = initial; }
    public long read() { return level; }
    public long getLevel() { return level; }
    public void setLevel(long n) { level = n; }
    public Meter identity() { return this; }
}
```

In an application method that can throw `Exception`:

```java
try (var api = org.leanbridge.workshop.Api.bindHosts(Meter.class)) {
    Meter meter = api.make(21);
    api.update(meter, 34);
    if (api.identity(meter) != meter || meter.read() != 34) throw new AssertionError();
}
```

Binding checks the member signatures before returning. Lean `UInt32` uses
Java `long` in the range 0–4,294,967,295. If a method throws and Lean
propagates the original error, Java receives the same exception object.
Three exceptions to recovery are `VirtualMachineError`, `LinkageError` and
`ThreadDeath`. The throwing call preserves the original throwable and
retires the shared Lean runtime. Catching it inside a host method cannot
re-enable calls through this package or another package using that runtime.
Closing the binding ends calls through that binding; it does not close
your application object.

When a synchronous export uses a record containing your class, the generated
record has the same type parameter as the binding. For example, `Pair<Meter>`
has typed getters: `pair.getLead()` returns the original meter, while
`pair.getSample()` returns a copy of the byte array. Use try-with-resources for
each record you receive. Closing the record ends access through its getters;
it doesn't close its meters or revoke a Lean function that retained them.

A factory can return a Lean function that remembers a particular meter.
For a package exporting `remember : Box → IO (Box → IO Box)`:

```java
try (var api = org.leanbridge.workshop.Api.bindHosts(Meter.class)) {
    Meter captured = api.make(12);
    try (var remember = api.remember(captured)) {
        if (remember.invoke(api.make(19)) != captured) throw new AssertionError();
    }
}
```

Keep the binding open while using the function. Closing just the function
releases its capture; closing the binding revokes all functions it created.
An invocation already executing can finish if its own function is closed
from an application method. Later calls fail with `IllegalStateException`.
The callable also implements the standard Java functional interface for its
signature. For example, a worker that takes a `Function<Meter,Meter>` accepts
`remember` directly. If a member throws, the worker receives the original
exception, including a checked exception.

If Lean returns `Except Meter Meter`, both branches of the generated
`Result<Meter,Meter>` carry the original object. If Lean *throws* a meter
through `EIO Meter Unit`, catch the error class for that declaration. For
example, given the Workshop export `rejectBox`:

```java
try {
    api.rejectBox(meter);
} catch (org.leanbridge.workshop.RejectBoxError e) {
    Meter original = e.payload(Meter.class);
    if (original != meter) throw new AssertionError();
}
```

The class argument checks the type; it does not look up a native handle.
For a nested error, the same accessor returns a typed `Result` and checks
the object in the active branch. The payload remains usable after closing
the binding. A wrong class for that object throws `ClassCastException`.

If the package also exports workers, call class-bearing tasks on the same
binding. In the Workshop worker example:

```java
try (var api = org.leanbridge.workshop.Api.bindHosts(Meter.class)) {
    Meter meter = api.make(21);
    Meter returned = api.relay(meter, value -> value).get();
    if (returned != meter) throw new AssertionError();
}
```

The return type of `relay` here is `CompletableFuture<Meter>`. A cursor
returns a `Flow.Publisher<Meter>`; subscription alone does not start the
Lean cursor. Closing the binding cancels its pending tasks and ends its
subscriptions. It does not close the meter or a second binding. A publisher
kept after close cannot start against a new binding. Close is refused while
a synchronous call is active or from inside the binding’s own retained
callback; let that call return first. Workers with copied values only, such
as `Api.scalar(10)`, need no binding.

### Call synchronous IO

An installed Maven package can expose Lean `BaseIO`, `IO` and `EIO` as
ordinary Java methods. A write finishes before the method returns. You don't
create a future, attach a native thread, or start a scheduler.

The [Journal package](../publish/maven.md#export-synchronous-io) writes and
reads a file. Its `choose` method can throw a Lean error containing a
structured value. Run this example with a writable file path; it prints
`ready` and then `37`:

```java
import org.leanbridge.journal.Api;
import org.leanbridge.journal.ChooseError;
import org.leanbridge.journal.Result;

class Example {
    public static void main(String[] args) {
        Api.store(args[0], "ready");
        System.out.println(Api.read(args[0]));
        try {
            Api.choose(true, false, "unused");
        } catch (ChooseError e) {
            Result<String, Long> payload = e.payload();
            if (payload instanceof Result.Err<String, Long> err)
                System.out.println(err.error());
        }
    }
}
```

A returned `Except` is a `Result.Ok` or `Result.Err`; it does not throw.
A thrown `EIO` raises the declaration's exception, such as `ChooseError`,
with a typed `payload()`. A file I/O failure raises `LeanIOException`
with the Lean declaration and an `IOException` cause. These failures leave
the package usable. Invalid inputs are rejected before the call enters Lean.
A malformed native result retires the shared runtime; later calls fail
instead of reusing it.

You can call from platform or virtual threads. Compatible packages serialize
Lean work on one native thread. The [installed checks](../evidence/jvm-sync-io-20261123.json)
cover both thread types, concurrent writes to a Lean counter, and both
package load orders.

### Share a Lean resource between packages

Two installed Maven packages can work on the same Lean object. Here Desk
creates a ticket; Counter increments its count. This prints `42`:

```java
import org.leanbridge.desk.Api;

class Example {
    public static void main(String[] args) {
        try (var ticket = Api.issue(41); var updated = org.leanbridge.counter.Api.bump(ticket)) {
            System.out.println(Api.count(updated));
        }
    }
}
```

Each result is an independently closeable lease. Passing `ticket` borrows it;
`bump` does not take it away. Use `sameResource` to compare Lean object identity
and `retain()` when a second owner needs its own lifetime. A declared exception
whose `payload()` is a resource also gives the catcher a lease to close.
That lease [remains usable after the input closes](../evidence/jvm-error-owner-20261126.md);
use try-with-resources on the payload even if no other handle is open.
Packages built against different definitions of `Ticket` expose different
Java types. The [Maven configuration](../publish/maven.md#export-synchronous-resource-parameters-and-results)
shows how authors select the shared type.

### Iterate without a scheduler

An immediate Lean iterator returns a single-pass, closeable Java iterator.
Use try-with-resources when you might stop early:

```java
try (var values = org.leanbridge.dials.Api.sequence(4)) {
    for (long value : values) {
        System.out.println(value);
        if (value == 1) break;
    }
}
```

Opening the cursor calls the Lean factory. The first `hasNext()` pulls one
item; repeated calls do not advance it until `next()` takes the item.
Exhaustion or a step failure closes the cursor. If an item is a resource,
the caller owns it after `next()`; close it separately.

### Await tasks and consume streams

A selected Lean `Task α` returns a `CompletableFuture<T>`. A cursor returns a cold `Flow.Publisher<T>`: subscribing alone does not open the cursor, and Lean produces an item only when the subscriber requests one. This example prints `42` and then `2`.

```java
import java.math.BigInteger;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Flow;
import org.leanbridge.timers.Api;
import org.leanbridge.timers.Unit;

class Example {
    public static void main(String[] args) {
        System.out.println(Api.immediate(BigInteger.valueOf(41)).join());
        var count = new CompletableFuture<Integer>();
        Api.units(BigInteger.TWO).subscribe(new Flow.Subscriber<Unit>() {
            Flow.Subscription subscription;
            int items;
            public void onSubscribe(Flow.Subscription s) { subscription = s; s.request(1); }
            public void onNext(Unit item) { items++; subscription.request(1); }
            public void onError(Throwable error) { count.completeExceptionally(error); }
            public void onComplete() { count.complete(items); }
        });
        System.out.println(count.join());
    }
}
```

Call `future.cancel(false)` to release your interest in a task and ask its Lean worker to stop. Non-cooperative work can finish later; it cannot change the cancelled future. Call `subscription.cancel()` to close a cursor early. A nonpositive request fails the subscription. A failed factory, a failed task or stream step, and a returned `Result.Err` remain distinct. A retired runtime wakes pending calls. Synchronous companions stay ordinary methods.

Use `CompletionException.getCause()` when `join()` reports a Lean failure.
A subscriber receives the original error in `onError`. A returned
`Result.Err` is an ordinary value in either API.

If a pull is already waiting, `cancel()` closes the Lean cursor without
sending `onComplete` or `onError`. Requesting zero instead signals one
`IllegalArgumentException`. Neither path delivers the worker's late item.
See the [installed subscriber check](../evidence/async-delivery-crosswalk-20261125.md#the-same-blocked-pull-in-java-and-kotlin).

The [JDK subscription contract](https://docs.oracle.com/en/java/javase/22/docs/api/java.base/java/util/concurrent/Flow.Subscription.html) defines demand and cancellation. See the [Maven author configuration](../publish/maven.md#export-tasks-and-streams) and the [installed Java/Kotlin checks](../evidence/jvm-tasks-20261123.json).

### Receive resources from tasks and streams

An asynchronous result can own a Lean object. Here a task returns a new
lease on the same ticket. Close the result and the input independently:

```java
import org.leanbridge.desk.Api;

class Example {
    public static void main(String[] args) {
        try (var ticket = Api.issue(42); var completed = org.leanbridge.depot.Api.checked(false, ticket).join()) {
            System.out.println(Api.count(completed));
        }
    }
}
```

A task borrows its input when started. Once the call returns its future, you
can close the input; the worker keeps the underlying Lean object alive. A
cold publisher borrows its input on first demand, so keep that input open
until the subscription actually starts. Each item passed to `onNext` belongs
to the subscriber, even if it cancels immediately. A resource carried by a
declared exception belongs to the catcher. Cancellation releases native
results that never reach the future or subscriber.

### Pass a callback to a Lean task

If the package declares a callback parameter single-use, a second call
never enters your lambda. If Lean propagates that refusal, the future completes
exceptionally with the package's `CallbackAlreadyInvokedException`. With `join()`, inspect the
`CompletionException` cause; its `declaration()` identifies the Lean
operation. You can pass the same lambda to a separate task or parameter.

Pass a lambda directly, or use a registration when you need to revoke future calls. This example uses the prepared `com.acme:feedback` package:

```java
import org.leanbridge.feedback.Api;
import org.leanbridge.feedback.RetainedCallback;

class Example {
    public static void main(String[] args) {
        try (var addTwo = RetainedCallback.function((Long n) -> n + 2)) {
            System.out.println(Api.once(40, addTwo.callback()).join());
        }
    }
}
```

`close()` is safe during a callback: that invocation may finish, but later invocations fail. Cancelling one future does not revoke a registration shared with another package. The callback runs on a virtual thread, outside the native owner. It may call Lean again, but it cannot wait on its own unfinished future. If its exception escapes through Lean unchanged, `join()` reports that same throwable as the cause. If Lean catches or replaces it, the caller sees the result or replacement instead.

### Arrays and records

Lean `Array T` uses a typed Java array. Primitive elements use primitive arrays, such as `long[]` for `Array UInt32`. Named copied structures become Java records with typed component accessors. Arrays and records can nest; calls copy their contents into independent returned values.

For the `org.leanbridge:collections:1.0.0` acceptance archive, save `Example.java`:

```java
import java.util.Arrays;
import org.leanbridge.collections.Api;

class Example {
    public static void main(String[] args) {
        long[][] input = {{1, 2, 3}, {}};
        long[][] reversed = Api.arrayReverseUint32(input);
        System.out.println(Arrays.deepToString(reversed)); // [[], [3, 2, 1]]
        reversed[1][0] = 99;
        System.out.println(input[0][2]); // 3: the input is unchanged
        System.out.println(Api.recordMake().first()); // 42
    }
}
```

Compile and run using the [prepared JAR commands](#call-an-ordinary-lean-package), with the collections archive installed and selected as `LEAN_BRIDGE_JAR`. Pass typed arrays, not `java.util.List` or JSON. Nulls, invalid element values, malformed text and copies over the 16 MiB conversion budget throw. The 32-level type limit applies to nested arrays and records.

Generated records compare nested array contents and produce matching hash codes. Standalone arrays keep Java reference equality; use `Arrays.equals` or `Arrays.deepEquals` to compare their contents. Array contents remain mutable, so do not mutate a record's arrays while using that record as a map key or set member. The [installed collection checks](../evidence/java-collections-20260922.md) cover both source paths, compiler rejections, failure cleanup and runtime-only execution of this example.

### Lists

Lean `List T` uses a typed Java array in inputs, results and record fields. Primitive elements use primitive arrays, such as `long[]` for `List UInt32`. Reference elements use arrays such as `BigInteger[]` for `List Nat`. Lists can nest with arrays, records, options, results and products. Lean List and Array retain distinct contract identities.

For the `org.leanbridge:lists:1.0.0` acceptance archive, save `Example.java`:

```java
import java.util.Arrays;
import org.leanbridge.lists.Api;

class Example {
    public static void main(String[] args) {
        long[] input = {1, 2, 2, 3};
        long[] reversed = Api.reverseUint32(input);
        System.out.println(Arrays.toString(reversed)); // [3, 2, 2, 1]
        reversed[0] = 99; // input is unchanged
        System.out.println(Api.reverseUint32(new long[0]).length); // 0
    }
}
```

Compile and run using the [prepared JAR commands](#call-an-ordinary-lean-package). Pass arrays, not `java.util.List`, boxed numeric arrays or streams. Copies preserve order, duplicates and every nesting level; returned mutable values have independent storage. Nulls, invalid payloads and oversized copies throw. Native sequence lengths and buffer alignment are checked before allocation or element reads. The existing budgets and 32-level type limit apply. [Installed List checks](../evidence/jvm-lists-20260920.md) cover both source paths, compiler rejections, cleanup and runtime-only deployment. Acyclic Lists also work in [callbacks and returned closures](#structured-callback-values).

### Named copied aliases

Copied Lean aliases use ordinary Java target types. An alias of UInt32 uses
checked `long`, an alias of Nat uses `BigInteger`, and an alias of
`Array (List UInt32)` uses `long[][]`. The prepared JAR retains alias names,
original targets and chains in its manifest, README and generated Java source
documentation. Parameters, results and record components retain their contract
names. Aliases add no wrapper classes.

For the `org.leanbridge:aliases:1.0.0` acceptance archive, save `Example.java`:

```java
import java.math.BigInteger;
import org.leanbridge.aliases.Api;

class Example {
    public static void main(String[] args) {
        long count = Api.make();
        System.out.println(Api.increment(count)); // 42
        System.out.println(Api.echoNat(BigInteger.ONE.shiftLeft(200)));
        long[][] rows = Api.reverseRows(new long[][] {{1, 2, 3}, {}});
        System.out.println(rows[0][0]); // 3
    }
}
```

Use the [prepared JAR compilation commands](#call-an-ordinary-lean-package).
Nat still rejects negative `BigInteger` values while Int accepts them; UInt32
rejects values outside `0..4294967295`. Arrays and record contents remain copied.
See the [installed alias checks](../evidence/jvm-aliases-20260921.md).

### Options, results and products

Ordinary-source and reviewed Maven packages support `Option`, `Except` and nested binary products, including mixtures with arrays, Lists and copied records. The JAR supplies sealed `Option<T>` and `Result<T, E>` interfaces with record branches, plus a `Pair<A, B>` record.

For the `org.leanbridge:compounds:1.0.0` acceptance archive, save `Example.java`:

```java
import org.leanbridge.compounds.Api;
import org.leanbridge.compounds.Option;
import org.leanbridge.compounds.Pair;
import org.leanbridge.compounds.Unit;

class Example {
    public static void main(String[] args) {
        var present = Api.optionUint32(Option.some(42L));
        System.out.println(present.value()); // 42
        System.out.println(Api.classify(Option.some(Option.<Unit>none()))); // 1
        System.out.println(Api.tupleUint32(new Pair<>(1L, 2L)).first()); // 2
        var result = Api.duplicate(Option.none());
        if (!result.isOk()) System.out.println(result.error()); // empty
    }
}
```

Compile and run using the [prepared JAR commands](#call-an-ordinary-lean-package). Generic payloads use boxed Java primitives: `Option<Long>` for `Option UInt32`, for example. `ByteArray` remains `byte[]`, and arbitrary integers retain `BigInteger`.

`Option.none()` and `Option.some(Unit.INSTANCE)` are different values. Nested options retain every branch. Read `value()` when `isSome()` is true. `Result.ok(value)` and `Result.err(error)` preserve Lean `Except E T` as `Result<T, E>`; read `value()` when `isOk()` is true, otherwise `error()`. An inactive accessor throws `IllegalStateException`. Domain errors return `Err`; bridge failures throw exceptions. Both sealed hierarchies support exhaustive Java switches.

Compound factories and constructors reject null payloads; calls reject null containers. A `Pair` always has two typed elements and retains product nesting. Returned arrays own independent copies. Generated records, `Option`, `Result` and `Pair` compare nested payloads by contents and produce matching hash codes, including array fields. The 32-level type limit and existing copy budgets apply to compounds. See the [installed Java/Kotlin checks](../evidence/jvm-compounds-20260920.md).

Standalone arrays retain Java reference equality. Use `Arrays.equals` for primitive arrays and `Arrays.deepEquals` for nested arrays. Generated value equality follows Java floating-point rules: NaNs compare equal and positive and negative zero differ. Do not mutate nested arrays while a containing value is a map key or set member.

### Tagged variants

Concrete copied Lean inductives use a sealed Java interface and one named record
per constructor. The compiler checks exhaustive switches over these cases.
Numeric tags and native layouts stay inside the package.

For the `org.leanbridge:variants:1.0.0` acceptance archive, save `Example.java`:

```java
import org.leanbridge.variants.*;

class Example {
    public static void main(String[] args) {
        Signal result = Api.next(new SignalData(42, "ready"));
        String label = switch (result) {
            case SignalIdle idle -> "idle";
            case SignalStopped stopped -> "stopped";
            case SignalData data -> data.count() + ": " + data.label();
            case SignalMarker marker -> "marker";
        };
        System.out.println(label); // 43: ready!
    }
}
```

Use the [prepared JAR commands](#call-an-ordinary-lean-package). Constructor
names use PascalCase; payload accessors use camelCase. Java keywords gain a
trailing underscore, and existing trailing underscores remain when they
distinguish source names. Name collisions reject during generation.

Payloads can contain all nineteen primitives, copied records, arrays, Lists,
options, results, products and other admitted variants. Only the active case
is converted. Empty cases and cases carrying `Unit.INSTANCE` remain distinct.
Calls reject null cases, active null fields and invalid primitive values.

Record components are final, but contained arrays remain mutable. Results own
independent copied storage. Generated records compare nested contents and retain
each constructor's identity. The existing 32-level type
limit and managed/native copy budgets apply. Scoped arenas and native output
guards release partial conversions on failure. See the
[installed variant checks](../evidence/jvm-variants-20260921.md).
Callback identities and resources cannot be copied variant fields.

### Recursive values

Recursive records and constructor families retain their named Java types. A
recursive field points to its generated family, without numeric tags or JSON.
The `org.leanbridge:recursive:1.0.0` acceptance archive supplies this example.
Save `Example.java`:

```java
import org.leanbridge.recursive.*;

class Example {
    public static void main(String[] args) {
        Spine input = new SpineNext(new SpineLeaf(41));
        Spine copy = Api.spine(input);
        System.out.println(copy.equals(input)); // true
        System.out.println(copy == input);      // false
        Tree[] trees = {Api.empty()};
        Tree[] copies = Api.forest(trees);
        System.out.println(copies != trees);       // true
        System.out.println(copies[0] != trees[0]); // true
    }
}
```

Use the [prepared JAR commands](#call-an-ordinary-lean-package) with the recursive
archive. Java and Kotlin use the same JAR and native runtime. Package loading
and result cleanup remain automatic.

Calls support direct and mutual recursion, nested containers, options, results
and products. Results own independent copied storage. Arrays remain mutable;
do not mutate an argument during a call. Cycles and uninhabited values reject.
Generated equality and hashing traverse nested contents and reject cycles too.

The recursive profile allows 128 value levels and 262,144 visited values, with
a 16 MiB native-copy budget and a separate 16 MiB scratch/output budget. These
limits do not measure Lean working memory or all JVM heap overhead. A constructor
that exceeds the JVM argument-slot limit becomes an immutable final class with
typed accessors and a typed `builder()`. Set every field before `build()`.

The [recursive Maven checks](../contributing/testing.md#recursive-java-and-kotlin-packages)
execute this example on both compiler source paths. [Installed recursive acceptance](../evidence/recursive-managed-acceptance-20260924.md) covers copied inputs, results and fields. [Recursive callbacks](#recursive-callback-values) also have installed-package checks. For values containing resources, use the [owned profile](#owned-resources-and-aggregates).

### Callbacks and returned Lean functions

Ordinary-source and compiler-checked reviewed Maven packages support synchronous callbacks and returned functions across all nineteen primitives. Generated functional interfaces carry the exact parameter and result types. Pass a Java lambda directly:

```java
System.out.println(Api.callWord(40, value -> value + 1)); // applies twice: 42
try (var addTwo = Api.makeWord(2)) {
    System.out.println(addTwo.invoke(40));              // 42
    System.out.println(Api.callWord(40, addTwo));        // 44
}
```

Add these calls to the Maple example's `main` method. `makeWord` returns `FnUInt32ToUInt32.LeanClosure`, which implements the same functional interface as the callback parameter and `AutoCloseable`. Other signatures use corresponding `Fn...To...` interfaces. Primitive mappings do not change: UInt64, Nat and Int still use `BigInteger`, and a Unit result returns `void`.

Callbacks borrow one synchronous call. Their copied arguments remain valid afterward, but Lean must not retain the host function; invoking an expired borrow throws. Exceptions and errors from a callback return to the caller as the same `Throwable`, with the original stack and suppressed exceptions. Later callbacks in that failed call do not run. This includes checked exceptions thrown by Kotlin callbacks; the Java signatures do not declare checked exceptions.

Call `invoke` on the closure's creating platform thread. Java virtual threads are rejected for callable operations because they can move between native threads. `close` is idempotent, may run on another thread, and defers native release while a call is active. All references and saved method references reject invocation after closing. `isClosed` reports explicit closure; a Cleaner releases abandoned leases as a fallback. Use try-with-resources for deterministic cleanup.

Callbacks accept one to sixteen copied arguments. Calls share a 16 MiB conversion budget. Each native adapter allows 64 nested callable invocations on a thread; the shared runtime allows 4,096 live closure identities. These limits do not bound Lean or JVM heap allocation. Use a fresh process after fork. This callable profile does not retain host callbacks or make them asynchronous. For top-level tasks and streams, use the Maven task profile. Resource-containing payloads use the [owned profile](#owned-resources-and-aggregates); recursive copied payloads use the [recursive callback profile](#recursive-callback-values). Do not start detached work that uses a borrowed function. See the [installed primitive callable checks](../evidence/jvm-callables-20260919.md) and the structured example below.

### Structured callback values

When a callback receives a Lean function directly, use it for the duration of
that callback. In the Tariff example,
`Api.visitQuote(40, (quote, n) -> quote.invoke(n), 2)` returns 42. To keep
the function, call `quote.retain()` before the callback returns and close the
returned lease when finished. In packages that advertise canonical resource
equality, `quote.sameIdentity(lease)` checks the live Lean identity. The
original borrow cannot be called or compared after the callback returns.
See the [Java and Kotlin checks](../evidence/jvm-function-fields-20261126.md#a-function-passed-into-a-callback).

For an owned record with a leased function field, call `retain()` before
closing the original if you need an independent lifetime. In the
[installed Tariff client](../evidence/jvm-function-fields-20261126.md),
`kept = tariff.quote().retain()` remains callable after `tariff.quote().close()`.
Use try-with-resources for `kept`. A plain Java lambda borrowed by a call
does not gain that lifetime when Lean puts it in a record.

If the package manifest lists `hostInputRecords`, its input type also
accepts Java lambdas. For the native Tariff example:

```java
var row = new TariffInput(units -> units + 40);
long price = Api.applyTariffWithHostFields(row, 2);  // 42
```

To use an existing Lean function instead, pass the original record to
`TariffInput.fromLeased(tariff)`, or set individual fields with
`TariffInput.builder().quote(kept).build()`. A returned Lean lease owns
its reference; an escaped Java lambda is refused before dispatch.

Callbacks and returned closures accept arrays, Lists, options, results, nested
binary products, copied records, variants and aliases with acyclic copied
payloads. They use the same Java types as direct calls. Nested mutable storage
is copied independently, including captured values and callback results. The
[installed checks](../evidence/jvm-structured-callables-20260925.md) cover both
authoring paths and cleanup after failed conversions.

For the `org.leanbridge:structured:1.0.0` acceptance archive, save
`StructuredExample.java`:

```java
import java.math.BigInteger;
import org.leanbridge.structured.Api;
import org.leanbridge.structured.Option;
import org.leanbridge.structured.Payload;

class StructuredExample {
    @SuppressWarnings("unchecked")
    public static void main(String[] args) {
        Option<String>[] rows = (Option<String>[]) new Option<?>[] {
            Option.none(), Option.some("row")
        };
        var input = new Payload("source", rows, BigInteger.ONE.shiftLeft(200), Option.none());
        var copied = Api.callRecord(input, value ->
            new Payload("copied", value.rows(), value.count(), value.nested()));
        System.out.println(copied.text()); // copied
        try (var held = Api.makeRecord(input)) {
            rows[0] = Option.some("edited");
            System.out.println(held.invoke(true, input).rows()[0].isSome()); // false
        }
        System.out.println(Api.callArray(rows, values -> values).length); // 2
    }
}
```

Use the [prepared JAR commands](#call-an-ordinary-lean-package), substituting
`StructuredExample.java` and the main class `StructuredExample`. The package
README names the functional interface for each signature; lambdas and `var`
avoid spelling those generated names. The [author recipe](../publish/maven.md#structured-callback-values)
defines the Lean API used here.

The copy boundary preserves `None`, nested options, result branches and variant
constructors. Java and Kotlin use distinct generated value types in the same
JAR. Do not mix Java records with the companion Kotlin API. Both adapters share
the native runtime, process guards and closure leases. The callback lifetime,
thread and cleanup rules above also apply to structured payloads.

### Recursive callback values

Recursive values can cross callback arguments, callback results and returned
functions in the prepared Maven package. Import the Java API and its Java value
classes together. For the `org.leanbridge:structured:1.0.0` acceptance package,
save `RecursiveExample.java`:

```java
import java.math.BigInteger;
import org.leanbridge.structured.*;

public final class RecursiveExample {
    private static BigInteger first(Tree tree) {
        return ((TreeLeaf) ((TreeBranch) tree).children()[0]).value();
    }

    public static void main(String[] args) {
        Tree[] children = { new TreeLeaf(BigInteger.valueOf(20)) };
        Tree input = new TreeBranch(children);
        Tree result = Api.callRecursive(input, value ->
            new TreeBranch(new Tree[] { new TreeLeaf(BigInteger.valueOf(42)) }));
        System.out.println(first(result)); // 42
        try (var held = Api.makeRecursive(input)) {
            children[0] = new TreeLeaf(BigInteger.valueOf(99));
            System.out.println(first(held.invoke(true, result)));  // 20
            System.out.println(first(held.invoke(false, result))); // 42
        }
    }
}
```

Use the [prepared JAR commands](#call-an-ordinary-lean-package), substituting
`RecursiveExample.java` and the main class `RecursiveExample`. The
[author recipe](../publish/maven.md#recursive-callback-values) defines this API.
The package loads and verifies its bundled Lean runtime automatically.

Callbacks receive independent copies. Their returned values and closure
captures also own independent storage. Editing the input array after
`makeRecursive` does not change the captured tree. Use `try` with resources to
close returned functions. Invocation requires the creating platform thread.
Closing from another thread is safe. A close during an active call marks the
function closed immediately and releases its native ownership when active
calls finish.

Recursive callable conversions allow 128 value levels and 262,144 visited
values, with separate 16 MiB native-copy and accounted host-storage budgets.
These budgets do not measure Lean working memory or every JVM allocation.
Cycles, null values, negative Nat values and invalid branches reject. Callback
exceptions preserve the original Throwable after cleanup. Malformed native
results retire the runtime; conversion limits and allocation failures allow
later calls. Resources or callable identities inside copied aggregates,
retained host callbacks and asynchronous delivery are not part of this callable profile.

When a synchronous Java or Kotlin callback returns a selected `Subtype` or
checked record, pass a generated `WithRecovery<SAM, Result>` containing the
callback and one valid proof-free result value. Checked records keep their
generated Java record or Kotlin class; no proof field crosses the boundary. The
package validates the recovery before application execution. Lean uses it only
when the callback reply fails the selected constructor; it is not successful
output. Returned `LeanClosure` values validate selected `Subtype` and
checked-record arguments before invoking Lean and stay open after rejection.

The [required remaining-host workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/callback-checked-record-remaining.yml)
builds ordinary-source and independently reviewed Maven packages, removes the
author source, installs them offline, compiles strict Java 22 and Kotlin 2.2
callers with 30 checks each, and repeats both callers on a `jlink` runtime.

[Installed recursive callback checks](../evidence/jvm-recursive-callables-20260926.md)
cover both authoring paths, typed callers, failure cleanup and runtime-only execution.

### Owned resources and aggregates

The owned-value Maven profile supports resources inside records, arrays, Lists,
options, results, products and recursive variants. Its JAR contains the Java API,
the Kotlin API and their native dependencies. Consumers do not install Lean or
configure a shared-runtime path.

For a package without borrowed-result declarations, save `OwnedExample.java`:

```java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.*;

public final class OwnedExample {
    public static void main(String[] args) {
        try (var ticket = Api.newTicket(BigInteger.valueOf(42), "demo")) {
            var input = new Bundle(ticket, Option.none(), new Ticket[0],
                new Ticket[0], new Payload(BigInteger.ZERO, new byte[0]));
            var output = Api.callbackRecord(input, borrowed -> borrowed);
            try (var returned = output.primary()) {
                System.out.println(Api.serial(returned)); // 42
            }
        }
    }
}
```

Use the [prepared JAR commands](#call-an-ordinary-lean-package), substituting
`OwnedExample.java` and `OwnedExample`. The
[author recipe](../publish/maven.md#owned-resources-and-aggregates) defines this API.

Each resource or returned closure implements `AutoCloseable`. Close every
returned owner, including owners inside containers. `retain()` creates a new
owner that remains usable after the original closes. Copying a Java record or
array shares its existing wrappers and does not retain them. Value equality
compares copied contents, but resource leaves compare wrapper identity.

Callbacks borrow resource and closure arguments until the callback returns.
Call `retain()` inside the callback to keep an argument. A returned Lean closure's
`asCallback()` preserves its native identity when passed back to Lean.
`OwnedCallbacks.withRecovery(callback, recoveryValue)` supplies cleanup recovery
for callbacks without a default result. A thrown callback still reaches the
caller as the original exception; the recovery value is not a successful result.

Calls, closure invocation and `retain()` require the creating platform thread.
Cross-thread close and Cleaner cleanup queue releases for that thread. Native
thread-exit cleanup releases outstanding ownership even if Java still holds the
wrappers. Virtual threads and use after fork reject.

Conversions share a limit of 128 value levels, 262,144 visits, a 16 MiB
native-copy budget and a separate 16 MiB accounted Java-storage budget per call.
These limits do not measure Lean working memory or every JVM allocation.
For parameter-anchored results, use the [whole-owner API](#borrowed-results-and-whole-owners).
Asynchronous callbacks require separate lifetime support.
A saved host callback does not remain callable after its enclosing call.

#### Consuming inputs

An author can mark an argument as transferred. The generated Javadoc names the
consuming arguments. Pass ordinary Java values; no move wrapper is required.
For the [transfer-enabled example](../publish/maven.md#transfer-input-ownership),
save `OwnedTransferExample.java`:

```java file=java/OwnedTransferExample.java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.Api;

public final class OwnedTransferExample {
    public static void main(String[] args) {
        try (var original = Api.newTicket(BigInteger.valueOf(42), "task");
             var kept = original.retain();
             var received = Api.retainTicket(original)) {
            if (!original.isClosed() || Api.serial(received).intValueExact() != 42
                || Api.serial(kept).intValueExact() != 42)
                throw new IllegalStateException("Transfer lost a retained reference.");
            System.out.println("transferred");
        }
    }
}
```

Validation and snapshot preparation finish before Lean runs. At handoff, all
aliases sharing the input's resource lease close. Sibling resources from the
same returned aggregate share that lease, so transferring one closes the
others. An independent `retain()` survives. Copied fields keep their values.

Two consuming arguments cannot share a resource lease. Retain a callback borrow
before passing it to a consuming argument. Pre-handoff errors preserve ownership;
callback exceptions and result-conversion failures after handoff leave the input
consumed. `isClosed()` reports consumption during callback reentry, including
when another thread checks it. Calls still require the creating platform thread.

#### Borrowed results and whole owners

Packages with parameter-anchored results return `Value<T>` for resource-bearing
values. `get()` checks the owner before exposing its contents. A borrowed result
expires when its original owner closes or transfers, including empty arrays and
absent options. `share()` keeps another guard on that same owner; `retain()`
creates an independent owner.

For the owned-aggregates package with `retainTicket` anchored to its input, save
`OwnedBorrowExample.java`:

```java file=java/OwnedBorrowExample.java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.Api;

@SuppressWarnings("try")
public final class OwnedBorrowExample {
    public static void main(String[] args) {
        try (var owner = Api.newTicket(BigInteger.valueOf(42), "order");
             var view = Api.retainTicket(owner);
             var kept = view.retain()) {
            owner.close();
            if (!view.isClosed()) throw new AssertionError("Borrowed view is still open");
            System.out.println(Api.serial(kept.get()));
        }
    }
}
```

`Api.copyValue(raw)` creates a whole owner where the erased JVM type identifies
one Lean type. Otherwise use a declaration-specific factory, such as
`Api.copyEchoArrayResult(raw)` or `Api.copyEchoListResult(raw)`. Both Lean types
use Java arrays, so their factories preserve the intended Lean representation.

In these packages, consuming arguments also accept `Value<T>`. They consume the
original owner, not a snapshot. Shared guards and borrowed descendants expire
together. Borrowed results, duplicate consuming owners, and conflicts between
an anchor and its consuming ancestor reject before handoff. Independent retains
survive. Raw views from `get()` do not keep the whole owner alive; retain a
resource explicitly when it must outlive that owner. Resource `equals` and
`sameIdentity` compare native identity and reject expired views. Whole owners
and resources do not support hashing.

#### Methods and properties

When the Lean author declares receivers, the package exposes nominal owners
such as `TicketValue` and `BundleValue`, each extending `Value<T>`. Methods use
camel case; read-only properties use JavaBean getters. The static `Api`
functions remain available.

For the owned-aggregates package with `serial` declared as a property and
`retainTicket` as a receiver-anchored method, save `OwnedReceiverExample.java`:

```java file=java/OwnedReceiverExample.java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.Api;

@SuppressWarnings("try")
public final class OwnedReceiverExample {
    public static void main(String[] args) {
        try (var owner = Api.newTicket(BigInteger.valueOf(42), "order");
             var view = owner.retainTicket();
             var kept = view.retain()) {
            System.out.println(owner.getSerial());
            owner.close();
            if (!view.isClosed()) throw new AssertionError("Borrowed view is still open");
            System.out.println(kept.getSerial());
        }
    }
}
```

This prints `42` twice. The method's declared lifetime makes `view` borrow from
`owner`; `retain()` creates the independent `kept` owner. `share()` and `retain()`
preserve the nominal owner type. Raw resource views expose members that do not
borrow from or consume the receiver. Use the whole owner for those operations.
If a method borrows from another argument, that argument controls the result's
lifetime. Consuming methods invalidate the original owner and its shared guards
before Lean runs, including before a host callback executes.

For a result tied to a callback argument, see [callback-result owners](#callback-result-owners).

#### Receiver lifetimes and garbage collection

Keep the whole owner or one of its `share()` wrappers reachable while using a
borrowed result. Raw values from `get()` and borrowed descendants do not keep
that owner alive. Collecting its last shared wrapper expires those descendants;
an independently retained owner remains valid.

Generated methods and getters keep their receiver alive until the call returns,
including after JIT optimization. A bound method reference also keeps its
receiver reachable until you release that reference. The cleaner queues native
releases for the creating thread. Use `try`-with-resources for prompt cleanup.

#### Callback-result owners

Use this pattern when the [package contract](../publish/maven.md#anchor-a-callback-result)
ties a returned closure's result to its argument. An independently owned result
has a different signature.

Pass the original whole owner to the returned native closure. Closing that owner
expires the callback result and its borrowed descendants. Retain the result
before closing the original when an independent lifetime is needed.

```java file=java/OwnedCallbackResultExample.java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.*;

@SuppressWarnings("try")
public final class OwnedCallbackResultExample {
    public static void main(String[] args) {
        try (var seed = Api.newTicket(BigInteger.valueOf(42), "callback-owner")) {
            var input = new Bundle(seed.get(), Option.none(), new Ticket[0], new Ticket[0],
                new Payload(BigInteger.ZERO, new byte[0]));
            try (var original = Api.echoRecord(input);
                 var closureOwner = Api.makeRecordCallback(input);
                 var borrowed = closureOwner.get().invoke(original);
                 var independent = borrowed.retain()) {
                original.close();
                if (!borrowed.isClosed() || independent.isClosed()) throw new AssertionError("Owner lifetime");
                if (Api.serial(independent.get().primary()).intValueExact() != 42)
                    throw new AssertionError("Retained callback result");
                try {
                    borrowed.get();
                    throw new AssertionError("Expired callback result was accepted");
                } catch (LeanBridgeException error) {
                    if (error.status() != 4) throw error;
                }
            }
        }
        System.out.println("callback-result-retained");
    }
}
```

Host-enabled packages accept `CallbackResult.value(raw)` or
`CallbackResult.owner(wholeOwner)` from synchronous callbacks. The bridge copies
the reply before the callback argument frame expires. This host-reply example
requires the host-enabled profile; the native-only profile omits those callback
interfaces and `CallbackResult`.

```java file=java/OwnedCallbackReplyExample.java
import java.math.BigInteger;
import org.leanbridge.owned_aggregates.*;

@SuppressWarnings("try")
public final class OwnedCallbackReplyExample {
    public static void main(String[] args) {
        try (var seed = Api.newTicket(BigInteger.valueOf(42), "callback-reply")) {
            var input = new Bundle(seed.get(), Option.none(), new Ticket[0], new Ticket[0],
                new Payload(BigInteger.ZERO, new byte[0]));
            try (var replyOwner = Api.echoRecord(input);
                 var raw = Api.callbackRecord(input,
                     (ApplyTwiceArgument1ClosureCallback)value -> CallbackResult.value(value));
                 var whole = Api.callbackRecord(input,
                     (ApplyTwiceArgument1ClosureCallback)value -> CallbackResult.owner(replyOwner))) {
                replyOwner.close();
                if (Api.serial(raw.get().primary()).intValueExact() != 42
                    || Api.serial(whole.get().primary()).intValueExact() != 42)
                    throw new AssertionError("Callback reply was not copied before expiry");
            }
        }
        System.out.println("callback-replies-copied");
    }
}
```

#### Callback owners and creator-thread exit (unreleased)

Callback-result owners and independent retains still belong to their creating
platform thread. The next example keeps all wrappers and the `Thread` reachable
after that thread exits, checks `isClosed`, and verifies status 4 on later reads.
It uses only the installed public API.

```java file=java/OwnedCallbackThreadExample.java
import java.lang.ref.Reference;
import java.math.BigInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.leanbridge.owned_aggregates.*;

public final class OwnedCallbackThreadExample {
    public static void main(String[] args) throws InterruptedException {
        var held = new AtomicReference<Value<?>[]>();
        var failure = new AtomicReference<Throwable>();
        var worker = new Thread(() -> {
            try {
                var seed = Api.newTicket(BigInteger.valueOf(42), "callback-thread");
                var input = new Bundle(seed.get(), Option.none(), new Ticket[0], new Ticket[0],
                    new Payload(BigInteger.ZERO, new byte[0]));
                var original = Api.echoRecord(input);
                var closureOwner = Api.makeRecordCallback(input);
                var borrowed = closureOwner.get().invoke(original);
                var descendant = closureOwner.get().invoke(borrowed);
                var independent = descendant.retain();
                held.set(new Value<?>[] { seed, original, closureOwner, borrowed, descendant, independent });
            } catch (Throwable error) { failure.set(error); }
        });
        worker.start(); worker.join(10000);
        if (worker.isAlive()) throw new AssertionError("Worker did not exit");
        if (failure.get() != null) throw new AssertionError(failure.get());
        var owners = held.get();
        long deadline = System.nanoTime() + 5_000_000_000L;
        while (java.util.Arrays.stream(owners).anyMatch(owner -> !owner.isClosed())
            && System.nanoTime() < deadline) Thread.sleep(5);
        for (var owner : owners) {
            if (!owner.isClosed()) throw new AssertionError("Creator-thread owner remains open");
            try {
                owner.get();
                throw new AssertionError("Dead-thread owner was accepted");
            } catch (LeanBridgeException error) {
                if (error.status() != 4) throw error;
            }
        }
        Reference.reachabilityFence(owners); Reference.reachabilityFence(worker);
        System.out.println("callback-thread-owners-closed");
    }
}
```

These public checks establish wrapper expiry. Neither thread joining nor
`isClosed` proves completion of native TLS cleanup. The direct JVM process probes
wait for the native exit counter and check restored allocation and identity
counts separately. Installed packages expose no runtime-retirement operation;
retirement checks use private test instrumentation. These checks make no general
JVM fork-support claim.

### Alpha interoperability example

The remaining example uses the separate `org.leanbridge:lean-alpha:0.0.0` fixture API. Set `LEAN_BRIDGE_MAVEN_RELEASE` to the authenticated Alpha release directory containing `repository/org/leanbridge/lean-alpha/0.0.0/`.

## Resolve the package

Run these commands from an empty application directory. Maven downloads its pinned dependency plugin, then resolves Alpha from the local release into an application-local cache:

```sh
export LEAN_BRIDGE_MAVEN_RELEASE=/absolute/path/to/maven-release
export LEAN_BRIDGE_M2="$PWD/.m2"
mvn --batch-mode --quiet \
  "-Dmaven.repo.local=$LEAN_BRIDGE_M2" \
  org.apache.maven.plugins:maven-dependency-plugin:3.8.1:get \
  -Dartifact=org.leanbridge:lean-alpha:0.0.0 \
  "-DremoteRepositories=lean-bridge::default::file://$LEAN_BRIDGE_MAVEN_RELEASE/repository" \
  -Dtransitive=false
export LEAN_BRIDGE_JAR="$LEAN_BRIDGE_M2/org/leanbridge/lean-alpha/0.0.0/lean-alpha-0.0.0.jar"
```

If you already use Maven, the dependency coordinates are:

```xml
<dependency>
  <groupId>org.leanbridge</groupId>
  <artifactId>lean-alpha</artifactId>
  <version>0.0.0</version>
</dependency>
```

Configure your application's repository to use the authenticated release location. The commands above are the complete runnable example and do not require a `pom.xml`.

### Write the application

Save this complete class as `Consumer.java` in the same directory:

```java file=java/Consumer.java
import java.util.Arrays;
import org.leanbridge.alpha.Alpha;
import org.leanbridge.alpha.Box;
import org.leanbridge.alpha.CallbackThrewException;
import org.leanbridge.alpha.DisposedResourceException;
import org.leanbridge.alpha.OwnedTransform;
import org.leanbridge.alpha.Payload;

public final class Consumer {
    private static void check(boolean condition, String message) {
        if (!condition) throw new IllegalStateException(message);
    }

    public static void main(String[] args) {
        try (Box box = new Box(42L); OwnedTransform adder = Alpha.makeAdder(2L)) {
            check(box.read() == 42L && box.identity() == box, "Box identity");
            System.out.println("Box: " + box.read());

            Payload payload = Alpha.roundTrip(new Payload(
                true, 41L, "Lean λ", new byte[]{0, (byte)255}, new long[]{0L, 0xffff_ffffL}));
            check(!payload.enabled() && payload.count() == 42L && payload.label().equals("Lean λ")
                && Arrays.equals(payload.bytes(), new byte[]{0, (byte)255})
                && Arrays.equals(payload.values(), new long[]{0L, 0xffff_ffffL}), "Payload");
            System.out.println("Payload count: " + payload.count());

            long callback = Alpha.withCallback(40L, value -> value + 2L);
            check(callback == 44L, "Callback result");
            System.out.println("Callback: " + callback);
            check(adder.apply(40L) == 42L, "Returned callable");
            System.out.println("Callable: " + adder.apply(40L));

            try {
                Alpha.withCallback(40L, value -> { throw new IllegalStateException("callback marker"); });
                throw new IllegalStateException("Callback failure was accepted");
            } catch (CallbackThrewException error) {
                check(error.getCause() instanceof IllegalStateException
                    && error.getCause().getMessage().equals("callback marker"), "Callback cause");
            }

            adder.close();
            adder.close();
            box.close();
            box.close();
            try {
                box.read();
                throw new IllegalStateException("Closed Box was accepted");
            } catch (DisposedResourceException expected) { }
            try {
                adder.apply(40L);
                throw new IllegalStateException("Closed callable was accepted");
            } catch (DisposedResourceException expected) { }
            System.out.println("Errors and cleanup: passed");
        }
    }
}
```

### Compile and run

```sh
mkdir -p classes
javac --release 22 -encoding UTF-8 -cp "$LEAN_BRIDGE_JAR" -d classes Consumer.java
java --enable-native-access=ALL-UNNAMED -cp "classes:$LEAN_BRIDGE_JAR" Consumer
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

A Lean `Fin n` parameter or result is a `java.math.BigInteger`, the same as `Nat`. For `Library.mirror (value : Fin 10) : Fin 10`, `mirror(BigInteger.valueOf(3))` returns 6. `mirror(BigInteger.TEN)` throws `IllegalArgumentException` with the message `arg0 is not below its Fin 10 bound`. `null` throws `NullPointerException`, and a negative value throws the `IllegalArgumentException` that `Nat` throws.

The package checks the bound before it calls Lean, so caller data is unchanged and a later valid call still works. `Fin 0` parameters reject every value, and bounds wider than 64 bits are compared exactly. Javadoc on each method and the package README state the bound.

Top-level parameters and results are supported, including inside `Array`, `List` and `Option` (for example `Array (Fin 10)` or `Option (List (Fin 10))`): every element is checked before Lean is called, an empty array or `none` is valid even for `Fin 0`, and a rejection names the parameter and the bound of the element that failed. Both ordinary-source and independently reviewed packages also check Fin inside pairs, active `Except` branches and plain record or variant fields, including Array/List/Option compositions. The [hosted product and field checks](../evidence/fin-native-hosted-20261010/receipt.json) exercise those shapes through the installed Java API.

Synchronous callbacks and returned Lean functions also accept `Fin`. A host callback receives each Lean-produced `Fin` as a `BigInteger` below its bound. A returned Lean function checks `Fin` arguments, including those inside arrays and record fields, before its body runs; a rejected call throws the same `IllegalArgumentException` and the function stays open. See the [hosted callback checks](../evidence/callback-fin-remaining-hosted-20261028/index.json), the [installed checks](../evidence/native-fin-hosts-20261006.md) and the [container checks](../evidence/native-fin-containers-20261006.md).

The separate [scalar entry-counter receipt](../evidence/jvm-fin-dispatch-20261009/receipt.json) records ordinary-source and reviewed-IR JARs after source removal, offline installation and relocation, with Java and Kotlin callers in separate processes. Rejected `mirror`, `impossible` and `label` calls entered neither the Lean source nor its C adapter. Valid calls, including those after rejected ones, entered their own source and adapter once. Both Java consumers passed 2,023 checks on OpenJDK 22.0.2 with GDB 13.1 on x86-64 Linux and a glibc 2.36 package floor. GDB counted the entries in the one verified directory the JAR extracted, without changing the generated loader or the extracted files. It covers these top-level scalar calls, not containers, nested refinements or other platforms.

## Values and cleanup

### Checked records

Prepared packages expose checked Lean records as generated records containing
only runtime payload fields. Pass those fields without proofs. Lean runs the
constructor selected for each parameter; it can reject or normalize the input.
A rejected call leaves your record unchanged and names the parameter and
constructor. Results contain copied payloads with proofs erased.

The [installed checked-record tests](../evidence/checked-record-native-promotion-20261011.md)
cover ordinary-source and independently reviewed packages, including packages
that only return checked records. They test `Interval`, `Sized 3` and
`Bounded 0 101`. Nested records, callbacks, owned values and general dependent
payloads are not included.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in Java on both source routes. The retained full and result-only Maven packages preserve aliases, arrays, options and active sealed variants; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free copied results. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned forms, retained identity and cyclic host objects remain separate work.

A proof-only checked record remains a real nominal object. Construct the
generated zero-component record, such as `new Witness()`, rather than passing
`null`, omitting the argument or substituting another empty record. A record
with a `Unit` field keeps that component, so `Token` takes
`new Token(Unit.INSTANCE)`. Options still distinguish `None` from
`Some(new Witness())`, arrays retain their lengths, and variant cases remain
distinct. The [hosted Java/Kotlin archive](../evidence/zero-payload-checked-record-jvm-20261021.md)
checks those forms in ordinary and reviewed full/result-only Maven packages,
including exact constructor rejection, null rejection, unchanged caller
values, recovery, source-free installation and relocation.

### Checked values

Independently reviewed packages support top-level primitive-base `Subtype`
parameters and results. The [reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md)
ran twelve exports with 2,024 checks. They verify constructor selection,
normalization, rejection recovery and replay after moving the installed package.
Error messages use the parameter names in the reviewed API. These earlier runs cover top-level parameters and results and did not measure
dispatch counts.

A Lean `Subtype` parameter or result over a primitive base, such as `{ value : String // value.length > 0 }`, uses the base's usual type. The package runs the author's checked constructor from the export contract before the exported function; a rejected value fails the call with the same invalid-argument error as a `Fin` bound, with the message naming the parameter and constructor (`arg0 was rejected by Library.checkedWord`), and caller data stays unchanged. The exported function receives the constructed value, which a normalizing constructor may change. The package README names each constructor. These earlier checks cover top-level parameters and results; see the [installed checks](../evidence/native-subtype-20261007.md).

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

### Subtypes in copied records

Ordinary-source and reviewed packages accept the tested `Nat` Subtype fields
inside acyclic copied records, variants and aliases. Use the generated records
and sealed variant cases with `BigInteger` payloads; do not provide proof fields.
Each input site keeps its selected Lean constructor, including different
normalizing constructors for two uses of the same record. Rejected values leave
caller data unchanged, and subsequent valid calls succeed.

Copied results need no input constructor. Standalone result-only packages also
return these records and variants, including exact 100-bit `Nat` values.

The [installed Java/Kotlin checks](../evidence/nominal-subtype-jvm-20261013.md)
use JDK 22.0.2 and Kotlin 2.2.0 on Linux x64/glibc 2.36. Each package reproduces
from two author roots, installs offline, and runs in both languages after
relocation and after deleting consumer sources. Separate compiled probes check
invalid callers and Kotlin nullability.

The [nineteen-base installed checks](../evidence/nominal-primitive-subtype-jvm-20261015/index.json)
extend the same records, sealed variant cases and constructor-free results to
all nineteen primitive bases: `Unit`, `Bool`, unsigned and signed fixed-width
integers, `Nat`, `Int`, `Float32`, `Float`, `String`, `ByteArray`, `Char`,
`USize` and `ISize`. A checked field takes its primitive's Java value: the
generated `Unit` singleton, `boolean`, `int` for `UInt8` and `UInt16`, `long`
for `UInt32`, `BigInteger` for `UInt64`, `Nat`, `Int` and `USize`, `byte`,
`short`, `int` and `long` for the signed fixed-width integers, `long` for
`ISize`, `float` and `double`, `String`, `byte[]` for `ByteArray` and `int`
Unicode scalars for `Char`. The packages use 64-bit machine words.

A Lean record
named `Pair` is generated as `PacketPair` so it does not collide with the
generated tuple class.

Both author routes and API modes reproduce the Maven
package from two author roots, install offline after author removal, and run
Java and Kotlin callers after relocation and again from a source-free
deployment. The full API checks per-site constructor selection and
normalization, fixed-width wrapping, signed zero, refused non-finite floats,
Unicode scalars, binary bytes, active branches, mixed `Fin` guards, host
conversion refusals, exact rejection paths, caller snapshots and recovery. The
runs use JDK 22.0.2 and Kotlin 2.2.0 on Linux x64/glibc 2.36 with an explicit
2.36 package floor and a local load-admission ceiling of 8.

The [required JVM workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-jvm.yml)
runs those four selections. The local archive does not establish its hosted
glibc 2.38 result. Retained or asynchronous refined callbacks, recursive owned graphs, owned callback positions, recursive and dependent Subtypes, plus generic Subtypes beyond the closed `GenericNat` alias, still need
acceptance. These runs do not measure constructor/source entry counts or memory.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

### Nested checked records

The [nested Java/Kotlin archive](../evidence/nested-checked-record-jvm-20261016/index.json)
adds a nested `Packet` whose `digit` is `Fin 10` and whose `word` is a checked
`Nat` subtype. Java receives a proof-free `Packet` record with two `BigInteger`
fields. The full API carries it through direct and repeated parameters, arrays,
lists, options, tuples, both result branches, `Holder.packet`, and the active
`ChoicePacket` branch. The generated adapter runs the selected record and word
constructors at each present input site. Rejected graphs preserve every caller
value, and later valid calls recover. Separate result-only packages return
packet arrays and options without input-constructor metadata.

Both author routes and API modes reproduce the complete Maven package, remove
the author sources before offline installation, and run Java and Kotlin callers
after relocation and again from a source-free deployment. Compiler probes check
the generated API, Java and Kotlin unit classes, Kotlin function references,
and nullable results. The local runs use JDK 22.0.2 and Kotlin 2.2.0 on Linux
x64/glibc 2.36 with a package floor of 2.36 and a load-admission ceiling of 12.
The [required JVM workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-jvm.yml)
rebuilds all four selections on Ubuntu 24.04 with the glibc 2.38 floor.

The [hosted value-index matrix](../evidence/checked-record-value-index-matrix-promotion-20261020.md) retains ordinary-source and reviewed Maven packages for closed `Bool`, `String`, and `Nat` indexed records. Indices remain metadata; callers pass only generated proof-free Java records with `BigInteger` payloads.

### Type conversions

Profiles: Java. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

The Maven [synchronous IO profile](#call-synchronous-io) has separate installed checks for typed errors, nested returned `Except` values and all nineteen scalar types. The separate [task profile](#await-tasks-and-consume-streams) uses Java futures and publishers or Kotlin suspend functions and flows. Tasks can [call back into the JVM](#pass-a-callback-to-a-lean-task) using copied scalar arguments and replies.

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Java in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Java in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Java in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Java on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Java on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Java in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Java in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `Unit` (input, field, callback input); `void` (result, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass Unit.INSTANCE; Unit results return void. Unit fields and array elements use the generated enum. Pass Unit.INSTANCE; Unit callback results return void. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `boolean` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Checked nonnegative integer, at most 255. Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Checked nonnegative integer, at most 65535. Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `long` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Checked nonnegative long, at most 4294967295. Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | BigInteger in 0..18446744073709551615. Invalid sign or width throws before narrowing. Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `byte` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -128..127; reject overflow before narrowing. |
| `Int16` | `short` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `long` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact BigInteger magnitude; negative input throws. Exact java.math.BigInteger. Negative Nat values and callback results reject; captured values retain every bit. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact signed BigInteger with no narrowing. Signed exact java.math.BigInteger without fixed-width or floating-point narrowing. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `float` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `double` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `String` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Strict Unicode conversion preserves embedded NUL. Null and malformed UTF-16 throw. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `byte[]` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Copied mutable byte array with independent returned storage. Null throws. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `Typed Java array` (input, result, field); `Primitive arrays or T[] with independently copied contents` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Primitive arrays retain their scalar mappings; nested/reference arrays preserve their types. Calls deep-copy values and reject nested nulls. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Typed Java arrays preserve all nineteen primitives, element order, empty rows, duplicates and nested arrays or records. Wrong element types and nesting depths fail compilation. Calls copy inputs and outputs independently. Native buffer lengths, null pointers, alignment, scalar markers and cumulative copy limits are checked before unsafe reads or allocation. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `Option<T>` (input, result, field); `Option<T> via Option.none() or Option.some(value)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated sealed interface with None/Some branches (Java records or final Kotlin classes), none()/some(value) factories, isSome() and guarded value(). Boxed primitive payloads preserve JVM generic types. Some(None) and Some(Some(Unit)) remain distinct. Null containers and payloads reject. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `Result<T, E>` (input, result, field); `Result<T, E> via Result.ok(value) or Result.err(error)` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean `Except E T` uses success-first `Result<T, E>.ok(value)` or `.err(error)`. Generated sealed Ok/Err branches support exhaustive matching. isOk() selects guarded value()/error(). Domain errors return Err; bridge failures throw exceptions. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `Pair<A, B> (nested binary products)` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly two statically typed generated Pair elements, preserving binary nesting. Kotlin uses the generated covariant class, not kotlin.Pair. Inputs are copied; returned arrays own independent storage. Generated records compare and hash nested array contents. Arrays remain mutable; do not mutate them while a containing record is a map key or set member. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `Generated Java record` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Generated Java records preserve field order through compiler-owned accessors. Nested arrays in results are independent copies. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Generated nominal Java records preserve field order, declared types, empty and single-field records, and nested array contents. Component accessors preserve distinguishing trailing underscores and escape Java keywords. Equality and hashing use nested contents, including arrays. Wrong record types fail compilation; null and malformed fields reject on calls. Consumers need no foreign-memory layouts or private transport types. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Java target value; named Lean contract in Maven metadata and Java source docs` (input, result, field); `JVM target value without an extra wrapper` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Aliases retain exact target ranges and copied storage. Nat rejects negative BigInteger while Int accepts it; UInt32 uses range-checked long/Long. Generic compound payloads box primitives; arrays retain primitive storage. Generated Unit inputs and void outputs stay distinct. The original List/Array identities, nested Option/Result presence and copy limits remain unchanged. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `sealed Java interface with named constructor records` (input, result, field); `Sealed Java interface with constructor records` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Construct named records and match exhaustively with Java switch or Kotlin when. Empty constructors and Unit payloads stay distinct. Numeric tags and native union layouts remain private. Only the active payload is converted; invalid native tags reject before union reads. Scoped arenas and native output guards release partial conversions on errors. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `Box` (result) | Ordinary source: Not audited. Reviewed IR: Not audited (input, field, callback input, callback result); Generator inspected (result) | Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `Typed Fn...To... functional interface` (input) | Ordinary source: Installed checks passed (input); Not audited (result, field, callback input, callback result). Reviewed IR: Installed checks passed (input); Not audited (result, field, callback input, callback result) | Typed synchronous functional interfaces accept Java and Kotlin lambdas. Call-scoped native stubs retain their targets. Callback failures preserve the same Throwable, stack and suppressed exceptions after cleanup. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `T[] (primitive arrays for primitive elements)` (input, result, field); `Primitive arrays or T[] with independently copied contents` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Typed JVM arrays preserve empty Lists, order, duplicates and nesting. Primitive elements retain primitive array storage; Kotlin uses LongArray for List UInt32, for example. Returned arrays and mutable payloads own independent storage. Nulls, invalid payloads and oversized copies reject. Native lengths, missing buffers and alignment are checked before allocation or reads; scoped arenas and native output clears run on conversion failure. Generated values preserve option presence, domain branches, constructor identity and independent storage. Java and Kotlin keep distinct public value types. Callback exceptions retain their identity after native cleanup. Faults, expired borrows and over-budget values reject without retaining partial owners or closure leases. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `int` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. Use an integer code point, not a UTF-16 char. A checked Unicode scalar code point including NUL and supplementary values. Surrogates and out-of-range integers reject. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `BigInteger` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Exact BigInteger for the 64-bit compiled Lean target, checked in 0..2^64-1. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `long` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Signed JVM value for the 64-bit compiled Lean target; both endpoints are preserved. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `java.math.BigInteger checked against the declared bound` (input); `BigInteger below the declared bound` (result); `java.math.BigInteger checked against the field's closed bound` (field); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use BigInteger with the exact closed bound, including inside Array/List/Option/Prod/Except compositions, plain records and active variant fields. Empty containers, absent options and inactive Fin 0 branches are valid; present Fin 0 values are rejected. Rejections preserve caller values and name the failing path and bound. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `BigInteger, String and byte[] or BigInteger, String and ByteArray, checked by the exported Lean validator and constructed by the adapter before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `the base value projected from the proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `corresponding Java or Kotlin primitive value in generated records and sealed variant cases across all nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean with an explicit typed recovery` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In Java and Kotlin, checked nominal fields preserve all nineteen tested primitive representations with 64-bit machine words: the generated Unit singleton, boolean, int for UInt8 and UInt16, long for UInt32, BigInteger for UInt64, Nat, Int and USize, byte, short, int and long for the signed fixed-width integers, long for ISize, float and double including signed zero, String, byte[] for ByteArray and int Unicode scalars for Char. Generated records and sealed variant cases carry the payloads without proof fields; the Lean Pair record is renamed PacketPair to avoid the generated tuple class. Host conversions reject out-of-range unsigned values, negative Nat values, surrogate characters, invalid UTF-16 text and null payloads before Lean runs. Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record. Copied results project existing Lean values without selecting or running an input constructor. In Java and Kotlin, checked nominal fields preserve all nineteen tested primitive representations with 64-bit machine words: the generated Unit singleton, boolean, int for UInt8 and UInt16, long for UInt32, BigInteger for UInt64, Nat, Int and USize, byte, short, int and long for the signed fixed-width integers, long for ISize, float and double including signed zero, String, byte[] for ByteArray and int Unicode scalars for Char. Generated records and sealed variant cases carry the payloads without proof fields; the Lean Pair record is renamed PacketPair to avoid the generated tuple class. Host conversions reject out-of-range unsigned values, negative Nat values, surrogate characters, invalid UTF-16 text and null payloads before Lean runs. Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record. Copied results project existing Lean values without selecting or running an input constructor. GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor. In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover. .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery. Recovery is validated before application execution and is never successful output. Returned Lean closures validate selected Subtype inputs before invoking their body. Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. |
| `Checked records and closed Nat indices` | `Generated Java record with BigInteger and BigInteger[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal zero-component Java Witness record; Token keeps its generated Unit component and Marker remains a distinct zero-component record; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated Java record with BigInteger and BigInteger[] payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; Nominal zero-component Java Witness result; Token keeps its generated Unit component and Marker remains a distinct zero-component record; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Generated Java Packet record with BigInteger digit and word fields nested inside Holder and ChoicePacket; no proof field; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free Envelope/Step mutually recursive graph with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `generated proof-free record values checked by the selected constructor in returned-closure inputs; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `generated proof-free record values from a host callback checked by Lean through an explicit typed recovery; checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as BigInteger values. Holder nests Packet, and ChoicePacket carries it in the active Choice branch. Generated Java and Kotlin adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, array, list, option, tuple, result, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields. The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads. Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results. Standalone result-only packages expose the same results without checked-input metadata. Proof-only Witness crosses as a nominal, non-null JVM object with no application payload: Java exposes a zero-component record and Kotlin a zero-property class. Token keeps its generated Unit member, plain empty Marker remains a distinct nominal type, Option presence stays explicit, arrays retain length and independent elements, and active or inactive Mark branches remain distinct. Full packages validate nullary checked constructors and exact rejection and recovery. Result-only packages project Lean-produced proof-erased values without input-constructor metadata. The proof-free host value carries bound and below as payload fields. Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result. Standalone result-only packages expose Lean-produced results without checked-input metadata. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as BigInteger values. Holder nests Packet, and ChoicePacket carries it in the active Choice branch. Generated Java and Kotlin adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, array, list, option, tuple, result, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record. Recovery is checked before callback entry or application execution and is never successful output. Returned Lean closures apply the selected record and nested field constructors before their body. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the bound and Fin payload through the profile's ordinary Nat representation. The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary. Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. |
| `Recursive copied structures` | `Named records and sealed constructor cases; typed arrays, Option<T>, Result<T, E> and Pair<A, B>` (input, result, field); `Named Java records and constructors, typed arrays, SAM callbacks and AutoCloseable LeanClosure values` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Named records and sealed cases preserve recursive fields without JSON or numeric tags. Wide constructors use typed builders. Arrays remain mutable; results own independent storage. Cycles, null payloads and invalid cases reject. Conversions enforce 128 value levels, 262,144 visited values and separate 16 MiB copy budgets; partial outputs are released on failure. Recursive records, variants and aliases retain distinct typed Java and Kotlin representations and independently copied storage. Reply scopes retain buffers until native copying finishes. Throwable identity survives cleanup. Malformed native output retires the shared runtime. Owned closures defer release during active calls and Cleaner reclamation releases abandoned identities. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete static JVM method for each configured specialization, called from Java and Kotlin` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature); `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs. Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. |
| `Optional parameter with default` | `Generated no-argument overload plus the full typed overload` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `boxed @Nullable T; Option<T> remains explicit None/Some` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | `boxed @Nullable T; Option<T> remains explicit None/Some`. Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations. Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. |
| `IO α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `Signature-specific LeanClosure (AutoCloseable)` (result) | Ordinary source: Not audited (input, field, callback input, callback result); Installed checks passed (result). Reviewed IR: Not audited (input, field, callback input, callback result); Installed checks passed (result) | The signature-specific LeanClosure implements its functional interface and AutoCloseable. Invoke on the creating platform thread. Use invoke, isClosed and close; saved method references share its lifetime. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

These mappings describe the prepared Alpha JAR's `org.leanbridge.alpha` API.

| Lean type | Java type | Conversion rules |
| --- | --- | --- |
| `Bool` | `boolean` | Primitive Boolean, not nullable `Boolean`. |
| `UInt32` | `long` | Range `0L..0xffff_ffffL`. A Java `int` cannot represent the upper half as positive values. |
| `String` | `String` | Encoded as UTF-8 across the native boundary; `null` is rejected. |
| `ByteArray` | `byte[]` | Signed Java bytes preserve their eight bits; `(byte)255` represents `0xff`. |
| `Array UInt32` | `long[]` | Every element must be in the `UInt32` range. |
| `Payload` | `Payload` | Java record; constructor and array accessors copy buffers. |
| `Box` | `Box` | `AutoCloseable` resource; `identity()` returns the same wrapper. |
| `UInt32 → UInt32` callback | `Transform` | Generated functional interface with `long apply(long)`; accepts a synchronous lambda. |
| Returned Lean closure | `OwnedTransform` | `AutoCloseable` resource with `apply(long)`; use try-with-resources. |

Invalid unsigned values raise `IllegalArgumentException`. Its `long` mapping is specifically for `UInt32`, not arbitrary Lean integers.

## Types, callbacks, and cleanup

The JVM API represents Lean `UInt32` as a `long` in the range `0..0xffff_ffffL`. It rejects negative or larger input values with `IllegalArgumentException`. Java bytes are signed, so use `(byte)255` to supply the byte `0xff`. `Payload` copies input arrays and returns copies from its array accessors.

Alpha's `roundTrip` flips the Boolean and increments the count while preserving its other fields. `withCallback(40, value -> value + 2)` returns `44`: Lean calls the callback with `41`, receives `43`, and adds one. Callbacks run synchronously. `makeAdder(2)` returns an owned Lean callable.

`Box` and `OwnedTransform` implement `AutoCloseable`. Use try-with-resources so an exception still releases both. Repeated `close()` is harmless; a later operation raises `DisposedResourceException`. `Box.identity()` returns the original wrapper.

## Errors and troubleshooting

This section describes the Alpha fixture. `CallbackThrewException`, `DisposedResourceException` and `LEAN_BRIDGE_NATIVE_ROOT` exist only in its generated code; ordinary packages report failures as their own sections above describe.

- Callback failures raise `CallbackThrewException`; `getCause()` retains the original Java exception. The example verifies that cause.
- Other reported Lean/native failures raise `LeanBridgeException` or its generated subclasses.
- `UnsupportedClassVersionError` means the running JVM is older than the JAR's target. Check the executables used by Maven, `javac`, and `java`.
- Keep `--enable-native-access=ALL-UNNAMED` on the application launch command. This example uses the classpath, not a named Java module.
- A native-load failure can indicate glibc older than 2.38, an unsupported architecture, or an unwritable temporary directory used to extract the bundled libraries. Leave `LEAN_BRIDGE_NATIVE_ROOT` unset to use those libraries.
- A Maven resolution failure often means `LEAN_BRIDGE_MAVEN_RELEASE` points at `repository/` rather than its parent. The command appends `/repository`.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers Java on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the Java build-and-publish guide](../publish/maven.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Related workflows and acceptance

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/maven.md).
