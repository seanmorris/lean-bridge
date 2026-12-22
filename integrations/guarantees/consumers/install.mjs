/** @file Verify handoffs, then install each pair into its own offline consumer. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { sha256 } from "../../../src/capsule/node.mjs";
import { buildComponentNpmPackages } from "../../../src/release/component-npm-package.mjs";
import { verifyComponentPackageReceipt } from "../../../src/release/component-package-receipt.mjs";
import { buildOwnedJavaScriptNpmPackages } from "../../../src/release/owned-javascript-npm-package.mjs";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";

const digest = async path => sha256(await readFile(path));
const checkFiles = async (source, installed) => {
	const paths = await readdir(source, { recursive: true, withFileTypes: true });
	for(const entry of paths)
	{
		if(entry.isDirectory()) continue;
		assert.ok(entry.isFile());
		const path = join(entry.parentPath, entry.name);
		assert.equal(await digest(join(installed, path.slice(source.length + 1))), await digest(path), path);
	}
};
const root = resolve(process.argv[2]), runtimeRoot = resolve(process.argv[3]);
const evidence = [];
let runtimeSha256;
for(const route of ["ordinary", "reviewed"])
{
	for(const name of ["intervals", "callbacksubtypes", "borrow", "transfer"])
	{
		const base = join(root, route, name), release = join(base, "release");
		const outputRoot = join(base, "handoff"), cwd = join(base, "install");
		const owned = name === "borrow" || name === "transfer";
		const coordinate = owned ? "@owned/" + name : name;
		const options = { runtimeRoot, outputRoot };
		const archives = owned
			? await buildOwnedJavaScriptNpmPackages({ ...options, componentRoot: join(release, "javascript-wasm/component") })
			: await buildComponentNpmPackages({ ...options, bundleRoot: join(release, "bundle") });
		const receiptPath = join(outputRoot, owned ? "package-set-receipt.json" : "component-package-receipt.json");
		if(owned) await readVerifiedPackageSetReceipt({ receiptPath });
		else await verifyComponentPackageReceipt({ receiptPath });
		const { componentArchive, runtimeArchive } = archives;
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
		await checkFiles(join(outputRoot, "runtime/package"), join(modules, "@lean-bridge/runtime"));
		await checkFiles(join(outputRoot, "component/package"), installed);
		const pkg = JSON.parse(await readFile(join(installed, "package.json"), "utf8"));
		assert.equal(pkg.name, coordinate);
		for(const entry of [".", "./checked"])
		{
			const { types, import: module } = pkg.exports[entry];
			assert.ok(types.endsWith(".d.ts") && module.endsWith(".mjs"));
		}
		evidence.push({ route, coordinate, version: pkg.version
			, componentSha256: await digest(componentArchive)
			, receiptSha256: await digest(receiptPath)
			, checkedSha256: await digest(join(installed, "checked.d.ts")) });
		console.log("Installed", route, coordinate);
	}
}
await writeFile(join(root, "install.json"), JSON.stringify({ runtimeSha256, evidence }, null, 2) + "\n");
