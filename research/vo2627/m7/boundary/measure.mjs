/**
 * Install one admitted M4 package pair in an empty consumer and record where
 * its C and Node callers find the limits. Admission is M4's own, unchanged,
 * so this must run under the Node executable the release record names.
 *
 * The four arguments are the route, the release directory, the target and
 * the pin. The route is ordinary or reviewed, the release directory holds
 * c.tgz and node.tgz, the target is a directory to create, and the pin is
 * the approved release record.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { admitArchive, admitInstalled } from "../../m4/admit.mjs";

const [route, release, target, pin] = process.argv.slice(2);
const cwd = resolve(target);
const trusted = JSON.parse(readFileSync(pin));
const env = {
	PATH: `${dirname(process.execPath)}:/usr/bin:/bin`
	, HOME: cwd
	, LC_ALL: "C"
	, TZ: "UTC"
	, npm_config_update_notifier: "false"
};
const run = (program, args) => execFileSync(program, args, {
	cwd, encoding: "utf8", timeout: 900000, maxBuffer: 1 << 26, env
});
const json = (program, args) => JSON.parse(run(program, args));
mkdirSync(cwd);
const file = name => join(cwd, name);
const nodeRoot = file("node_modules/@vo/probe");

for(const host of ["c", "node"])
{
	copyFileSync(join(release, host + ".tgz"), file(host + ".tgz"));
	for(const profile of host === "c" ? ["c"] : ["node-javascript", "node-typescript"])
		admitArchive(trusted, file(host + ".tgz"), profile, route);
}
writeFileSync(file("package.json"), '{"private":true,"type":"module"}');
for(const name of ["boundary.c", "boundary.mjs"]) copyFileSync(join(import.meta.dirname, name), file(name));
run("tar", ["-xzf", file("c.tgz"), "--no-same-owner"]);
run("npm", ["install"
	, "--offline"
	, "--ignore-scripts"
	, "--no-audit"
	, "--no-fund"
	, "--no-package-lock", "--cache", file("cache"), "./node.tgz"]);
const admitted = () => [
	admitInstalled(trusted, file("package"), "c", route)
	, admitInstalled(trusted, nodeRoot, "node-javascript", route)
	, admitInstalled(trusted, nodeRoot, "node-typescript", route)
];
const signatures = admitted();
assert.equal(new Set(signatures).size, 1);
run("cc", ["-std=c11"
	, "-O1"
	, "-Wall"
	, "-Wextra"
	, "-Werror"
	, "-pedantic"
	, "-Ipackage/include"
	, "boundary.c"
	, "package/lib/probe.o"
	, "-lm"
	, "-ldl"
	, "-lrt"
	, "-lpthread"
	, "-o"
	, "boundary"]);
const listing = () => readdirSync(cwd).sort();
const before = listing();

// Where each caller finds the limits. Both must find the same ones.
const c = json("./boundary", []);
const js = json(process.execPath, ["boundary.mjs"]);
assert.equal(c.live, 0);
const sizes = rows => rows.map(row => [row.operation, row.largest ?? row.accepted]);
assert.deepEqual(sizes(c.depth), sizes(js.depth));
assert.deepEqual(sizes(c.width), sizes(js.width));
assert.deepEqual(sizes(c.bytes), sizes(js.bytes.filter(row => row.unit !== "two-byte letters")));
assert.deepEqual(c.growth.map(row => row.resultLimbs), js.growth.map(row => row.resultLimbs));

// Stack use and timings. These are measurements of one run on one machine.
const stack = [];
for(const row of c.depth)
	for(const steps of new Set([0, row.largest]))
		stack.push(json("./boundary", ["stack", row.operation, String(steps)]));
for(const steps of [16, 32, 64, 100000]) stack.push(json("./boundary", ["stack", "tree", String(steps)]));
const naturals = [1024, 4096, 16384, 32768, 65536].map(limbs => json("./boundary", ["nat", String(limbs)]));
const pressure = { route, c: { stack, naturals }, js: json(process.execPath, ["boundary.mjs", "pressure"]) };

// Nothing is left behind: the installed bytes still pass admission and the
// consumer directory holds the same entries as before the first call.
assert.deepEqual(admitted(), signatures);
assert.deepEqual(listing(), before);

const write = (name, value) => writeFileSync(file(name), JSON.stringify(value, null, 2) + "\n");
write("boundary.json", { route, signature: signatures[0], c, js });
write("pressure.json", pressure);
console.log(route, JSON.stringify({
	depth: Object.fromEntries(sizes(c.depth))
	, width: Object.fromEntries(sizes(c.width))
	, checks: c.checks + js.checks
	, rejected: c.rejected + js.rejected
}));
