/**
 * Lower the exact seven authenticated result sites. All functions that
 * build, pass or extract values are checked by Lean on the closed type.
 *
 * @file
 */
import assert from "node:assert/strict";
import { canonical, digest } from "../../m3/common.mjs";

const choices = [
	["Probe.checked", "checked", "LbErased.Probe.CheckedNat", "checked"]
	, ["Probe.tree", "tree", "Probe.Tree", "tree"]
	, ["Probe.entries", "entries", "Probe.TreeEntries", "entries"]
	, ["Probe.Nested.nested", "nested", "Probe.Nested.Tree", "nested"]
	, ["Selected.entryTrees", "entryTrees", "Probe.TreeEntries", "entries"]
	, ["Selected.hashTrees", "hashTrees", "Probe.TreeEntries", "entries"]
	, ["Selected.nestedTrees", "nestedTrees", "Probe.Nested.Tree", "nested"]
];
const rootCode = {
	checked: "let v ← Probe.accept a.item a.count\n  return .checked (Probe.checked v)"
	, tree: "return .tree (Probe.tree a)"
	, entries: "return .entries (Probe.entries a)"
	, nested: "return .nested (Probe.Nested.nested a)"
	, entryTrees: "let v ← (ofPairs a.pairs).toOption\n  return .entryTrees (Selected.entryTrees v)"
	, hashTrees: "let pairs ← (canonical a.pairs).toOption\n  let v ← (hashOfPairs pairs).toOption\n  hashRoot (Selected.hashTrees v)"
	, nestedTrees: "return .nestedTrees (← Selected.Wire.nestedTrees a)"
};
const actions = ["root", "child", "retain", "snapshot", "passBack", "close"
	, "replaceFields"
	, "replaceElement"
	, "replaceVariant"
	, "lookup"
	, "insert"
	, "remove"];

/**
 * Resolve the exact native converter from the freshly checked generated C.
 *
 * @param text - Verified source.
 * @param type - Graph type name.
 */
function converter(text, type)
{
	const pattern = "static inline uint32_t (ng_[a-f0-9]+)_check\\(const " + type + " \\*value,";
	const matches = [...text.matchAll(new RegExp(pattern, "gu"))];
	assert.equal(matches.length, 1, type);
	return matches[0][1];
}

/**
 * Build the Lean exports, C dispatch table and Node method plan together.
 *
 * @param request - Reconstructed descriptor.
 * @param layout - Checked M5 native graph.
 * @param table - M5 dispatch and physical type numbers.
 * @param native - Generated graph converters.
 */
export function generate(request, layout, table, native)
{
	assert.equal(request.sites.length, choices.length);
	assert.equal(request.layout, digest(canonical(layout)));
	assert.equal(table.identity, request.base);
	const code = [], declarations = [], dispatch = [], methods = [];
	const names = new Set(["close", "stats", "visit", "runtime", "transfer"]);
	const adapters = new Map();
	for(const [i, site] of request.sites.entries())
	{
		const [binding, name, type, shape] = choices[i], tag = i + 1;
		assert.equal(site.binding, "lean:" + binding);
		assert.ok(!names.has(name));
		names.add(name);
		assert.equal(site.result, binding + ".result");
		assert.equal(site.passBack, binding + ".parameters[0]");
		assert.equal(site.dictionary.length, i < 4 ? 0 : 2);
		const root = table.roots[site.binding];
		const row = layout.graph.roots[root.op];
		assert.equal(row.bindingId, site.binding);
		assert.deepEqual(root.parameters, [root.result]);
		const node = layout.graph.nodes[root.result];
		assert.equal(node.id, row.result);
		assert.equal(node.ref.id, site.type.alias);
		assert.equal(node.name, "probe_" + (shape === "entries" ? "tree_entries" : shape === "nested" ? "nested_tree"
			: shape === "checked" ? "checked_nat" : shape) + "_t");
		adapters.set(shape, [node.name, converter(native, node.name), root.result]);
		let mask = 0;
		for(const op of site.operations)
		{
			const index = actions.indexOf(op);
			assert.ok(index >= 0 && !(mask & (1 << index)));
			mask |= 1 << index;
		}
		assert.equal(mask & 63, 63);
		const isHash = name === "hashTrees";
		const pattern = "." + name + " x" + (isHash ? " rows" : "");
		const snap = name === "checked" ? "LbErased.Probe.CheckedNat.erase x" : isHash ? "rows" : "x";
		const match = "  let " + pattern + " ← carrierValue a | none";
		code.push(
			"@[export live_root_" + tag + "]"
			, "def root" + tag + " (arg : Array " + type + ") : Root := carrierResult (do"
			, "  let a ← carrierValue arg", "  " + rootCode[name] + ")", ""
			, "@[export live_pass_" + tag + "]"
			, "def pass" + tag + " (a : Root) : Root := carrierResult (do"
			, match, "  return ." + name + " (" + binding + " x)" + (isHash ? " rows" : "") + ")", ""
			, "@[export live_copy_" + tag + "]"
			, "def copy" + tag + " (a : Root) : Array " + type + " := carrierResult (do"
			, isHash ? match.replace(" x rows", " _ rows") : match, "  return " + snap + ")", ""
		);
		for(const op of ["root", "pass", "copy"])
		{
			const symbol = "live_" + op + "_" + tag;
			assert.ok(!native.includes(symbol));
			declarations.push("extern lean_object *" + symbol + "(lean_object *);");
		}
		dispatch.push("  {live_root_" + tag + ", live_pass_" + tag + ", live_copy_" + tag
			+ ", " + mask + ", " + ({ checked: 1, tree: 2, entries: 3, nested: 4 })[shape] + "},");
		methods.push({ name, tag, shape, type: root.result, identity: site.identity, operations: site.operations });
	}
	assert.equal(adapters.size, 4);
	const api = Array.from(adapters, ([shape, [type, fn]]) => "GRAPH(" + shape + "," + type + "," + fn + ")");
	const c = [
		...declarations
		, "static const binding bindings[8] = {{0},", ...dispatch, "};"
		, "#define KEY_CHECK " + converter(native, "probe_scalar_string_t") + "_check"
		, ...api, ""
	].join("\n");
	code.push("end Live", "");
	return { lean: code.join("\n"), c, methods, adapters };
}
