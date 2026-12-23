/**
 * Prove that the archived compile-only calls really fail against each release
 * declaration. This does not execute the invalid examples or supply runtime credit.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import test from "node:test";
import { ESLint } from "eslint";
import ts from "typescript";
import { checkReleaseLint } from "../../scripts/lib/installed-release-lint.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const fixture = path => resolve("tests/fixtures", path);
const raw = readFileSync(fixture("installed-release-types/declarations.json"));
assert.equal(sha256(raw), "588ac811609619341d77b26bc48ae2867b2e80873c3c228e762b8a86c5ec9012");
const declarations = JSON.parse(raw);
const clients = new Map([
	["candidate-npm-consumers/dependentsignatures.ts", [2554, 2345]]
	, ["candidate-npm-consumers/specialized.ts", [2339, 2554, 2345]]
	, ["candidate-npm-consumers/structuralsubtypes.ts", [2345]]
	, ["candidate-workshop-delivery/typed.mts", [2322]]
	, ["javascript-threaded-host-callbacks/object-positions.mts", [2322]]
	, ["repaired-pulls-failures/typed.mts", [2322, 2345]]
	, ["repaired-workshop-io/typed.mts", [2345, 2739]]
	, ["structured-types/tariff-fields.mts", [2739, 2345]]
	, ["structured-types/ticket-positions.mts", [2345]]
	, ["structured-types/ticket-result-only.mts", [2339]]
]);

// Use the same import names as the original installed Tariff consumer.
const inputs = new Map(["observer", "host-field"].map(name => [
	fixture("structured-types/" + name + ".d.mts")
	, readFileSync(fixture("structured-types/tariff-" + name + ".d.mts"), "utf8")
]));
const roots = [...clients.keys()].map(fixture);
test("lint requires every exact negative-client finding and no other diagnostics", async () => {
	const results = await new ESLint().lintFiles([...roots, "integrations/guarantees/consumers/*.mts"]);
	assert.equal(results.length, 15);
	assert.equal(checkReleaseLint(results).length, 15);
	const intervals = results.find(row => row.filePath.endsWith("/intervals.mts"));
	assert.throws(() => checkReleaseLint(results.filter(row => row !== intervals)), /Missing lint clients/u);
	assert.throws(() => checkReleaseLint(results.map(row =>
		row === intervals ? { ...row, source: row.source + "\n" } : row)));
	const [first, ...rest] = results;
	const [message] = first.messages;
	assert.throws(() => checkReleaseLint(rest), /Missing lint clients/u);
	for(const change of [
		{ source: first.source + "\n" }
		, { filePath: first.filePath + ".copy" }
		, { messages: [] }
		, { messages: [message, message] }
		, ...[
			{ line: message.line + 1 }, { column: 1 }, { endColumn: 99 }
			, { messageId: "other" }, { message: "changed" }, { ruleId: "no-undef" }
			, { severity: 1 }, { fatal: true }
		].map(fields => ({ messages: [{ ...message, ...fields }] }))
	]) assert.throws(() => checkReleaseLint([{ ...first, ...change }, ...rest]));
	const other = { filePath: resolve("src/other.mjs"), messages: [] };
	assert.equal(checkReleaseLint([...results, other]).length, 15);
	for(const severity of [1, 2])
		assert.throws(() => checkReleaseLint([...results, { ...other, messages: [{ ...message, severity }] }]));
});

const expected = [];
for(const [path, codes] of clients)
{
	const source = readFileSync(fixture(path), "utf8");
	inputs.set(fixture(path), source);
	const lines = source.split("\n").flatMap((line, index) =>
		/^\s*\/\/ @ts-expect-error \S/u.test(line) ? [index + 2] : []);
	assert.equal(lines.length, codes.length, path);
	lines.forEach((line, index) => expected.push([fixture(path), line, codes[index]]));
}

const diagnostics = (route, strip) => {
	const files = new Map(inputs), paths = {};
	for(const [name, entry] of Object.entries(declarations))
	{
		const { source, declarationSha256 } = entry.routes[route];
		assert.equal(sha256(source), declarationSha256, name);
		const path = fixture("installed-release-types/" + basename(name) + "-" + entry.file);
		paths[name] = [path];
		files.set(path, source);
	}
	if(strip)
		for(const path of roots) files.set(path, files.get(path).replaceAll("@ts-expect-error", "removed-directive"));
	const options = {
		strict: true, noEmit: true, skipLibCheck: false, types: [], paths
		, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext
		, lib: ["lib.es2024.d.ts", "lib.dom.d.ts"]
	};
	const host = ts.createCompilerHost(options);
	const { fileExists, readFile } = host;
	host.fileExists = path => files.has(path) || fileExists(path);
	host.readFile = path => files.get(path) ?? readFile(path);
	const program = ts.createProgram(roots, options, host);
	for(const [path, source] of files)
		assert.equal(program.getSourceFile(path)?.text, source, path);
	return ts.getPreEmitDiagnostics(program).map(({ file, start, code }) =>
		[file?.fileName, file?.getLineAndCharacterOfPosition(start).line + 1, code]);
};

for(const route of ["ordinary", "reviewed"])
	test(route + " release types reject exactly the intended negative examples", () => {
		assert.deepEqual(diagnostics(route, false), []);
		assert.deepEqual(diagnostics(route, true).sort(), [...expected].sort());
	});
