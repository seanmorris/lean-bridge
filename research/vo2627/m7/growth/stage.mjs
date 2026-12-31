/**
 * Build a separate test component with a new identity for result growth.
 * Only operate on fresh producer scratch after matching the M4 release.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { admitInstalled } from "../../m4/admit.mjs";

const [root, route] = process.argv.slice(2);
const cwd = join(root, "source-" + route);
const out = join(root, "test-" + route);
const bytes = file => readFileSync(new URL(file, import.meta.url));
const read = file => readFileSync(join(cwd, file));
const save = (name, data) => writeFileSync(join(cwd, name), data);
const pin = bytes("../../m4/evidence/" + route + "/release.json");
assert.deepEqual(readFileSync(join(root, route, "release.json")), pin);
const approved = JSON.parse(pin);
admitInstalled(approved, join(cwd, "c/package"), "c", route);
admitInstalled(approved, join(cwd, "node/package"), "node-javascript", route);
const { contract, identity } = approved.bundle;
const replace = (code, before, after) => {
	assert.equal(code.split(before).length, 2, before);
	return code.replace(before, () => after);
};
let program = read("Bindings.lean").toString();
assert.equal(digest(program), contract.leanSource);
assert.equal(digest(read("native.c")), contract.adapter);
program = replace(program, "import Cases", bytes("Grow.lean").toString());
for(const original of ["Probe.tree", "Probe.outline", "Probe.Nested.nested", "Cases.standard"])
{
	const name = original.split(".").at(-1);
	program = replace(program, "let result := _root_." + original + " arg0"
		, "let result := _root_.GrowthProbe." + name + " arg0");
}
const component = digest(canonical({ base: identity, source: digest(program), kind: "growth-test-v1" }));
save("Bindings.lean", program);
save("probe.h", replace(read("probe.h").toString(), identity, component));
execFileSync("bash", [join(import.meta.dirname, "../../m4/compile.sh")], { cwd, timeout: 180000 });
const table = replace(read("node/package/internal/table.json").toString(), identity, component);
const runtime = bytes("../../m4/runtime.mjs").toString()
	.replace("TABLE_SHA", digest(table)).replace("RUNNER_SHA", digest(read("runner")));
const files = {
	"probe.o": read("probe.o"), "probe.h": read("probe.h")
	, "probe-graph.h": read("probe-graph.h")
	, "probe-graph-types.h": read("probe-graph-types.h")
	, "index.mjs": read("node/package/index.mjs")
	, "internal/validators.mjs": read("node/package/internal/validators.mjs")
	, "internal/runner": read("runner"), "internal/table.json": table
	, "internal/runtime.mjs": runtime
	, "consumer.mjs": bytes("consumer.mjs"), "consumer.c": bytes("consumer.c")
};
mkdirSync(join(out, "internal"), { recursive: true });
const inventory = {};
for(const [name, data] of Object.entries(files))
{
	writeFileSync(join(out, name), data, { mode: name === "internal/runner" ? 0o755 : 0o644 });
	inventory[name] = digest(data);
}
writeFileSync(join(root, route + ".json"), canonical({ route, base: identity, component, inventory }));
