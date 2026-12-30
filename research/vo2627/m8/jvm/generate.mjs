/** @file Generate JVM bindings from the approved M3 sources and installed M5/M6 contracts. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { canonical } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";

const [route, sdk, work] = process.argv.slice(2);
const local = path => readFileSync(join(import.meta.dirname, path), "utf8");
const save = (name, bytes) => writeFileSync(join(work, name), bytes);
const compiler = {
	bytes: local("../../m2/evidence/compiler.json")
	, inputs: JSON.parse(local("../../m2/evidence/inputs.json"))
};
import { generateCopiedJvmGraphPackage, compileCopiedJvmGraphPackageModel } from "../../../../src/backends/jvm/copied-graph-package.mjs";

let surface;
for(const profile of ["java", "kotlin"])
{
    const request = { profile, route };
    if(route === "reviewed") request.review = encode(independentReview());
    const row = JSON.parse(local("../../m3/evidence/receipts.json"))
        .find(r => r.selection === "default" && r[route].plan.generator.id === profile);
    const receipt = await checkPackage(compiler, request, {}, canonical(row[route]));
    save(profile + ".json", receipt);
    const plan = planPackage(compiler, request);
    if(surface) assert.deepEqual(surface, plan.surface);
    surface = plan.surface;
}
const base = compileCopiedJvmGraphPackageModel(surface);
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
const methods = meta("component").methods;
assert.deepEqual(methods.map(m => [m.tag, m.type, m.shape]), [
	[1, 36, "checked"], [2, 47, "tree"], [3, 49, "entries"], [4, 42, "nested"]
	, [5, 49, "entries"], [6, 49, "entries"], [7, 42, "nested"]
]);
assert.equal(new Set(methods.map(m => m.identity)).size, 7);
assert.deepEqual(methods.filter(m => m.operations.includes("lookup")).map(m => m.tag), [5, 6, 7]);
const graph = compileCopiedJvmGraphPackageModel(surface);
assert.deepEqual(graph.layout.roots.slice(0, 26), base.layout.roots);
assert.deepEqual(graph.layout.nodes, base.layout.nodes);
assert.equal(graph.layout.roots.length, 31);
const files = generateCopiedJvmGraphPackage(surface);
const release = JSON.parse(local("../native/evidence/" + route + "/release.json"));
assert.equal(meta("plan").metadata.identity, release.anchors.base);
assert.equal(graph.namespace, "org.leanbridge.probe");
const sizes = new Map(readFileSync(join(sdk,"metadata/sizes.txt"), "utf8").trim().split("\n")
    .map(line => line.split(" ")).map(([name, size, alignment]) => [name, [Number(size), Number(alignment)]]));
assert.equal(graph.layout.nodes.length, 53);
assert.equal(graph.layout.nodes[52].name, "probe_scalar_string_t");
const layouts = graph.layout.nodes.map(node => {
    const [size, alignment] = sizes.get(node.name);
    return "{" + size + "," + alignment + "}";
});
const java = "src/main/java/org/leanbridge/probe/";
const lib = name => JSON.stringify(release.files["lib/libvo_" + name + ".so"]);
const loader = local("GraphNative.java")
    .replace("@BASE@", release.anchors.base).replace("@COMPONENT@",release.anchors.views)
    .replace("@HASHES@", [JSON.stringify(release.anchors.runtime), lib("graph"),lib("copies"),lib("views")].join(", "))
    .replace("@FUNCTIONS@", graph.layout.roots.map(r => JSON.stringify(r.name + "_graph")).join(", "))
    .replace("@LAYOUTS@",layouts.join(", "));
for(const [name, original] of Object.entries(files)) {
    if(!name.startsWith("src/")) continue;
    let source = original;
    if(name === java + "_GraphNative.java") source = loader;
    if(name === java + "_GraphRuntime.java") {
        source = original.replace("case 5: throw new LeanBridgeException",
            'case 4: throw new LeanBridgeException(4, "Lean rejected the input", null);\n            case 5: throw new LeanBridgeException');
        assert.notEqual(source, original);
    }
    mkdirSync(join(work,dirname(name)),{recursive:true});
    save(name, source);
}
save(java+"Views.java",local("Views.java"));
save("src/main/kotlin/org/leanbridge/probe/Live.kt",local("Live.kt"));
save("methods.json",canonical({ methods, functions: graph.functions.map(f => f.publicName) }));
