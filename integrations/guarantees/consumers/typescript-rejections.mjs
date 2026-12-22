/** @file Check the actual diagnostics behind installed TypeScript and worker examples. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";
import { sha256 } from "../../../src/capsule/node.mjs";
import { collectChecks, rejectionInventory } from "./rejection-inventory.mjs";

const root = resolve(process.argv[2]);
const read = path => readFileSync(path, "utf8");
const saved = name => JSON.parse(read(new URL(name + "-evidence.json", import.meta.url)));
const installed = saved("node");
const workers = saved("worker");
const token = method => 'CheckedInputs<"lean:' + method + '">';
const argument = (from, to) => "Argument of type '" + from + "' is not assignable to parameter of type '" + to + "'.";
const number = "Type 'number' is not assignable to type 'bigint'.";
const width = token("Intervals.width");
const controls = {
	intervals: [
		["width.raw", "width(interval);", "interval", argument("{ lo: bigint; hi: bigint; }", width)]
		, ["width.empty", "width({});", "{}", argument("{}", width)]
		, ["width.batch", "width(rows);", "rows", argument(token("Intervals.widths"), width)]
		, ["width.lo", "width.create({ lo: 1, hi: 2 });", "lo", number]
		, ["width.hi", "width.create({ lo: 1, hi: 2 });", "hi", number]
	]
	, borrow: [
		["transferTicket.read", "transferTicket(read);", "read", argument(token("Owned.serial"), token("Owned.transferTicket"))]
		, ["transferTicket.owner", "transferTicket.create(ticket.get());", "ticket", argument("Ticket", "LeanValue<Ticket>")]
	]
	, transfer: [
		["bundle.token", "bundle(checked);", "checked", argument(token("Owned.echoRecord"), token("Owned.bundle"))]
	]
	, callbacksubtypes: [
		["callHost.reply", 'callHost.create(() => "1");', '"1"', "Type 'string' is not assignable to type 'bigint'."]
	]
};

const workerControls = name => {
	const [method, input] = {
		intervals: ["Intervals.width", "Interval"]
		, callbacksubtypes: ["CallbackSubtypes.callHost", "Callbacke84eef4c26bca64196e6"]
		, borrow: ["Owned.serial", "Ticket | LeanValue<Ticket>"]
		, transfer: ["Owned.serial", "Ticket"]
	}[name];
	return [
		["operation.token", "operation(data.request);", "data.request", argument("unknown", token(method))]
		, ["operation.input", "operation.tryCreate(data.ticket)", "data.ticket).ok", argument("{}", input)]
	];
};

const sites = (source, positions) => {
	const lines = source.split("\n");
	return positions.map(([position, match, anchor, reason]) => {
		const index = lines.findIndex(line => line.includes(match));
		assert.ok(index > 0 && lines[index - 1].includes("@ts-expect-error"), position);
		const column = lines[index].indexOf(anchor) + 1;
		assert.ok(column > 0, position);
		return { position, source: lines[index], line: index + 1, column, reason
			, code: reason.startsWith("Argument") ? 2345 : 2322 };
	});
};

// Keep each authoring route separate: TypeScript unifies identical package IDs.
const probe = (route, mode, worker) => {
	const file = worker ? "worker.mts" : "typed.mts";
	const files = new Map();
	for(const name of Object.keys(controls))
	{
		const path = join(root, route, name, "client", file);
		const source = read(path);
		const item = installed.evidence.find(row => row.route === route && row.coordinate.split("/").at(-1) === name);
		const row = workers.runs[0].clients.find(r => r.route === route && r.coordinate === item.coordinate);
		assert.equal(sha256(source), worker ? row.workerSha256 : item.typescriptSha256, path);
		assert.equal(sha256(read(join(root, route, name, "client/node_modules", item.coordinate, "checked.d.ts"))), item.checkedSha256);
		files.set(path, { name, source, diagnostics: [] });
	}
	const options = {
		module: mode === "NodeNext" ? ts.ModuleKind.NodeNext : ts.ModuleKind.ESNext
		, moduleResolution: ts.ModuleResolutionKind[mode]
		, target: ts.ScriptTarget.ES2022
		, strict: true, types: [], skipLibCheck: false, noEmit: true
		, ...worker ? { allowJs: true, lib: ["lib.es2022.d.ts", "lib.webworker.d.ts"] } : {}
	};
	const host = ts.createCompilerHost(options);
	const original = host.readFile;
	// Remove suppressions in memory only, leaving the caller and source positions intact.
	host.readFile = path => files.has(path) ? files.get(path).source.replaceAll("@ts-expect-error", "expected failure") : original(path);
	const program = ts.createProgram([...files.keys()], options, host);
	const issues = [], observed = [];
	for(const d of ts.getPreEmitDiagnostics(program))
	{
		const target = files.get(d.file?.fileName);
		const reason = ts.flattenDiagnosticMessageText(d.messageText, "\n").split("\n")[0];
		if(!target || d.start === undefined || d.category !== ts.DiagnosticCategory.Error)
		{
			issues.push("Unexpected TS" + d.code + ": " + reason);
			continue;
		}
		const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
		target.diagnostics.push({ file, line: line + 1, column: character + 1, code: d.code, reason });
	}
	for(const { name, source, diagnostics } of files.values())
	{
		const expected = sites(source, worker ? workerControls(name) : controls[name]);
		const result = rejectionInventory({ file, controls: expected, diagnostics, status: diagnostics.length ? 1 : 0 });
		issues.push(...result.issues.map(message => name + ": " + message));
		observed.push(...result.observed.map(d => ({ name, ...d })));
	}
	return { issues, observed, typescript: ts.version };
};

assert.equal(ts.version, installed.typescript);
const entries = [];
for(const route of ["ordinary", "reviewed"])
{
	for(const mode of ["NodeNext", "Bundler"])
		entries.push(["node-typescript/" + route + "/" + mode, () => probe(route, mode, false)]);
	entries.push(["browser-worker/" + route + "/Bundler", () => probe(route, "Bundler", true)]);
}
const inventory = await collectChecks(entries);
if(inventory.issues.length)
{
	console.error(inventory.issues.join("\n"));
	process.exitCode = 1;
}
else console.log(JSON.stringify(inventory.results, null, 2));
