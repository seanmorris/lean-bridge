/** @file Keep historical coverage, candidate archive identity and dispatch scope distinct. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkCorpusTap,corpusPackages } from "../../scripts/lib/candidate-npm-corpus.mjs";

const run = (...args)=>execFileSync(process.execPath,["scripts/candidate-corpus-map.mjs",...args],{encoding: "utf8"});
test("historical join reconciles 4,760 distinct required cells across 17 consumers", () => {
	const s = JSON.parse(run("--summary"));
	assert.deepEqual(s.family,{primitive: 3230,collection: 1530});
	assert.equal(Object.keys(s.profiles).length,17);
	assert.ok(Object.values(s.profiles).every(n=>n===280));
	assert.equal(s.historicalSources,119); assert.equal(s.artifactEntries,555);
	assert.equal(s.distinctCandidateComponents,20);
	assert.deepEqual(s.componentMatches,[]); assert.deepEqual(s.sharedRuntimeMatches,[]);
	assert.deepEqual(s.firstNpmBatch.potentialCells,{primitive: 890,collection: 240});
});

test("map links type, author route and position to the original consumer commands and archives", () => {
	const rows = run("--rows","node-typescript").trimEnd().split("\n").map(s=>JSON.parse(s));
	assert.equal(new Set(rows.map(r=>r.cell)).size,280);
	const callbacks = rows.filter(r=>r.cell.endsWith("/callback-result") && r.references.includes("npm-callables-installed"));
	assert.equal(callbacks.length,38);
	assert.ok(callbacks.every(r=>r.firstNpmBatch));
	const source = JSON.parse(run("--sources","npm-callables-installed"));
	assert.ok(source.tests.includes("tests/component-callables.test.mjs"));
	assert.ok(source.artifacts.some(a=>a.path==="reviewed-ir/callables-1.0.0.tgz"));
});

test("no scheduled matrix or silently skipped installed case can satisfy the focused batch", () => {
	const workflow = readFileSync(".github/workflows/candidate-npm-corpus.yml","utf8");
	assert.match(workflow,/github\.event\.ref_type == 'tag' && github\.event\.ref == format\('ci\/vo1224-npm-corpus\/\{0\}', github\.sha\)/u);
	assert.doesNotMatch(workflow,/^ {2}(?:schedule|push|pull_request):/mu);
	const name = corpusPackages.callables[1];
	const raw = "TAP version 13\n# Subtest: "+name+"\nok 1 - "+name+"\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.2\n";
	checkCorpusTap(raw,name);
	for(const bad of [raw+raw,raw.replace("# pass 1","# pass 0"),raw.replace("ok 1","not ok 1"),raw.replace("# skipped 0","# skipped 1")]) assert.throws(()=>checkCorpusTap(bad,name));
});
