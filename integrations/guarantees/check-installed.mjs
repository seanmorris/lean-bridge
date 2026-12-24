/** @file Run against two installed packages, without importing either of them. */
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import { declarations, inspect } from "./hover.mjs";
import { component, packages } from "./installed.mjs";

mkdirSync("build", { recursive: true });
const work = mkdtempSync(resolve("build/hover-"));
const modules = join(work, "node_modules");
for(const name of packages)
	cpSync(join(process.argv[2], name), join(modules, name), { recursive: true });
const { types, map } = inspect(modules);
const overlay = declarations(modules);
const strip = content => content.replaceAll(/\/\*\*[\s\S]*?\*\//gu, "");
assert.equal(strip(overlay), strip(types));
assert(!/verified|<script|@example/iu.test(overlay));
const file = join(work, "order.mts");
const symbols = map.symbols.map(c => c.symbol);
const code = `import { ${symbols.join(", ")}, prepare } from "${component}";\n`
	+ [...symbols, "prepare"].map(key => `void ${key};`).join("\n");
writeFileSync(file, code);
writeFileSync(join(work, "checkout.d.ts"), overlay);
const service = ts.createLanguageService({
	...ts.sys
	, useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames
	, getCompilationSettings: () => ({
		strict: true, types: [], module: ts.ModuleKind.NodeNext
		, target: ts.ScriptTarget.ES2022
		, paths: { [component]: [join(work, "checkout.d.ts")] }
	})
	, getScriptFileNames: () => [file]
	, getScriptVersion: () => "1"
	, getScriptSnapshot: path => {
		const text = ts.sys.readFile(path);
		return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
	}
	, getCurrentDirectory: () => work
	, getDefaultLibFileName: opts => ts.getDefaultLibFilePath(opts)
});
assert.equal(service.getSemanticDiagnostics(file).length, 0);
const hover = name => service.getQuickInfoAtPosition(file, code.lastIndexOf(name));
for(const claim of map.symbols)
{
	const info = hover(claim.symbol);
	assert.match(ts.displayPartsToString(info.displayParts), /OrderInput/u);
	const doc = ts.displayPartsToString(info.documentation);
	assert(doc.includes("Lean: " + claim.lean + " (Discount.lean:"));
	for(const name of ["param", "returns", "throws"]) assert(info.tags.some(tag => tag.name === name), name);
	for(const part of [claim.theorem, claim.assumes, claim.checks, claim.proof, map.receiptSha256.slice(0, 16)])
		assert(doc.includes(part), part);
}
assert(!ts.displayPartsToString(hover("prepare").documentation).includes("Lean theorem"));
service.dispose();

// Change only private copies. Both component and runtime drift must invalidate the map.
const changed = join(work, "changed.json");
assert.throws(() => inspect(modules, changed), /ENOENT/u);
map.symbols[0].assumes = "Always";
writeFileSync(changed, JSON.stringify(map, null, 2) + "\n");
assert.throws(() => inspect(modules, changed), /digest/u);
for(const name of packages)
{
	const entry = join(modules, name, "index.mjs");
	const before = readFileSync(entry);
	writeFileSync(entry, 'throw new Error("PACKAGE EXECUTED");');
	assert.throws(() => inspect(modules), /Installation differs/u);
	writeFileSync(entry, before);
}
const installed = join(modules, component);
writeFileSync(join(installed, "index.d.ts"), types + "// stale\n");
assert.throws(() => declarations(modules), /Installation differs/u);
renameSync(installed, join(work, "moved"));
assert.throws(() => declarations(modules), /ENOENT/u);
console.log("TypeScript", ts.version, "checked", symbols.length, "hovers, relocation, and rejection cases");
