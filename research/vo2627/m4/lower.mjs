/**
 * Lower the admitted M3 fixture to the 64-bit native copied graph.
 * Typed Lean builds every payload. The C ABI sees bounded array carriers.
 *
 * @file
 */
import assert from "node:assert/strict";
import { componentRecursiveAbi, componentRecursiveDispatch } from "../../../src/abi/component-recursive-abi.mjs";
import { componentRecordDefinitions } from "../../../src/abi/component-records.mjs";
import { generateNativeCopiedGraphAdapters } from "../../../src/backends/c/native-graph-adapters.mjs";
import { componentRecursiveLeanSource } from "../../../src/build/component-recursive-lean.mjs";
import { canonical, digest } from "../m3/common.mjs";

const root = name => "_root_." + name;
const ident = id => id.slice(5);
const applied = (head, args) => args.length ? "(" + [head, ...args].join(" ") + ")" : head;
const keyType = key => applied(root(key.origin.declaration), key.arguments.flatMap(a => {
	if(a.kind === "type") return [keyType(a.key)];
	if(a.kind === "nat") return [a.value];
	assert.equal(a.kind, "instance");
	// The only accepted instance is the independently pinned String BEq.
	assert.equal(key.origin.declaration, "Cases.EqBox");
	return [];
}));
const base = { nat: "Nat", string: "String" };
const form = { option: "Option", tuple: "Prod", array: "Array" };

/**
 * Build both sides from exactly the same verified definitions and sites.
 *
 * @param ir - Verified v5 graph.
 * @param surface - Validated in-memory source projection.
 */
export function lower(ir, surface)
{
	const definitions = new Map(ir.definitions.map(d => [d.id, d]));
	const erased = new Map(), aliases = [];
	for(const b of ir.bindings.types)
	{
		const def = definitions.get(b.type.id);
		if(def.erased.length) erased.set(b.id, def);
		if(b.role === "generated") aliases.push("abbrev " + ident(b.id) + " := " + keyType(def.key));
	}
	const leanType = t => {
		if(t.kind === "named") return (erased.has(t.id) ? "LbErased." : "_root_.") + ident(t.id);
		if(t.kind === "primitive") return root(base[t.name]);
		return applied(root(form[t.constructor]), t.arguments.map(leanType));
	};
	const project = (t, value) => {
		if(t.kind === "named" && erased.has(t.id)) return "(" + leanType(t) + ".erase " + value + ")";
		if(t.kind !== "apply") return value;
		const [a, b] = t.arguments;
		if(t.constructor === "tuple") return "(" + project(a, value + ".1") + ", " + project(b, value + ".2") + ")";
		const body = project(a, "elem");
		return body === "elem" ? value : "(" + value + ".map fun elem => " + body + ")";
	};
	const exports = surface.declarations.map(d => ({
		bindingId: d.id
		, symbol: "lean_bridge_" + digest(surface.component.id + "\0" + d.id).slice(0, 24)
		, parameters: d.parameters.map(p => p.type)
		, result: d.result.type, resultMode: d.resultMode
	}));
	const abi = {
		version: componentRecursiveAbi, dispatch: componentRecursiveDispatch
		, types: componentRecordDefinitions(surface, true), exports
	};
	const code = [
		"import Cases", "set_option maxRecDepth 10000", ...aliases
		, "namespace ClosedCopies"
		, ...componentRecursiveLeanSource(abi, [], leanType, [], { emitSites: false })
	];
	for(const [i, sig] of exports.entries())
	{
		const d = ir.declarations[i];
		assert.equal(sig.bindingId, d.id);
		const names = sig.parameters.map((_, j) => "arg" + j);
		const args = sig.parameters.map((t, j) => "(" + names[j] + " : Array " + leanType(t) + ")");
		code.push("@[export " + sig.symbol + "_lean]"
			, "def invoke" + i + " " + args.join(" ") + " : Array " + leanType(sig.result) + " :="
			, "  carrierResult (do");
		for(const [j, t] of sig.parameters.entries())
		{
			const ctor = d.parameters[j].constructor;
			assert.equal(Boolean(ctor), erased.has(t.id));
			const name = names[j];
			code.push("    let " + name + " ← carrierValue " + name);
			if(ctor)
			{
				const fields = abi.types.find(r => r.id === t.id).fields.map(f => name + ".«" + f.name + "»");
				code.push("    let " + name + " ← " + root(ctor) + " " + fields.join(" "));
			}
		}
		code.push("    let result := " + root(d.source.declaration) + " " + names.join(" ")
			, "    pure " + project(sig.result, "result") + ")", "");
	}
	code.push("end ClosedCopies", "");
	const graph = generateNativeCopiedGraphAdapters(surface, abi);
	const files = {
		"Bindings.lean": code.join("\n")
		, "probe-graph.h": graph.header, "probe-graph-types.h": graph.typesHeader
		, "native.c": graph.source + "\n"
	};
	const layout = { abi, graph: graph.layout };
	return { files, layout, digest: digest(canonical(layout)) };
}
