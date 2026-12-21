/** @file Verify local package receipts, install offline, and exercise the same policies. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { verifyVectors } from "./verify-vectors.mjs";

const demo = import.meta.dirname;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const source = file => readFile(join(demo, file));
const cases = await source("vectors.json");
const [jsRoot, nativeRoot] = process.argv.slice(2).map(path => resolve(path));
if(!nativeRoot) throw Error("Pass the npm and native build directories (each containing source/ and release/)");
const work = await mkdtemp(join(nativeRoot, "installed-"));
console.log(work);
const run = (program, args, options = {}) => execFileSync(program, args, {
	cwd: work, encoding: "utf8", ...options
});
const evidence = { schemaVersion: 1, source: {}, builds: [], consumers: {}, vectors: hash(cases) };
evidence.proof = JSON.parse(await source("runtime/proof-audit.json"));
for(const [file, record] of Object.entries(evidence.proof.sourceFiles))
	assert.equal(hash(await source(file)), record.sha256, file);
for(const file of ["lean-toolchain", "lakefile.toml", "Policy.lean", "lean-bridge.exports.json"])
{
	const bytes = await source(file);
	for(const root of [jsRoot, nativeRoot])
		assert.deepEqual(await readFile(join(root, "source", file)), bytes, file);
	evidence.source[file] = hash(bytes);
}
const packages = new Map();
for(const root of [join(jsRoot, "release/packages/npm"), join(nativeRoot, "release")])
{
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: join(root, "package-set-receipt.json") });
	assert.equal(result.component, "policy@1.0.0");
	evidence.builds.push({ ...result, packages: receipt.packages });
	for(const pkg of receipt.packages)
	{
		assert.equal(pkg.artifacts.length, 1);
		assert(!packages.has(pkg.name));
		packages.set(pkg.name, join(root, pkg.artifacts[0].path));
	}
}
assert.equal(packages.size, 3);
run("npm", [
	"install"
	, "--prefix"
	, work
	, "--ignore-scripts"
	, "--offline"
	, "--no-audit"
	, "--no-fund"
	, packages.get("@lean-bridge/runtime")
	, packages.get("@lean-gallery/policy")]);
await copyFile(join(demo, "example.mjs"), join(work, "example.mjs"));
run(process.execPath, ["example.mjs"]);
const api = await import(pathToFileURL(join(work, "node_modules/@lean-gallery/policy/index.mjs")));
const count = verifyVectors(api);
evidence.consumers.npm = { count, version: process.version, test: hash(await source("verify-vectors.mjs")) };

const wheel = packages.get("lean-gallery-policy");
run("python3", ["-m", "pip", "install", "--no-index", "--no-deps", "--target", work, wheel]);
await copyFile(join(demo, "consumer.py"), join(work, "consumer.py"));
const output = run("python3", ["-E", "-s", "consumer.py"], { input: cases });
assert.equal(output.trim(), "Python: " + count + " policies passed");
evidence.consumers.Python = {
	count
	, version: run("python3", ["--version"]).trim()
	, test: hash(await source("consumer.py"))
};
evidence.glibc = run("python3", ["-c", "import platform; print(*platform.libc_ver())"]).trim();
await writeFile(join(work, "installed.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log("Installed packages: npm and PyPI passed", count, "policies each.");
