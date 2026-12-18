/** @file Install verified local packages and bundle their public exports for Pages. */
import { createHash } from "node:crypto";
import { build } from "vite";
import { execFileSync } from "node:child_process";
import { readFile, readdir, mkdir, copyFile, writeFile } from "node:fs/promises";
import { resolve, basename } from "node:path";
import { readVerifiedPackageSetReceipt } from "../src/release/package-set-receipt.mjs";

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

const work = resolve(process.argv[2]);
const slug = basename(work).slice(0, -7);
const target = "lean-" + slug;
const feed = work + "/release/packages/npm";
const { result } = await readVerifiedPackageSetReceipt({ receiptPath: feed + "/package-set-receipt.json" });
const files = (await readdir(feed)).filter((f) => f.endsWith(".tgz"));
execFileSync(
	"npm",
	[
		"install"
		, "--prefix"
		, work
		, "--offline"
		, "--no-audit"
		, "--ignore-scripts"
		, "--no-fund"
		, ...files.map((f) => feed + "/" + f)
	],
	{ cwd: work },
);
const name = "@lean-gallery/" + slug;
await copyFile("demos/" + target + "/example.mjs", work + "/example.mjs");
execFileSync(process.execPath, ["example.mjs"], { cwd: work, stdio: "inherit" });
const component = work + "/node_modules/" + name;
const out = target + "/runtime/";
const dist = work + "/dist";
await writeFile(work + "/entry.mjs", "export * from '" + name + "';");
await build({
	configFile: false
	, logLevel: "error"
	, root: work
	, base: "./"
	// Plain HTTP on a LAN has no Web Crypto. Keep the installed package and
	// browser globals intact; provide a byte-for-byte SHA-256 fallback only
	// inside the gallery bundle, including when it runs in a worker.
	, plugins: [{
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
await mkdir("demos/" + out, { recursive: true });
const digests = {};
for(const file of await readdir(work + "/source"))
	digests[target + "/" + file] = createHash("sha256").update(await readFile(work + "/source/" + file)).digest("hex");
for(const file of [
	out + target + ".mjs"
	, out + target + ".wasm"
	, ...(await readdir(dist + "/shared")).map((f) => "shared/" + f)
]){
	await copyFile(dist + "/" + file, "demos/" + file);
	digests[file] = createHash("sha256").update(await readFile(dist + "/" + file)).digest("hex");
}
await writeFile(
	"demos/" + out + "package-info.json",
	JSON.stringify(
		{ name, digests, receipt: result.receiptSha256, types: await readFile(component + "/index.d.ts", "utf8") },
		null,
		2,
	) + "\n",
);
