/** @file Check copied values and reject tokens without the original constructor. */
import assert from "node:assert/strict";
import { width, widths } from "intervals";
import * as checked from "intervals/checked";

const form = { lo: 3n, hi: 10n }, point = { lo: 3n, hi: 3n };
const rows = [[], [point, point, form]];
assert.equal(width(form), 7n);
const token = checked.width.create(form);
const batch = checked.widths.create(rows);
assert.ok(Object.isFrozen(token));
assert.ok(Object.isFrozen(batch));
form.lo = 11n;
const rejection = { status: 5, kind: "validation", code: "interval.reversed"
	, argument: 0, path: ["hi"], parameters: {} };
assert.throws(() => width(form), rejection);
assert.throws(() => widths(rows), { ...rejection, path: [1, 2, "hi"] });
const failed = checked.width.tryCreate(form);
assert.equal(failed.ok, false);
assert.deepEqual({ ...failed.error }, rejection);
assert.throws(() => checked.widths.create(rows), { ...rejection, path: [1, 2, "hi"] });
rows[1].length = 0;
assert.deepEqual(checked.widths(batch), [[], [0n, 0n, 7n]]);
assert.equal(checked.width(token), 7n);

const other = await import(import.meta.resolve("intervals/checked") + "?other");
assert.notEqual(other.width, checked.width);
for(const fake of [form, batch, Object.freeze({}), structuredClone(token), other.width.create(point)])
	assert.throws(() => checked.width(fake), TypeError);
assert.throws(() => other.width(token), TypeError);
assert.throws(() => checked.width.create({ ...point, ordered: true }));
assert.equal(width(point), 0n);
assert.equal(checked.width(checked.width.create(point)), 0n);
