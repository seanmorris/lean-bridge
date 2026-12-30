/**
 * In-memory input for the historical source generators. This is a spelling
 * and signature check only. Never publish the projection as an approval,
 * a compiler model or a package. The v5 tables remain authoritative.
 *
 * @file
 */
import { isDeepStrictEqual } from "node:util";
import { validateBindingIr } from "../../../src/binding-ir/contract.mjs";
import { fail } from "./common.mjs";

const doc = summary => ({ summary, details: "" });
const local = text => text.split(".").at(-1);
const source = (declaration, extensions = {}) => ({ producer: "lean", declaration, extensions });
const container = { Option: "option", Array: "array", Prod: "tuple" };
const primitive = { Nat: "nat", String: "string", Bool: "bool" };

/**
 * Reuse a public type only when all its occurrences project to the same
 * ordered fields. Recursive sites refer back to the selected binding.
 *
 * @param ir - Verified closed-copy contract.
 */
export function sourceSurface(ir)
{
	const nodes = new Map(ir.definitions.map(n => [n.id, n]));
	const sites = new Map(ir.bindings.references.map(s => [s.site, s]));
	const byId = new Map(ir.bindings.functions.map(d => [d.id, d]));
	/**
	 * Inline only primitive and container applications. Every nominal
	 * payload, including a backedge, resolves through the public table.
	 *
	 * @param path - Complete use site.
	 */
	function value(path)
	{
		const use = sites.get(path);
		if(!use) fail("unmapped", path, "Missing occurrence");
		if(use.binding) return { kind: "named", id: use.binding.id };
		const def = nodes.get(use.type.id);
		const name = def.key.origin.declaration;
		if(Object.hasOwn(primitive, name)) return { kind: "primitive", name: primitive[name] };
		if(!Object.hasOwn(container, name)) fail("container", path, name);
		return {
			kind: "apply", constructor: container[name]
			, arguments: def.edges.filter(e => e.kind === "storage").map(e => value(path + "." + e.label))
		};
	}
	const types = ir.bindings.types.map(b => {
		const def = nodes.get(b.type.id);
		const uses = ir.bindings.references.filter(u => u.binding?.id === b.id && !u.backTo);
		const variant = !def.constructors[0].endsWith(".mk");
		const fields = (path, ctor) => def.edges.filter(e => e.kind !== "provenance" && e.label.startsWith(ctor + ".")).map(e => {
			const name = local(e.label);
			return { name, mutability: "immutable", documentation: doc(name), type: value(path + "." + e.label) };
		});
		const members = path => def.constructors.map(ctor => ({
			name: local(ctor)
			, documentation: doc(local(ctor))
			, fields: fields(path, ctor)
		}));
		const layout = members(uses[0].site);
		for(const u of uses.slice(1))
			if(!isDeepStrictEqual(layout, members(u.site)))
				fail("representation", u.site, "Different fields for one public type", uses[0].site);
		const extensions = {};
		if(def.erased.length) extensions["lean-lang.org/erased-proofs"] = { fields: def.erased.map(p => p.field) };
		return {
			id: b.id, name: b.name, kind: variant ? "variant" : "record"
			, documentation: doc("Closed " + b.name)
			, source: source(b.source ?? def.key.origin.declaration, extensions)
			, assurance: []
			, callable: null
			, representation: "copied"
			, mutability: "immutable"
			, fields: variant ? [] : layout[0].fields, cases: variant ? layout : []
			, host: null, resource: null, target: null, typeParameters: []
		};
	});
	const declarations = ir.declarations.map(d => {
		const { name } = byId.get(d.id);
		const params = d.parameters.map((p, i) => ({
			name: "arg" + i, default: null, optional: false, mutability: "immutable"
			, type: value(p.site), ownership: "copy", lifetime: null
		}));
		const extensions = {};
		if(d.parameters.some(p => p.constructor))
			extensions["lean-lang.org/refinements"] = {
				parameters: d.parameters.map(p => p.constructor ? { kind: "checked-record", constructor: p.constructor } : null)
				, result: null
			};
		return {
			id: d.id, name, source: source(d.source.declaration, extensions)
			, kind: "function"
			, overloadKey: d.source.declaration
			, documentation: doc("Call " + name)
			, assurance: [], capabilities: [], effects: [], typeParameters: []
			, mutability: "immutable", owner: null, receiver: null, parameters: params
			, result: { ownership: "copy", lifetime: null, type: value(d.result.site) }
			, resultMode: "value"
			, failure: { errors: [], mode: "none", unexpected: "poison-runtime" }
		};
	});
	return validateBindingIr({
		schemaVersion: 3
		, component: { id: "probe@1.0.0", name: "probe", version: "1.0.0" }
		, producers: [{ id: "lean", tool: "Lean", toolVersion: "4.37.1", adapter: "closed-copy-source-probe", adapterVersion: 1, extensions: {} }]
		, types
		, declarations
		, assurance: []
		, capabilities: []
		, errors: []
		, documentation: doc("Closed copy source check")
	});
}
