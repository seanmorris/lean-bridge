/** @file Reject invalid fallback values and check replies at the point of use. */
import assert from "node:assert/strict";
import * as api from "callbacksubtypes";
import * as checked from "callbacksubtypes/checked";
let calls = 0;
const invalid = () => { calls++; return 0n; };
for(const callback of [invalid, api.withRecovery(invalid, 0n)])
{
	const failure = checked.callHost.tryCreate(callback);
	assert.equal(failure.ok, false);
	assert.equal(failure.error.code, "validation.callback.recovery");
	assert.deepEqual(failure.error.path, ["recovery"]);
}
const pending = checked.callHost.create(api.withRecovery(invalid, 1n));
assert.equal(calls, 0);
assert.throws(() => checked.callHost(pending), {
	code: "validation.callback.result", argument: 0, path: ["result"]
});
assert.equal(calls, 1);
const thrown = new TypeError("application");
const throws = checked.callHost.create(api.withRecovery(() => { throw thrown; }, 1n));
assert.throws(() => checked.callHost(throws), error => error === thrown);
const closure = checked.makeMixedClosure(checked.makeMixedClosure.create(0n));
assert.throws(() => closure(7n, 0n), {
	code: "validation.closure.argument", argument: 1, path: []
});
const good = checked.callHost.create(api.withRecovery(value => closure(3n, value), 1n));
assert.equal(checked.callHost(good), 1n);
closure.dispose();
assert.throws(() => checked.callHost(good), /disposed/);
