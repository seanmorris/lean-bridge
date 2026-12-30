/** @file Generate Perl bindings from the approved M3 sources and installed M5/M6 contracts. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";

import { generateCopiedPerlGraphXs } from "../../../../src/backends/perl/copied-graph-xs.mjs";

const [route, sdk, work] = process.argv.slice(2);
const local = path => readFileSync(join(import.meta.dirname, path), "utf8");
const save = (name, bytes) => writeFileSync(join(work, name), bytes);
const compiler = {
	bytes: local("../../m2/evidence/compiler.json")
	, inputs: JSON.parse(local("../../m2/evidence/inputs.json"))
};
const request = { profile: "perl", route };
if(route === "reviewed") request.review = encode(independentReview());
const row = JSON.parse(local("../../m3/evidence/receipts.json"))
	.find(r => r.selection === "default" && r[route].plan.generator.id === request.profile);
const receipt = await checkPackage(compiler, request, {}, canonical(row[route]));
save("route.json", receipt);
const { surface } = planPackage(compiler, request);
const moduleName = "LeanBridge::Probe";
const base = generateCopiedPerlGraphXs(surface, moduleName);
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
assert.deepEqual({ moduleName: digest(moduleName), source: digest(base.valuesSource) }, row[route].outputs);
const graph = generateCopiedPerlGraphXs(surface, moduleName);
assert.deepEqual(graph.layout.nodes, base.layout.nodes);
assert.deepEqual(graph.layout.roots.slice(0, 26), base.layout.roots);
assert.equal(graph.layout.roots.length, 31);
assert.equal(graph.types.length, 53);
const methods = meta("component").methods;
assert.deepEqual(methods.map(m => [m.tag, m.type, m.shape]), [
	[1, 36, "checked"], [2, 47, "tree"], [3, 49, "entries"], [4, 42, "nested"]
	, [5, 49, "entries"], [6, 49, "entries"], [7, 42, "nested"]
]);
assert.equal(new Set(methods.map(m => m.identity)).size, 7);
assert.deepEqual(methods.filter(m => m.operations.includes("lookup")).map(m => m.tag), [5, 6, 7]);
assert.deepEqual(graph.functions.slice(26).map(fn => fn.publicName),
	["hash_trees", "entry_trees", "nested_trees", "bad_entries", "bad_nested"]);
const plan = meta("plan");
assert.deepEqual(methods, plan.methods);
const identity = plan.metadata.identity;
const component = digest(readFileSync(join(sdk, "metadata/component.json")));
const code = graph.source
	.replace(/ {2}if \(status == 1\) \{\n {4}const char \*specific = probe_graph_error\(\);[\s\S]*?\n {2}\}/u, "")
	.replace('if (status == 4) lpg_invalid(aTHX_ scope, "carrier or result");',
		'if (status == 4) croak("Lean rejected the input (status=4)");');
assert.ok(!code.includes("probe_graph_error(") && code.includes("status=4"));
const bridge = local("bridge.xs").replace("@BASE@", identity).replace("@COMPONENT@", component);
save("Probe.xs", [code, bridge, graph.xs].join("\n"));
save("lib/LeanBridge/Probe.pm", graph.valuesSource + "\n" + local("api.pm"));
