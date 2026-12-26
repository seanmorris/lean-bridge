/** @file Verify handoffs, then install each pair into its own offline consumer. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { inspectHandler } from "../../../src/cli/inspect.mjs";
import { buildComponentNpmPackages } from "../../../src/release/component-npm-package.mjs";
import { verifyComponentPackageReceipt } from "../../../src/release/component-package-receipt.mjs";
import { buildOwnedJavaScriptNpmPackages } from "../../../src/release/owned-javascript-npm-package.mjs";
import { packageSetReceiptName, readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";
import { bridgeRevision } from "./fixture-source.mjs";
import { verifyNpmGate } from "./npm-gate.mjs";

const digest = async path => sha256(await readFile(path));
const gated = process.argv[3] === "--from-gates";
const revision = gated ? bridgeRevision() : null;
const prepared = gated || process.argv[3] === "--prepared";
const root = resolve(process.argv[2]);
const source = resolve(process.argv[prepared ? 4 : 3]);
const symbols = { intervals: "width", callbacksubtypes: "callHost", borrow: "retainTicket", transfer: "retainTicket" };
if(prepared) await mkdir(root);
const failures = [];
const evidence = [];
let runtimeSha256;

const installOne = async (route, name, symbol) => {
	const base = join(root, route, name), release = join(base, "release");
	const outputRoot = join(base, "handoff"), cwd = join(base, "install");
	const owned = name === "borrow" || name === "transfer";
	const coordinate = owned ? "@owned/" + name : name;
	const gate = gated ? await verifyNpmGate({ root: source, revision, route, name }) : null;
	if(prepared)
	{
		const dir = join(source, route, name, "release/packages/npm");
		const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: join(dir, packageSetReceiptName) });
		await mkdir(outputRoot, { recursive: true });
		const paths = [packageSetReceiptName, packageSetReceiptName + ".sha256"];
		if(!owned) paths.push("component-package-receipt.json");
		for(const pkg of receipt.packages)
		{
			assert.equal(pkg.artifacts.length, 1);
			assert.equal(pkg.target, "npm");
			for(const artifact of pkg.artifacts)
			{
				assert.match(artifact.path, /^[@A-Za-z0-9_.+-]+\.tgz$/u);
				paths.push(artifact.path);
			}
		}
		for(const file of paths)
		{
			const copy = join(outputRoot, file);
			await copyFile(join(dir, file), copy);
			if(gate) assert.equal(await digest(copy), gate.artifacts.get("packages/npm/" + file), file + " differs from the gate");
		}
	}
	else
	{
		const options = { runtimeRoot: source, outputRoot };
		if(owned) await buildOwnedJavaScriptNpmPackages({ ...options, componentRoot: join(release, "javascript-wasm/component") });
		else await buildComponentNpmPackages({ ...options, bundleRoot: join(release, "bundle") });
	}
	const set = join(outputRoot, packageSetReceiptName);
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: set });
	const receiptPath = owned ? set : join(outputRoot, "component-package-receipt.json");
	if(!owned) await verifyComponentPackageReceipt({ receiptPath });
	const archive = role => join(outputRoot, receipt.packages.find(p => p.role === role).artifacts[0].path);
	const componentArchive = archive("component"), runtimeArchive = archive("runtime");
	runtimeSha256 ??= await digest(runtimeArchive);
	assert.equal(await digest(runtimeArchive), runtimeSha256);
	await mkdir(cwd);
	await writeFile(join(cwd, "package.json"), '{"private":true,"type":"module"}\n');
	const args = ["install", "--prefix", cwd, "--offline"
		, "--ignore-scripts", "--no-audit", "--no-fund"
		, "--cache", join(cwd, "cache")
		, runtimeArchive, componentArchive];
	execFileSync("npm", args, { cwd, env: { PATH: process.env.PATH, HOME: cwd } });
	const client = join(base, "client");
	await rename(cwd, client);
	const modules = join(client, "node_modules"), installed = join(modules, coordinate);
	for(const path of new Set([set, receiptPath]))
	{
		const inspection = { packagePath: installed, receiptPath: path, symbol };
		const checked = await inspectHandler({ inspection });
		assert.equal(checked.status, "ok", JSON.stringify(checked.diagnostics));
		assert.equal(checked.result.package, coordinate);
	}
	const pkg = JSON.parse(await readFile(join(installed, "package.json"), "utf8"));
	assert.equal(pkg.name, coordinate);
	for(const entry of [".", "./checked"])
	{
		const { types, import: module } = pkg.exports[entry];
		assert.ok(types.endsWith(".d.ts") && module.endsWith(".mjs"));
	}
	evidence.push({ route, coordinate, version: pkg.version
		, ...gate ? { gate: gate.identity } : {}
		, componentSha256: await digest(componentArchive)
		, receiptSha256: await digest(receiptPath)
		, checkedSha256: await digest(join(installed, "checked.d.ts")) });
	console.log("Installed", route, coordinate);
};

for(const route of ["ordinary", "reviewed"])
{
	for(const [name, symbol] of Object.entries(symbols))
	{
		try
		{
			await installOne(route, name, symbol);
		}
		catch(error)
		{
			failures.push({ route, name, message: error.message });
		}
	}
}
assert.deepEqual(failures, []);
await writeFile(join(root, "install.json"), JSON.stringify({ runtimeSha256, evidence }, null, 2) + "\n");
