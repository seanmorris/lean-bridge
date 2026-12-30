/**
 * Exercise only installed bytes in a separate, empty Linux consumer.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import * as dictionary from "../../m5/admit.mjs";
import { describe } from "../contract.mjs";
import { admitArchive, admitInstalled, policy } from "./admit.mjs";

const [route, copies, source, target, tsc] = process.argv.slice(2);
const approval = policy(route);
const { base, release, expected } = approval;
const cwd = resolve(target);
const file = name => join(cwd, name);
const roots = {
	runtime: file("node_modules/@vo/live-runtime")
	, node: file("node_modules/@vo/live-probe")
	, c: file("package")
};
const run = (command, args) => execFileSync(command, args, {
	cwd, encoding: "utf8", timeout: 120000
	, env: { PATH: "/usr/bin:/bin", HOME: cwd, TZ: "UTC", LC_ALL: "C", npm_config_update_notifier: "false" }
});
mkdirSync(cwd);
copyFileSync(join(copies, "node.tgz"), file("base.tgz"));
for(const profile of ["node-javascript", "node-typescript"])
	dictionary.admitArchive(base, file("base.tgz"), profile, route);
for(const name of ["runtime", "node", "c"])
{
	const archive = name + ".tgz";
	copyFileSync(join(source, archive), file(archive));
	admitArchive(release, name, file(archive));
}
writeFileSync(file("package.json"), '{"type":"module","private":true}');
const npm = ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", "--no-package-lock"];
run("npm", [...npm, "--cache", file("cache"), "./base.tgz"]);
const probe = file("node_modules/@vo/probe");
dictionary.admitInstalled(base, probe, "node-javascript", route);
const legacy = 'import * as p from "@vo/probe"; if("createViews" in p || p.tree({kind:"leaf",n:42n}).n!==42n) throw Error()';
run("node", ["--input-type=module", "-e", legacy]);
run("npm", [...npm, "--cache", file("cache"), "./runtime.tgz", "./node.tgz"]);
run("tar", ["-xzf", "c.tgz", "--no-same-owner"]);
for(const profile of ["node-javascript", "node-typescript"])
	dictionary.admitInstalled(base, probe, profile, route);
const meta = name => JSON.parse(readFileSync(join(probe, "metadata", name + ".json")));
assert.deepEqual(describe(base, meta("api.binding-ir.v5"), meta("dictionary")), expected);
admitInstalled(approval, roots);
const refused = [];
for(const [role, record] of Object.entries(release.archives))
{
	for(const name of Object.keys(record.inventory))
	{
		const path = join(roots[role], name), original = readFileSync(path);
		const changed = Buffer.from(original);
		changed[changed.length - 1] ^= 1;
		writeFileSync(path, changed);
		assert.throws(() => admitInstalled(approval, roots), /inventory/);
		writeFileSync(path, original);
		refused.push(role + "/" + name);
	}
}
for(const name of ["node", "c", "runtime"])
{
	const archive = name + ".tgz";
	assert.throws(() => admitArchive(release, name, file("base.tgz")), /archive/);
	refused.push("copy/" + archive);
}
const foreign = policy(route === "ordinary" ? "reviewed" : "ordinary");
assert.throws(() => admitInstalled(foreign, roots), /inventory/);
refused.push("foreign release");
admitInstalled(approval, roots);
run("node", ["--input-type=module", "-e", legacy]);
for(const name of ["consumer.c", "consumer.mjs", "consumer.mts", "bench.mjs"])
	copyFileSync(join(import.meta.dirname, name), file(name));
const cc = ["-std=c11", "-O1", "-Wall", "-Wextra", "-Werror", "-pedantic", "-pthread"];
run("cc", [...cc, "-Ipackage/include", "consumer.c", "package/lib/views.o", "-lm", "-ldl", "-lrt", "-o", "consumer"]);
mkdirSync(file("types"));
const compiler = ["--strict", "--skipLibCheck", "false", "--target", "ES2022", "--module", "NodeNext"];
const options = ["--moduleResolution", "NodeNext", "--lib", "ES2022,DOM", "--typeRoots", "types"];
run("node", [resolve(tsc), ...compiler, ...options, "--outDir", "compiled", "consumer.mts"]);
const results = [
	JSON.parse(run("./consumer", []))
	, JSON.parse(run("node", ["consumer.mjs"]))
	, JSON.parse(run("node", ["compiled/consumer.mjs"]))
];
assert.deepEqual(results.map(v => v.host), ["c", "js", "ts"]);
const record = {
	route, component: release.id, request: digest(canonical(expected))
	, copyBeforeAndAfter: true, refused, results
};
writeFileSync(file("results.json"), JSON.stringify(record, null, 2) + "\n");
console.log(route, JSON.stringify(results));
