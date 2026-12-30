/**
 * No altered module is imported or linked. Only change disposable consumer
 * files and restore them before the final successful admission.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical } from "../m3/common.mjs";
import { admitArchive as copyArchive } from "../m4/admit.mjs";
import { admitArchive, admitInstalled } from "./admit.mjs";
import { authorize, project } from "./projection.mjs";

const [archives, installed, output] = process.argv.slice(2);
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const ir = read("../m3/evidence/api.binding-ir.v5.json");
const projection = project(ir, read("evidence/facts.json"));
const refused = [];
let dispatched = 0;
const reject = (label, gate, pattern) => {
	assert.throws(() => {
		gate();
		++dispatched;
	}, pattern, label);
	refused.push(label);
};
const mutate = (label, edit) => {
	const candidate = structuredClone(projection);
	edit(candidate);
	reject(label, () => authorize(projection, canonical(candidate)), /stale dictionary/);
};
for(const [field, value] of Object.entries({
	version: 2, bindingIr: 3, duplicates: "last", key: "Nat", ownership: "view"
	, order: "utf16", normalization: "NFC", missing: "null", capability: "edit"
}))
	mutate("policy/" + field, d => d[field] = value);
mutate("v4 authority", d => d.bindingIr = 4);
mutate("dropped direction", d => d.sites.pop());
mutate("extra site", d => d.sites.push(d.sites[0]));
mutate("ordinary record", d => d.sites[2].binding = "Probe.entries");
mutate("ordinary array", d => d.sites[2].head = "Array");
mutate("changed BEq", d => d.sites[0].instances[0] = "falseEq");
mutate("changed Hashable", d => d.sites[1].instances[1] = "constantHash");
mutate("lost universe", d => d.sites[0].instances[0][0][0][1] = "0");
for(const [key, replacement] of Object.entries({
	field: ".children", direction: "result", binding: "Probe.Nested.nested"
	, head: "Other.Entries", module: "Local", value: "Probe.Tree", site: "other"
	, carrierSite: "Probe.entries.result", backTo: null, valueId: "unrelated"
	, adapter: "LeanBridge.Dictionary.toPairs", wire: "Selected.Wire.hashTrees"
	, carrier: projection.sites[0].carrier
}))
	mutate("nested/" + key, d => d.sites[4][key] = replacement);
reject("noncanonical", () => authorize(projection, canonical(projection) + " "), /stale/);
for(const route of ["ordinary", "reviewed"])
{
	const release = read("evidence/" + route + "/release.json");
	const old = read("../m4/evidence/" + route + "/release.json");
	const other = route === "ordinary" ? "reviewed" : "ordinary";
	for(const host of ["node", "c"])
	{
		const tag = route + "/" + host + "/";
		const profile = host === "node" ? "node-javascript" : "c";
		const pkg = join(installed, route + "1", host === "node" ? "node_modules/@vo/probe" : "package");
		const archive = name => join(archives, name + "1", host + ".tgz");
		const check = () => admitInstalled(release, pkg, profile, route);
		const signature = check();
		reject(tag + "copy only", () => admitArchive(old, archive(route), profile, route), /dictionary version/);
		reject(tag + "old reader", () => copyArchive(old, archive(route), profile, route), /archive/);
		reject(tag + "swapped route", () => admitArchive(release, archive(other), profile, route), /archive/);
		reject(tag + "wrong profile", () => admitArchive(release, archive(route), "wasm", route), /profile/);
		const files = ["metadata/dictionary.json", "metadata/facts.json"
			, "metadata/api.binding-ir.v5.json", "receipt.json", "metadata/layout.json"
			, "metadata/bundle.json", "metadata/table.json"];
		if(route === "reviewed") files.push("metadata/dictionary-review.json", "metadata/review.json");
		if(host === "node") files.push("dictionary.mjs", "index.d.ts", "internal/runner");
		else files.push("include/probe-graph.h", "lib/probe.o");
		for(const name of files)
		{
			const path = join(pkg, name), original = readFileSync(path);
			const changed = Buffer.from(original);
			changed[changed.length - 1] ^= 1;
			writeFileSync(path, changed);
			try
			{ reject(tag + name, check, /Rejected/); }
			finally
			{ writeFileSync(path, original); }
		}
		assert.equal(check(), signature);
	}
}
assert.equal(dispatched, 0);
assert.equal(new Set(refused).size, refused.length);
writeFileSync(output, JSON.stringify({ dispatched, refused }, null, 2) + "\n");
console.log(refused.length, "controls rejected before dispatch");
