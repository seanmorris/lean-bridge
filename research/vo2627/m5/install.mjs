/**
 * Relocate, admit and exercise an offline package pair in an empty consumer.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { admitArchive, admitInstalled } from "./admit.mjs";

const [route, release, target, pin, tsc] = process.argv.slice(2);
const cwd = resolve(target);
const trusted = JSON.parse(readFileSync(pin));
const run = (program, args) => execFileSync(program, args, {
	cwd, encoding: "utf8", timeout: 180000
	, env: { PATH: "/usr/bin:/bin", HOME: cwd, LC_ALL: "C", TZ: "UTC", npm_config_update_notifier: "false" }
});
mkdirSync(cwd);
const file = name => join(cwd, name);
const archive = name => file(name + ".tgz");
const nodeRoot = file("node_modules/@vo/probe");
for(const host of ["c", "node"])
{
	copyFileSync(join(release, host + ".tgz"), archive(host));
	for(const profile of host === "c" ? ["c"] : ["node-javascript", "node-typescript"])
		admitArchive(trusted, archive(host), profile, route);
}
writeFileSync(file("package.json"), '{"private":true,"type":"module"}');
for(const name of ["consumer.c", "consumer.mjs", "consumer.mts"])
	copyFileSync(join(import.meta.dirname, name), file(name));
run("tar", ["-xzf", archive("c"), "--no-same-owner"]);
run("npm", ["install"
	, "--offline"
	, "--ignore-scripts"
	, "--no-audit"
	, "--no-fund"
	, "--no-package-lock", "--cache", file("cache"), "./node.tgz"]);
const signatures = [
	admitInstalled(trusted, file("package"), "c", route)
	, admitInstalled(trusted, nodeRoot, "node-javascript", route)
	, admitInstalled(trusted, nodeRoot, "node-typescript", route)
];
assert.equal(new Set(signatures).size, 1);
run("cc", ["-std=c11"
	, "-O1"
	, "-Wall"
	, "-Wextra"
	, "-Werror"
	, "-pedantic"
	, "-Ipackage/include"
	, "consumer.c"
	, "package/lib/probe.o"
	, "-lm"
	, "-ldl"
	, "-lrt"
	, "-lpthread"
	, "-o"
	, "consumer"]);
mkdirSync(file("types"));
run("node", [resolve(tsc)
	, "--strict"
	, "--skipLibCheck"
	, "false"
	, "--target"
	, "ES2022"
	, "--module"
	, "NodeNext"
	, "--moduleResolution"
	, "NodeNext"
	, "--lib"
	, "ES2022,DOM"
	, "--typeRoots", "types", "--outDir", "compiled", "consumer.mts"]);
const results = [
	JSON.parse(run("./consumer", []))
	, JSON.parse(run("node", ["consumer.mjs"]))
	, JSON.parse(run("node", ["compiled/consumer.mjs"]))
];
assert.deepEqual(results.map(r => r.host), ["c", "js", "ts"]);
assert.equal(results[0].live, 0);
for(const row of results) assert.ok(row.checks > row.rejected && row.rejected > 0);
writeFileSync(file("results.json"), JSON.stringify({ route, signature: signatures[0], results }, null, 2) + "\n");
console.log(route, JSON.stringify(results));
