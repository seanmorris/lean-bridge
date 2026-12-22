/** @file A failed check must not consume the caller's ticket. */
import assert from "node:assert/strict";
import api from "@owned/transfer";
import * as checked from "@owned/transfer/checked";
const input = bundle(), first = input.primary;
assert.equal(checked.bundle.tryCreate(first, input.spare, input.peers, [], input.payload).ok, false);
assert.equal(checked.echoRecord.tryCreate({...input, payload: {count: 1, bytes: input.payload.bytes}}).ok, false);
assert.equal(api.serial(first), 42n);
const transfer = checked.echoRecord.create(input);
assert.equal(api.serial(first), 42n);
input.payload.bytes[0] = 9;
input.peers.length = 0;
const output = checked.echoRecord(transfer);
assert.equal(first.disposed, true);
assert.equal(output.payload.bytes[0], 7);
assert.equal(output.primary, output.peers[0]);
assert.equal(api.serial(output.primary), 42n);
assert.throws(() => checked.echoRecord(transfer));
output.primary.dispose();

/** Make a new owner for each call that consumes its input. */
function bundle()
{
	const primary = api.newTicket(42n, "transfer");
	return { primary, spare: { tag: "none" }, peers: [primary], history: [], payload: { count: 1n, bytes: Uint8Array.of(7) } };
}
const callbackInput = bundle();
const closure = api.newRecordCallback();
const invalid = {...callbackInput, payload: {count: 1, bytes: Uint8Array.of(7)}};
assert.throws(() => closure(invalid), {code: "validation.closure.argument", argument: 0, path: ["payload", "count"]});
const bad = checked.callbackRecord.tryCreate(callbackInput, async value => value);
assert.equal(bad.ok, false);
assert.equal(bad.error.code, "validation.callback.input");
let calls = 0;
const pending = checked.callbackRecord.create(callbackInput, value => {
	calls++;
	assert.equal(api.serial(value.primary), 42n);
	return {...value, payload: {count: 1, bytes: value.payload.bytes}};
});
assert.equal(calls, 0);
assert.throws(() => checked.callbackRecord(pending), {code: "validation.callback.result", argument: 1, path: ["result", "payload", "count"]});
assert.equal(calls, 1);
assert.ok(callbackInput.primary.disposed);
const failure = new TypeError("application");
const throwing = checked.callbackRecord.create(bundle(), () => {throw failure;});
assert.throws(() => checked.callbackRecord(throwing), error => error === failure);
const token = checked.transferCallback.create(closure);
const transferred = checked.transferCallback(token);
assert.equal(closure.disposed, true);
assert.throws(() => checked.transferCallback(token));
const good = checked.callbackRecord.create(bundle(), transferred);
const result = checked.callbackRecord(good);
assert.equal(api.serial(result.primary), 42n);
result.primary.dispose();
transferred.dispose();
api.close();
