/** @file Install verified local packages and bundle their public exports for Pages. */
import { createHash } from "node:crypto";
import { deepStrictEqual } from "node:assert";
import { build } from "vite";
import { execFileSync } from "node:child_process";
import { readFile, readdir, mkdtemp, mkdir, copyFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readBuilderIdentityClaim, readReceiptBytes, readVerifiedPackageSetReceipt } from "../src/release/package-set-receipt.mjs";
import { checkGalleryRuntime } from "./gallery-runtime.mjs";

/**
 * The builder names the release receipt, while the examples install its npm subset.
 * Bind the two before carrying the builder record into the gallery.
 *
 * @param root Release directory.
 * @param npm Verified npm receipt.
 */
async function galleryBuilder(root, npm)
{
	const receiptBytes = await readReceiptBytes(root + "/package-set-receipt.json");
	const receipt = JSON.parse(receiptBytes);
	const packages = npm.packages.map(pkg => ({
		...pkg, artifacts: pkg.artifacts.map(file => ({ ...file, path: "packages/npm/" + file.path }))
	}));
	deepStrictEqual(receipt, { ...npm, packages }, "Release and npm handoff differ for " + npm.component.id);
	const claim = await readBuilderIdentityClaim({
		identityPath: root + "/builder-identity.json", receiptBytes, receipt
	});
	if(claim.status !== "valid") throw Error(npm.component.id + ": " + claim.diagnostics.join("; "));
	return claim.identity;
}

/**
 * Add the fallback before Vite hashes the shared chunk.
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

const closed = process.argv[2] === "--specialize";
const yaml = process.argv[2] === "--l4yaml";
const guide = yaml || process.argv[2] === "--constraints";
const roots = process.argv.slice(closed || guide ? 3 : 2);
const demos = JSON.parse(await readFile("demos/manifest.json")).demos;
if(roots.length !== (closed ? demos.length : 1)) throw Error("Supply one npm handoff directory per selected demo");
const inputs = [];
const archives = new Map();
for(const dir of roots)
{
	const input = resolve(dir);
	const feed = input + "/release/packages/npm";
	const { receipt, result } = await readVerifiedPackageSetReceipt({ receiptPath: feed + "/package-set-receipt.json" });
	const slug = receipt.component.name;
	const target = "lean-" + slug;
	if((guide ? slug !== (yaml ? "yaml-pilot" : "constraints") : !demos.some(d => d.slug === target)) || inputs.some(item => item.slug === slug))
		throw Error("Unknown or repeated demo: " + target);
	const name = guide ? (yaml ? "@lean-bridge/l4yaml" : "@lean-gallery/constraints")
		: JSON.parse(await readFile("demos/" + target + "/lean-bridge.exports.json", "utf8")).targets.npm.name;
	for(const pkg of receipt.packages)
	{
		if(![name, "@lean-bridge/runtime"].includes(pkg.name)
			|| pkg.artifacts.length !== 1) throw Error("Unexpected package: " + pkg.name);
		const artifact = pkg.artifacts[0];
		if(archives.has(pkg.name) && archives.get(pkg.name).sha256 !== artifact.sha256)
			throw Error("Different archives for " + pkg.name);
		archives.set(pkg.name, { path: feed + "/" + artifact.path, sha256: artifact.sha256 });
	}
	const builder = guide ? null : await galleryBuilder(input + "/release", receipt);
	inputs.push({ input, slug, target, name, result, builder });
}
await mkdir("build/gallery", { recursive: true });
const work = closed ? await mkdtemp(resolve("build/gallery/bundle-")) : inputs[0].input;
const staged = work + "/staged";
console.log("Bundling in", work);
execFileSync("npm", [
	"install", "--prefix", work, "--offline", "--no-audit", "--ignore-scripts"
	, "--no-fund", ...Array.from(archives.values(), file => file.path)
], { cwd: work });
const plugins = [];
if(!guide) await checkGalleryRuntime(work + "/node_modules/@lean-bridge/runtime/internal");
// Checked records require the ordinary runtime. Specialize only the gallery.
if(closed)
{
	const { planRuntime, runtimePlugin } = await import("../integrations/vite/index.mjs");
	const plan = await planRuntime(inputs.map(({ name }) => work + "/node_modules/" + name));
	plugins.push(runtimePlugin(() => plan));
}
let shared;
const files = new Set();
for(const { input, name, target, result, builder } of inputs)
{
	const example = yaml ? "integrations/l4yaml" : guide ? "site-smgen/constraints" : "demos/" + target;
	await copyFile(example + "/example.mjs", work + "/example.mjs");
	if(yaml)
	{
		for(const file of ["cases.json", "installed.json", "backport.json", "check-keys.mjs"])
			await copyFile(example + "/" + file, work + "/" + file);
		for(const file of ["scenarios.mjs", "expected.json"])
			await copyFile("site-smgen/l4yaml/" + file, work + "/" + file);
	}
	execFileSync(process.execPath, ["example.mjs"], { cwd: work, stdio: "inherit" });
	const component = work + "/node_modules/" + name;
	const out = target + "/runtime/";
	const dist = work + "/dist/" + target;
	await writeFile(work + "/entry.mjs", "export * from '" + name + "';");
	await build({
		configFile: false
		, logLevel: "error"
		, root: work
		, base: "./"
		// Plain HTTP on a LAN has no Web Crypto. Keep the installed package and
		// browser globals intact; provide a byte-for-byte SHA-256 fallback only
		// inside the gallery bundle, including when it runs in a worker.
		, plugins: [...plugins, {
			name: "gallery-http-integrity"
			, transform: addHttpDigest
		}]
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
					, entryFileNames: (c) => (c.name === "runtime" ? "unused.mjs" : out + target + ".mjs")
					, assetFileNames: (asset) =>
						asset.names.includes("main.wasm") ? "shared/gallery-[hash].wasm" : out + target + ".wasm"
				}
			}
		}
	});
	const current = (await readdir(dist + "/shared")).sort().join(",");
	if(shared && current !== shared) throw Error("Inconsistent shared runtime for " + target);
	shared = current;
	const digests = {};
	const sources = await readdir(input + "/source", { recursive: yaml, withFileTypes: true });
	for(const file of sources.filter(f => f.isFile()).map(f => resolve(f.parentPath, f.name)).sort())
	{
		digests[target + "/" + file.slice(input.length + "/source/".length)] = createHash("sha256").update(await readFile(file)).digest("hex");
	}
	if(yaml)
	{
		// Reuse the guide runtime only when both generated files match exactly.
		for(const file of await readdir(dist + "/shared"))
		{
			const existing = await readFile("site-smgen/constraints/bundle/shared/" + file);
			if(!existing.equals(await readFile(dist + "/shared/" + file))) throw Error("Different guide runtime: " + file);
		}
		await mkdir(staged + "/" + out, { recursive: true });
		await copyFile(input + "/source/LICENSE", staged + "/" + out + "LICENSE.txt");
		await copyFile(input + "/source/Pilot.lean", staged + "/" + out + "Pilot.lean");
		files.add(out + "LICENSE.txt");
		files.add(out + "Pilot.lean");
	}
	for(const file of [
		out + target + ".mjs"
		, out + target + ".wasm"
		, ...(await readdir(dist + "/shared")).map((f) => "shared/" + f)
	]){
		await mkdir(resolve(staged, file, ".."), { recursive: true });
		await copyFile(dist + "/" + file, staged + "/" + file);
		digests[file] = createHash("sha256").update(await readFile(dist + "/" + file)).digest("hex");
	}
	await writeFile(
		staged + "/" + out + "package-info.json",
		JSON.stringify(
			{
				name, digests, receipt: result.receiptSha256
				, ...(builder ? { builder } : {})
				, types: await readFile(component + "/index.d.ts", "utf8")
			},
			null,
			2,
		) + "\n",
	);
	for(const path of Object.keys(digests)) if(path.startsWith("shared/") || path.startsWith(out)) files.add(path);
	files.add(out + "package-info.json");
}
// Publish only after every selected example and bundle has succeeded.
const destination = guide ? "site-smgen/constraints/bundle" : "demos";
for(const file of files)
{
	await mkdir(resolve(destination, file, ".."), { recursive: true });
	await copyFile(staged + "/" + file, destination + "/" + file);
}
console.log("Shared runtime:", shared);
