/**
 * Bundle the installed YAML package for the site, on the shared runtime the guides publish.
 *
 * Use: node demos/lean-yaml/bundle.mjs WORK [--views]
 * WORK holds the staged `source/` tree and the npm handoff in `release/packages/npm/`.
 *
 * @file
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "vite";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";

assert.ok(process.argv[2], "Use: node demos/lean-yaml/bundle.mjs WORK [--views]");
const work = resolve(process.argv[2]);
const views = process.argv[3] === "--views";
const target = views ? "lean-yaml-views" : "lean-yaml";
const name = views ? "@lean-bridge/yaml-views" : "@lean-bridge/yaml";
const guide = "site-smgen/constraints/bundle/";
const out = views ? "lean-yaml/views/" : target + "/runtime/";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/**
 * Give the runtime's digest a fallback where plain HTTP has no Web Crypto.
 * The guide bundler makes the same change, so both produce one shared runtime.
 *
 * @param code - Original package source.
 * @param id - Resolved module path.
 */
function addHttpDigest(code, id)
{
	if(!id.endsWith("/@lean-bridge/runtime/internal/component-runtime.mjs")) return;
	const marker = "const digest = async bytes => ";
	if(code.split(marker).length !== 2) throw Error("Unexpected gallery runtime digest implementation");
	return `import { sha256Bytes } from ${JSON.stringify(resolve("demos/shared/sha256.mjs"))};\n`
		+ code.replace(marker, marker + "!globalThis.crypto?.subtle ? sha256Bytes(bytes) : ");
}

const adapterFiles = ["lean-yaml/views/api.mjs", "lean-yaml/views/read-cache.mjs", "shared/view-scope.mjs"];
const feed = work + "/release/packages/npm";
const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: feed + "/package-set-receipt.json" });
assert.equal(receipt.component.name, views ? "yamlviews" : "yaml");
const archives = receipt.packages.map(pkg => {
	assert.ok([name, "@lean-bridge/runtime"].includes(pkg.name) && pkg.artifacts.length === 1, "Unexpected package: " + pkg.name);
	return feed + "/" + pkg.artifacts[0].path;
});
assert.equal(archives.length, 2);
// Both archives come from the local feed. Nothing is fetched from a registry.
execFileSync("npm", [
	"install", "--prefix", work, "--offline", "--no-audit", "--ignore-scripts"
	, "--no-fund", ...archives
], { cwd: work });
// The installed package has to run the page's example before anything is bundled.
if(views)
{
	for(const file of [...adapterFiles, "lean-yaml/views/installed.mjs"])
	{
		const dest = work + "/demos/" + file;
		await mkdir(resolve(dest, ".."), { recursive: true });
		await copyFile("demos/" + file, dest);
	}
}
else await copyFile("demos/" + target + "/example.mjs", work + "/example.mjs");
execFileSync(process.execPath, [views ? "demos/lean-yaml/views/installed.mjs" : "example.mjs"], { cwd: work, stdio: "inherit" });

const dist = work + "/dist";
const entry = views
	? 'import api from "@lean-bridge/yaml-views"; import { yamlViews } from "./demos/lean-yaml/views/api.mjs"; export const views = yamlViews(api);'
	: "export * from '" + name + "';";
await writeFile(work + "/entry.mjs", entry);
await build({
	configFile: false
	, logLevel: "error"
	, root: work
	, base: "./"
	, plugins: [{ name: "gallery-http-integrity", transform: addHttpDigest }]
	, build: {
		target: "esnext"
		, assetsInlineLimit: 0
		, outDir: dist
		, rollupOptions: {
			input: { api: work + "/entry.mjs", runtime: work + "/node_modules/@lean-bridge/runtime/index.mjs" }
			, external: /^node:/
			, preserveEntrySignatures: "strict"
			, output: {
				chunkFileNames: "shared/gallery-[hash].mjs"
				, entryFileNames: chunk => (chunk.name === "runtime" ? "unused.mjs" : out + target + ".mjs")
				, assetFileNames: asset =>
					asset.names.includes("main.wasm") ? "shared/gallery-[hash].wasm" : out + target + ".wasm"
			}
		}
	}
});

// This page is served beside the guides and loads their runtime. Rebuild the guide bundles first
// when the runtime changes: a different or extra shared file here would ship a second runtime.
const shared = (await readdir(dist + "/shared")).sort();
assert.deepEqual(shared, (await readdir(guide + "shared")).sort(), "Different guide runtime files");
for(const file of shared)
	assert.ok((await readFile(guide + "shared/" + file)).equals(await readFile(dist + "/shared/" + file))
		, "Different guide runtime: " + file);

const digests = {};
const source = work + "/source";
const sources = (await readdir(source, { recursive: true, withFileTypes: true }))
	.filter(entry => entry.isFile()).map(entry => resolve(entry.parentPath, entry.name)).sort();
// A Lake build inside the staged tree would add its outputs to the record. Stage a fresh tree instead.
assert.ok(sources.every(file => !file.slice(source.length).includes("/.lake/")), "Bundle from a freshly staged source tree");
for(const file of sources) digests[target + "/" + file.slice(source.length + 1)] = sha256(await readFile(file));
if(views) for(const file of adapterFiles)
	digests[target + "/" + file.split("/").at(-1)] = sha256(await readFile(work + "/demos/" + file));
const served = [out + target + ".mjs", out + target + ".wasm"];
for(const file of [...served, ...shared.map(file => "shared/" + file)])
	digests[file] = sha256(await readFile(dist + "/" + file));
const record = JSON.stringify({
	name, digests, receipt: result.receiptSha256
	, types: await readFile(work + "/node_modules/" + name + "/index.d.ts", "utf8")
}, null, 2) + "\n";

// Write to the tree only after every step above has succeeded.
await mkdir(guide + out, { recursive: true });
for(const file of served) await copyFile(dist + "/" + file, guide + file);
await copyFile(source + "/LICENSE", guide + out + "LICENSE.txt");
await writeFile(guide + out + "package-info.json", record);
await writeFile("demos/" + out + "package-info.json", record);
console.log("Bundled", name, "on", shared.join(" and "));
