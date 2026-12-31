/** @file Exercise native npm documentation with no editor overlay or plugin. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

if(!process.argv[2]) throw Error("Pass the installation directory containing node_modules");
const work = resolve(process.argv[2]);
const file = join(work, "policy-consumer.mts");
const code = `import { evaluate, prepare, type ModelInput } from "@lean-bridge/policy";
declare const p: ModelInput;
const result = evaluate(p, 7);
const ready = prepare(p);`;
const service = ts.createLanguageService({
	...ts.sys
	, useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames
	, getCompilationSettings: () => ({
		strict: true
		, types: []
		, module: ts.ModuleKind.NodeNext
		, target: ts.ScriptTarget.ES2022
	})
	, getScriptFileNames: () => [file]
	, getScriptVersion: () => "1"
	, getScriptSnapshot: path => {
		const text = path === file ? code : ts.sys.readFile(path);
		return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
	}
	, getCurrentDirectory: () => work
	, getDefaultLibFileName: opts => ts.getDefaultLibFilePath(opts)
});
const show = ts.displayPartsToString;
try
{
	assert.deepEqual(service.getSemanticDiagnostics(file).map(d => d.messageText), []);
	// Request completion after the first two letters of the named import.
	const cursor = code.indexOf("evaluate") + "ev".length;
	const suggestions = service.getCompletionsAtPosition(file, cursor, {});
	assert.ok(suggestions?.entries.some(item => item.name === "evaluate" && item.kind === "function"));
	const entry = service.getCompletionEntryDetails(file, cursor, "evaluate", {}, undefined, {}, undefined);
	const hover = service.getQuickInfoAtPosition(file, code.lastIndexOf("evaluate"));
	const doc = show(hover.documentation);
	assert.equal(show(entry?.documentation), doc);
	assert.match(doc, /Decide one action.*\[0, count\)/u);
	assert.match(doc, /Policy\.lean:\d+/u);
	const path = "./metadata/compiler/binding-ir.json";
	assert.ok(doc.includes(path));
	const root = join(work, "node_modules/@lean-bridge/policy");
	const ir = JSON.parse(readFileSync(join(root, path), "utf8"));
	const fn = ir.declarations.find(item => item.name === "evaluate");
	assert.ok(doc.includes("Policy.lean:" + fn.source.extensions["lean-lang.org/source-position"].startLine));
	const help = service.getSignatureHelpItems(file, code.indexOf("7);"), undefined);
	assert.equal(help.argumentIndex, 1);
	const signature = help.items[help.selectedItemIndex];
	assert.deepEqual(signature.parameters.map(p => p.name), ["p", "action"]);
	assert.match(show(signature.parameters[0].documentation), /ModelInput/u);
	assert.match(show(signature.parameters[1].documentation), /uint32/u);
	const tag = (info, name) => show(info.tags.find(item => item.name === name).text);
	assert.match(tag(hover, "returns"), /Decision/u);
	assert.match(tag(hover, "throws"), /boundary check/u);
	const prepare = service.getQuickInfoAtPosition(file, code.lastIndexOf("prepare"));
	assert.match(tag(prepare, "returns"), /Dispose when finished/u);
	console.log("TypeScript", ts.version, "resolved installed policy autocomplete, hover, source, type links, lifetime, and signature help");
}
finally
{ service.dispose(); }
