/** @file Assemble the adapter and check an offline consumer against two verified handoffs. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readVerifiedPackageSetReceipt } from "../../../src/release/package-set-receipt.mjs";

const inputs = process.argv.slice(2);
const slugs = ["topological-sort", "tarjan"];
assert.equal(inputs.length, 2, "Supply the topological-sort and Tarjan npm feed directories, in order");
const archives = new Map();
const manifest = JSON.parse(await readFile(new URL("package.json", import.meta.url)));
for(const [i, slug] of slugs.entries())
{
	const feed = resolve(inputs[i]);
	const { receipt } = await readVerifiedPackageSetReceipt({ receiptPath: resolve(feed, "package-set-receipt.json") });
	assert.equal(receipt.component.name, slug);
	const name = "@lean-bridge/" + slug;
	assert.deepEqual(receipt.packages.map(pkg => pkg.name).sort(), ["@lean-bridge/runtime", name].sort());
	for(const pkg of receipt.packages)
	{
		if(pkg.name === name) assert.equal(pkg.version, manifest.dependencies[name]);
		assert.equal(pkg.artifacts.length, 1);
		const [file] = pkg.artifacts;
		if(archives.has(pkg.name)) assert.equal(file.sha256, archives.get(pkg.name).sha256, "Runtime mismatch");
		archives.set(pkg.name, { path: resolve(feed, file.path), sha256: file.sha256 });
	}
}

await mkdir("build/gallery", { recursive: true });
const work = await mkdtemp(resolve("build/gallery/dependencies-"));
const stage = resolve(work, "package");
const consumer = resolve(work, "consumer");
await mkdir(stage);
await mkdir(consumer);
for(const file of ["package.json", "index.d.ts", "README.md"])
	await copyFile(new URL(file, import.meta.url), resolve(stage, file));
await copyFile("LICENSE", resolve(stage, "LICENSE"));
await mkdir(resolve(stage, "shared"));
for(const file of ["shared/packed-words.mjs", "shared/package-loader.mjs"])
	await copyFile("demos/" + file, resolve(stage, file));
// Keep the browser adapters unchanged. Resolve the two lazy entry points
// through npm instead of including Pages' specialized runtime in the package.
for(const slug of slugs)
{
	const dir = resolve(stage, "lean-" + slug);
	await mkdir(resolve(dir, "runtime"), { recursive: true });
	await copyFile("demos/lean-" + slug + "/runtime.mjs", resolve(dir, "runtime.mjs"));
	await writeFile(resolve(dir, "runtime/lean-" + slug + ".mjs"), `export * from "@lean-bridge/${slug}";\n`);
}
await copyFile("demos/lean-topological-sort/graph.mjs", resolve(stage, "lean-topological-sort/graph.mjs"));
const [packed] = JSON.parse(execFileSync("npm", ["pack", "--offline", "--ignore-scripts", "--json", "--pack-destination", work],
	{ cwd: stage }));
const files = [...Array.from(archives.values(), file => file.path), resolve(work, packed.filename)];
await writeFile(resolve(consumer, "package.json"), '{"private":true}\n');
execFileSync("npm", ["install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund", ...files], { cwd: consumer });
await copyFile(new URL("../dependency-check.mjs", import.meta.url), resolve(consumer, "check.mjs"));
const check = `
	import { analyzeDependencies } from "@lean-bridge/dependencies";
	import { checkDependencies } from "./check.mjs";
	await checkDependencies(analyzeDependencies);
`;
execFileSync(process.execPath, ["--input-type=module", "-e", check], { cwd: consumer, stdio: "inherit" });
console.log("Installed checks passed. Install these archives together:", ...files);
