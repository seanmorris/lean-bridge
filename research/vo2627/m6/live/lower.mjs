/**
 * Run only after a new M5 build in an empty producer root. Require the
 * independently approved release, inventory and exact request bytes.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { admitInstalled } from "../../m5/admit.mjs";
import { describe } from "../contract.mjs";
import { generate } from "./generate.mjs";

const [route, cwd] = process.argv.slice(2);
const local = name => readFileSync(join(import.meta.dirname, name), "utf8");
const read = name => readFileSync(join(cwd, name), "utf8");
const save = (name, data) => writeFileSync(join(cwd, name), data);
const base = JSON.parse(local("../../m5/evidence/" + route + "/release.json"));
assert.equal(read("../" + route + "-base/release.json"), canonical(base));
admitInstalled(base, join(cwd, "node/package"), "node-javascript", route);
admitInstalled(base, join(cwd, "c/package"), "c", route);
const meta = key => JSON.parse(read("node/package/metadata/" + key + ".json"));
const request = describe(base, meta("api.binding-ir.v5"), meta("dictionary"));
const layout = meta("layout"), table = meta("table");
const { contract } = base.bundle;
assert.equal(digest(read("Bindings.lean")), contract.leanSource);
assert.equal(digest(read("native.c")), contract.adapter);
assert.equal(digest(read("dispatch.inc")), base.bundle.dispatch);
assert.equal(read("bridge.c"), local("../../m4/bridge.c"));
for(const name of ["probe-graph-types.h", "probe-graph.h", "probe.h"])
	assert.equal(read(name), read("c/package/include/" + name));
const model = generate(request, layout, table, read("native.c"));
const source = read("Bindings.lean") + "\n" + local("Values.lean.in") + "\n" + model.lean;
const component = {
	version: 1, request: digest(canonical(request)), lean: digest(source)
	, owner: digest(local("owners.c")), dispatch: digest(model.c)
	, header: digest(local("views.h.in")), methods: model.methods
};
const reviewed = JSON.parse(local("../evidence/protocol.json")).identities;
assert.ok(["ordinary", "reviewed"].includes(route));
assert.equal(component.request, reviewed[Number(route === "reviewed")]);
const id = digest(canonical(component));
save("Live.lean", source);
save("sites.inc", model.c);
save("views.h", local("views.h.in").replace("@COMPONENT@", id));
save("owner-bridge.c", read("bridge.c").replaceAll("initialize_Bindings", "initialize_Live") + "\n" + local("owners.c"));
save("request.json", canonical(request));
save("component.json", canonical(component));

{
	const dispatch = read("dispatch.inc").split("static uint32_t dispatch(");
	assert.equal(dispatch.length, 2);
	const codec = Array.from(model.adapters, ([key, [type, , slot]]) =>
		"CODEC(" + key + "," + type + "," + slot + ")");
	save("codec.inc", dispatch[0] + "\n" + codec.join("\n") + "\n");
	const pipe = local("../../m4/pipe.c").split('#include "dispatch.inc"')[0];
	const prefix = pipe.slice(0, pipe.indexOf("static void write_data"));
	const rest = pipe.slice(pipe.indexOf("static uint32_t get_word"));
	save("wire.inc", prefix + `
static unsigned char output[CAP];
static void write_data(const void *data, size_t size) {
  if (size > response) exit(4);
  if (size) memcpy(output + CAP - response, data, size);
  response -= size;
}
` + rest);
	save("runner.c", local("runner.c"));
}
execFileSync("bash", [join(import.meta.dirname, "compile.sh")], { cwd, timeout: 180000, stdio: "inherit" });
console.log(route, "compiled", id);
