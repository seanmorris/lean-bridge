/**
 * Admit a relocated offline installation before client compilation or import.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { approveBase, companion, derive, evidence, inventory, read, roles, runtimeName } from "./package.mjs";
import { hash, project } from "./selection.mjs";

const authorize = (route, base, release, root) => {
	assert.equal(release.route, route);
	assert.equal(release.version, 1);
	for(const [role, input] of Object.entries(base))
	{
		const { files, ...entry } = release.inputs[role];
		assert.deepEqual(input, entry);
		assert.deepEqual(inventory(root(input.name)), files, "Wasm inventory");
	}
	assert.deepEqual(inventory(root(runtimeName)), release.archives.runtime.files, "runtime inventory");
	for(const role of roles)
	{
		const path = root(companion(role));
		const { offer, request, inventory: expected } = derive(route, role, root(base[role].name), base);
		const installed = inventory(path);
		assert.equal(hash(offer), release.approvals[role], "offer approval");
		assert.equal(offer.runtime, hash(release.archives.runtime.files));
		assert.deepEqual(installed, release.archives[role].files, "companion inventory");
		assert.deepEqual(installed, expected, "generator drift");
		assert.equal(offer.request, digest(readFileSync(join(path, "request.json"))));
		assert.deepEqual(request, read(join(path, "request.json")));
		assert.deepEqual(offer, read(join(path, "receipt.json")));
	}
};
const gate = (path, record) => assert.equal(digest(readFileSync(path)), record.sha256, "archive mismatch");
const [route, source, packages, target, tsc] = process.argv.slice(2);
const release = evidence(route, "release");
assert.equal(readFileSync(join(packages, "release.json"), "utf8"), canonical(release));
const base = approveBase(route, source);
const cwd = resolve(target);
const file = name => join(cwd, name);
const root = name => file(join("node_modules", name));
const run = (cmd, args) => execFileSync(cmd, args, {
	cwd, timeout: 120000, stdio: "inherit"
	, env: { PATH: "/usr/bin:/bin", HOME: cwd, npm_config_update_notifier: "false" }
});
mkdirSync(cwd);
writeFileSync(file("package.json"), '{"type":"module","private":true}');
const paths = [];
for(const [family, folder, rows] of [["base", source, base], ["view", packages, release.archives]])
{
	for(const [name, record] of Object.entries(rows))
	{
		const path = file(family + "-" + name + ".tgz");
		copyFileSync(join(folder, name + ".tgz"), path);
		gate(path, record);
		paths.push(path);
	}
}
const npm = ["install", "--offline", "--no-audit", "--ignore-scripts", "--no-fund", "--no-package-lock"];
run("npm", [...npm, "--cache", file("cache"), ...paths]);
const check = () => authorize(route, base, release, root);
check();
const denied = [];
const refuse = (label, fn) => {
	assert.throws(fn);
	denied.push(label);
};
for(const role of roles)
{
	refuse(role + "/base-as-companion", () => gate(file("base-" + role + ".tgz"), release.archives[role]));
	const ir = read(join(root(base[role].name), "metadata/compiler/binding-ir.json"));
	const borrow = ir.declarations.find(d => d.name === (role === "ticket" ? "primary" : "child"));
	const altered = change => {
		const copy = structuredClone(ir);
		change(copy, copy.declarations.find(d => d.name === borrow.name));
		return () => project(role, copy);
	};
	refuse(role + "/unknown-schema", altered(doc => { doc.schemaVersion = 5; }));
	refuse(role + "/direction", altered((_, d) => { d.parameters[0].ownership = "copy"; }));
	refuse(role + "/anchor", altered((_, d) => { d.result.lifetime.anchor = "foreign"; }));
	refuse(role + "/type", altered((_, d) => { d.parameters[0].type.id = "lean:Wrong"; }));
	refuse(role + "/missing-op", altered((doc, d) => { doc.declarations.splice(doc.declarations.indexOf(d), 1); }));
	const path = root(companion(role));
	for(const key of Object.keys(release.archives[role].files))
	{
		const item = join(path, key), saved = readFileSync(item);
		writeFileSync(item, Buffer.concat([saved, Buffer.from(" ")]));
		refuse(role + "/" + key, check);
		writeFileSync(item, saved);
	}
}
for(const name of [runtimeName, base.wasm.name, ...roles.map(companion)])
{
	const extra = join(root(name), "unexpected");
	writeFileSync(extra, "changed");
	refuse(name + "/extra", check);
	rmSync(extra);
}
refuse("foreign-route", () => authorize(route === "ordinary" ? "reviewed" : "ordinary", base, release, root));
check();
for(const name of ["consumer.mts", "page.mjs", "scenario.mjs", "react.mjs", "index.html", "ticket.mjs", "yaml.mjs"])
	copyFileSync(join(import.meta.dirname, name), file(name));
mkdirSync(file("types"));
const flags = ["--strict", "--skipLibCheck", "false", "--module", "NodeNext", "--target", "ES2022"];
run("node", [resolve(tsc), ...flags, "--lib", "ES2022,DOM", "--typeRoots", "types", "--outDir", "compiled", "consumer.mts"]);
run("node", ["compiled/consumer.mjs"]);
check();
writeFileSync(file("installed.json"), JSON.stringify({ route, approvals: release.approvals, denied }, null, 2) + "\n");
console.log(route, denied.length, "denied before import");
