# Use a Lean package from Rust

Add the publisher's crate to your Cargo project and call its generated functions. The crate supplies typed Rust values, compiled Lean libraries and automatic runtime loading. You do not need Lean, handwritten FFI or runtime paths.

The [hosted installed acceptance](../evidence/checked-record-value-index-rust-promotion-20261020.md)
records ordinary-source and independently reviewed packages for top-level
checked records with closed Bool, String, and Nat indices, including Nats wider
than 64 bits. Full and result-only crates are reproduced, installed offline,
relocated, and executed without consumer source.

## Use a prepared release

### Ordinary project packages

Use Rust 1.90 or newer on Linux x86-64 with glibc 2.38 or newer. This example uses the Cedar acceptance package. Substitute your publisher's crate name and version, and authenticate the archive using [Use a prepared release](receive-package.md) before extraction:

```sh
mkdir -p src vendor
tar -xzf ./cedar-api-2.0.0-rc.1.crate -C vendor
```

Save this as `Cargo.toml`:

```toml file=rust/ordinary/Cargo.toml
[package]
name = "lean-copied-docs"
version = "0.0.0"
edition = "2021"

[dependencies]
cedar-api = { path = "vendor/cedar-api-2.0.0-rc.1" }
```

Save this as `src/main.rs`:

```rust file=rust/ordinary/src/main.rs
use cedar_api::{array_u32, echo_nat, echo_text, echo_u32, BigUint};

fn main() -> Result<(), cedar_api::Error> {
    assert_eq!(echo_u32(42)?, 42);
    let large = (BigUint::from(1u8) << 4096usize) + BigUint::from(1u8);
    assert_eq!(echo_nat(&large)?, large);
    assert_eq!(echo_text("Lean λ\0")?, "Lean λ\0");
    assert_eq!(array_u32(&[0, u32::MAX])?, vec![0, u32::MAX]);
    println!("42; exact integers and copied arrays");
    Ok(())
}
```

Run `cargo run --release`. Cargo resolves the crate's normal Rust dependencies, `num-bigint` and `sha2`; it does not compile Lean or a C extension. For an offline build, cache or vendor the dependencies first and use `--offline`. For a registry release, replace the path dependency with your publisher's exact version and registry settings. See [Cargo publication and installation](../publish/cargo.md#verify-the-published-crate-and-consumer).

Ordinary packages support pure functions over 19 primitive types, arrays, Lists, copied records, tagged variants, options, results, nested binary products and finite recursive values. Fixed-width integers use Rust's matching integer types, and Lean `Char` uses Rust `char`. Native Lean `USize` and `ISize` use `u64` and `i64`, matching the compiled core rather than Rust's pointer-sized types. `Nat` uses `BigUint`, and `Int` uses `BigInt`, both re-exported from `num-bigint`. Strings, slices, records, compounds and big integers are borrowed as inputs. Results own their `String`, `Vec` and generated struct values. Calls return `Result<T, Error>`; propagate bridge failures with `?`.

Rust conversion and native copying each use a 16 MiB accounting budget. Non-recursive adapters count at least eight bytes per Array or List element. Recursive adapters also limit depth and visited nodes, as described below. These budgets do not bound every Rust allocation or Lean working memory. Native results and temporary buffers are released on errors and Rust unwinding. Process abort cannot run destructors.

Compiled libraries are embedded in your executable. The first call verifies their hashes and loads them through a private temporary directory; compatible crates share one runtime. You can move the executable without retaining the Cargo source tree. Each crate embeds its assets, so multi-crate executable size can grow even when loading is shared. Loading needs Linux `/proc` and writable `/tmp` that permits shared-library loading, not a `noexec` mount. Temporary library files are removed after loading, and a small process registry is removed at normal exit. The libraries stay loaded until process exit. Calls from multiple threads are supported; reuse after `fork` and composition with foreign runtime loaders are rejected. See the [installed-crate evidence](../evidence/native-rust-20260915.md).

### Call synchronous IO

Call a `native-rust-io-v1` export directly on the process main thread:
`let text = journal::read(path)?;`. No executor or `.await` is involved.
A thrown `EIO` is `Err(CallError::Declared { declaration, payload })`.
A Lean `IO.Error` is `Err(CallError::Io { declaration, message })`. A rejected
host argument or a call on the wrong thread is `Err(CallError::Boundary(fault))`.
If Lean returns an `Except`, its error arm is ordinary data: `Ok(Err(value))`.
Cargo selects the runtime automatically. Installing a real task package
alongside a synchronous package can enable async support but does not change
the synchronous function's return type. See the [installed Rust caller](../../tests/fixtures/native-sync-io-clients/consumer.rs).

Two compatible packages use the same Rust type for the same Lean resource.
An `EIO` error whose payload is a resource owns that lease; it can be passed
to the other package just like a successful return value.

### Iterate without an executor

The Dials package returns a standard Rust `Iterator`. Opening can fail;
once it succeeds, each `next()` runs one Lean step. For example:

```rust
fn first_two() -> Result<Vec<u32>, dials::CallError> {
    dials::sequence(10)?.take(2).collect()
}
```

`None` means exhaustion. `Some(Ok(()))` is a real item. A throwing step
yields one `Some(Err(...))` and ends the iterator; the error names the
Lean pull declaration, not the factory. Dropping the cursor closes it,
including after early exit. A cursor is neither `Send` nor `Sync`.
The [client](../../tests/fixtures/native-immediate-cursor/consumer.rs)
shows the typed and IO error cases.

### Let Lean call your Rust objects

A `native-rust-host-v1` release lets a Lean function call inherent methods on your application's Rust types. Add the component crate as a normal Cargo dependency. Cargo selects its exact runtime; you do not need to enable async, pass native handles or install Lean.

For example, the Workshop package declares two imported types, `Box` and `Dial`. After implementing their members on your own types, bind their names once:

```rust
workshop::bind_objects!(MeterHost { Box = Meter, Dial = Dial });

fn check_identity() -> Result<(), Box<dyn std::error::Error>> {
    let api = workshop::Binding::<MeterHost>::new()?;
    let meter = api.make(15)?;
    let same = api.identity(&meter)?;
    assert!(same.ptr_eq(&meter));
    api.close()?;
    Ok(())
}
```

Call the binding on the process main thread. Pass an `Rc<T>` you already own or a returned `HostRef<T>`. Both refer to the original object. If a member returns a child borrowed from its receiver or another argument, return `Borrowed::new(&parent, child_rc)` for the parent named in the contract. The returned `HostRef` keeps that parent alive. Keep the handle, not just a clone of the inner `Rc`, when the parent must stay alive.

A fallible member can return `MemberResult<T>`. A host error propagated through Lean comes back as `HostCallError::Host` with the original error object. A Lean `IO.Error`, a declared `EIO` error and a bridge failure have separate variants; a returned `Except` is a value. The [complete Rust application](../../tests/fixtures/rust-host-members/archives.rs) implements both classes and uses them from two packages.

### Call a function returned by Lean

When a factory returns a Lean function, the installed crate gives you a
typed value with `call` and `close` methods. For example, given a Workshop
package exporting `Closures.remember`:

```rust
let first = api.make(15)?;
let second = api.make(30)?;
let remember = api.remember(&first)?;
let result = remember.call(&second)?;
assert!(result.ptr_eq(&first));
remember.close()?;
```

The function can be called repeatedly on the binding thread. Dropping it
releases its capture; call `close()` to release it earlier. Closing or dropping
the binding revokes its functions. A call already inside a member can finish,
but a later call returns `HostCallError::Boundary(Fault::Closed)`.
The function is not `Send` and does not keep a discarded binding alive.

### Pass a record containing your Rust objects

The generated record constructor takes your original objects by reference.
For example, the Gauge package accepts two application-owned meters, a byte
vector, and a natural number:

```rust
let pair = workshop::Pair::<App>::new(&left, vec![9, 8], 42u8.into(), &right);
let flipped = api.flip(&pair)?;
assert!(std::rc::Rc::ptr_eq(flipped.lead().as_rc(), &right));
assert_eq!(flipped.sequence(), workshop::BigUint::from(43u8));
```

An object getter returns a new owner of the **same** object. Keep that handle
to use the object after dropping the record or closing the binding. A byte
getter instead returns an independent vector: editing it does not change the
record. A function returned by `api.choose(&pair)` can outlive the input
record, but closing its binding revokes the function. See the
[complete application](../../tests/fixtures/rust-host-record/consumer.rs)
for both lifetimes and a call through a second installed crate.

### Await a task or pull a stream

An object binding can expose tasks and streams alongside ordinary methods. Pass the same `Rc<T>` or `HostRef<T>` you use for synchronous calls. For example, given the Workshop binding and meter above:

```rust
let same = api.echo(&meter)?.await?;
assert!(same.ptr_eq(&meter));

let same = api.relay(&meter, |object| Ok(object))?.await?;
let mut items = api.series(&same)?;
if let Some(item) = items.next().await {
    let first = item?;
    assert!(first.ptr_eq(&same));
}
items.close()?; // No further pulls.
```

Run this code on the process main thread using a current-thread executor. Lean workers carry the object; they do not call its Rust methods on worker threads. A retained callback runs on the binding thread and can call another bound method. A factory failure, a task failure and an ordinary returned `Result` stay distinct. A terminal stream error arrives once.

Drop a task or call `cancel()` to stop receiving its result. Closing or dropping the binding cancels its outstanding tasks and streams; a peer binding stays usable. An explicit close during an active call or callback returns `Fault::Busy`. A Rust callback panic retires the shared native runtime and wakes pending work on peer bindings. See the [installed worker checks](../evidence/static-host-workers-20261125.md#installed-rust-futures-and-streams).

If the release receipt says `native-rust-task-v1`, add only the component crate to your Cargo dependencies. Cargo resolves its exact `lean-bridge-task-runtime` dependency. Run these functions on a current-thread executor **on the process main thread**. Tasks and resource owners are not `Send`; there is no Lean scheduler for your application to drive.

This example uses the task lab's API:

```rust
async fn example() -> Result<(), Box<dyn std::error::Error>> {
    let value = task_lab::checked(false, false, "item")?.await?;
    assert_eq!(value, Ok(42)); // Lean returned an Except value.

    let mut items = task_lab::series(false, false, "first")?;
    assert_eq!(items.next().await.transpose()?, Some(Err("first".to_owned())));
    Ok(()) // Dropping the stream closes the cursor.
}
```

A factory may reject before returning a task (`Error::Start(payload)`). A stream starts a pull only when polled. A terminal `Error::Step(payload)` arrives once; subsequent pulls return `None`.

If a timeout drops only the future returned by `next()`, polling the stream again waits for the **same item**. To abandon the cursor, close or drop the stream itself. After `close()`, `next().await` returns `None`. The [installed two-crate example](../evidence/async-delivery-crosswalk-20261125.md#replacing-the-rust-waiter-versus-closing-its-owner) shows both operations while Lean is still working. Dropping a task also requests cancellation without waiting for an uncooperative worker. An ordinary synchronous `IO` function returns its result immediately.

When the API includes a named resource, pass it by reference. A returned resource owns its own lease. Use `try_clone()` to keep a second lease and `same_object()` to compare Lean identity, even between compatible crates. Dropping an owner releases its lease; an already-started Lean task keeps its own reference.

The [installed Rust task evidence](../evidence/rust-tasks-20261122.json) records both source routes, the exact archives, and the checks made by a consumer using both crates.

### Pass a callback to a Lean task

A standalone task can declare a callback parameter single-use. Awaiting an
uncaught second call returns `Error::Boundary(Fault::CallbackAlreadyInvoked { declaration })`.
The denied call never enters your Rust closure. Each task and parameter has
its own allowance, even when you pass the same callable twice.

Pass a Rust closure to a callback-taking task. Its argument is owned; it returns `Ok(reply)` or `Err(CallbackError)`. Captures can use `Rc` and need not be `Send`. In the task lab, Lean calls the closure twice:

```rust
async fn repeat() -> Result<(), task_lab::CallbackTaskError> {
    let task = task_lab::cb_repeat_call("hello", |s| Ok(s + "!"))?;
    assert_eq!(task.await?, "hello!!");
    Ok(())
}
```

The closure runs on the executor's owning thread, including when Lean calls it *before its factory returns*. Starting this kind of task doesn't wait for user code. Initialization errors come from the function call; declared factory rejection (`Error::Start`), factory IO failure (`Fault::Io`) and declared terminal IO failure (`Fault::TaskIo`) arrive on await. A returned Lean `Except` is still a normal Rust `Result` inside the successful task result.

Return `CallbackError::new(my_error)` to signal a declared host failure. If Lean propagates that error through the same task, match `Error::Callback { declaration, error }` and use `error.downcast_ref::<MyError>()` to recover the original payload. The payload can contain owner-local values. Errors from callback-free APIs keep their ordinary `Send` and `Sync` bounds. Lean can catch a callback error; a newly created error with identical text doesn't acquire its identity. A Rust panic is different: the bridge catches an unwinding panic, retires the shared native runtime, and reports `Fault::CallbackPanic`. A binary built with `panic = "abort"` terminates as usual.

Settlement, cancellation or dropping the task releases its reference to the Rust closure, even if Lean saved the function for later. For earlier explicit disposal, use `RetainedCallback::new(f)`, pass `handle.function()` and call `handle.close()`. An invocation that closes itself can finish; later calls fail. Free-standing task callbacks exchange the 19 copied scalar types, including strings, bytes and exact integers. Methods on a host-object binding can also pass the application's declared object types to and from a callback. Neither form accepts arbitrary aggregates.

The [installed callback evidence](../evidence/rust-retained-tasks-20261122.json) identifies the original crates, the consumer that exercised both, and the scope of the checks.

### Arrays and records

Lean `Array T` inputs borrow `&[T]`; results and record fields use owned `Vec<T>`
values. Arrays can contain every primitive, nested arrays and copied records.
Lean records become named structs with typed fields and derived `Clone`, `Debug`
and `PartialEq`. Empty and single-field records retain their own types.

For the `collections-api` acceptance package, use its prepared crate as the
Cargo dependency and save this as `src/main.rs`:

```rust
use collections_api::{array_reverse_uint32, record_make, Error, Pair};

fn main() -> Result<(), Error> {
    let input = vec![vec![1, 2, 3], vec![]];
    let mut output = array_reverse_uint32(&input)?;
    assert_eq!(output, vec![vec![], vec![3, 2, 1]]);
    output[1][0] = 99;
    assert_eq!(input[0], vec![1, 2, 3]);

    let pair = record_make()?;
    assert_eq!(pair, Pair { first: 42, second: "\u{feff}🌱\0".into() });
    println!("{:?}", input[0]); // [1, 2, 3]
    println!("{}", pair.first); // 42
    Ok(())
}
```

Returned vectors and their nested contents own independent storage. Structs and
vectors compare contents using Rust equality, including its floating-point rules:
NaN is unequal to itself; positive and negative zero compare equal. Copies
retain the separate 32-level type bound and 16 MiB accounting budgets. Rust drops
temporary owners when conversion returns an error or unwinds after a panic.
The [installed collection checks](../evidence/rust-collections-20260922.md)
cover both source paths, all nineteen primitives, seven record types, 24 nested
array levels, compiler rejection cases and allocation/panic cleanup.

### Options, results and products

Lean `Option T` uses Rust `Option<T>`, `Except E T` uses `Result<T, E>`, and `A × B` uses `(A, B)`. Products keep their binary nesting. Inputs borrow these containers; returned values own their payloads, including nested arrays, Lists and record fields.

For the `compounds-api` acceptance package, use its prepared crate in your Cargo dependency and save this as `src/main.rs`:

```rust
use compounds_api::{classify, flip, tuple_uint32, Error};

fn main() -> Result<(), Error> {
    assert_eq!(classify(&None)?, 0);
    assert_eq!(classify(&Some(None))?, 1);
    assert_eq!(classify(&Some(Some(())))?, 2);
    assert_eq!(tuple_uint32(&(1, 2))?, (2, 1));

    // The outer Result reports bridge failures. The inner one is Lean's value.
    let domain_result = flip(&Ok((42, Some(()))))?;
    assert_eq!(domain_result, Err((42, Some(()))));
    Ok(())
}
```

Run `cargo run --release`. `None`, `Some(())` and `Some(None)` retain their declared option structure. `Ok` and `Err` stay distinct even when their payload types match. A function returning Lean `Except E T` has Rust return type `Result<Result<T, E>, Error>`: one `?` handles loading or conversion failure and leaves the domain result for your application.

Rust rejects wrong payload types, tuple arities and missing borrows at compile time. The existing 16 MiB conversion budgets also cover compounds; type nesting stops at 32 levels. [Installed compound checks](../evidence/rust-compounds-20260920.md) cover both source paths, compiler rejections, allocation failures, panic cleanup and source-free executables. Acyclic compounds can also be [callback and closure payloads](#structured-callback-values). Copied values cannot contain resource identities.

### Lists

Lean `List T` inputs borrow Rust slices, `&[T]`. Results and record fields use
owned `Vec<T>` values. Lists preserve empty values, order, duplicates and nesting
with arrays, options, results, binary products and copied records. List and Array
remain distinct contract types even though both use Rust slices and vectors.

For the `lists-api` acceptance package, use its prepared crate as your dependency
and save this as `src/main.rs`:

```rust
use lists_api::{mix, reverse_uint32, Error};

fn main() -> Result<(), Error> {
    assert_eq!(reverse_uint32(&[1, 2, 2, 3])?, vec![3, 2, 2, 1]);
    assert!(reverse_uint32(&[])?.is_empty());
    assert_eq!(mix(&[vec![1, 2], vec![], vec![3]])?,
               vec![vec![3], vec![], vec![2, 1]]);
    Ok(())
}
```

Run `cargo run --release`. The compiler rejects wrong element types or nesting.
The generated adapter checks copy budgets and releases native results on errors
and unwinding. [Installed List checks](../evidence/rust-lists-20260920.md) cover
both source paths, including executables moved away from their crate sources.
List callback payloads use owned vectors, as shown under [structured callback values](#structured-callback-values).

### Named aliases

Concrete copied Lean aliases become public Rust `type` declarations. `Count`
can name a `u32`, `ANat` a `BigUint`, and `Rows` a `Vec<Vec<Count>>`. Alias chains
and record fields retain their names. Rust aliases share their target's type;
they do not introduce a newtype, constructor or runtime wrapper.

For the `aliases-api` acceptance package, use its prepared crate as your
dependency and save this as `src/main.rs`:

```rust
use aliases_api::{echo_maybe, increment, make, reverse_rows, Count, Error, Maybe, OtherCount, Rows};

fn main() -> Result<(), Error> {
    let count: Count = make()?;
    let next: OtherCount = increment(count)?;
    assert_eq!(next, 42);

    let rows: Rows = vec![vec![1, 2, 3], vec![]];
    assert_eq!(reverse_rows(&rows)?, vec![vec![3, 2, 1], vec![]]);
    let present: Maybe = Some(Some(()));
    assert_eq!(echo_maybe(&present)?, present);
    Ok(())
}
```

Run `cargo run --release`. String aliases still accept `&str`; byte, Array and
List aliases accept slices. Other aggregate inputs borrow their named type.
Results own independent copies. An alias of `Nat` uses `BigUint`, so Rust rejects
negative integers before the call. The [installed alias checks](../evidence/rust-aliases-20260921.md)
cover both source paths, compile-time rejections, cleanup after errors and
panics, and executables moved away from their crate sources.

### Tagged variants

Concrete copied Lean inductives become Rust enums. Empty constructors are unit
variants; constructors with payloads have named fields. Inputs borrow the enum,
and results own independent copies. Rust checks constructor names, payload types
and exhaustive matches before your program runs.

For the `variants-api` acceptance package, use its prepared crate as your
dependency and save this as `src/main.rs`:

```rust
use variants_api::{echo, next, Error, Signal};

fn main() -> Result<(), Error> {
    let value = Signal::Data { count: 42, label: "ready".into() };
    assert_eq!(echo(&value)?, value);
    assert_eq!(next(&Signal::Idle)?, Signal::Stopped);

    match next(&value)? {
        Signal::Idle => println!("Idle"),
        Signal::Stopped => println!("Stopped"),
        Signal::Data { count, label } => println!("{count}: {label}"),
        Signal::Marker { value: () } => println!("Marker"),
    }
    Ok(())
}
```

Run `cargo run --release`. Payloads can contain the nineteen supported primitives,
copied records, arrays, Lists, options, results, products and other admitted
variants. Only the active payload is converted. Empty constructors and a
constructor carrying `Unit` remain distinct. Constructor names use PascalCase;
fields use snake_case, with reserved words gaining a trailing underscore.

The existing 32-level type bound and separate Rust/native 16 MiB conversion
budgets apply. Conversion failures and unwinding release temporary buffers and
native outputs. See the [installed variant checks](../evidence/rust-variants-20260921.md).
Recursive packages use the bounded graph adapter described below. Acyclic
variants can be callback and closure payloads. Their copied fields cannot contain
callback identities or resources.

### Recursive values

Finite recursive Lean values become owned Rust structs and enums. Recursive
fields use `Box<T>` where needed; arrays and Lists use `Vec<T>`. A recursive
optional child can use `Option<Box<T>>`. Concrete aliases keep their public
names. Inputs are borrowed, and returned values own independent copies.

For the `recursive-api` acceptance package, add its prepared crate as your
Cargo dependency and save this as `src/main.rs`:

```rust
use recursive_api::{grow, spine, Error, Spine};

fn main() -> Result<(), Error> {
    let leaf = Spine::Leaf { value: 7 };
    let nested = Spine::Next { value: Box::new(leaf.clone()) };
    assert_eq!(spine(&nested)?, nested);
    assert_eq!(grow(&leaf)?, nested);
    Ok(())
}
```

Run `cargo run --release`. No constructor numbers, native declarations or manual
runtime initialization are needed. Rust drops returned values normally.

Each call permits depth 128 and 262,144 visited nodes. Inputs and the result
share a 16 MiB native-copy budget and a separate 16 MiB accounted Rust storage
budget. Over-limit values return `Error::Limit`. Recoverable conversion
allocation failures return `Error::Allocation`; aborting allocations cannot be
recovered. Malformed native output returns `Error::InvalidNative` and retires
the shared runtime. Previously returned Rust values remain usable and droppable.
Callbacks, closures and resources cannot be carried inside recursive copies.

The [installed recursive checks](../evidence/rust-recursive-packages-20260923.md)
cover ordinary source and independently reviewed contracts, offline Cargo
installation, compiler-negative callers, allocation/unwind cleanup and execution
after removing the author and installed source trees.

### Callbacks and returned Lean closures

Ordinary-source and reviewed-IR Cargo packages support synchronous callbacks and returned closures over all 19 primitives. Pass a Rust closure or function that returns `Result<T, Error>`. Callback arguments are owned Rust values, including `String`, `Vec<u8>`, `BigUint` and `BigInt`. The callback may borrow local state; Lean borrows the callback only for that call.

For the `callables-api` acceptance package, save this as `src/main.rs` and use its prepared crate in your Cargo dependency:

```rust
use callables_api::{call_uint32, make_string, Error};

fn main() -> Result<(), Error> {
    let mut seen = Vec::new();
    assert_eq!(call_uint32(40, |value| {
        seen.push(value);
        Ok(value + 2)
    })?, 42);
    assert_eq!(seen, vec![40]);

    let choose = make_string("captured λ")?;
    assert_eq!(choose.call(true, "other")?, "captured λ");
    assert_eq!(choose.call(false, "other")?, "other");
    choose.close()?;
    assert!(choose.is_closed());
    Ok(())
}
```

A returned `LeanClosure<fn(...) -> T>` provides typed `.call(...)`, idempotent `.close()` and `.is_closed()`. `Drop` releases the closure automatically. It is neither `Send`, `Sync` nor `Clone`; Rust rejects moving it between threads, sharing it across threads or copying its ownership. Independent threads may each create and use their own closures.

A callback can call another Lean export or an owned closure on the same thread. Its first `Err` stops further callback execution and returns the original error. With unwinding enabled, a panic is caught inside the callback, then resumed on the Rust side after the native call returns. `panic=abort`, out-of-memory aborts and a panic hook that terminates the process cannot be recovered. Rust's normal panic-hook and destructor behavior still applies. Conversion limits cover all callbacks in one call, including retained result buffers. A callback that Lean stores beyond the call becomes invalid; later invocation returns an error instead of accessing expired Rust state.

The [Rust callable acceptance record](../evidence/rust-callables-20260919.md) covers both package paths, compile-time rejections, error and panic cleanup, exhausted closure registries, nested calls and source-free execution. Recursive callback values use the graph adapter described below. Resource-containing values use the explicit ownership profile described further down. This callable profile has no asynchronous callbacks; see [pass a callback to a Lean task](#pass-a-callback-to-a-lean-task).

#### Borrow a Lean function inside a Rust callback

In the Tariff example, Lean passes a function to your Rust callback. Call it
with `.call()`. The generated `visit_quote_with` entry lets Rust infer the
function's type:

```rust
let total = tariff_quotes::visit_quote_with(40, |quote, units| quote.call(units), 2)?;
assert_eq!(total, 42);
```

The function is borrowed for that invocation only. To use it after your
callback returns, call `quote.retain()?` **inside** the callback and keep the
returned lease. Keeping the original wrapper does not keep the borrow alive,
even when a lease exists. The generated crate README lists the closure entry
for each eligible export. The [qualification record](../evidence/npm-incoming-functions-20261126.md#native-callbacks)
distinguishes the compiled-adapter checks from installed-package checks.

### Structured callback values

Callbacks and returned closures also accept acyclic arrays, Lists, options,
results, products, records, variants and aliases. Callbacks receive owned values
and return `Result<T, Error>`; returned closures borrow their call inputs and
return independent copies.

For the `structured-api` acceptance package, add its prepared crate as your
Cargo dependency and save this as `src/main.rs`:

```rust
use structured_api::{call_array, call_option, call_result, make_array, Error};

fn main() -> Result<(), Error> {
    let rows = vec![Some("first".into()), None, Some("last".into())];
    let reversed = call_array(&rows, |mut values| {
        values.reverse();
        Ok(values)
    })?;
    assert_eq!(reversed, vec![Some("last".into()), None, Some("first".into())]);
    assert_eq!(call_option(&Some(None), Ok)?, Some(None));
    assert_eq!(call_option(&Some(Some(())), Ok)?, Some(Some(())));

    // Ok delivers a Lean Except value; the inner Err is a domain error.
    assert_eq!(call_result(&Ok(Some(42)), |_| Ok(Err(vec!["missing".into()])))?,
               Err(vec!["missing".into()]));

    let choose = make_array(&rows)?;
    assert_eq!(choose.call(true, &[])?, rows);
    assert!(choose.call(false, &[])?.is_empty());
    Ok(())
}
```

Run `cargo run --release`. Nested text and byte buffers stay owned until Lean
finishes copying a callback result. The 32-level type bound and separate 16 MiB
Rust/native conversion budgets still apply. A callback failure or unwinding
panic releases temporary storage before returning to Rust. Copied fields cannot
hide callbacks or resources. Recursive callable values use the graph limits below.

The [installed structured callable checks](../evidence/rust-structured-callables-20260924.md)
cover both package paths, nested ownership, errors and panics, compiler
rejections and execution after removing all source trees.

### Recursive callback values

Callbacks can receive and return finite recursive values. They own each argument
and return `Result<T, Error>`; an owned Lean closure borrows its call inputs and
returns an independent copy. Use the generated enums and structs directly.

For the recursive `structured-api` acceptance package, add its prepared crate
as your Cargo dependency and save this as `src/main.rs`:

```rust
use structured_api::{call_recursive, make_recursive, BigUint, Error, Tree};

fn main() -> Result<(), Error> {
    let leaf = Tree::Leaf { value: BigUint::from(7u8) };
    let tree = Tree::Branch { children: vec![leaf] };
    let wrapped = call_recursive(&tree, |value| {
        Ok(Tree::Branch { children: vec![value] })
    })?;
    assert_eq!(wrapped, Tree::Branch { children: vec![tree.clone()] });

    let empty = Tree::Branch { children: vec![] };
    let choose = make_recursive(&tree)?;
    assert_eq!(choose.call(true, &empty)?, tree);
    assert_eq!(choose.call(false, &empty)?, empty);
    choose.close()?;
    assert!(matches!(choose.call(true, &empty), Err(Error::Closed)));
    Ok(())
}
```

Run `cargo run --release`. Recursive callbacks and closures share the value
limits of 128 levels and 262,144 visited nodes. Each native call has a 16 MiB
copy budget across its inputs, callbacks and result, plus a separate 16 MiB
Rust conversion-storage budget. Same-thread reentry permits at most 64 active
native calls. Owned closures share the runtime's 4,096-identity capacity.

Returned closures are neither `Send`, `Sync` nor `Clone`. Use `close()` or `Drop`
to release captures. Closing during a reentrant invocation defers disposal until
the active call finishes. A host callback expires when its exporting call returns.
Errors and unwinding panics reach the original Rust caller after native cleanup;
recoverable failures leave the runtime usable. Malformed native output retires
the runtime. Copied fields cannot contain resources or callable identities.

The [recursive callable acceptance record](../evidence/rust-recursive-callables-20260925.md)
covers both authoring paths, offline installation, recursive equality, closure
capacity, compile-time misuse, allocation failures, panic cleanup and execution
after deleting the author and installed source trees.

### Resource-containing values

Packages with an explicit ownership contract expose resources as named checked
wrappers. They can appear inside `Vec`, `Option`, `Result`, tuples, records,
variants, aliases and recursive `Box` fields. Copied payloads still own their
storage. `Clone` copies that storage but shares resource leases; resource equality
compares native identity. Closing one owning wrapper does not close its clones.
`retain()` acquires independent native ownership, and `Drop` releases it.

For the `owned-values` acceptance package, add its prepared crate as your Cargo
dependency and save this as `src/main.rs`:

```rust
use owned_values::{
    bundle, callback_record, new_ticket, serial, BigInt, BigUint,
    Bundle, Error, Payload, Ticket,
};

fn main() -> Result<(), Error> {
    let ticket = new_ticket(&BigUint::from(42u32), "door")?;
    let input = bundle(&ticket, &None, &[ticket.clone()], &[],
        &Payload { count: BigInt::from(1), bytes: vec![7] })?;
    let mut borrowed = Ticket::default();
    let mut retained = Ticket::default();
    let output = callback_record(&input, |mut value: Bundle| {
        borrowed = value.primary.clone();
        retained = value.primary.retain()?;
        value.payload.bytes.push(255);
        Ok(value)
    })?;

    assert!(borrowed.is_closed());
    assert_eq!(serial(&retained)?, BigUint::from(42u32));
    assert_eq!(input.payload.bytes, vec![7]);
    assert_eq!(output.payload.bytes, vec![7, 255]);
    let mut copy = ticket.clone();
    copy.close();
    assert_eq!(serial(&ticket)?, BigUint::from(42u32));
    Ok(())
}
```

Run `cargo run --release`. Cargo compiles Rust only. The crate embeds and verifies
the Lean runtime, component, adapter and GMP, then loads them automatically.
The executable can run after you delete the crate source and dependency tree.

Callbacks receive owned copied data and call-scoped resource borrows. Those
borrows expire when the callback returns, even if you cloned their wrappers.
Call `retain()` inside the callback to keep a resource. The bridge snapshots
callback replies before the callback's local values disappear. A callback may
reenter Lean on its current thread; stored host callbacks expire after the call.

Returned Lean closures have typed `call()`, `retain()`, `close()` and `is_closed()`
methods and can be passed to another callable argument. Rust `FnMut` callbacks
return `Result<T, Error>`. If a signature cannot derive failure recovery from
its inputs, pass `with_recovery(callback, value)` with the declared result type.
The recovery value lets native cleanup finish; the original error or panic still
reaches the Rust caller. Panics resume only after the C trampoline returns.

Resource wrappers and aggregates containing them are neither `Send` nor `Sync`.
Independent threads may each create and use their own resources. Closed wrappers
and inherited post-fork resources reject calls. The ownership profile permits
depth 128, 262,144 visits and separate 16 MiB Rust/native accounting budgets.
These limits do not bound Lean working memory or every allocator overhead.
Rust and GMP retain their fatal allocator-exhaustion policies.

### Transferred inputs

When the author [selects input transfer](../publish/cargo.md#transfer-input-ownership),
the generated function takes `&mut T` or `&mut [T]`. Validation and preparation
finish before the bridge consumes any inputs. After Lean receives them, their
resource wrappers report `is_closed()`, even if the call returns an error or
resumes a callback panic. Failures before handoff leave the inputs usable.

For the transfer-enabled `owned-transfers` example, save this as `src/main.rs`:

```rust file=rust/owned-transfers.rs
use owned_transfers::{new_ticket, retain_ticket, serial, BigUint};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut ticket = new_ticket(&BigUint::from(17u32), "order")?;
    let alias = ticket.clone();
    let independent = ticket.retain()?;

    let received = retain_ticket(&mut ticket)?;
    assert!(ticket.is_closed() && alias.is_closed());
    assert_eq!(serial(&received)?, BigUint::from(17u32));
    assert_eq!(serial(&independent)?, BigUint::from(17u32));
    println!("transferred");
    Ok(())
}
```

Run `cargo run --release`. `retain_ticket` is the example's consuming Lean export;
the wrapper's `retain()` method creates independent ownership without consuming it.

Consumption closes every alias sharing a submitted resource lease, including
sibling resources from the same result owner. Copied fields remain normal Rust
values. Host-assembled containers can combine resources from several owners;
all represented owners move together. Two transferred arguments cannot consume
the same lease. Callback-frame resource borrows cannot be transferred; call
`retain()` inside the callback first if you need independent ownership.

### Borrowed results

When a package declares a result whose lifetime follows an input, its
resource-containing results use `Value<T>`. `get()` returns `Result<&T, Error>`
after checking the original owner. This includes empty vectors, `None`, and empty
variant constructors. Borrowed results expire when their anchor is released or
transferred; they do not retain it.

For the `owned-borrows` example, save this as `src/main.rs`:

```rust file=rust/owned-borrows.rs
use owned_borrows::{new_ticket, retain_ticket, serial, BigUint, Error};

fn main() -> Result<(), Error> {
    let mut owner = new_ticket(&BigUint::from(42u32), "order")?;
    let borrowed = retain_ticket(&owner)?;
    let independent = borrowed.retain()?;
    assert!(borrowed.try_equal(&owner)?);

    owner.close();
    assert_eq!(borrowed.get(), Err(Error::Closed));
    println!("{}", serial(independent.get()?)?);
    Ok(())
}
```

`clone()` shares immutable storage and its owner. `close()` releases one clone;
the others keep that owner alive. `retain()` and `copy_value(&host_value)` create
independent owners. A reference previously returned by `get()` does not recheck
ordinary copied field reads. Resource operations still check their own lifetime.

`try_equal()` and resource `same_identity()` report invalid lifetimes as errors.
`PartialEq` returns false for invalid lifetimes and compares canonical resource
identity for valid values. Resources and whole values remain neither `Send` nor
`Sync`.

In a package with these result contracts, consuming functions take
`&mut Value<T>`. They transfer the original owner, including for empty values.
Aliases and borrowed descendants expire before callback reentry. A call cannot
consume its result anchor or an ancestor of it. Packages without anchored results or receiver contracts
keep the APIs described above. See the [author contract](../publish/cargo.md#anchor-a-result-to-an-input).

### Borrowed callback results

A returned Lean closure can borrow its result from one of its call arguments.
Pass `&Value<T>` for that argument. The result expires with that argument's
original owner, even when the closure returns a value from its captured state.
The closure itself does not keep the argument owner alive. Empty constructors
and nested borrowed results follow the same rule.

For the `owned-callback-results` example crate, save this as `src/main.rs`:

```rust file=rust/owned-callback-results.rs
use owned_callback_results::{
    echo_record, make_record, new_ticket, serial, BigInt, BigUint,
    Bundle, Error, Payload,
};

fn main() -> Result<(), Error> {
    let ticket = new_ticket(&BigUint::from(42u32), "order")?;
    let input = Bundle {
        primary: ticket.get()?.clone(), spare: None, peers: vec![], history: vec![],
        payload: Payload { count: BigInt::from(42), bytes: vec![] },
    };
    let mut owner = echo_record(&input)?;
    let choose = make_record(owner.get()?)?;
    let borrowed = choose.call(false, &owner)?;
    let independent = borrowed.retain()?;
    owner.close();
    assert_eq!(borrowed.get(), Err(Error::Closed));
    println!("{}", serial(&independent.get()?.primary)?);
    Ok(())
}
```

Host callbacks with these result contracts can return either the exact raw
value or its `Value<T>` owner. The bridge validates and copies the reply before
the callback's argument borrows expire. `with_recovery` accepts the same forms.
Closed whole-value replies fail, including empty containers. Returned Lean
closures can also be passed back as callable arguments, by value or reference.

Retain a borrowed result before releasing or transferring its original owner.
Neither whole values nor resource wrappers are `Send` or `Sync`. The callback
result contract does not permit asynchronous or retained Rust callbacks.

### Methods and properties

Declared receivers expose snake-case methods on `Value<NominalType>`. Properties
are zero-argument accessors such as `owner.serial()`. Copied record fields remain
fields of the value returned by `get()`. Free functions remain available.

For the `owned-receivers` acceptance crate, save this as `src/main.rs`:

```rust file=rust/owned-receivers.rs
use owned_receivers::{new_ticket, BigUint, Error};

fn main() -> Result<(), Error> {
    let mut owner = new_ticket(&BigUint::from(42u32), "order")?;
    let borrowed = owner.retain_ticket()?;
    let independent = borrowed.retain()?;
    println!("{}", borrowed.serial()?);
    owner.close();
    assert_eq!(borrowed.serial(), Err(Error::Closed));
    println!("{}", independent.serial()?);
    Ok(())
}
```

Non-consuming methods borrow `&self`. Consuming methods require `&mut self` and
transfer the original owner; aliases and borrowed descendants expire before a
callback can reenter. Validation failures preserve the owner. Empty containers
and constructors keep their owners too.

A result may borrow from another argument instead of its receiver. For example,
`receiver.choose_ticket(&source)` expires with `source`, not `receiver`. Raw
resource wrappers expose only members that need no whole receiver owner.
Callback arguments still expire on return unless retained. See the
[author configuration](../publish/cargo.md#export-methods-and-properties).

### Alpha resource and callback example

The remaining example uses the separate Alpha fixture and its older API. Its loader needs the installed native files to remain in place. New packages can use the explicit ownership profile above.

### Requirements and package

Use Cargo, a Rust compiler supporting edition 2021, and tar on Linux x86-64 with glibc 2.38 or newer. The [support contract](../consumer-support.v1.json) records the tested profile.

Request `lean_bridge_alpha-0.0.0.crate` and the authentication files in [Use a prepared release](receive-package.md). Authenticate the archive before extracting it.

## Create the project

This walkthrough builds against the Alpha fixture crate that this repository produces. For a published crate, follow [ordinary project packages](#ordinary-project-packages).

In an empty project directory, place the archive and run:

```sh
mkdir -p src vendor
tar -xzf ./lean_bridge_alpha-0.0.0.crate -C vendor
```

Save this file as `Cargo.toml`:

```toml file=rust/Cargo.toml
[package]
name = "lean-alpha-docs"
version = "0.0.0"
edition = "2021"

[dependencies]
lean_bridge_alpha = { path = "vendor/lean_bridge_alpha-0.0.0" }
```

The local path dependency installs the exact archive you authenticated. This recipe does not require a crates.io publication or network access during the build.

## Call Lean

Save this file as `src/main.rs`:

```rust file=rust/src/main.rs
use lean_bridge_alpha::{make_adder, round_trip, with_callback, Box, Payload};

fn main() -> Result<(), std::boxed::Box<dyn std::error::Error>> {
    let boxed = Box::new(42)?;
    assert_eq!(boxed.read()?, 42);
    assert!(std::ptr::eq(boxed.identity()?, &boxed));

    let value = round_trip(Payload {
        enabled: true,
        count: 41,
        label: "Lean λ".into(),
        bytes: vec![0, 255],
        values: vec![0, u32::MAX],
    })?;
    assert!(!value.enabled);
    assert_eq!(value.count, 42);
    assert_eq!(value.label, "Lean λ");
    assert_eq!(value.bytes, vec![0, 255]);
    assert_eq!(value.values, vec![0, u32::MAX]);
    assert_eq!(with_callback(40, |current| Ok(current + 2))?, 44);
    let add_two = make_adder(2)?;
    assert_eq!(add_two.call(40)?, 42);

    drop(add_two);
    drop(boxed);
    println!("Box: 42; payload: 42; callback: 44; closure: 42");
    Ok(())
}
```

Build and execute it:

```sh
cargo run --release --offline --quiet
```

Expected output:

```text
Box: 42; payload: 42; callback: 44; closure: 42
```

### Bounded integers

A Lean `Fin n` parameter is a `&BigUint` and a `Fin n` result is a `BigUint`, the same as `Nat`. For `Library.mirror (value : Fin 10) : Fin 10`, `mirror(&BigUint::from(3u8))` returns `Ok` with 6. `mirror(&BigUint::from(10u8))` returns `Err(Error::Native { code: 1, message })` with the message `arg0 is not below its Fin 10 bound`. The package checks the bound before it calls Lean, so caller data is unchanged and a later valid call still works. `Fin 0` parameters reject every value, and bounds wider than 64 bits are compared exactly. Rustdoc on each function and the crate README state the bound.

Both ordinary-source and reviewed-IR packages support Fin through Array/List/Option/Prod/Except compositions, including nonrecursive, nongeneric record and active variant fields. Rust products use binary tuples and Except uses Result; arrays and lists borrow slices and return owned vectors. Every present bounded leaf is checked. Empty containers, absent options and inactive branches are valid with Fin 0 payload types; a present Fin 0 value is rejected. These runs do not establish callback, recursive, generic, indexed or inherited Fin-field support. See the [structural Fin checks](../evidence/fin-rust-20261008/receipt-v2.json), [scalar checks](../evidence/native-fin-hosts-20261006.md) and [container checks](../evidence/native-fin-containers-20261006.md).

The newer [Python/Rust container CI receipt](../evidence/python-rust-container-dispatch-20261009/receipt.json) records 2,027 Rust checks per source route. Both ordinary-source and reviewed-IR packages measure `mirrorAll` and `orDefault` inside the installed Rust process. Invalid public calls enter neither the adapter nor the Lean function; raw invalid calls enter the adapter but not the function. Valid calls enter both. These counters do not measure products, fields, callbacks or `Subtype`. Two author roots reproduce the crate before source removal and offline installation; Cargo still compiles the consumer without Lean or producer tools. The [original artifact membership](../evidence/python-rust-container-dispatch-20261009/artifact-membership.json) binds each report to its retained CI ZIP. The Rust job succeeded; the parent workflow was cancelled. These reports do not claim a full installed-tree move.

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
that only return checked records. They test `Interval`, `Sized 3` and
`Bounded 0 101`.

The [nested checked-record archive](../evidence/nested-checked-record-rust-20261016/index.json)
adds the acyclic `Packet`, `Holder` and `Choice::Packet` forms. The nested `Packet`
contains a `Fin 10` digit and a checked `Nat` word, both represented by
`num_bigint::BigUint`. Installed crates check direct and repeated inputs,
slices for arrays and lists, options, tuples, both `Result` branches,
`Holder.packet`, and the active `Choice::Packet.value` field. Constructor-free
results return vectors and options containing `Packet` without proof fields or
input-constructor metadata.

All four ordinary/reviewed and full/result-only selections reproduce complete
Cargo crates from two author roots. After author removal, each crate installs
offline from its vendored dependencies; the unchanged caller runs from the
installed tree, after relocation, and once more with only the compiled consumer
retained, for three executions per selection. The retained runs use Rust and
Cargo 1.90.0 on Linux x64/glibc 2.36 with a glibc 2.36 package floor and a 20.0
load-admission ceiling. Invalid nested fields preserve the complete Rust value
graph, and a later valid call succeeds. The
[dedicated workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nested-checked-record-rust.yml)
owns the pending Ubuntu 24.04/glibc 2.38 release-floor check. [Inherited
checked-record acceptance](../evidence/inherited-checked-record-promotion-20261018.md)
separately covers the tested proof-free `Span → Ticket → Stamped` chain.

The [recursive checked-record acceptance](../evidence/recursive-checked-record-promotion-20261018.md) separately covers the tested finite self-recursive `Packet` and mutually recursive `Envelope`/`Step` graphs in Rust on both source routes. The retained full and result-only crates preserve aliases, vectors, options and active enums; validate checked `Nat` and `Fin 3` fields; erase proofs; preserve rejected values; recover on the next valid call; and return constructor-free typed values. Other recursive graph shapes, generic checked records, value-carrying receiver-dependent fields, other index kinds, open dependent or zero-payload combinations, callbacks, owned positions, retained identity and cyclic host objects remain separate work. Constructor dispatch and peak memory were not measured.

The [hosted zero-payload archive](../evidence/zero-payload-checked-record-rust-20261021.md) adds proof-only `Witness`, Unit-bearing `Token`, plain empty `Marker`, options, vectors and both `Mark` branches in all four ordinary/reviewed full/result-only Cargo routes. `Witness` is a nominal empty Rust struct, distinct from `()`, absence and the other empty records. Full crates run the selected nullary constructor, preserve rejected values and recover on the next call; result-only crates project the same proof-erased carriers without constructor metadata.

### Checked records across callback boundaries

Synchronous copied-value callbacks use the same generated structs without proof
fields. If a host closure returns a checked record, pass it through
`with_recovery(callback, value)`, where `value` is a valid record of the exact
declared result type. The crate validates the recovery before entering Lean or
invoking the closure. Lean then runs the selected record constructor on the
actual `Result` reply. Rejection returns `Error::Native`; the recovery is never
returned as successful output.

Checked records produced by Lean arrive at the Rust closure as owned proof-free
structs. Returned `LeanClosure` values run the selected record constructor on
borrowed Rust arguments before their body. This also works in the tested option,
result and vector containers, and for a record whose field has its own selected
`Subtype` constructor. A rejected closure call leaves the closure open for
reuse. Retained and asynchronous callbacks do not accept checked records. [Owned checked records](#owned-checked-records) have separate acceptance.

The recurring [callback checked-record workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/callback-checked-record-languages.yml)
builds ordinary-source and independently reviewed crates, removes the author
tree, resolves the prepared dependencies offline and runs the independent
28-check consumer.

### Checked values

Independently reviewed packages support top-level primitive-base `Subtype`
parameters and results. The [reviewed native checks](../evidence/reviewed-subtype-native-promotion-20261010.md)
ran twelve exports with 2,026 checks. They verify constructor selection,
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
These local runs do not measure dispatch counts or establish hosted
release-floor acceptance.

### Subtypes across callback boundaries

When a host callback returns a selected `Subtype`, pass a valid value of its
declared result type with `with_recovery(callback, value)`. The callback returns
`Result<T, Error>`. The generated crate validates the recovery before entering
Lean or invoking the callback, and Lean applies the selected constructor to the
actual reply. Constructor rejection returns `Error::Native` with code 1. A
callback error or panic is preserved and delivered after the native trampoline
has returned. Recovery only completes the rejected Lean call; it is never
successful output.

Returned Lean closures check selected `Subtype` leaves in borrowed Rust inputs
before their body runs, including admitted copied containers. Rejection leaves
the closure open for later calls. Use `close()` for deterministic release;
repeated calls are harmless. Directional checks are implemented for synchronous
copied-value callbacks. Retained or asynchronous host callbacks are outside the
hosted callback Subtype acceptance. Owned `Subtype` fields have the hosted
acceptance stated under [type conversions](#type-conversions).

### Subtypes in copied records

Use the generated structs and enums for acyclic records and variants. A checked
field takes its primitive's Rust value: `()` for `Unit`, `bool`, the matching
fixed-width integer, `BigUint` for `Nat`, `BigInt` for `Int`, `f32`, `f64`,
`String`, `Vec<u8>`, `char`, `u64` for `USize`, or `i64` for `ISize`. The tested
Linux x64 packages use 64-bit machine words. Input functions borrow generated
aggregate values. Lean checks the constructor selected for each parameter,
which can normalize the payload without changing the caller's original Rust
value. Only the active enum variant runs its field constructors. Rejection
leaves the caller's value unchanged, and subsequent valid calls still work.

For example, the installed acceptance package selects different constructors
for two functions accepting the same `Envelope` type:

```rust
use nominalsubtypes::{first, second, BigUint, Envelope, Error};

fn main() -> Result<(), Error> {
    let value = Envelope {
        payload: BigUint::from(40u32),
        digit: BigUint::from(0u32),
    };
    assert_eq!(first(&value)?, BigUint::from(41u32));
    assert_eq!(second(&value)?, BigUint::from(42u32));
    assert_eq!(value.payload, BigUint::from(40u32));
    Ok(())
}
```

Copied results contain existing Lean payloads in owned generated structs and
enums, without proof fields or an input-constructor call. A standalone
result-only package omits the checked-input functions and input-only types.

The [original nominal checks](../evidence/nominal-subtype-rust-acceptance-20261012.md)
cover Nat fields, aliases, mixed Fin guards and constructor-free results. The
[expanded installed checks](../evidence/nominal-primitive-subtype-rust-20261015/index.json)
cover all nineteen primitive bases: `Unit`, `Bool`, unsigned and signed
fixed-width integers, `Nat`, `Int`, `Float32`, `Float`, `String`, `ByteArray`,
`Char`, `USize` and `ISize`. Ordinary and reviewed packages reproduce complete
crates from two author roots. Full and standalone result-only APIs install
offline with fourteen authenticated dependencies after author removal, replay
after moving the installed tree, and run again after deleting all consumer
sources. The retained runs use Rust and Cargo 1.90.0 on Linux x64/glibc 2.36.

The [required Rust workflow](https://github.com/seanmorris/lean-bridge/actions/workflows/nominal-primitive-subtype-rust.yml)
runs those four selections. The local archive does not establish its hosted
result. Retained or asynchronous refined callbacks, recursive owned graphs, owned callback positions, recursive and dependent Subtypes,
generic Subtypes beyond the closed `GenericNat` alias, plus constructor/source entry counts, remain
separate work.

The [hosted generic-Subtype matrix](../evidence/generic-subtype-promotion-20261023.md) installs the closed `GenericNat` alias of `GenericCarrier Nat` on ordinary-source and reviewed-IR packages across the sixteen non-PHP-Wasm consumer profiles. Its selected `Positive` field crosses as a proof-erased value beside a retained `Nat` marker, and the two named specializations keep their distinct `plusOne` and `plusTwo` constructors. Rejection preserves the caller record, a later valid call recovers, and copied results carry no constructor. PHP-Wasm, open generic host types, arbitrary type arguments or predicates, generic `Fin` fields, callback and owned positions, recursive generic graphs, dispatch cost and memory remain outside this evidence.

### Type conversions

The general audit table below describes the ordinary native projection. A
separate [task release](#await-a-task-or-pull-a-stream) maps real Lean tasks to
Rust [futures](https://doc.rust-lang.org/std/future/trait.Future.html), demand-driven
cursors to [streams](https://docs.rs/futures-core/0.3.31/futures_core/stream/trait.Stream.html),
and direct application-owned resources to typed leases.

Profiles: Rust. Installed checks apply only to the named positions and package path. Generator inspection records syntax without compiled acceptance. Not audited means type-specific evidence is missing.

The [conversion rules](../reference/types.md#full-type-surface) cover ranges, copying, ownership, nulls and errors. The [audit inventory](../type-surface.v1.json) records commands, source hashes, limitations and implementation owners.

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Rust in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Rust in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Rust in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Rust on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Rust on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Rust in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Rust in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

| Lean type or source form | Host representation | Current evidence | Conversion rules |
| --- | --- | --- | --- |
| `Unit` | `()` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Unit uses () in every position. Required: One inhabitant. A result with no host return value still requires an explicit argument and field mapping. |
| `Bool` | `bool` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust bool accepts no numeric coercion. Required: Exactly two Boolean values; do not coerce numbers or strings. |
| `UInt8` | `u8` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: 0..255; reject overflow before narrowing. |
| `UInt16` | `u16` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: 0..65535; reject overflow before narrowing. |
| `UInt32` | `u32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: 0..4294967295, including on hosts with 32-bit signed integers. |
| `UInt64` | `u64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: 0..18446744073709551615; no conversion through a floating-point host number. |
| `Int8` | `i8` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: -128..127; reject overflow before narrowing. |
| `Int16` | `i16` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: -32768..32767; reject overflow before narrowing. |
| `Int32` | `i32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: -2147483648..2147483647; reject overflow before narrowing. |
| `Int64` | `i64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust fixed-width integer types preserve exact values in direct calls and callable values. Required: -9223372036854775808..9223372036854775807; preserve exact values. |
| `Nat` | `&BigUint` (input); `BigUint` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact num-bigint BigUint magnitude, borrowed input and owned output. Callback arguments and results use owned `BigUint` values. Returned closures borrow aggregate inputs and return owned values. Required: No fixed bit-width limit. Reject negative inputs and enforce documented allocation limits. |
| `Int` | `&BigInt` (input); `BigInt` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exact num-bigint BigInt sign and magnitude, borrowed input and owned output. Callback arguments and results use owned `BigInt` values. Returned closures borrow aggregate inputs and return owned values. Required: Preserve sign and magnitude without narrowing; enforce documented allocation limits. |
| `Float32` | `f32` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust f32 preserves NaN classification, infinities and signed zero; NaN payload identity is not claimed. Required: Round to binary32. Specify NaN, infinities and signed zero; do not claim NaN payload preservation without a bit-level test. |
| `Float` | `f64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Rust f64 preserves NaN classification, infinities and signed zero; NaN payload identity is not claimed. Required: Preserve binary64 values, NaN classification, infinities and signed zero. |
| `String` | `&str` (input); `String` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrowed UTF-8 str input and owned String output preserve embedded NUL. Callback arguments and results use owned `String` values. Returned closures borrow aggregate inputs and return owned values. Required: Preserve Unicode scalar values and embedded NUL. Reject invalid encodings; declare byte and allocation limits. |
| `ByteArray` | `&[u8]` (input); `Vec<u8>` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrowed byte slice input and owned `Vec<u8>` output. Callback arguments and results use owned `Vec<u8>` values. Returned closures borrow aggregate inputs and return owned values. Required: Each byte is 0..255. Preserve zero bytes and owned result storage; declare copy limits. |
| `Array α` | `&[T]` (input); `Vec<T>` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrowed slices become scoped native arrays; returned nested Vec values own independent copies. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Borrowed `&[T]` inputs and owned `Vec<T>` outputs preserve all nineteen primitives, element order, empty containers, nested arrays and records. Rust rejects wrong element types and borrowed-result assumptions at compile time. Returned storage is independent; invalid native buffers and copy-budget failures return checked errors. Required: Validate every element recursively, length and allocation limits. Array UInt32 alone does not cover Array α. |
| `Option α` | `&Option<T>` (input); `Option<T>` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Standard Rust Option preserves None, Some(None) and Some(Some(())). Inputs borrow the container; results and fields own their copied payloads. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Keep none, some unit and nested options distinct; do not flatten them all to null. |
| `Except ε α` | `&Result<T, E>` (input); `Result<T, E>` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | The inner `Result<T, E>` carries Lean Except. The function returns `Result<Result<T, E>, Error>` to distinguish bridge failures. One `?` propagates only the bridge error. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Preserve the success/error branch and both payload types. Lower Except ε α to IR result arguments [α, ε], in success/error order. |
| `Prod α β / tuples` | `&(A, B) (nested binary products)` (input); `(A, B) (nested binary products)` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly two statically typed elements, preserving binary nesting. Inputs borrow the tuple; returned tuples own their payloads. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Preserve arity, nesting and per-position types; do not infer tuples from arbitrary arrays. |
| `Copied structure` | `&Generated struct` (input); `Generated struct` (result, field); `generated owned struct` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Named typed structs use borrowed inputs and owned outputs, including empty and scalar-represented records. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Generated nominal structs preserve declared typed public fields, empty and one-field records, changed field order and nested values. Clone and PartialEq operate through nested owned vectors. Wrong record types and missing or unknown fields fail compilation. Consumers need no unsafe code or private transport types. Required: Preserve every field and mutability rule. A Payload example is not evidence for arbitrary records. |
| `Type alias` | `Source-named pub type of the ordinary Rust target value` (input, result, field); `Source-named pub type for the owned Rust target type` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Public type declarations, signatures and fields preserve alias names without newtype wrappers. Strings and sequences retain str and slice borrows; other aggregates borrow their alias. Results own independent copies. Alias targets retain exact widths, BigUint/BigInt and 16 MiB copy budgets. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Resolve aliases without losing constraints, identity or ownership; reject alias cycles. |
| `Inductive sum` | `named Rust enum with owned payloads (borrowed input)` (input, result, field); `generated owned enum` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Construct and exhaustively match named enum cases without numeric tags or unsafe code. Empty cases and Unit payloads stay distinct. Inputs borrow values; outputs own independent copies. Only the active payload is converted. Invalid native tags reject before reading union storage. Scoped Rust ownership and native output guards release partial conversions on errors and unwinding. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Preserve constructor identity and payloads without exposing Lean constructor numbers. |
| `Identity-bearing value` | `Box / generated owned wrapper` (result) | Ordinary source: Not audited. Reviewed IR: Not audited (input, field, callback input, callback result); Generator inspected (result) | Required: Preserve cross-component identity and explicit disposal; reject stale or foreign resources. |
| `Host function passed to Lean` | `FnMut(owned primitives) -> Result<T, Error>` (input) | Ordinary source: Installed checks passed (input); Not audited (result, field, callback input, callback result). Reviewed IR: Installed checks passed (input); Not audited (result, field, callback input, callback result) | Call-scoped borrow; typed owned callback arguments; original errors and unwinding panic payloads return after native cleanup. Same-thread nested calls are supported. Required: Preserve argument/result types, re-entry, invocation count, self-disposal and errors. |
| `List α` | `&[T]` (input); `Vec<T>` (result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Inputs borrow typed slices; outputs and record fields use owned `Vec<T>` values. Preserve order, duplicates and nesting; copies remain independent. Types reject invalid elements and shapes; runtime budgets reject oversized copies. RAII releases native output and scratch after errors or unwinding, but not process abort. Owned containers and generated value types preserve nested presence, constructor identity and independent storage. Complete callback results retain nested string and byte owners through native copying. Errors and unwinding return after native cleanup; Drop releases partial values and closures. Expired callback borrows, post-fork use and over-budget values reject. Required: Preserve order, duplicates and nesting with a distinct list constructor. Validate all elements and copying limits; never expose Lean cons cells. |
| `Char` | `char` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Exactly one Unicode scalar, 0..0x10FFFF excluding surrogates. NUL, supplementary characters, combining scalars, noncharacters and line endings are preserved without normalization. Multi-scalar grapheme clusters require String. Required: 0..0x10FFFF excluding 0xD800..0xDFFF; not one UTF-16 code unit or an arbitrary string. |
| `USize` | `u64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, 0..18446744073709551615. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Required: Bind width to the compiled Lean target, not the consumer process; reject out-of-range values. |
| `ISize` | `i64` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | 64-bit compiled Lean target, -9223372036854775808..9223372036854775807. The range follows the compiled core, not the consuming process. Reject wrong types and out-of-range inputs before narrowing. Lean arithmetic retains word-width wraparound. Required: Bind signed width to the compiled Lean target and record architecture explicitly. |
| `Fin n` | `&BigUint checked against the declared bound` (input); `BigUint below the declared bound` (result); `BigUint checked against the field's closed bound` (field); `The target's Nat representation, checked against the declared bound before a returned Lean closure or host callback consumes it` (callback input); `The target's Nat representation, checked against the declared bound before a host reply is reconstructed or projected from Lean` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Use BigUint values with exact closed bounds. Arrays and Lists borrow slices and return owned vectors; products use binary tuples, Option uses None/Some, and Except uses Result. Named record and active variant fields retain their bounds. Empty, absent and inactive Fin 0 payloads are valid; every present Fin 0 value is rejected. Host-produced Nat carriers are checked against the compiler-derived bound before Lean reconstructs Fin. Lean-produced Fin values cross as their proof-erased Nat carriers. Rejection never synthesizes a default Fin value or proof. Required: Keep the bound and validate it before erasing proof fields. Fin 0 has no constructible value. |
| `Subtype / {x // p x}` | `&BigUint, &BigInt, &str and &[u8], checked by the exported Lean validator and constructed by the adapter before dispatch; also in generated structural containers; also in tested acyclic records and variants` (input); `the base value projected from the proof-backed Lean result; also in generated structural containers; also in tested acyclic records and variants` (result); `corresponding owned Rust base value in generated structs and active enum variants across all nineteen tested bases; no proof field; the closed GenericNat record carries its proof-erased Positive value beside a retained Nat marker; the tested acyclic owned Bundle preserves this checked field beside explicit resource identities` (field); `base values checked by the selected constructor in returned-closure inputs` (callback input); `base values from a host callback checked by Lean through with_recovery(callback, value)` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In Rust, checked nominal values preserve all nineteen tested primitive representations: `()`, `bool`, matching fixed-width integers, `BigUint` for `Nat`, `BigInt` for `Int`, `f32`, `f64`, `String`, `Vec<u8>`, `char`, `u64` for `USize` and `i64` for `ISize`. Generated structs and enums carry owned record and active-variant fields; input functions borrow those aggregate values. Each input site retains its selected checked constructor and accepted normalization. Rejection preserves the complete caller value and later valid calls succeed. Copied results project proof-backed payloads without proof fields or input constructor selections, including standalone result-only crates. Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations. Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export. A rejected leaf fails the call without changing the input; later valid calls still work. Results expose the proof-backed base values. Transparent aliases and the tested closed List specialization keep their constructor choices. In Rust, checked nominal values preserve all nineteen tested primitive representations: `()`, `bool`, matching fixed-width integers, `BigUint` for `Nat`, `BigInt` for `Int`, `f32`, `f64`, `String`, `Vec<u8>`, `char`, `u64` for `USize` and `i64` for `ISize`. Generated structs and enums carry owned record and active-variant fields; input functions borrow those aggregate values. Each input site retains its selected checked constructor and accepted normalization. Rejection preserves the complete caller value and later valid calls succeed. Copied results project proof-backed payloads without proof fields or input constructor selections, including standalone result-only crates. GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor. In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover. Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning selected Subtypes. Recovery is validated before callback entry and is never successful output. Returned Lean closures validate selected Subtype inputs before invoking their body. Required: Generate a checked constructor when validation is executable; require explicit decisions for non-decidable predicates. |
| `Checked records and closed Nat indices` | `Generated record struct with BigUint and Vec<BigUint> payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; Nominal empty Rust Witness struct; Token keeps its generated Unit field and Marker remains a distinct empty struct; borrowed or transferred Booking/Claim payload with a live Ticket owner` (input); `Generated record struct with BigUint and Vec<BigUint> payload fields; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; Nominal empty Rust Witness result struct; Token keeps its generated Unit field and Marker remains a distinct empty struct; leased proof-free Booking/Claim payload; standalone result-only Claim` (result); `Generated Rust Packet with BigUint digit and word fields nested inside Holder and Choice::Packet; no proof field; also carries the tested proof-free inherited Span, Ticket and Stamped record chain with nested parent subobjects preserved; also carries the tested proof-free recursive Packet and Envelope/Step graphs with nominal identities and active variants preserved; copied checked Window field inside the resource-bearing owned Booking` (field); `generated proof-free record values checked by the selected constructor in returned-closure inputs; proof-free Claim with a live Ticket owner at synchronous host arguments and checked returned-closure inputs` (callback input); `generated proof-free record values from a host callback checked by Lean through with_recovery(callback, value); checked host Claim reply or proof-free returned Lean closure result with the Ticket owner retained` (callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Rust Packet carries a Fin 10 digit and a checked Nat Subtype word as num_bigint::BigUint values. Holder nests Packet, and Choice::Packet carries it in the active Choice branch. Generated Rust adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, tuple, Result, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Closed Bool, String and Nat indices remain authenticated metadata rather than Rust record fields. Generated structs use BigUint for Nat payloads such as `count`, `size` and every `EmptySized.data` element. Full crates exercise exact per-site constructors, unchanged rejected values, recovery and proof-free results; standalone result-only crates expose the same copied records without checked-input metadata. Proof-only Witness crosses as a nominal empty Rust struct with no application payload. Token keeps its generated Unit field, plain empty Marker remains a distinct nominal struct, Option presence stays explicit, vectors retain length and independent elements, and active or inactive Mark branches remain distinct. Full crates validate nullary checked constructors and exact rejection and recovery. Result-only crates project Lean-produced proof-erased values without input-constructor metadata. The proof-free host value carries bound and below as payload fields. Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result. Standalone result-only packages expose Lean-produced results without checked-input metadata. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Pass the generated record's runtime payload fields, without proof values. The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data. Results contain copied payload fields with proofs erased. Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks. The tested Rust Packet carries a Fin 10 digit and a checked Nat Subtype word as num_bigint::BigUint values. Holder nests Packet, and Choice::Packet carries it in the active Choice branch. Generated Rust adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, tuple, Result, Holder and Choice input site. Rejected calls preserve the complete caller graph and later valid calls recover. Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections. The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields. Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call. Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata. The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields. Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning checked records. Recovery is validated before callback entry and is never successful output. Lean-produced callback arguments carry only record payload fields; returned Lean closures apply the selected record and nested field constructors before their body. Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only. Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs. Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls. Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata. Earlier composition limits still apply to those earlier fixtures. Required: Construct inputs only through the selected safe Lean constructor over the exact payload fields. Preserve closed indices and per-site choices; project proof-backed results without fabricating proofs. |
| `Dependent parameters and results` | `the profile's ordinary Nat values for the bound and Fin payload; payload < the live earlier bound` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Pass the bound and Fin payload through the profile's ordinary Nat representation. The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary. Required: Preserve the dependency through a checked lowering or a reviewed exclusion; never discard it as an implicit argument. |
| `Recursive copied structures` | `Owned named structs and enums, Box children, Vec/Option/Result/tuples and transparent aliases` (input, result, field); `Owned generated enums, structs, Vec and Box fields with named aliases; FnMut callbacks returning Result and thread-confined LeanClosure results` (callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Borrow aggregates, text and slices; pass fixed-width scalars by value. Results own independent Rust values. Box breaks recursive or oversized fields; Vec supplies sequence indirection. RAII clears native outputs and temporaries on errors or unwinding. Malformed native output retires the shared runtime; earlier owned Rust results remain usable. Recursive values and aliases retain their public types and independent owned storage. Conversion scopes keep callback replies alive until native copying finishes. Original callback errors and panic payloads return after cleanup; malformed native output retires the runtime. Closure identities release on close or Drop, with deferred release during an active invocation. Required: Bound nesting and allocation; reject host cycles unless the declared identity model supports them. |
| `Polymorphic exports` | `Concrete Rust function for each configured specialization` (signature); `A concrete exported function over the selected named record, List or Option specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Each configured type application becomes a distinct monomorphic host function. The unspecialized Lean declaration is absent. Name a closed generic structure application with an abbrev to get a host record with instantiated fields. Configured functions over these records, List aliases and Option aliases use ordinary concrete signatures. Array-valued fields and arrays of alias-named records use the host's ordinary array representation with recursive element checks. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Deliver checked finite specializations; record open-generic gaps without using an untyped transport. |
| `Implicit arguments {α}` | `Concrete host signature with no runtime type argument` (signature); `A concrete exported host signature whose implicit Lean type argument was fixed before compilation` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean elaboration supplies configured type arguments before native compilation; the host passes no placeholder value. Call the concrete export with its selected value; Lean fixes the configured type before compilation and no runtime type token crosses the host boundary. Required: Separate erased type arguments from implicit runtime values; resolve them from elaborated information. |
| `Instance arguments [C α]` | `Concrete host signature with the Lean-selected instance dictionary erased` (signature); `A concrete exported function whose selected type-class dictionary is compiled into the specialization` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Lean synthesizes the selected dictionary before native compilation. The host cannot provide or replace it. Call the concrete export normally; the configured dictionary is already selected and no dictionary token crosses the host boundary. Required: Specialize or supply the selected dictionary without changing runtime behavior. |
| `Prop / theorem / proof arguments` | `erased; no host argument` (input); `no runtime result; a proof-valued export is refused` (result); `erased; no host field` (field); `erased; no host callback argument` (callback input); `erased; no host callback result` (callback result); `proof-free public signature` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs. Required: Record theorem identity and assumptions. Erasure does not remove the need to check a runtime refinement. |
| `Optional parameter with default` | `Generated omission macro over a stable full-arity function` (signature) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | Omit the argument to select the authenticated Lean default. Supplying the default explicitly remains a supplied value; Option.none, Unit and explicit host null keep their own representations and validation. Required: Apply only the declared default; distinguish omitted input from a supplied Option.none. |
| `Explicit nullable host value` | `Option<T>; source HostNull and Option remain separate nested layers` (input, result, field, callback input, callback result) | Ordinary source: Installed checks passed. Reviewed IR: Installed checks passed | `Option<T>; source HostNull and Option remain separate nested layers`. Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations. Required: Select an explicit host projection; null does not stand for every missing, erased or unsupported value. |
| `IO α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Executing IO is not automatically asynchronous. Preserve effect order and exceptions. |
| `EIO ε α` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Preserve typed failures separately from transport validation and unexpected traps. |
| `Declared failure contract` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Project every declared error and payload; preserve trap or poisoned-runtime handling separately. |
| `Task α / asynchronous result` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Keep completion, rejection, cancellation and runtime lifetime distinct; do not block a browser event loop. |
| `Declared host object` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Generate typed members and preserve receiver identity, dynamic-access policy and lifetime. |
| `Lean function returned to the host` | `LeanClosure<fn(...) -> T> with call, close and Drop` (result) | Ordinary source: Not audited (input, field, callback input, callback result); Installed checks passed (result). Reviewed IR: Not audited (input, field, callback input, callback result); Installed checks passed (result) | Typed calls, automatic Drop and idempotent close. Creator-thread confined; neither Send, Sync nor Clone. Native identity and stale-borrow checks remain enforced. Required: Preserve captured state, call signature, errors and deterministic disposal. |
| `Cancellation protocol` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Not audited | Required: Specify acknowledgement and late completion; release pending work exactly once. |
| `Synchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve values, end-of-sequence, failure, early return and cleanup. |
| `Asynchronous iterator` | No host mapping recorded | Ordinary source: Not audited. Reviewed IR: Generation rejected | Required: Preserve backpressure, pending-pull cancellation and terminal cleanup. |

### Alpha example API

These are the public types in the prepared Alpha crate. Fallible calls return `Result<T, lean_bridge_alpha::Error>`; use `?` to propagate a call failure.

| Lean type | Rust type | Conversion rules |
| --- | --- | --- |
| `Bool` | `bool` | Native Boolean value. |
| `UInt32` | `u32` | Full unsigned 32-bit range. Use checked conversion such as `u32::try_from` for wider application integers. |
| `String` | `String` | Owned UTF-8 text. |
| `ByteArray` | `Vec<u8>` | Owned byte buffer copied across the native boundary. |
| `Array UInt32` | `Vec<u32>` | Owned vector; each element retains its unsigned 32-bit width. |
| `Payload` | `Payload` | Owned struct; `round_trip` takes it by value and returns a new value. |
| `Box` | `Box` | Resource released by `Drop`; `identity()` returns a borrowed `&Box` inside `Result`. |
| `UInt32 → UInt32` callback | `FnMut(u32) -> Result<u32, Error>` | Synchronous borrowed closure; return `Ok(value)` on success. |
| Returned Lean closure | `Transform` | Owned resource with `.call(value)` and `Drop`, not a Rust `Fn` implementation. |

The Alpha resource projection rejects `Nat` and `Int`; ordinary packages use `BigUint` and `BigInt`.

## Types, errors, and cleanup

Alpha uses `u32` for its unsigned 32-bit values. `Payload` owns its `String`, `Vec<u8>`, and `Vec<u32>` fields. `round_trip` toggles the boolean, increments the count, and preserves the other fields.

Calls return `Result<T, lean_bridge_alpha::Error>`; the example's `?` propagates failures from `main`. Host callbacks return `Result<u32, Error>` too. `with_callback` calls the callback with the input plus one, then adds one to its result: `40 → 41 → 43 → 44` in the example.

`Box` and the returned `Transform` own Lean resource leases. `Drop` releases them on normal scope exit and unwinding. Explicit `drop` releases them early. `identity()` returns a borrow of the same `Box`; Rust prevents the owner from being dropped while that borrow remains in use. Invoke a returned Lean closure with `.call(value)`.

### Deploy and troubleshoot

This section applies to the Alpha crate only. Ordinary crates embed their libraries, so you can move the executable without the Cargo source tree; see [ordinary project packages](#ordinary-project-packages).

The current crate locates its shared libraries using its build-time `CARGO_MANIFEST_DIR`. Keep `vendor/lean_bridge_alpha-0.0.0` at that absolute location when running the executable. Copying only `target/release/lean-alpha-docs` to another machine does not produce a self-contained deployment.

- If Cargo cannot find the dependency, check the extracted directory name against `Cargo.toml`.
- If native loading fails, retain the crate's packaged libraries and the vendor directory at its build-time location.
- If the loader reports a missing glibc version, run on Linux x86-64 with glibc 2.38 or newer.

## Owned checked records

[Hosted owned checked-record acceptance](../evidence/owned-checked-record-promotion-20261026-aligned.md) covers Rust on ordinary Lean-source and independently reviewed package routes. The tested forms are `Booking`, whose `Window` field is copied and checked, and `Claim`, whose `Ticket` resource stays owned while its quota is checked. Proof fields do not cross the boundary.

Use the generated record carriers and keep the `Ticket` owner alive for the call. A borrowed call leaves the caller's owner intact. A transferred call validates the record before moving that owner; rejected inputs remain usable. Leased results require the cleanup described by this language's ownership API. Synchronous callbacks exchange proof-free `Claim` values: host-produced replies and inputs to a returned Lean closure are checked, while Lean-produced arguments and results are projected without proof fields.

Full packages exercise inputs, results, the nested `Window` field, synchronous callbacks and returned Lean closures. Standalone result-only packages expose Lean-produced `Claim` results without checked-input, transfer or callback metadata. A successful result-only package is not evidence for those input or callback paths.

This acceptance does not cover `Grant` and its nested Subtype, arbitrary owned containers, recursive owned graphs, retained or asynchronous callbacks, other predicates, dispatch cost or peak memory. Earlier copied, generic and dependent-record receipts retain their own narrower scopes.

## Start from a raw Lean package

Follow [the Rust build-and-publish guide](../publish/cargo.md) for source inputs and package preparation. For an existing library, start with [Adapt an existing library](../lean/existing-package.md).

### Package authors and acceptance

Repository checks live in [Contributing](../contributing/testing.md#consumer-acceptance).

### Publish this package

Continue in the [build-and-publish workflow](../publish/cargo.md).
