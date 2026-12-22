/** @file Expected PHP checks shared by fresh installations and offline replay. */

/**
 * Map each PHP call site to its expected value or error.
 *
 * @param name - Installed example.
 * @param reviewed - Whether the author supplied a reviewed interface.
 */
export const phpControls = (name, reviewed) => {
	const base = { otherRoute: ["Error", 0], argument: ["TypeError", 0] };
	if(name === "intervals")
	{
		const rejection = ["LeanIntervals\\LeanBridgeError", 1, "interval.reversed", ["hi"]];
		return { ...base, parameter: reviewed ? "interval" : "value"
			, "width.reversed": rejection
			, "width.checked": rejection
			, "width.recovery": "7" };
	}
	if(name === "callbacksubtypes")
	{
		const rejection = ["LeanCallbacksubtypes\\LeanBridgeError", 1];
		return {
			...base, parameter: reviewed ? "handler" : "callback"
			, "call_host.fallback": [...rejection, "validation.callback.recovery", ["recovery"]]
			, "call_host.before": 0
			, "call_host.result": [...rejection, "validation.callback.result", ["result"]]
			, "call_host.after": 1
			, "call_host.recovery": "1"
		};
	}
	const error = "LeanOwnedAggregates\\LeanBridgeError";
	const borrow = name === "borrow";
	return {
		...base
		, parameter: borrow ? reviewed ? "owner0" : "value" : reviewed ? "arg0" : "ticket"
		, ...borrow ? { "transfer_ticket.borrow": [error, 1] } : {}
		, "ticket.identity": true
		, "ticket.expired": [error, 4]
		, "ticket.retained": "42"
	};
};
