/** @file Public types used by the installed callers on the two f3376a0 author routes. */
import assert from "node:assert/strict";

// Keep callable inputs distinct from the leases returned by the installed API.
// These spellings describe just the examples linked by the corresponding receipt.
const types = {
	"c": {
		"callback": "tariff_quotes_pack_quote_argument0_t_host"
		, "closure": "tariff_quotes_pack_quote_argument0_t"
		, "resource": "owned_checked_records_ticket_t"
		, "exchange": "tariff_quotes_ticket_t"
		, "host-object": "workshop_box"
		, "pair": "workshop_box"
		, "io": "Journal status and output buffer"
		, "eio": "Journal choose_error output"
		, "declared-error": "TYPED_ERROR with choose_error payload"
		, "task": "Pulse task handle with poll and take"
		, "cancellation": "Close the Pulse handle"
		, "iterator": "Dials sequence handle with next"
		, "async-iterator": "Pulse series_handle with pull, poll and take"
	}
	, "cpp": {
		"callback": "C++ callable accepting uint32_t"
		, "closure": "decltype(make_tariff(0).quote)"
		, "resource": "owned_checked_records::Ticket"
		, "exchange": "tariff_quotes::Ticket"
		, "host-object": "std::shared_ptr<Meter>"
		, "pair": "std::shared_ptr<Meter>"
		, "io": "Direct Journal call throwing IOError"
		, "eio": "Journal call throwing DeclaredError<Payload>"
		, "declared-error": "DeclaredError<Result<std::string, std::uint32_t>>"
		, "task": "Future<std::int64_t>"
		, "cancellation": "Future::cancel()"
		, "iterator": "Input range returned by sequence"
		, "async-iterator": "Stream<Result<std::uint32_t, std::string>>"
	}
	, "dotnet": {
		"callback": "TariffInput delegate"
		, "closure": "PackQuoteArgument0Closure"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Box"
		, "pair": "Meter"
		, "io": "Bound method on the registered Box"
		, "eio": "Reject returning a faulted Task"
		, "declared-error": "DeclaredError<Box>"
		, "task": "Task<Box>"
		, "cancellation": "CancellationToken"
		, "iterator": "Disposable Dials cursor with MoveNext()"
		, "async-iterator": "IAsyncEnumerable<Box>"
	}
	, "java": {
		"callback": "PackQuoteArgument0ClosureCallback"
		, "closure": "PackQuoteArgument0Closure"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Installed.Box"
		, "pair": "Meter"
		, "io": "Bound identity method returning Box"
		, "eio": "refuse returning a failed CompletableFuture"
		, "declared-error": "RefuseError with Box payload"
		, "task": "CompletableFuture<Box>"
		, "cancellation": "CompletableFuture.cancel(false)"
		, "iterator": "LeanCursor<Long>"
		, "async-iterator": "java.util.concurrent.Flow.Publisher<Box>"
	}
	, "kotlin": {
		"callback": "PackQuoteArgument0ClosureCallback"
		, "closure": "PackQuoteArgument0Closure"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Installed.Box"
		, "pair": "Meter"
		, "io": "Bound identity method returning Box"
		, "eio": "Suspending refuse call"
		, "declared-error": "RefuseError with Box payload"
		, "task": "Suspending function returning Installed.Box"
		, "cancellation": "Coroutine cancellation"
		, "iterator": "Closeable Dials cursor"
		, "async-iterator": "kotlinx.coroutines.flow.Flow<Installed.Box>"
	}
	, "perl": {
		"callback": "Perl code reference"
		, "closure": "Callable quote object"
		, "resource": "Ticket object"
		, "exchange": "Ticket object"
		, "host-object": "App::Box"
		, "pair": "Registered Box object"
		, "io": "Workshop call in the host binding"
		, "eio": "Workshop refuse call"
		, "declared-error": "LeanBridge::Workshop::Error::refuse"
		, "task": "Future"
		, "cancellation": "Future cancellation on binding exit"
		, "iterator": "Dials sequence cursor"
		, "async-iterator": "Workshop Cursor with demand-driven pulls"
	}
	, "php-native": {
		"callback": "PHP callable"
		, "closure": "Invokable quote object"
		, "resource": "LeanOwnedCheckedRecords\\Ticket"
		, "exchange": "Ticket object"
		, "host-object": "Box"
		, "pair": "Registered Meter object"
		, "io": "Bound PHP method"
		, "eio": "Checked call with typed failure"
		, "declared-error": "LeanWorkshop\\CheckedError"
		, "task": "Amp\\Future"
		, "cancellation": "Amp cancellation from DeferredCancellation"
		, "iterator": "LeanDials sequence cursor"
		, "async-iterator": "LeanWorkshop\\PullStream"
	}
	, "php-wasm": {
		"callback": "PHP callable using BigInteger"
		, "closure": "Invokable quote object"
		, "resource": "LeanOwnedCheckedRecords\\Ticket"
		, "host-object": "AppBox"
		, "pair": "Registered Box object"
		, "io": "Bound PHP method in Zend"
		, "eio": "Checked factory call"
		, "declared-error": "LeanWorkshop\\CheckedError"
		, "task": "Task object with await() and awaitCleanup()"
		, "cancellation": "Binding close with TaskCancelled"
		, "iterator": "LeanLedger sequence cursor"
		, "async-iterator": "Traversable cursor returned by open_cursor"
	}
	, "python": {
		"callback": "Python callable taking an int"
		, "closure": "Callable quote lease"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Box"
		, "pair": "Registered Meter instance"
		, "io": "Bound object method"
		, "eio": "Checked call raising LeanEIOError"
		, "declared-error": "LeanEIOError with typed payload"
		, "task": "asyncio awaitable"
		, "cancellation": "asyncio.CancelledError on cancellation"
		, "iterator": "Python iterator with next()"
		, "async-iterator": "Async context manager with an async iterator"
	}
	, "ruby": {
		"callback": "Ruby callable"
		, "closure": "Quote object responding to call"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Box"
		, "pair": "Registered host object"
		, "io": "Bound Ruby method"
		, "eio": "reject raising DeclaredError"
		, "declared-error": "DeclaredError with Box payload"
		, "task": "Fiber-aware task with await"
		, "cancellation": "Task#cancel"
		, "iterator": "Dials sequence enumerator"
		, "async-iterator": "Demand-driven cursor returned by open_cursor"
	}
	, "rust": {
		"callback": "FnMut(u32) returning a Result"
		, "closure": "Quote lease with call and retain"
		, "resource": "Ticket"
		, "exchange": "Ticket"
		, "host-object": "Rc<Meter>"
		, "pair": "Rc<Meter>"
		, "io": "Result with Journal CallError"
		, "eio": "Future with a typed start error"
		, "declared-error": "Error::Start or Error::Step with a host object"
		, "task": "Future yielding Result"
		, "cancellation": "cancel() with Fault::Cancelled"
		, "iterator": "dials::Cursor"
		, "async-iterator": "Stream of Result items"
	}
	, "wit-wasi": {
		"callback": "tariff_quotes_wasmtime_pack_quote_argument0_t_host"
		, "closure": "tariff_quotes_wasmtime_pack_quote_argument0_t"
		, "resource": "Ticket resource in the Wasmtime SDK"
		, "exchange": "tariff_quotes_wasmtime_ticket_t"
		, "host-object": "box resource"
		, "pair": "pair.lead and pair.spare box resources"
		, "io": "WIT result with an IO failure variant"
		, "eio": "WIT result with a typed error arm"
		, "declared-error": "Error arm of the installed WIT result"
		, "task": "future<result<own<box>, callback-failure>>"
		, "cancellation": "Cancel or drop the pending operation"
		, "iterator": "Dials cursor resource"
		, "async-iterator": "Demand-driven WIT stream"
	}
};
const notes = {
	callback: "Register the host function before use. A returned callable holds a lease whose validity depends on its registration."
	, closure: "Keep the captured state alive while invoking the closure. A retained callable must be released according to the package contract."
	, resource: "Pass a live Ticket from the same runtime. Preserve the owner while borrowing and release each owned result once."
	, "host-object": "Register the host implementation before calling. Preserve object identity, including aliases in record fields."
	, io: "Observe the operation in call order. Handle an IO failure separately from a returned domain value."
	, eio: "Check the declared failure of the operation before using its result. A task can also fail later."
	, "declared-error": "Read the typed payload at the failing stage. Keep a returned error value distinct from an exception or status failure."
	, task: "Drive the host scheduler or poll the operation until it settles. Check the result before accessing its value."
	, cancellation: "Request cancellation while work is pending. Account for cleanup before releasing the binding."
	, iterator: "Read one item at a time. Distinguish exhaustion from an empty item and close the cursor on early exit."
	, "async-iterator": "Request the next item only after the previous pull settles. Observe terminal errors and release the stream on early exit."
};

/**
 * Select the installed public value for one argument, result or nested site.
 *
 * @param profile Consumer runtime.
 * @param shape Lean shape.
 * @param slot Role within the public declaration.
 */
export function installedType(profile, shape, slot)
{
	let key = shape;
	if(shape === "resource" && slot !== "field" && (slot.startsWith("callback-") || !["c", "cpp", "php-wasm", "wit-wasi"].includes(profile))) key = "exchange";
	if(shape === "host-object" && slot === "field") key = "pair";
	if(shape === "callback" && slot === "result") key = "closure";
	const type = types[profile][key];
	assert.ok(type && notes[shape], [profile, shape, slot].join("/"));
	return { type, note: notes[shape] };
}
