/**
 * Inventory checker failures across independently authenticated routes.
 * Archive integrity checks remain outside this collector and fail immediately.
 *
 * @file
 */
import assert from "node:assert/strict";

/** Collect all route mismatches before reconciling a same-run receipt. */
export const hostedRouteAudit = () => {
	const failures = [], results = [];
	const check = (lane, route, expected, replay) => {
		try
		{
			const result = replay();
			assert.deepEqual(result, expected);
			results.push(result);
		}
		catch(cause)
		{
			const reason = String(cause?.message ?? cause).split("\n")[0].slice(0, 400);
			failures.push(new Error(`${lane}/${route}: ${reason}`, { cause }));
		}
	};
	const finish = () => {
		if(failures.length)
			throw new AggregateError(failures
				, failures.map(error => error.message).join("\n"));
		return results;
	};
	return { check, finish };
};
