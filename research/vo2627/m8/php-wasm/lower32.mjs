/**
 * Lower the M4 and M5 fixture to the 32-bit copied graph. The arguments are
 * ROUTE, COMPILER_DIR and OUTPUT_DIR.
 *
 * COMPILER_DIR is the directory a native build of the fixture leaves behind
 * (m8/native/compile.sh ROOT ROUTE writes ROOT/compiler). It supplies the
 * fresh Lean extraction and the 64-bit files this script must reproduce.
 *
 * The research lowering in m4/lower.mjs calls the product generator without
 * a word size, so it always emits the 64-bit transport. This script builds
 * the same inputs, proves that by regenerating the recorded 64-bit files
 * byte for byte, and then asks the same generator for 32 bits.
 *
 * The M6 View sites are generated from the transport's text. The script
 * runs that generator on the 32-bit transport and requires the recorded
 * Lean source and C sites, which shows that neither depends on the width.
 *
 * The two headers that carry an identity get a new one. A 32-bit build is
 * another package, and a caller compiled for one must not open the other.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { generateNativeCopiedGraphAdapters } from "../../../../src/backends/c/native-graph-adapters.mjs";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";
import { companion } from "../../m5/lower.mjs";
import { authorize, project } from "../../m5/projection.mjs";
import { reviewed } from "../../m5/review.mjs";
import { generate } from "../../m6/live/generate.mjs";

const [route, from, to] = process.argv.slice(2);
assert.ok(["ordinary", "reviewed"].includes(route), "ROUTE is ordinary or reviewed");
const cwd = resolve(from), out = resolve(to);
const here = import.meta.dirname;
const read = name => readFileSync(join(cwd, name), "utf8");
const compiler = { bytes: readFileSync(join(cwd, "compiler.json")), inputs: JSON.parse(read("inputs.json")) };
const selection = route === "ordinary" ? { route } : { route, review: encode(independentReview()) };
const { surface } = planPackage(compiler, { ...selection, profile: "node-javascript" });
const ir = JSON.parse(readFileSync(join(here, "../../m3/evidence/api.binding-ir.v5.json"), "utf8"));
const facts = JSON.parse(execFileSync("lean", ["Inspect.lean"], {
	cwd, encoding: "utf8", timeout: 90000
	, env: { ...process.env, LEAN_PATH: cwd, LEAN_SRC_PATH: cwd }
}));
const projection = project(ir, facts);
if(route === "reviewed") authorize(projection, canonical(reviewed));
const model = companion(ir, surface, projection);

// The surface with the five dictionary operations, as m5/lower.mjs extends it.
const physical = structuredClone(surface);
for(const { binding, field } of projection.sites.filter(site => site.direction === "parameters[0]"))
{
	const base = field ? "lean:Probe.Nested.nested" : "lean:Probe.entries";
	const signature = surface.declarations.find(declaration => declaration.id === base);
	physical.declarations.push({
		...signature
		, id: "lean:" + binding
		, name: binding.split(".")[1]
		, overloadKey: binding
		, source: { ...signature.source, declaration: binding }
	});
}
const generated = wordBits => {
	const graph = generateNativeCopiedGraphAdapters(physical, model.layout.abi, { wordBits });
	return {
		"probe-graph.h": graph.header, "probe-graph-types.h": graph.typesHeader
		, "native.c": graph.source + "\n", layout: graph.layout
	};
};
// The admission guard m5/build.mjs adds to each of the 31 entry points.
const guarded = source => {
	const result = source.replace(/^uint32_t probe_\w+_graph\(.+\) \{$/gmu, "$&\n  if (admitted != 1) return 5;");
	assert.equal(result.split("if (admitted != 1)").length - 1, 31);
	return result;
};

// Control: at 64 bits these inputs give the files the native build recorded.
const wide = generated(64);
for(const name of ["probe-graph.h", "probe-graph-types.h"]) assert.equal(wide[name], read(name), name);
assert.equal(guarded(wide["native.c"]), read("native.c"), "native.c");
assert.equal(digest(canonical({ abi: model.layout.abi, graph: wide.layout })), model.digest);

const narrow = generated(32);
const native = guarded(narrow["native.c"]);

// The View sites and their Lean source, generated from the 32-bit transport.
const meta = key => JSON.parse(read("node/package/metadata/" + key + ".json"));
const sites = generate(JSON.parse(read("request.json")), meta("layout"), meta("table"), native);
assert.equal(sites.c, read("sites.inc"), "sites.inc");
assert.ok(read("Live.lean").endsWith("\n" + sites.lean), "Live.lean");

// New identities: the 64-bit one, the width, and the transport that differs.
const renamed = (name, macro) => {
	const text = read(name), [, base] = text.match(new RegExp("^#define " + macro + ' "([0-9a-f]{64})"$', "mu"));
	const identity = digest(canonical({ base, wordBits: 32, adapter: digest(native) }));
	return [text.replace(base, identity), base, identity];
};
const [probe, probeBase, probeIdentity] = renamed("probe.h", "PROBE_ID");
const [views, viewsBase, viewsIdentity] = renamed("views.h", "VO_COMPONENT");

mkdirSync(out);
const files = {
	"probe-graph.h": narrow["probe-graph.h"]
	, "probe-graph-types.h": narrow["probe-graph-types.h"]
	, "native.c": native
	, "probe.h": probe
	, "views.h": views
	, "layout.json": canonical({ abi: model.layout.abi, graph: narrow.layout })
};
for(const [name, data] of Object.entries(files)) writeFileSync(join(out, name), data);
const changed = Object.keys(wide).filter(name => name !== "layout" && wide[name] !== narrow[name]);
const identities = {
	PROBE_ID: { from: probeBase, to: probeIdentity }
	, VO_COMPONENT: { from: viewsBase, to: viewsIdentity }
};
const digests = Object.entries(files).map(([name, data]) => [name, digest(data)]);
console.log(JSON.stringify({
	route
	, wordBits: 32
	, operations: 31
	, nodes: narrow.layout.nodes.length
	, sites: sites.methods.length
	, differsFrom64: changed
	, identities
	, files: Object.fromEntries(digests)
}));
