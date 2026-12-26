/** @file Compile the installed module worker using only worker platform types. */
import assert from "node:assert/strict";
import { copyFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";
import { build } from "vite";
import { sha256 } from "../../../src/capsule/node.mjs";
import { workerSource } from "./worker-source.mjs";

/**
 * Build once per client and serve the exact output to each browser.
 *
 * @param root Isolated installed client directory.
 * @param coordinate Public package name.
 */
export async function workerAssets(root, coordinate)
{
	const input = join(root, "worker.mts");
	const source = workerSource(coordinate);
	await writeFile(input, source);
	await copyFile(new URL("web-calls.mjs", import.meta.url), join(root, "web-calls.mjs"));
	const program = ts.createProgram([input], {
		lib: ["lib.es2022.d.ts", "lib.webworker.d.ts"]
		, types: [], strict: true, skipLibCheck: false
		, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext
		, moduleResolution: ts.ModuleResolutionKind.Bundler
		, allowJs: true, noEmit: true
	});
	const diagnostics = ts.getPreEmitDiagnostics(program);
	if(diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics, {
		getCanonicalFileName: path => path
		, getCurrentDirectory: () => root
		, getNewLine: () => "\n"
	}));
	assert.ok(!program.getSourceFiles().some(file => file.fileName.endsWith("/lib.dom.d.ts")));
	const built = await build({ root, configFile: false, logLevel: "error"
		, build: {
			write: false, target: "esnext", assetsInlineLimit: 0
			, rolldownOptions: { input, output: { entryFileNames: "entry.js" } }
		}
	});
	const assets = new Map();
	for(const { output } of [built].flat())
		for(const file of output)
			assets.set(file.fileName, file.type === "asset" ? file.source : file.code);
	assert.ok(assets.has("entry.js"));
	assert.equal([...assets.keys()].filter(path => path.endsWith(".wasm")).length, 2);
	return { assets, sourceSha256: sha256(source) };
}
