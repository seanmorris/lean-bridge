/** @file Install one application per authoring route and fork timing and lifecycle checks. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { cpus, loadavg, release, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readVerifiedPackageSetReceipt } from "../../../../src/release/package-set-receipt.mjs";
import { ownedWasmControlOperations } from "../../../../src/abi/owned-wasm-control.mjs";
import { sha256 } from "../../../../src/capsule/node.mjs";

const root = resolve(process.argv[2]);
const versions = { node: process.version, v8: process.versions.v8 };
const report = {
	schemaVersion: 1, kind: "installed-validation", versions
	, system: { platform: process.platform, arch: process.arch, kernel: release()
		, cpu: cpus()[0].model, logicalCPUs: cpus().length, load: loadavg() }
	, sources: {}, routes: []
};
const files = ["run.mjs", "observe.mjs", "cases.mjs"];
for(const file of [...files, "benchmark.mjs"])
	report.sources[file] = sha256(await readFile(new URL(file, import.meta.url)));
const prepare = async (cwd, route, ownership) => {
	const coordinates = ["intervals", "callbacksubtypes", "@owned/" + ownership];
	const packages = new Map(), receipts = {};
	for(const coordinate of coordinates)
	{
		const path = join(root, route, coordinate.split("/").at(-1), "handoff");
		const receiptPath = join(path, "package-set-receipt.json");
		const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath });
		receipts[coordinate] = result.receiptSha256;
		assert.equal(receipt.packages.length, 2);
		for(const role of ["component", "runtime"])
		{
			const pkg = receipt.packages.find(p => p.role === role);
			assert.equal(pkg.name, role === "component" ? coordinate : "@lean-bridge/runtime");
			assert.equal(pkg.artifacts.length, 1);
			const [entry] = pkg.artifacts;
			if(packages.has(pkg.name)) assert.equal(packages.get(pkg.name).sha256, entry.sha256);
			else packages.set(pkg.name, { ...entry, path: join(path, entry.path) });
		}
	}
	await mkdir(cwd);
	await writeFile(join(cwd, "package.json"), '{"type":"module","private":true}\n');
	execFileSync("npm", [
		"install", "--prefix", cwd, "--cache", join(cwd, "cache")
		, "--offline", "--ignore-scripts", "--no-audit", "--no-fund"
		, ...[...packages.values()].map(row => row.path)
	], { cwd, env: { PATH: process.env.PATH, HOME: cwd, npm_config_update_notifier: "false" } });
	for(const file of files)
		await copyFile(new URL(file, import.meta.url), join(cwd, file));
	const archives = Array.from(packages, ([name, { bytes, sha256 }]) => ({ name, bytes, sha256 }));
	return { receipts, archives };
};

const staging = await mkdtemp(join(tmpdir(), "lean-validation-"));
const errors = [];
try
{
	for(const route of ["ordinary", "reviewed"])
	for(const ownership of ["borrow", "transfer"])
	try
	{
		const cwd = join(staging, route + "-" + ownership);
		const inputs = await prepare(cwd, route, ownership);
		const run = mode => JSON.parse(execFileSync(process.execPath, [
			"--expose-gc", "run.mjs", mode
			, String(ownedWasmControlOperations.dispatch), ownership
		], { cwd, env: {}, timeout: 180000, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }));
		const audit = run("audit");
		const timing = run("time");
		assert.deepEqual(Object.keys(audit.cases), Object.keys(timing.cases));
		report.routes.push({ route, ownership, ...inputs, audit, timing });
	}
	catch(error)
	{ errors.push(new Error(route + "/" + ownership, { cause: error })); }
}
finally
{ await rm(staging, { recursive: true, force: true }); }
if(errors.length) throw new AggregateError(errors, "Validation benchmark failed");
console.log(JSON.stringify(report));
