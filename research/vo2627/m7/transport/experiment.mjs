/**
 * Specialize a private Node converter beside an authenticated M4 install.
 * Never write into a released archive or reuse its receipt for altered code.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SourceTextModule } from "node:vm";
import { pathToFileURL } from "node:url";
import { canonical, digest } from "../../m3/common.mjs";
import { admitArchive, admitInstalled } from "../../m4/admit.mjs";
import { generate, instrument, negotiate, plan } from "./projection.mjs";
import { compare } from "./pairs.mjs";

const [route, packages, scratch, output, batch] = process.argv.slice(2);
const dir = resolve(scratch, route);
mkdirSync(dir);
const read = name => readFileSync(new URL(name, import.meta.url));
const pin = JSON.parse(read("../../m4/evidence/" + route + "/release.json"));
const archive = resolve(packages, route + "1/node.tgz");
const run = (cmd, args, cwd) => execFileSync(cmd, args, {
	cwd, timeout: 120000, encoding: "utf8"
	, env: { HOME: dir, PATH: "/usr/bin:/bin", LC_ALL: "C", TZ: "UTC" }
});
admitArchive(pin, archive, "node-javascript", route);
run("tar", ["--no-same-owner", "-xzf", archive], dir);
const source = join(dir, "package");
admitInstalled(pin, source, "node-javascript", route);
const file = name => readFileSync(join(source, name));
const json = name => JSON.parse(file("metadata/" + name + ".json"));
const input = {
	ir: json("api.binding-ir.v5"), layout: json("layout")
	, table: json("table"), bundle: json("bundle")
};
const original = file("internal/runtime.mjs").toString();
const hash = value => digest(canonical(value));
const sourceFiles = ["package.json", "index.mjs", "index.d.ts"
	, "internal/runner", "internal/validators.mjs", "internal/table.json"];
assert.ok(["first", "second"].includes(batch));
const modes = batch === "first" ? ["preserved", "projected"] : ["projected", "preserved"];
const receipts = {}, timings = {}, installed = {};
const refused = [];
const time = fn => {
	const start = process.hrtime.bigint();
	fn();
	return Number(process.hrtime.bigint() - start);
};
for(const mode of modes)
{
	const root = join(dir, mode), pkg = join(root, "node_modules/@vo/probe");
	const physical = plan(input, mode);
	const code = generate(original, physical), meter = instrument(code);
	const planNs = [], compileNs = [];
	for(let i = 0; i < 11; ++i)
	{
		planNs.push(time(() => generate(original, plan(input, mode))));
		compileNs.push(time(() => new SourceTextModule(code)));
	}
	timings[mode] = { planNs, compileNs };
	const inventory = Object.fromEntries(sourceFiles.map(f => [f, digest(file(f))]));
	inventory["internal/runtime.mjs"] = digest(code);
	inventory["internal/meter.mjs"] = digest(meter);
	const expected = { ...physical, inventory };
	mkdirSync(join(pkg, "internal"), { recursive: true });
	for(const f of sourceFiles) copyFileSync(join(source, f), join(pkg, f));
	writeFileSync(join(pkg, "internal/runtime.mjs"), code);
	writeFileSync(join(pkg, "internal/meter.mjs"), meter);
	writeFileSync(join(pkg, "experiment.json"), canonical(expected));
	const physicalReceipt = JSON.parse(readFileSync(join(pkg, "experiment.json")));
	negotiate(expected, physicalReceipt);
	for(const [f, sha] of Object.entries(inventory)) assert.equal(digest(readFileSync(join(pkg, f))), sha);
	for(const [label, mutate] of Object.entries({
		version: p => ++p.version, transport: p => p.frame.transport += "-changed"
		, frame: p => ++p.frame.version, layout: p => p.layout = p.table
		, component: p => p.component = p.layout, depth: p => ++p.frame.depth
		, code: p => p.inventory["internal/runtime.mjs"] = "unapproved"
		, projection: p => p.sites = { invalid: {} }
	})){
		const wrong = structuredClone(expected);
		mutate(wrong);
		assert.throws(() => negotiate(expected, wrong), /unknown|unsupported|identity/);
		refused.push(mode + "/" + label);
	}
	writeFileSync(join(root, "consumer.mjs"), read("../../m4/consumer.mjs"));
	const check = JSON.parse(run(process.execPath, ["consumer.mjs"], root));
	assert.equal(check.checks, 821);
	assert.equal(check.rejected, 89);
	const load = name => import(pathToFileURL(join(pkg, name)));
	const api = await load("index.mjs");
	const measured = (await load("internal/meter.mjs")).runtime;
	installed[mode] = { api, measured };
	receipts[mode] = { physical: expected, digest: hash(expected), check, runtimeBytes: Buffer.byteLength(code) };
}
admitInstalled(pin, source, "node-javascript", route);
assert.notEqual(receipts.preserved.digest, receipts.projected.digest);
const evidence = compare(installed, input.table, modes);
writeFileSync(output, JSON.stringify({ route, batch, node: process.version, receipts, timings, refused, ...evidence }, null, 2) + "\n");
console.log(route, evidence.cases.length, "paired cases", refused.length, "invalid receipts refused");
