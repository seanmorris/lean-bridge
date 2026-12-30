/**
 * Only use the v5 graph after M3 has authenticated it. Resolve each new
 * semantic site onto one exact physical path. Matching a layout elsewhere
 * never selects that path.
 *
 * @file
 */
import assert from "node:assert/strict";
import { canonical, digest } from "../m3/common.mjs";


const prefix = "LeanBridge.Dictionary.";
const suffix = "." + prefix + "Entries.mk.pairs.payload[0].payload[1]";

/**
 * Resolve fresh Lean sites, including the actual recursive storage edge.
 *
 * @param ir - Verified copy model.
 * @param facts - Output of Inspect.lean.
 */
export function project(ir, facts)
{
	assert.equal(ir.schemaVersion, 5);
	assert.equal(ir.ownership, "copy");
	assert.deepEqual(ir.capabilities, []);
	assert.equal(facts.length, 10);
	const at = path => {
		const found = ir.bindings.references.filter(r => r.site === path);
		assert.equal(found.length, 1, path);
		return found[0];
	};
	const sites = facts.map(f => {
		const name = f.binding.split(".")[1];
		const base = f.field ? "Probe.Nested.nested" : "Probe.entries";
		const root = base + "." + f.direction;
		const carrierSite = root + f.field;
		const carrier = at(carrierSite).type.id;
		const def = ir.definitions.find(d => d.id === carrier);
		assert.deepEqual(def.key.origin, {
			declaration: prefix + "Entries"
			, module: "Portable"
			, package: "lean-bridge-dictionaries"
		});
		assert.deepEqual(def.constructors, [prefix + "Entries.mk"]);
		const arg = at(carrierSite + suffix);
		const type = ir.definitions.find(d => d.id === arg.type.id);
		assert.equal(type.key.origin.declaration, f.value);
		assert.deepEqual(def.key.arguments, [{ kind: "type", key: type.key }]);
		assert.equal(arg.backTo, f.field ? root : null);
		if(f.field) assert.equal(at(root).type.id, arg.type.id);
		return {
			...f, site: f.binding + "." + f.direction + f.field
			, carrier, carrierSite, valueId: arg.type.id, backTo: arg.backTo
			, wire: "Selected.Wire." + name
		};
	});
	return {
		version: 1, bindingIr: ir.schemaVersion, capability: "dictionary-copy"
		, key: "String", order: "unicode-scalar", normalization: "none"
		, duplicates: "reject-both", missing: "tagged", ownership: "copy", sites
	};
}

/**
 * Compare the entire independently authored canonical selection. A caller
 * cannot use a subset, a prior schema or a matching name as authorization.
 *
 * @param projection - Recomputed ordinary document.
 * @param selection - Exact bytes of the proposed review.
 */
export function authorize(projection, selection)
{
	assert.equal(digest(canonical(projection)), digest(selection), "stale dictionary selection");
}
