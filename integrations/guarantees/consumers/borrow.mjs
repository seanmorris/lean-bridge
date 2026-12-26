/** @file Exercise borrow lifetimes before and after handoff. */
import assert from 'node:assert/strict';
import api from "@owned/borrow";
import * as checked from "@owned/borrow/checked";
const root = api.newTicket(42n, "input");
const borrowed = checked.retainTicket(checked.retainTicket.create(root));
const view = borrowed.get();
const saved = borrowed.retain();
const read = checked.serial.create(view);
assert.equal(checked.serial(read), 42n);
assert.equal(checked.retainTicket.tryCreate(view).ok, false);
assert.equal(checked.mixedTicket.tryCreate(root, root).ok, false);
const move = checked.transferTicket.create(root);
assert.equal(api.serial(root), 42n);
const result = checked.transferTicket(move);
assert.equal(root.disposed, true);
assert.throws(() => checked.transferTicket(move));
assert.throws(() => checked.serial(read));
assert.equal(checked.serial.tryCreate(view).ok, false);
assert.equal(api.serial(result), 42n);
assert.equal(api.serial(saved), 42n);
const pending = checked.serial.create(saved);
saved.dispose();
assert.throws(() => checked.serial(pending));
result.dispose();

const inputRoot = api.newTicket(7n, "borrowed");
const record = api.copyValue({
	primary: inputRoot.get(), spare: { tag: "none" }, peers: [], history: []
	, payload: { count: 0n, bytes: new Uint8Array() }
}, { resultOf: "echoRecord" });
let calls = 0, escaped;
const token = checked.callbackRecord.create(record, value => {
	calls++;
	escaped = value.primary;
	assert.equal(api.serial(escaped), 7n);
	return value;
});
assert.equal(calls, 0);
const observed = checked.callbackRecord(token);
assert.equal(calls, 1);
assert.throws(() => api.serial(escaped));
assert.equal(api.serial(observed.get().primary), 7n);
record.dispose();
assert.throws(() => checked.callbackRecord(token));
assert.equal(calls, 1);
assert.throws(() => observed.get());
inputRoot.dispose();
api.close();
