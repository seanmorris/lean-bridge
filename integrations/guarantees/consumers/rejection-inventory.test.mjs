/** @file Negative controls for the installed rejection inventory. */
import assert from "node:assert/strict";
import test from "node:test";
import { collectChecks, rejectionInventory, runtimeInventory } from "./rejection-inventory.mjs";

const file = "Program.cs";
const controls = [
	{ position: "width.name", source: "WidthInput.Create(interval: good);", line: 9, code: "CS1739" }
	, { position: "ticket.owner", source: "InputChecks.RetainTicket(42);", line: 10, code: "CS1503" }
];
const diagnostics = controls.map(({ line, code }) => ({ file, line, code, column: 15 }));
const inventory = changes => rejectionInventory({ file, controls, diagnostics, status: 1, ...changes });

test("rejections must match their own source position and reason", () => {
	const result = inventory({ diagnostics: diagnostics.toReversed() });
	assert.deepEqual(result.issues, []);
	assert.deepEqual(result.observed.map(d => d.position), ["ticket.owner", "width.name"]);
	const mutations = [
		{ file: "Unrelated.cs" }
		, { line: 10 }
		, { column: 0 }
		, { column: 60 }
		, { code: "CS0246" }
	];
	for(const change of mutations)
	{
		const wrong = inventory({ diagnostics: [{ ...diagnostics[0], ...change }, diagnostics[1]] });
		assert.equal(wrong.observed.length, 1);
		assert.equal(wrong.issues.length, 2);
		assert.match(wrong.issues[1], /Missing CS1739/u);
	}
	assert.equal(inventory({ diagnostics: [...diagnostics, diagnostics[1]] }).issues.length, 1);
	assert.equal(inventory({ status: null }).issues.length, 1);
	assert.equal(inventory({ status: 0, diagnostics: [] }).issues.length, 3);
	assert.equal(inventory({ controls: [], diagnostics: [] }).issues.length, 1);
});

test("a second error on the same call must identify a distinct constraint", () => {
	const reasons = ["pointer", "lease"];
	const sites = reasons.map(reason => ({ ...controls[0], position: "send." + reason, reason }));
	const errors = reasons.map(reason => ({ ...diagnostics[0], reason }));
	const check = rows => inventory({ controls: sites, diagnostics: rows }).issues;
	assert.deepEqual(check(errors.toReversed()), []);
	assert.equal(check([errors[0], errors[0]]).length, 2);
	assert.equal(check([errors[0], diagnostics[0]]).length, 2);
	assert.equal(check([errors[0]]).length, 1);
});

test("two invalid endpoints on one line must fail at separate columns", () => {
	const source = "width.create({ lo: 1, hi: 2 });";
	const sites = ["lo", "hi"].map(position => ({
		position, source, line: 5, code: "TS2322"
		, column: source.indexOf(position) + 1
	}));
	const errors = sites.map(({ line, column, code }) => ({ file: "typed.mts", line, column, code }));
	const check = rows => inventory({ file: "typed.mts", controls: sites, diagnostics: rows }).issues;
	assert.deepEqual(check(errors.toReversed()), []);
	assert.equal(check([errors[0], errors[0]]).length, 2);
	assert.match(check(errors.slice(0, 1))[0], /\(hi\)/u);
});

test("an unavailable compiler and an unrelated import never hide missing checks", async () => {
	const results = await collectChecks([
		["missing tool", async () => {
			throw new Error("spawn ENOENT");
		}]
		, ["invalid import", async () => inventory({ diagnostics: [{ file, line: 1, column: 1, code: "CS0246" }] })]
		, ["valid", async () => inventory({})]
	]);
	assert.equal(results.issues.length, 4);
	assert.match(results.issues[0], /ENOENT/u);
	assert.match(results.issues[1], /CS0246/u);
	assert.match(results.issues[2], /width.name/u);
	assert.match(results.issues[3], /ticket.owner/u);
	assert.equal(results.results[1].observed.length, 2);
});

test("runtime checks distinguish removed constraints, wrong identities, names, and failed recovery", () => {
	const expected = {
		parameter: "interval"
		, endpoint: ["interval.reversed", [1, 0, "hi"]]
		, owner: "expired"
		, recovery: 7
	};
	assert.deepEqual(runtimeInventory(expected, Object.entries(expected)).issues, []);
	const bad = runtimeInventory(expected, [
		["parameter", "arg0"]
		, ["endpoint", "accepted"]
		, ["owner", "foreign"]
		, ["owner", "expired"]
	]);
	assert.equal(bad.issues.length, 5);
	assert.match(bad.issues.join("\n"), /Missing runtime control: recovery/u);
});
