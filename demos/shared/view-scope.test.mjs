/** @file Compare child lifetimes without requiring a Wasm toolchain. */
import assert from "node:assert/strict";
import test from "node:test";
import { ticketViews } from "../ticket-views/api.mjs";
import { yamlViews } from "../lean-yaml/views/api.mjs";
import { viewScopes } from "./view-scope.mjs";

test("one primary lease serves changing Lean answers until its scope closes", () => {
	let leases = 0, reads = 0, released = 0;
	const lease = () => {
		leases++;
		return {
			disposed: false, get: () => "ticket", retain: lease
			, dispose: () => released++
		};
	};
	const tickets = ticketViews({
		primary: lease
		, serial: value => {
			assert.equal(value, "ticket");
			return BigInt(++reads);
		}
		, label: value => value
	});
	const scope = tickets.open({}), child = scope.primary();
	assert.equal(scope.primary(), child);
	assert.equal(leases, 1);
	assert.equal(child.serial(), 1n);
	assert.deepEqual(child.snapshot(), { serial: 2n, label: "ticket" });
	const retained = child.retain();
	assert.equal(scope.dispose(), true);
	assert.equal(scope.dispose(), false);
	assert.throws(() => child.snapshot(), ReferenceError);
	assert.throws(() => child.retain(), ReferenceError);
	assert.equal(retained.serial(), 3n);
	assert.equal(retained.dispose(), true);
	assert.equal(leases, 2);
	assert.equal(released, leases);
});

test("an expired anchor prevents a cached lookup or a read in either companion", () => {
	const handle = { disposed: false, dispose: () => true };
	const scope = ticketViews({ primary: () => handle }).open({});
	const child = scope.primary();
	const result = yamlViews({ openStream: () => ({ ok: handle }), size: () => 1n }).parse("");
	const stream = result.unwrap();
	assert.equal(stream.size, 1);
	handle.disposed = true;
	assert.throws(() => scope.primary(), ReferenceError);
	assert.throws(() => child.serial(), ReferenceError);
	assert.throws(() => result.unwrap(), ReferenceError);
	assert.throws(() => stream.size, ReferenceError);
	scope.dispose();
	result.dispose();
});

test("a failed publication releases its lease and unwinds the previous children", () => {
	const { start, publish, live } = viewScopes("Example");
	const released = [];
	const resource = id => ({
		dispose: () => {
			released.push(id);
			throw Error("release failed");
		}
	});
	let first;
	const failure = Error("conversion failed");
	assert.throws(() => start(owner => {
		first = publish(owner, resource(1), () => ({}));
		publish(owner, resource(2), () => { throw failure; });
	}), error => error === failure);
	assert.deepEqual(released, [2, 1]);
	assert.throws(() => live(first), ReferenceError);
});

test("close invalidates before release and handles reentrant disposal", () => {
	const { start, publish, live, close } = viewScopes("Example");
	const owner = start(value => value);
	const releases = [];
	const view = publish(owner, {
		dispose: () => {
			releases.push(1);
			assert.throws(() => live(view), ReferenceError);
			assert.equal(close(owner), false);
		}
	}, () => ({}));
	assert.throws(() => viewScopes("Other").live(view), TypeError);
	assert.throws(() => live(Object.create(view)), TypeError);
	assert.equal(close(owner), true);
	assert.throws(() => publish(owner, { dispose: () => releases.push(2) }, () => ({})), ReferenceError);
	assert.deepEqual(releases, [1, 2]);
});

test("failed retention leaves the original child live and retryable", () => {
	let failed = false;
	const source = {
		get: () => 42n, dispose: () => true
		, retain: () => {
			if(failed) return { get: source.get, dispose: source.dispose };
			failed = true;
			throw Error("allocation failed");
		}
	};
	const scope = ticketViews({ primary: () => source, serial: value => value }).open({});
	const child = scope.primary();
	assert.throws(() => child.retain(), /allocation failed/u);
	assert.equal(scope.primary(), child);
	const retained = child.retain();
	scope.dispose();
	assert.equal(retained.serial(), 42n);
	retained.dispose();
});
