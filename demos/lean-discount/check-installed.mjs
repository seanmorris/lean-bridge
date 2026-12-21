/** @file Verify local package receipts, install offline, and exercise the same orders. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { brickMathRepository, composerFileUrl } from "../../tests/helpers/brick-math.mjs";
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
for(const file of ["lean-toolchain", "lakefile.toml", "Discount.lean", "lean-bridge.exports.json"])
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
	assert.equal(result.component, "discount@1.0.0");
	evidence.builds.push({ ...result, packages: receipt.packages });
	for(const pkg of receipt.packages)
	{
		assert.equal(pkg.artifacts.length, 1);
		assert(!packages.has(pkg.name));
		packages.set(pkg.name, join(root, pkg.artifacts[0].path));
	}
}
assert.equal(packages.size, 4);
run("npm", [
	"install"
	, "--prefix"
	, work
	, "--ignore-scripts"
	, "--offline"
	, "--no-audit"
	, "--no-fund"
	, packages.get("@lean-bridge/runtime")
	, packages.get("@lean-gallery/discount")]);
await copyFile(join(demo, "example.mjs"), join(work, "example.mjs"));
run(process.execPath, ["example.mjs"]);
const api = await import(pathToFileURL(join(work, "node_modules/@lean-gallery/discount/index.mjs")));
const count = verifyVectors(api);
evidence.consumers.npm = { count, version: process.version, test: hash(await source("verify-vectors.mjs")) };

const wheel = packages.get("lean-gallery-discount");
run("python3", ["-m", "pip", "install", "--no-index", "--no-deps", "--target", work, wheel]);
const zip = packages.get("lean-gallery/discount");
const metadata = JSON.parse(run("unzip", ["-p", zip, "composer.json"]));
assert.equal(metadata.name, "lean-gallery/discount");
const feed = join(work, "feed");
await mkdir(feed);
const composer = {
	require: { [metadata.name]: metadata.version }
	, repositories: [
		{ type: "package", package: { ...metadata, dist: { type: "zip", url: composerFileUrl(zip) } } }
		, await brickMathRepository(feed)
		, { "packagist.org": false }
	]
};
await writeFile(join(work, "composer.json"), JSON.stringify(composer));
run("composer", ["install", "--no-plugins", "--no-scripts", "--no-interaction", "--no-progress"], {
	env: { ...process.env, COMPOSER_HOME: join(work, "composer-home"), COMPOSER_DISABLE_NETWORK: "1" }
});
for(const [lang, program, file, args] of [
	["Python", "python3", "consumer.py", ["-E", "-s"]]
	, ["PHP", "php", "consumer.php", ["-d", "ffi.enable=true"]]
]){
	await copyFile(join(demo, file), join(work, file));
	const output = run(program, [...args, file], { input: cases });
	assert.equal(output.trim(), lang + ": " + count + " orders passed");
	evidence.consumers[lang] = { count, version: run(program, ["--version"]).split("\n")[0], test: hash(await source(file)) };
}
await copyFile(join(demo, "checkout.py"), join(work, "checkout.py"));
const posted = run("python3", ["-E", "-s", "checkout.py"]).trim().split("\n");
assert.deepEqual(posted, ["924", "0", "0", "925"]);
evidence.backend = { source: hash(await source("checkout.py")), posted };
evidence.glibc = run("python3", ["-c", "import platform; print(*platform.libc_ver())"]).trim();
await writeFile(join(work, "installed.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log("Installed packages: npm, Composer, and PyPI passed", count, "orders each.");
