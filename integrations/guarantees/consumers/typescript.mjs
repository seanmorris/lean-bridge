/** @file Compile installed clients and query the actual TypeScript language service. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import ts from "typescript";
import { npmSignatures } from "../../../scripts/compare-npm-signatures.mjs";
import { sha256 } from "../../../src/capsule/node.mjs";

const root = resolve(process.argv[2]);
const report = JSON.parse(readFileSync(join(root, "node-javascript.json"), "utf8"));
const show = ts.displayPartsToString;
const errors = [];
const gallery = resolve(process.argv[3]);
const galleryFile = join(gallery, "gallery-check.mts");
const demos = JSON.parse(readFileSync("demos/manifest.json", "utf8")).demos;
const galleryCalls = [];
report.gallery = [];
let client = "";
for(const { slug } of demos)
{
	const info = JSON.parse(readFileSync(join("demos", slug, "runtime/package-info.json"), "utf8"));
	const path = join(gallery, "node_modules", info.name, "index.d.ts");
	const types = readFileSync(path, "utf8");
	assert.equal(types, info.types, slug + " differs from the shipped declarations");
	const alias = "demo" + report.gallery.length;
	client += "import * as " + alias + " from " + JSON.stringify(info.name) + ";\n";
	const exports = [];
	for(const [name, signatures] of npmSignatures(types))
	{
		if(name === "withRecovery" || name === "close") continue;
		assert.equal(signatures.length, 1);
		const method = alias + "." + name;
		const args = "args" + galleryCalls.length;
		client += "declare const " + args + ": Parameters<typeof " + method + ">;\n";
		const pos = client.length + alias.length + 1;
		client += method + "(..." + args + ");\n";
		galleryCalls.push({ pos, name, parameters: signatures[0], slug });
		exports.push(name);
	}
	report.gallery.push({ slug, declarations: sha256(types), exports });
}
assert.equal(report.gallery.length, 21);
assert.equal(galleryCalls.length, 70);
const modes = { NodeNext: ts.ModuleKind.NodeNext, Bundler: ts.ModuleKind.ESNext };
report.compiler = { modes: Object.keys(modes), strict: true, skipLibCheck: false, types: [] };

/**
 * Use separate programs so TS can't merge matching package IDs.
 *
 * @param mode TypeScript resolution mode.
 * @param files Installed client entry points.
 * @param route Authoring route or the gallery batch.
 */
function compile(mode, files, route)
{
	const options = {
		module: modes[mode], moduleResolution: ts.ModuleResolutionKind[mode]
		, target: ts.ScriptTarget.ES2022, types: []
		, strict: true, skipLibCheck: false, noEmitOnError: true
	};
	const service = ts.createLanguageService({
		...ts.sys
		, useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames
		, getCompilationSettings: () => options
		, getScriptFileNames: () => files
		, getScriptVersion: () => "1"
		, getScriptSnapshot: path => {
			const source = path === galleryFile ? client : ts.sys.readFile(path);
			return source === undefined ? undefined : ts.ScriptSnapshot.fromString(source);
		}
		, getCurrentDirectory: () => root
		, getDefaultLibFileName: settings => ts.getDefaultLibFilePath(settings)
	});
	try
	{
		const program = service.getProgram();
		const diagnostics = ts.getPreEmitDiagnostics(program);
		if(diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics, {
			getCanonicalFileName: path => path
			, getCurrentDirectory: () => root
			, getNewLine: () => "\n"
		}));
		if(files[0] === galleryFile)
		{
			for(const { pos, name, parameters, slug } of galleryCalls)
			{
				const info = service.getQuickInfoAtPosition(galleryFile, pos);
				assert.ok(show(info.documentation).trim(), slug + "." + name);
				const help = service.getSignatureHelpItems(galleryFile, pos + name.length + 1, undefined);
				assert.deepEqual(help.items[help.selectedItemIndex].parameters.map(p => p.name), parameters, slug + "." + name);
			}
			return;
		}
		for(const file of files)
		{
			const code = readFileSync(file, "utf8");
			if(file.endsWith(join("intervals", "client", "typed.mts")))
			{
				const pos = code.indexOf("width.create(interval)");
				const info = service.getQuickInfoAtPosition(file, pos);
				const help = service.getSignatureHelpItems(file, pos + "width.create(".length, undefined);
				assert.match(show(info.documentation), /Intervals\.distance/u);
				assert.match(show(info.documentation), /Intervals\.keeps/u);
				assert.deepEqual(help.items[help.selectedItemIndex].parameters.map(p => p.name),
					[route === "reviewed" ? "interval" : "value"]);
			}
		}
		const emitted = new Set();
		assert.equal(program.emit(undefined, (path, text) => {
			assert.ok(files.includes(path.replace(/\.mjs$/u, ".mts")));
			writeFileSync(path, text);
			emitted.add(path);
		}).emitSkipped, false);
		assert.equal(emitted.size, files.length);
	}
	finally
	{ service.dispose(); }
}

for(const route of ["ordinary", "reviewed"])
{
	const files = report.evidence.filter(e => e.route === route).map(item => {
		const name = item.coordinate.split("/").at(-1);
		const path = join(root, route, name, "client/typed.mts");
		copyFileSync(new URL(name + ".mts", import.meta.url), path);
		item.typescriptSha256 = sha256(readFileSync(path));
		return path;
	});
	assert.equal(files.length, 4);
	for(const mode of Object.keys(modes))
	{
		try
		{ compile(mode, files, route); }
		catch(error)
		{ errors.push([route, mode, error.message]); continue; }
		for(const file of files)
		{
			try
			{ execFileSync(process.execPath, ["typed.mjs"], { cwd: dirname(file), env: {}, stdio: "inherit" }); }
			catch(error)
			{ errors.push([route, mode, file, error.message]); }
		}
	}
}
for(const mode of Object.keys(modes))
{
	try
	{ compile(mode, [galleryFile], "gallery"); }
	catch(error)
	{ errors.push(["gallery", mode, error.stack]); }
}
for(const error of errors) console.error(...error);
assert.equal(errors.length, 0);
writeFileSync(join(root, "node-typescript.json"), JSON.stringify({ typescript: ts.version, ...report }, null, 2) + "\n");
