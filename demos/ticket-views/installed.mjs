/** @file Exercise both authoring routes from an offline install, without producer sources. */
import assert from "node:assert/strict";
import api from "@owned/borrows";
import { ticketViews } from "./api.mjs";

const calls = { primary: 0, serial: 0, label: 0 };
const count = name => value => {
	calls[name]++;
	return api[name](value);
};
const views = ticketViews({ primary: count("primary"), serial: count("serial"), label: count("label") });
const serial = 9007199254740993n, label = "gate\0💠";
const ticket = api.newTicket(serial, label);
const makeBundle = () => api.copyValue({
	primary: ticket.get(), spare: { tag: "none" }, peers: [], history: []
	, payload: { count: -1n, bytes: new Uint8Array() }
}, { resultOf: "echoRecord" });

const bundle = makeBundle();
assert.throws(() => views.open(bundle.get()));
assert.throws(() => views.open(ticket));
assert.throws(() => views.open({ ...bundle }));
const before = calls.primary;
const scope = views.open(bundle);
const child = scope.primary();
assert.equal("dispose" in child, false);
for(let i = 0; i < 5000; i++)
{
	assert.equal(scope.primary(), child);
	assert.equal(child.serial(), serial);
}
assert.deepEqual(calls, { primary: before + 1, serial: 5000, label: 0 });
const copy = child.snapshot();
copy.serial = 0n;
copy.label = "";
assert.deepEqual(child.snapshot(), { serial, label });
assert.equal(calls.label, 2);
const sibling = views.open(bundle);
assert.notEqual(child, sibling.primary());
const retained = child.retain(), other = child.retain();
assert.equal(scope.dispose(), true);
assert.equal(scope.dispose(), false);
assert.throws(() => scope.primary(), ReferenceError);
for(const operation of [child.serial, child.label, child.snapshot, child.retain])
	assert.throws(operation, ReferenceError);
assert.equal(sibling.primary().serial(), serial);
const alias = bundle.share();
bundle.dispose();
assert.equal(sibling.primary().label(), label);
alias.dispose();
assert.throws(() => sibling.primary(), ReferenceError);
sibling.dispose();
retained.dispose();
assert.throws(() => retained.snapshot(), ReferenceError);
assert.equal(other.serial(), serial);
assert.equal(other.dispose(), true);
assert.equal(other.dispose(), false);

const moving = makeBundle(), pending = views.open(moving), stale = pending.primary();
const reply = api.moveRecord(moving, value => {
	assert.throws(() => stale.serial(), ReferenceError);
	return value;
});
assert.throws(() => stale.retain(), ReferenceError);
pending.dispose();
reply.dispose();
const closing = makeBundle(), reentrant = views.open(closing);
assert.throws(() => api.callbackRecord(closing, value => {
	closing.dispose();
	assert.throws(() => reentrant.primary(), ReferenceError);
	return value;
}), /expired|invalid argument/u);
reentrant.dispose();
assert.equal(api.serial(ticket), serial);
ticket.dispose();
assert.equal(api.close(), true);
console.log("Installed scoped Ticket checks passed");
