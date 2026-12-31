/**
 * Lower only selected operations into M4's bounded copied ABI.
 *
 * @file
 */
import assert from "node:assert/strict";
import { lower } from "../m4/lower.mjs";

/**
 * Add separate typed entry points. The ordinary 26 signatures and adapters
 * are retained. A failed Option must propagate through the checked carrier.
 *
 * @param ir - Verified copy model.
 * @param surface - Checked source surface.
 * @param projection - Authenticated semantic sites.
 */
export function companion(ir, surface, projection)
{
	const physical = structuredClone(surface);
	const typed = structuredClone(ir);
	const selected = projection.sites.filter(s => s.direction === "parameters[0]");
	assert.equal(selected.length, 5);
	for(const { binding, wire, field } of selected)
	{
		const id = "lean:" + binding, name = binding.split(".")[1];
		const base = field ? "lean:Probe.Nested.nested" : "lean:Probe.entries";
		const signature = surface.declarations.find(d => d.id === base);
		const operation = ir.declarations.find(d => d.id === base);
		assert.ok(!physical.declarations.some(d => d.id === id || d.name === name));
		physical.declarations.push({ ...signature, id, name, overloadKey: binding
			, source: { ...signature.source, declaration: binding } });
		typed.declarations.push({ ...operation, id, source: { declaration: wire } });
	}
	const model = lower(typed, physical);
	let code = model.files["Bindings.lean"].replace("import Cases", "import Dictionaries");
	for(const { wire } of selected)
	{
		const call = "let result := _root_." + wire + " arg0";
		assert.equal(code.split(call).length, 2);
		code = code.replace(call, call.replace(":=", "←"));
	}
	model.files["Bindings.lean"] = code;
	return model;
}
