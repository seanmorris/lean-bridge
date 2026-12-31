/** @file Derive a component from the approved M3 sources and installed M5/M6 contracts. */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { canonical, digest } from "../../m3/common.mjs";
import { encode } from "../../m3/contract.mjs";
import { checkPackage, planPackage } from "../../m3/gate.mjs";
import { independentReview } from "../../m3/review.mjs";
import { compileCopiedWitGraphModel } from "../../../../src/backends/wit/copied-graph-model.mjs";
import { renderWitGraphHostHeader, renderWitGraphHostSource } from "../../../../src/backends/wit/copied-graph-host.mjs";
import { renderCopiedWitComponent } from "../../../../src/backends/wit/copied-component.mjs";

const [route, sdk, work] = process.argv.slice(2);
const local = path => readFileSync(join(import.meta.dirname, path), "utf8");
const save = (name, bytes) => writeFileSync(join(work, name), bytes);
const compiler = {
	bytes: local("../../m2/evidence/compiler.json")
	, inputs: JSON.parse(local("../../m2/evidence/inputs.json"))
};
const request = { profile: "wit-wasi", route };
if(route === "reviewed") request.review = encode(independentReview());
const row = JSON.parse(local("../../m3/evidence/receipts.json"))
	.find(r => r.selection === "default" && r[route].plan.generator.id === request.profile);
const receipt = await checkPackage(compiler, request, {}, canonical(row[route]));
save("route.json", receipt);
const { surface } = planPackage(compiler, request);
const base = compileCopiedWitGraphModel(surface);
assert.equal(digest(base.wat), row[route].outputs.wat);
assert.equal(digest(base.wit), row[route].outputs.wit);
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
const model = compileCopiedWitGraphModel(surface);
const { wire, layout, nodes } = model;
assert.equal(layout.roots.length, 31);
assert.deepEqual(layout.roots.slice(0,26), base.layout.roots);
assert.deepEqual(model.manifest.graph.nodes, base.manifest.graph.nodes);
// WIT names for the four root shapes already exist in the approved model.
// The three dictionary sites share their physical carriers with ordinary values.
const methods = meta("component").methods;
assert.deepEqual(methods.map(m => [m.tag, nodes[m.type].name]), [
	[1, "probe_checked_nat_t"], [2, "probe_tree_t"], [3, "probe_tree_entries_t"]
	, [4, "probe_nested_tree_t"], [5, "probe_tree_entries_t"]
	, [6, "probe_tree_entries_t"], [7, "probe_nested_tree_t"]
]);
const u32 = { scalarName: "uint32", wit: "u32", wat: "u32" };
const u64 = { scalarName: "uint64", wit: "u64", wat: "u64" };
const borrow = { resource: true, resourceIndex: 0, borrowed: true, wit: "borrow<view>", wat: "$borrow0" };
const own = { ...borrow, borrowed: false, wit: "own<view>", wat: "$own0" };
const text = nodes.find(n => n.name === "probe_scalar_string_t").valueCopy;
const graph = methods.map(m => nodes[m.type].valueCopy);
const views = [];
const add = (witName, params, resultCopy = own) => {
	const parameters = params.map((copy,index) => ({ copy, witName: "arg" + index }));
	views.push({ witName, parameters, resultCopy });
};
for(const { tag, name } of methods)
	add("view-" + name.replace(/[A-Z]/gu, c => "-" + c.toLowerCase()), [graph[tag - 1]]);
for(const { tag, name } of methods.slice(0, 4)) add("snapshot-" + name, [borrow], graph[tag - 1]);
add("retain-view", [borrow]);
add("pass-view", [borrow, u32]);
add("child", [borrow, u32]);
add("lookup", [borrow, text]);
add("replace-fields", [borrow, graph[0]]);
add("replace-element", [borrow, u32, borrow]);
add("replace-variant", [borrow, borrow]);
add("insert", [borrow, text, borrow]);
add("remove", [borrow, text]);
add("transfer", [own]);
add("take", [own]);
add("close-view", [own], u32);
add("visit", [borrow], u32);
add("inspect", [borrow], u64);

const types = Array.from(wire.wat.matchAll(/\(alias export \$host "([^"]+)" \(type \$public(\d+)\)\)/gu),
	m => ({ witName: m[1], index: Number(m[2]) }));
const body = wire.wat.split("  (type $api (instance\n")[1].split("\n  ))\n  (import ")[0];
const options = { surface: wire.surface
	, functions: wire.functions
	, types
	, typeBody: body
	, importName: wire.importName
	, exportName: wire.exportName
	, preserveTypes: true };
assert.equal(digest(renderCopiedWitComponent(options)), digest(wire.wat));
const extraWat = [
	'    (export "view" (type $resource0 (sub resource)))'
	, "    (type $borrow0 (borrow $resource0))"
	, "    (type $own0 (own $resource0))"
	, ...views.map(f => `    (export "${f.witName}" (func ${f.parameters.map(a => `(param "${a.witName}" ${a.copy.wat})`).join(" ")} (result ${f.resultCopy.wat})))`)
];
let wat = renderCopiedWitComponent({ ...options
	, typeBody: [body, ...extraWat].join("\n")
	, resources: [{ index: 0, witName: "view" }]
	, functions: [...wire.functions, ...views] });
// Each store starts empty. Report one only if the canonical post-return hook
// actually restored both scratch markers. The host probes it before disposal.
const replace = (src, from, to) => {
	assert.equal(src.split(from).length, 2, from);
	return src.replace(from, () => to);
};
wat = replace(wat, "    (func $leave", `    (global $posts (mut i32) (i32.const 0))
    (func (export "check") (result i32)
      (if (result i32) (i32.and (i32.eqz (global.get $depth)) (i32.eq (global.get $heap) (i32.const 272)))
        (then (global.get $posts)) (else (i32.const -1))))
    (func $leave
      (global.set $posts (i32.add (global.get $posts) (i32.const 1)))`);
wat = replace(wat, "  (core module $forward", `  (alias core export $allocation "check" (core func $check))
  (func $post-count (result u32) (canon lift (core func $check)))
  (export "post-count" (func $post-count))
  (core module $forward`);
const signatures = views.map(f => `  ${f.witName}: func(${f.parameters.map(a => a.witName + ": " + a.copy.wit).join(", ")}) -> ${f.resultCopy.wit};`).join("\n");
const wit = wire.wit.replace("\n}\n\ninterface api", "\n  resource view;\n" + signatures + "\n}\n\ninterface api")
	.replace("  use native.{", "  use native.{view, ")
	.replace("\n}\n\nworld ", "\n" + signatures + "\n}\n\nworld ")
	.replace("  export api;", "  export api;\n  export post-count: func() -> u32;");
save("probe.wit", wit);
save("probe.wat", wat);
const tool = args => execFileSync("wasm-tools", args, { cwd: work });
tool(["parse", "probe.wat", "-o", "probe.wasm"]);
tool(["validate", "probe.wasm"]);
tool(["component", "wit", "probe.wit"]);
const decoded = tool(["component", "wit", "probe.wasm"]).toString();
for(const f of [...wire.functions,...views])
	assert.ok(decoded.includes("  " + f.witName + ": func("), f.witName);
save("decoded.wit", decoded);
save("model.json", canonical({ ...model.manifest, route, methods, dictionary
	, sourcePlan: digest(receipt)
	, binary: digest(readFileSync(join(work,"probe.wasm"))) }));
console.log(route, types.length, views.length, digest(wat));
tool(["component", "targets", "probe.wit", "probe.wasm"]);
const wasm = readFileSync(join(work, "probe.wasm"));
const header = renderWitGraphHostHeader(model);
const startHeader = header.indexOf("/* Add this package");
const stopHeader = header.indexOf("/* Call a WIT export");
assert.ok(stopHeader > startHeader && startHeader > 0);
const type = copy => nodes.find(n => n.valueCopy === copy);
const identifier = f => "wit_" + f.witName.replaceAll("-", "_");
const scalar = copy => copy === u32 || copy === u64;
const cType = copy => copy === u64 ? "uint64_t" : scalar(copy) ? "uint32_t" : copy.resource ? "vo_view" : type(copy).name;
const helpers = views.map((f,index) => {
	const takes = f.parameters[0].copy === own;
	const args = f.parameters.map(({ copy, witName }) => {
		if(copy === own) return "vo_view *" + witName;
		if(copy.resource || scalar(copy)) return cType(copy) + " " + witName;
		return "const " + cType(copy) + " *" + witName;
	});
	const output = f.resultCopy;
	const visit = f.witName === "visit";
	if(visit) args.push("void (*receive)(void *)", "void *user");
	if(!scalar(output) || f.witName === "inspect") args.push(cType(output) + " *out");
	const decl = `int ${identifier(f)}(probe_wasmtime *s, ${args.join(", ")})`;
	const check = [];
	if(takes) check.push("!arg0");
	if(output.resource) check.push("!out || out->runtime || out->slot || out->generation || out->seal");
	else if(!scalar(output)) check.push("!out || out->_bridge_owner || out->_bridge_release");
	else if(visit) check.push("!receive");
	else if(f.witName === "inspect") check.push("!out");
	const params = f.parameters.map(({copy,witName}, pos) => {
		if(copy.resource) return `  frame.input[${pos}] = ${copy === own ? "*" : ""}${witName};`;
		if(scalar(copy)) return `  args[${pos}] = (val){.kind=WASMTIME_COMPONENT_U32,.of.u32=${witName}};`;
		const convert = copy === text ? "lb_out_52(" + witName + ", &input.memory" : "lb_graph_encode_" + type(copy).index + "(" + witName + ", &input";
		return `  if (!${convert}, &args[${pos}])) { status = input.memory.failure ? input.memory.failure : VO_INVALID; goto done; }`;
	});
	const publish = output.resource ? "  *out = frame.pending;"
		: scalar(output) ? (f.witName === "inspect" ? "  *out = value.of.u64;" : "")
			: `  ${cType(output)} result = {0};
  if (!lb_graph_decode_${type(output).index}(&value, &input, &result)) {
    status = input.memory.failure ? input.memory.failure : VO_INVALID;
    goto done;
  }
  result._bridge_owner = input.memory.allocations;
  result._bridge_release = result._bridge_owner ? lb_graph_release : NULL;
  input.memory.allocations = NULL;
  *out = result;`;
	return { decl
	, code: `${decl} {
  if (!current(s)) return VO_STALE;
  if (s->busy) return VO_BUSY;
  if (${check.join(" || ")}) return VO_INVALID;
  call frame = {.session=s,.op=${index + 1}${visit ? ",.receive=receive,.user=user" : ""}};
  int status = 0;
  val args[3] = {0}, value = {0};
  lb_graph_scope input = SCOPE;
${params.join("\n")}
  wasmtime_error_t *err = invoke(&frame, "${f.witName}", args, ${f.parameters.length}, &value);
  if (err) {
    wasmtime_error_delete(err);
    status = frame.status ? frame.status : VO_INVALID;
    goto done;
  }
${takes ? "  *arg0 = (vo_view){0};" : ""}
${publish}
done:
  for (size_t i=0; i<3; ++i) wasmtime_component_val_delete(&args[i]);
  wasmtime_component_val_delete(&value);
  lb_scope_close(&input.memory);
  return status;
}` };
});
save("probe_wasmtime.h", (header.slice(0, startHeader) + header.slice(stopHeader))
	.replace('#include "probe-graph.h"', '#include "probe.h"\n#include "views.h"')
	+ local("public.h") + "\n" + helpers.map(h => h.decl + ";").join("\n") + "\n");
const generated = renderWitGraphHostSource(model, wasm)
	.replaceAll('"Native Lean graph call failed"', 'status==3 ? "Native allocation refused" : status==4 ? "Checked value refused" : "Native graph refused"')
	.replaceAll('"Invalid native graph input, allocation failure or conversion limit"', 'input.memory.failure==2 ? "Wire budget" : "Wire input"');
const from = match => {
	assert.equal(generated.split(match).length,2,match);
	return generated.indexOf(match);
};
const prelude = generated.slice(0,from("struct probe_wasmtime {"))
	.replace('#include "lean_bridge_native_runtime.h"', '#include "admission.h"');
const validation = generated.slice(from("  /* Check every referenced row"),from("  wasmtime_context_t *context = wasmtime_store_context(session->store);"));
const copied = generated.slice(from("wasmtime_error_t *probe_wasmtime_value_nested_box("));
const registration = wire.functions.map((f,index) => `  if (!err) err = bind_import(host, "${f.witName}", lb_call_${index}, NULL);`);
const shape = copy => copy === own ? "o" : copy === borrow ? "b" : "-";
const spec = views.map((f,index) => `  {"${f.witName}", "${f.parameters.map(p => shape(p.copy)).join("")}", ${index + 1}, ${f.resultCopy === own}},`);
const config = `#define IMPORT_NAME "${wire.importName}"
#define EXPORT_NAME "${wire.exportName}"
static operation ops[] = {
${spec.join("\n")}
};
static wasmtime_error_t *copies(wasmtime_component_linker_instance_t *host) {
  wasmtime_error_t *err = NULL;
${registration.join("\n")}
  return err;
}`;
save("host.c", [prelude, "#include \"session.h\"",config,local("session.c")
	, `wasmtime_error_t *probe_wasmtime_call(probe_wasmtime *session, const char *name,
    const val *args, size_t count, val *out) {
  if (!current(session) || session->busy || !name) return failure("Unavailable component session");
${validation}
  call frame = {.session=session};
  return invoke(&frame, name, args, count, out);
}`
	, copied, ...helpers.map(h => h.code)].join("\n"));
const shims = layout.roots.map(root => {
	const signature = root.parameters.map((id,i) => "const " + nodes.find(n => n.id === id).name + " *a" + i);
	signature.push(nodes.find(n => n.id === root.result).name + " *out");
	return `static inline uint32_t through_${root.name}(${signature.join(", ")}) {
  return checked_error(probe_wasmtime_value_${root.name.slice(6)}(session, ${root.parameters.map((_,i) => "a" + i).join(", ")}, out));
}
#define ${root.name}_graph through_${root.name}`;
});
save("redirect.h", shims.join("\n") + "\n");
