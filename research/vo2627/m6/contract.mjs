/**
 * Experimental View negotiation for v5 plus the M5 selection.
 * Operate on authenticated package inputs. Matching a plan alone cannot
 * expose a live handle or authorize a copy runtime as a View runtime.
 *
 * @file
 */
import assert from "node:assert/strict";
import { canonical, digest } from "../m3/common.mjs";

const hash = value => digest(canonical(value));
const requested = [
	["Probe.checked", ["replaceFields"], "Probe.accept"]
	, ["Probe.tree", ["replaceVariant", "replaceElement"]]
	, ["Probe.entries", ["replaceElement"]]
	, ["Probe.Nested.nested", ["replaceVariant", "replaceElement"]]
	, ["Selected.entryTrees", ["lookup", "insert", "remove"]]
	, ["Selected.hashTrees", ["lookup", "insert", "remove"]]
	, ["Selected.nestedTrees", ["replaceVariant", "lookup", "insert", "remove"]]
];
const lifetime = {
	root: "owned-before-exposure"
	, child: "borrow-anchor"
	, retain: "independent-owner"
	, snapshot: "detached-copy", passBack: "same-runtime-no-reconstruction"
	, edit: "new-immutable-root", close: "idempotent-expire-borrows"
	, callbacks: "pin-through-return", transfer: "consume-once"
	, fault: "rollback-or-retire", worker: "owning-context-only"
};
const checks = ["runtime", "component", "context", "worker", "owner", "slot"
	, "generation", "projection", "type", "operation"];

/**
 * Derive the exact result and compatible parameter for each proposed site.
 * Dictionary sites remain distinct from their physical Entries carriers.
 *
 * @param base - Admitted M5 release for the requested authoring route.
 * @param ir - Canonical, checked v5 copy graph.
 * @param dictionary - Authenticated M5 projection.
 */
export function describe(base, ir, dictionary)
{
	const { contract, identity } = base.bundle;
	assert.equal(hash(contract), identity);
	assert.equal(contract.ir, hash(ir));
	assert.equal(ir.schemaVersion, 5);
	assert.equal(contract.dictionary?.capability, "dictionary-copy");
	assert.equal(contract.dictionary.projection, hash(dictionary));
	assert.equal(dictionary.bindingIr, 5);
	const sites = requested.map(([name, edits, constructor]) => {
		const binding = "lean:" + name;
		const dictionarySite = name.startsWith("Selected.");
		const projections = dictionary.sites.filter(s => s.binding === name);
		assert.equal(projections.length, dictionarySite ? 2 : 0);
		const physical = (direction, i) => {
			if(!dictionarySite) return name + "." + direction;
			const row = projections[i];
			assert.equal(row.direction, direction);
			assert.equal(row.site, name + "." + direction + row.field);
			assert.ok(row.carrierSite.endsWith("." + direction + row.field));
			return row.carrierSite.slice(0, row.carrierSite.length - row.field.length);
		};
		const result = physical("result", 1), parameter = physical("parameters[0]", 0);
		const d = ir.declarations.find(r => r.result.site === result);
		assert.equal(d.parameters.length, 1);
		assert.equal(d.parameters[0].site, parameter);
		assert.equal(d.parameters[0].type.id, d.result.type.id);
		assert.equal(d.parameters[0].constructor, constructor ?? null);
		const record = ir.bindings.references.find(r => r.site === result);
		assert.equal(record.type.id, d.result.type.id);
		const projection = dictionarySite ? hash(projections) : null;
		const type = { carrier: record.type.id, alias: record.binding.id, projection };
		return {
			binding, result: name + ".result", passBack: name + ".parameters[0]"
			, type, identity: hash({ binding, type })
			, physical: { result, parameter }, constructor: constructor ?? null
			, dictionary: dictionarySite ? projections.map(r => r.site) : []
			, operations: ["root", "child", "retain", "snapshot", "passBack", "close", ...edits]
		};
	});
	return {
		version: 1, kind: "vo-view-request", ir: contract.ir, irVersion: 5
		, route: contract.route, base: identity, layout: contract.layout
		, signature: contract.signature, dictionary: contract.dictionary.projection
		, carrier: contract.scheme, lifetime, checks, sites
	};
}

/**
 * Check an explicit request against independently pinned companion bytes.
 * Null requests stay on the copy path. The result is a verified descriptor,
 * with no dispatch or live-owner construction at this layer.
 *
 * @param expected - Recomputed canonical descriptor.
 * @param request - Exact proposed selection bytes or null for copies.
 * @param pin - Independent View release approval, separate from base copies.
 * @param measured - Measured companion files and advertised receipt bytes.
 */
export function negotiate(expected, request, pin, measured)
{
	if(request === null) return null;
	assert.equal(expected.kind, "vo-view-request");
	assert.equal(expected.version, 1);
	assert.equal(request, canonical(expected), "stale selection");
	assert.equal(pin?.kind, "vo-view-release", "no View release");
	assert.equal(pin.version, 1, "unknown release version");
	assert.equal(pin.base, expected.base, "foreign component");
	assert.equal(pin.request, digest(request), "unapproved selection");
	assert.equal(pin.receipt, digest(measured.receipt), "receipt changed");
	assert.equal(pin.runtime, digest(measured.runtime), "runtime changed");
	assert.equal(pin.component, digest(measured.component), "component changed");
	const offer = JSON.parse(measured.receipt);
	assert.deepEqual(offer, {
		kind: "vo-view-offer", version: 1, request: pin.request
		, base: expected.base, runtime: pin.runtime, component: pin.component
		, layout: expected.layout, lifetime: hash(expected.lifetime)
		, checks: hash(expected.checks)
		, dispatch: expected.sites.map(s => ({ identity: s.identity, operations: s.operations }))
	});
	assert.equal(measured.receipt, canonical(offer), "noncanonical receipt");
	return JSON.parse(request);
}
