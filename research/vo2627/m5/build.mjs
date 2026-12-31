/**
 * Build the dictionary companion from a fresh, pinned Lean extraction.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonical, digest } from "../m3/common.mjs";
import { encode } from "../m3/contract.mjs";
import { checkPackage, planPackage } from "../m3/gate.mjs";
import { runGenerator } from "../m3/generators.mjs";
import { independentReview } from "../m3/review.mjs";
import { authorize, project } from "./projection.mjs";
import { companion } from "./lower.mjs";
import { reviewed } from "./review.mjs";
import { transport } from "../m4/transport.mjs";

const route = process.argv[2], cwd = resolve(process.argv[3]), out = resolve(process.argv[4]);
assert.ok(["ordinary", "reviewed"].includes(route));
const local = name => readFileSync(join(import.meta.dirname, name), "utf8");
const read = name => readFileSync(join(cwd, name));
const run = (program, args) => execFileSync(program, args, { cwd, encoding: "utf8", timeout: 180000 });
const save = (name, data) => writeFileSync(join(cwd, name), data);
const hash = value => digest(canonical(value));
const compiler = { bytes: read("compiler.json"), inputs: JSON.parse(read("inputs.json")) };
const selection = route === "ordinary" ? { route } : { route, review: encode(independentReview()) };
const profiles = ["node-javascript", "node-typescript", "c"];
const receipts = JSON.parse(local("../m3/evidence/receipts.json"));
const plans = {};
for(const profile of profiles)
{
	const row = receipts.find(r => r.selection === "default" && r[route].plan.generator.id === profile);
	const saved = canonical(row[route]);
	const result = await checkPackage(compiler, { ...selection, profile }, {}, saved);
	assert.equal(digest(result), digest(saved));
	plans[profile] = JSON.parse(result);
}
const { surface, symbols } = planPackage(compiler, { ...selection, profile: "node-javascript" });
const ir = local("../m3/evidence/api.binding-ir.v5.json");
assert.equal(digest(ir), plans.c.plan.ir);
const inputFiles = ["Dictionaries.lean", "Inspect.lean", "Verify.lean", "Check.lean"];
const lean = (...args) => execFileSync("lean", args, {
	cwd, encoding: "utf8", timeout: 90000
	, env: { ...process.env, LEAN_PATH: cwd, LEAN_SRC_PATH: cwd }
});
for(const name of inputFiles)
{
	const from = ["Verify.lean", "Check.lean"].includes(name) ? "../../../integrations/dictionaries/" : "";
	save(name, local(from + name));
}
assert.equal(digest(read("Verify.lean")), "3d79186ef0c126ee3d279dc3d21852ae87537289556af486edfa5d2450b2354b");
assert.equal(digest(read("Check.lean")), "a7aad9f6ee3921a6589e00c2f8ac917b4665cbc62884b25310a7cde4ec9469b4");
for(const mod of ["Verify", "Dictionaries"]) assert.equal(lean("-o", mod + ".olean", mod + ".lean"), "");
assert.equal(lean("Check.lean"), "");
const facts = JSON.parse(lean("Inspect.lean"));
const projection = project(JSON.parse(ir), facts);
const review = route === "reviewed" ? canonical(reviewed) : null;
if(review) authorize(projection, review);
const model = companion(JSON.parse(ir), surface, projection);
const js = await runGenerator("node-javascript", surface, symbols);
const scheme = {
	version: 1, transport: "vo-closed-copy-v1", carrier: model.layout.abi.version
	, wordBits: 64, endian: "little", platform: "linux-x64"
	, depth: 128, nodes: 262144, bytes: 16777216
};
assert.equal(process.platform + "-" + process.arch, scheme.platform);
const fields = n => {
	const result = ["_bridge_owner", "_bridge_release"];
	if(n.kind === "option") result.push("has_value");
	if(n.kind === "variant") result.push("kind");
	if(n.element || n.kind === "primitive") result.push("data", "length");
	result.push(...n.fields.map(f => f.name));
	for(const c of n.cases) for(const f of c.fields) result.push("cases." + c.name + "." + f.name);
	return result;
};
const tool = program => digest(readFileSync(run("which", [program]).trim()));
const prefix = run("lean", ["--print-prefix"]).trim();
const pinned = name => digest(readFileSync(join(prefix, name)));
const libs = ["lean/libStd", "lean/libInit", "lean/libleanrt", "lean/libcadical"
	, "libc++"
	, "libc++abi"
	, "libunwind"
	, "libgmp"
	, "libuv"
	, "libssl"
	, "libcrypto"];
const stamps = {
	lean: compiler.inputs.compiler
	, node: tool("node")
	, cc: tool("cc")
	, ld: tool("ld")
	, strip: tool("strip"), leanc: pinned("bin/leanc"), clang: pinned("bin/clang")
	, header: pinned("include/lean/lean.h")
	, libraries: Object.fromEntries(libs.map(n => [n, pinned("lib/" + n + ".a")]))
};
for(const [name, data] of Object.entries(model.files)) save(name, data);
const native = model.files["native.c"].replace(/^uint32_t probe_\w+_graph\(.+\) \{$/gmu, "$&\n  if (admitted != 1) return 5;");
assert.equal(native.split("if (admitted != 1)").length - 1, 31);
save("native.c", native);
const measure = ['#include "probe-graph-types.h"', "#include <stdio.h>", "int main(void) {"];
for(const n of model.layout.graph.nodes)
{
	measure.push(`printf("${n.name} %zu %zu", sizeof(${n.name}), _Alignof(${n.name}));`);
	for(const f of fields(n)) measure.push(`printf(" ${f}=%zu", offsetof(${n.name}, ${f}));`);
	measure.push("puts(\"\");");
}
save("measure.c", [...measure, "return 0;", "}", ""].join("\n"));
run("cc", ["-std=c11", "-Wall", "-Werror", "measure.c", "-o", "measure"]);
const sizes = run("./measure", []);
const source = Object.fromEntries(["../m4/lower.mjs"
	, "../m4/transport.mjs"
	, "../m4/bridge.c"
	, "../m4/pipe.c"
	, "compile.sh"
	, "../m4/runtime.mjs"
	, "build.mjs"
	, "Dictionaries.lean"
	, "Inspect.lean"
	, "projection.mjs", "lower.mjs", "review.mjs", "host.mjs", "host.d.ts.in"]
	.map(file => [file, digest(local(file))]));
const dictionary = {
	version: 1
	, capability: "dictionary-copy"
	, projection: hash(projection)
	, facts: hash(facts)
	, review: review && digest(review)
	, verify: digest(read("Verify.lean"))
	, checks: digest(read("Check.lean"))
	, module: digest(read("Dictionaries.olean"))
	, signature: hash({ projection, js: digest(local("host.d.ts.in")), c: digest(read("probe-graph.h")) })
};
const contract = {
	dictionary
	, route
	, scheme
	, capability: "copied-values"
	, compiler: compiler.inputs
	, stamps
	, source
	, ir: digest(ir), review: plans.c.plan.review, bindings: plans.c.plan.bindings
	, signature: plans.c.plan.surface, layout: model.digest, sizes: digest(sizes)
	, plans: hash(plans)
	, leanSource: digest(read("Bindings.lean"))
	, adapter: digest(read("native.c"))
};
const identity = hash(contract);
const wire = transport(model.layout.graph, identity);
const table = canonical(wire.table);
save("dispatch.inc", wire.dispatch);
save("probe.h", wire.header);
for(const f of ["pipe.c", "bridge.c"]) save(f, local("../m4/" + f));
run("bash", [join(import.meta.dirname, "compile.sh")]);
const bundle = {
	version: 1
	, contract
	, identity
	, table: digest(table)
	, dispatch: digest(wire.dispatch)
	, runtime: { node: digest(read("runner")), c: digest(read("probe.o")) }
};
const runtime = local("../m4/runtime.mjs")
	.replace("TABLE_SHA", bundle.table).replace("RUNNER_SHA", bundle.runtime.node);
const metadata = {
	"dictionary.json": canonical(projection), "facts.json": canonical(facts)
	, "bundle.json": canonical(bundle), "plans.json": canonical(plans)
	, "layout.json": canonical(model.layout), "table.json": table
	, "sizes.txt": sizes, "api.binding-ir.v5.json": ir
};
if(review) metadata["dictionary-review.json"] = review;
if(selection.review) metadata["review.json"] = selection.review;
const pkg = {
	name: "@vo/probe", version: "0.2.0", private: true, type: "module"
	, exports: { ".": { types: "./index.d.ts", import: "./index.mjs" } }
};
const archives = {};
mkdirSync(out);
for(const [host, files] of Object.entries({
	node: {
		"package.json": canonical(pkg)
		, "index.mjs": js["index.mjs"] + '\nexport * from "./dictionary.mjs";\n'
		, "dictionary.mjs": local("host.mjs")
		, "index.d.ts": js["index.d.ts"] + "\n" + local("host.d.ts.in")
		, "internal/validators.mjs": js["internal/validators.mjs"]
		, "internal/runtime.mjs": runtime, "internal/table.json": table
		, "internal/runner": read("runner")
	}
	, c: {
		"include/probe.h": wire.header, "include/probe-graph.h": read("probe-graph.h")
		, "include/probe-graph-types.h": read("probe-graph-types.h")
		, "lib/probe.o": read("probe.o")
	}
})){
	const inventory = {};
	for(const [name, bytes] of Object.entries(metadata)) files["metadata/" + name] = bytes;
	for(const [name, bytes] of Object.entries(files))
	{
		const path = join(cwd, host, "package", name);
		mkdirSync(join(path, ".."), { recursive: true });
		writeFileSync(path, bytes, { mode: name === "internal/runner" ? 0o755 : 0o644 });
		inventory[name] = digest(bytes);
	}
	const receipt = {
		version: 1, host, profiles: host === "c" ? ["c"] : profiles.slice(0, 2)
		, bundle: hash(bundle), identity, inventory
	};
	const path = join(out, host + ".tgz");
	save(host + "/package/receipt.json", canonical(receipt));
	run("tar", ["-C"
		, host
		, "--sort=name"
		, "--mtime=@0"
		, "--numeric-owner"
		, "--owner=0"
		, "--group=0"
		, "--mode=u+rwX,go+rX,go-w", "-czf", path, "package"]);
	archives[host] = { receipt: hash(receipt), sha256: digest(readFileSync(path)) };
}
writeFileSync(join(out, "release.json"), canonical({ version: 1, bundle, archives }));
writeFileSync(join(out, "sizes.txt"), sizes);
writeFileSync(join(out, "dictionary.json"), canonical(projection));
writeFileSync(join(out, "facts.json"), canonical(facts));
console.log(route, "verified builds", identity);
