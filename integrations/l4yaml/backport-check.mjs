/** @file Check the carried dumper fixes against the unmodified reference tree and the pilot tree. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { scenarios } from "../../site-smgen/l4yaml/scenarios.mjs";

const [oracle, pilot] = process.argv.slice(2).map(path => resolve(path));
assert.ok(oracle && pilot, "Use: backport-check.mjs ORACLE_TREE PILOT_TREE");
const here = name => new URL(name, import.meta.url);
const read = name => JSON.parse(readFileSync(here(name), "utf8"));
const { documents, values } = read("backport.json");
// The existing controls: the 12 fixtures and the guide's 10 documents.
const controls = [
	...read("cases.json").map(([, , input]) => input)
	, ...scenarios.flatMap(scenario => scenario.variants.map(([, input]) => input))
];
const inputs = mkdtempSync(join(pilot, "backport-"));
const paths = [...documents.map(document => document.input), ...controls].map((input, index) => {
	const file = join(inputs, index + ".yaml");
	writeFileSync(file, input);
	return file;
});

/**
 * Run one Lean program in a staged tree. Return one parsed value per
 * JSON line it prints.
 *
 * @param cwd - Staged tree with its modules already built.
 * @param program - Lean file to run.
 * @param args - Input files.
 */
const run = (cwd, program, args = []) => execFileSync("lake", ["env", "lean", "--run", program, ...args]
	, { cwd, encoding: "utf8", maxBuffer: 32 * 1024 ** 2 }).trim().split("\n").map(line => JSON.parse(line));
const program = name => fileURLToPath(here(name));

// Oracle.lean reads unmodified upstream sources. Its indexed column is the upstream result.
const upstream = run(oracle, "Oracle.lean", paths).map(([indexed]) => indexed);
const actual = run(pilot, program("BackportPilot.lean"), paths);
assert.equal(upstream.length, paths.length);
assert.equal(actual.length, paths.length);
for(const [index, document] of documents.entries())
{
	// A changed upstream result means the pin moved. Review the patch before recording anything new.
	assert.deepEqual(upstream[index], document.upstream, "upstream: " + document.name);
	assert.deepEqual(actual[index].slice(0, 2), document.pilot, "pilot: " + document.name);
	if(document.pilot[0] === "ok") assert.equal(actual[index][2], "stable", "second pass: " + document.name);
}
// Outside the recorded documents the pilot must return exactly what upstream returns.
for(const [index, input] of controls.entries())
	assert.deepEqual(actual[documents.length + index].slice(0, 2), upstream[documents.length + index]
		, "control " + index + ": " + JSON.stringify(input));

const [upstreamValues] = run(oracle, program("BackportValues.lean"));
const [pilotValues] = run(pilot, program("BackportValues.lean"));
assert.deepEqual(upstreamValues, values.map(value => value.upstream));
assert.deepEqual(pilotValues, values.map(value => value.pilot));

const changed = documents.filter(document => JSON.stringify(document.upstream) !== JSON.stringify(document.pilot)).length
	+ values.filter(value => value.upstream !== value.pilot).length;
console.log(JSON.stringify({
	documents: documents.length
	, values: values.length
	, controls: controls.length
	, differByDesign: changed
}));
