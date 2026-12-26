/** @file Matched calls into four installed components sharing one runtime. */
const interval = { lo: 3n, hi: 10n };
const reversed = { lo: 10n, hi: 3n };

const reject = (fn, value, code) => {
	try
	{ fn(value); }
	catch(error)
	{
		if(error.code === code) return;
		throw error;
	}
	throw Error("Expected " + code);
};

// Both paths receive the same inputs. Timing includes building checked
// inputs unless the case explicitly measures reuse of a checked copy.
const pair = (api, name, run, operations = 1, validations = 1) => {
	const checked = api.checked[name];
	const call = input => checked(checked.create(input));
	return {
		operations, validations
		, ordinary: () => run(api.ordinary[name])
		, checked: () => run(call)
	};
};

/**
 * Build comparison cases outside the timed region.
 *
 * @param packages - Installed ordinary and checked module exports.
 */
export function workloads(packages)
{
	const { intervals, callbacksubtypes: callbacks, borrow, transfer } = packages;
	let calls = 0;
	const callback = value => {
		calls++;
		return value;
	};
	const good = callbacks.ordinary.withRecovery(callback, 1n);
	const fallback = callbacks.ordinary.withRecovery(callback, 0n);
	const bad = callbacks.ordinary.withRecovery(() => { calls++; return 0n; }, 1n);
	const token = intervals.checked.width.create(interval);
	const width = call => {
		if(call(interval) !== 7n) throw Error("Wrong width");
	};
	return {
		width: pair(intervals, "width", width)
		, reuse: {
			...pair(intervals, "width", width, 1, 0)
			, checked: () => {
				if(intervals.checked.width(token) !== 7n) throw Error("Wrong saved width");
			}
		}
		, reversed: pair(intervals, "width", call => {
			reject(call, reversed, "interval.reversed");
		}, 0)
		, callback: pair(callbacks, "callHost", call => {
			const before = calls;
			if(call(good) !== 1n || calls !== before + 1) throw Error("Expected one successful callback");
		})
		, badReply: pair(callbacks, "callHost", call => {
			const before = calls;
			reject(call, bad, "validation.callback.result");
			if(calls !== before + 1) throw Error("Expected one rejected reply");
		})
		, badFallback: pair(callbacks, "callHost", call => {
			const before = calls;
			reject(call, fallback, "validation.callback.recovery");
			if(calls !== before) throw Error("Invalid fallback invoked the callback");
		}, 0)
		, ...borrow ? { borrow: pair(borrow, "retainTicket", call => {
			const ticket = borrow.ordinary.newTicket(42n, "bench");
			const view = call(ticket);
			if(borrow.ordinary.serial(view.get()) !== 42n || ticket.disposed) throw Error("Invalid borrow");
			view.dispose();
			ticket.dispose();
		}, 3) } : { transfer: pair(transfer, "retainTicket", call => {
			const ticket = transfer.ordinary.newTicket(42n, "bench");
			const moved = call(ticket);
			if(!ticket.disposed || transfer.ordinary.serial(moved) !== 42n) throw Error("Invalid transfer");
			moved.dispose();
		}, 3) }
	};
}
