/** @file Generate CPython bindings from the approved M3 sources and installed M5/M6 contracts. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";

import { generateCopiedPythonGraphConversions } from "../../../../src/backends/python/copied-graph-conversions.mjs";
import { generateCopiedPythonGraphPackage } from "../../../../src/backends/python/copied-graph-package.mjs";

const [route, sdk, work] = process.argv.slice(2);
const local = path => readFileSync(join(import.meta.dirname, path), "utf8");
const save = (name, bytes) => writeFileSync(join(work, name), bytes);
const compiler = {
	bytes: local("../../m2/evidence/compiler.json")
	, inputs: JSON.parse(local("../../m2/evidence/inputs.json"))
};
const request = { profile: "python", route };
if(route === "reviewed") request.review = encode(independentReview());
const row = JSON.parse(local("../../m3/evidence/receipts.json"))
	.find(r => r.selection === "default" && r[route].plan.generator.id === request.profile);
const receipt = await checkPackage(compiler, request, {}, canonical(row[route]));
save("route.json", receipt);
const { surface } = planPackage(compiler, request);
const base = generateCopiedPythonGraphConversions(surface);
const meta = name => JSON.parse(readFileSync(join(sdk, "metadata", name + ".json")));
const dictionary = meta("dictionary");
const sites = dictionary.sites.filter(site => site.direction === "parameters[0]");
assert.equal(sites.length, 5);
for(const { binding, field } of sites)
{
	const id = "lean:" + binding, name = binding.split(".")[1];
	const from = field ? "lean:Probe.Nested.nested" : "lean:Probe.entries";
	const signature = surface.declarations.find(d => d.id === from);
	surface.declarations.push({ ...signature, id, name, overloadKey: binding
		, source: { ...signature.source, declaration: binding } });
}
assert.deepEqual({
	packageDir: digest(base.packageDir)
	, source: digest(base.valuesSource)
	, stub: digest(base.stub)
}, row[route].outputs);
const graph = generateCopiedPythonGraphConversions(surface);
assert.deepEqual(graph.layout.roots.slice(0, 26), base.layout.roots);
assert.deepEqual(graph.layout.nodes, base.layout.nodes);
assert.equal(graph.layout.roots.length, 31);
assert.equal(graph.rawTypes.length, 53);
const files = generateCopiedPythonGraphPackage(surface);
const sizes = new Map(readFileSync(join(sdk, "metadata/sizes.txt"), "utf8").trim().split("\n")
	.map(line => line.split(" ")).map(([name, size, align]) => [name, [Number(size), Number(align)]]));
const types = graph.layout.nodes.map(({ id, name }, i) => {
	assert.deepEqual(graph.rawTypes[i], { id, index: i, name: "_Raw" + i });
	assert.ok(sizes.has(name));
	return [name, ...sizes.get(name)];
});
const methods = meta("component").methods;
assert.deepEqual(methods.map(m => [m.tag, m.type, m.shape]), [
	[1, 36, "checked"], [2, 47, "tree"], [3, 49, "entries"], [4, 42, "nested"]
	, [5, 49, "entries"], [6, 49, "entries"], [7, 42, "nested"]
]);
assert.equal(new Set(methods.map(m => m.identity)).size, 7);
assert.deepEqual(methods.filter(m => m.operations.includes("lookup")).map(m => m.tag), [5, 6, 7]);
const api = graph.functions.map((fn, i) => {
	const root = graph.layout.roots[i];
	assert.equal(root.name, "probe_" + fn.publicName);
	return fn.publicName;
});
assert.deepEqual(api.slice(26), ["hash_trees", "entry_trees", "nested_trees", "bad_entries", "bad_nested"]);
save("model.json", canonical({ types, methods, api }));
for(const name of ["__init__.py", "__init__.pyi", "py.typed"])
{
	let content = files["lean_probe/" + name];
	if(name === "__init__.py") content = content.replace("from dataclasses", "from . import _guard\nfrom dataclasses");
	save(name, content);
}
// This SDK exports probe_open and checked-domain refusal 4, unlike the release adapter.
const generated = files["lean_probe/_native.py"];
const native = generated.replace(/_graph_initialize = _GraphAssets[\s\S]+?_graph_lifecycle = .+/u,
	"_graph_lifecycle = (_GraphAssets.begin, _GraphAssets.ready, _GraphAssets.retire)")
	.replace("if status not in (1, 2, 3, 5):", "if status == 4: raise LeanBridgeError(4, 'Lean rejected the input')\n    if status not in (1, 2, 3, 5):");
assert.ok(native.includes("_GraphAssets.begin") && native.includes("Lean rejected"));
save("_native.py", native);
