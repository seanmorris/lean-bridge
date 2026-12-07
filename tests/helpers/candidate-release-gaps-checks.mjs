/** @file Candidate evidence is scoped to actual archives, source routes, positions and profiles. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { candidateGapRows,checkedCandidateSlices,nominalNpmSlices } from "../../scripts/lib/candidate-release-gaps.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const dir = new URL("../../docs/evidence/candidate-95fcc027/",import.meta.url);
const read = name=>readFileSync(new URL(name+".json",dir));
const ledger = JSON.parse(read("ledger"));

test("reviewed ledger refuses edited, swapped, missing and duplicate receipts", () => {
	assert.equal(checkedCandidateSlices(ledger,read).size,17);
	assert.throws(()=>checkedCandidateSlices(ledger,p=>p==="javascript-owned-subtype" ? read("javascript") : read(p)));
	assert.throws(()=>checkedCandidateSlices(ledger,p=>p==="php" ? read("php-wasm") : read(p)));
	assert.throws(()=>checkedCandidateSlices({...ledger,candidate: "b".repeat(40)},read));
	for(const receipts of [ledger.receipts.slice(1),[...ledger.receipts,ledger.receipts[0]]])
		assert.throws(()=>checkedCandidateSlices({...ledger,receipts},read));
});

test("a field in one profile and one route cannot qualify a callback, different host or different route", () => {
	const evidence = "observed-subtype-field";
	const slice = {shape: "subtype",position: "field",evidence,voComment: 100};
	const slices = new Map([["one",[slice]]]);
	const stage = {state: "passed",evidence: [evidence]};
	const o = {
		id: "past", shapes: ["subtype"], profiles: ["one","two"]
		, path: "ordinary-source", positions: ["field","callback-result"]
		, stages: {packaging: stage,installedExecution: stage}
	};
	const doc = {
		shapes: [{id: "subtype",family: "checked-value"}]
		, profiles: [{id: "one"},{id: "two"}]
		, paths: ["ordinary-source","reviewed-ir"]
		, families: {"checked-value": {positions: o.positions}}
		, observations: [o],baseline: {exclusions: []}
	};
	const matches = ()=>[...candidateGapRows(doc,slices)].filter(r=>r.candidateSlices.length).map(r=>r.id);
	assert.deepEqual(matches(),["one/subtype/ordinary-source/field"]);
	doc.baseline.exclusions = [{profile: "one",shape: "subtype"}]; assert.deepEqual(matches(),[]);
	doc.baseline.exclusions = [];
	o.stages.packaging = {...stage,state: "limited"}; assert.deepEqual(matches(),[]);
	o.stages.packaging = {...stage,evidence: []}; assert.deepEqual(matches(),[]);
	doc.observations.push(o); assert.throws(matches,/Overlapping/);
});

test("the pinned full inventory reconciles every required cell and no exclusion", () => {
	const {candidate,families} = JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--candidate","95fcc027","--summary"]));
	assert.equal(candidate,ledger.candidate);
	const sum = k=>Object.values(families).reduce((n,f)=>n+f[k],0);
	assert.equal(sum("excluded"),0);
	assert.equal(sum("required"),6732);
	assert.equal(sum("historicalInstalledPassed"),5888);
	assert.equal(sum("withCandidateSlice"),180);
	assert.equal(families["checked-value"].withCandidateSlice,180);
	assert.equal(sum("withoutCandidateReceipt"),6552);
});

test("the repaired candidate does not inherit predecessor evidence or credit input cases to result-only packages", () => {
	const current = new URL("../candidate-226b7fe8/",dir);
	const bytes = name=>readFileSync(new URL(name+".json",current));
	const next = JSON.parse(bytes("ledger"));
	const slices = nominalNpmSlices(next,bytes);
	assert.deepEqual([...slices.keys()],["node-javascript","node-typescript"]);
	for(const items of slices.values())
	{
		assert.equal(items.length,8);
		assert.ok(items.every(s=>s.shape==="subtype" && ["parameter","result","field"].includes(s.position)));
		assert.deepEqual(items.filter(s=>s.evidence.includes("result-only")).map(s=>[s.position,s.path]),
			[["result","ordinary-source"],["result","reviewed-ir"]]);
	}
	assert.throws(()=>nominalNpmSlices(next,()=>read("javascript")));
	assert.throws(()=>nominalNpmSlices({...next,candidate: ledger.candidate},bytes));
	const changed = JSON.parse(bytes("nominal-subtype-npm"));
	changed.routes[1].producerCommit = ledger.candidate;
	const raw = Buffer.from(JSON.stringify(changed));
	assert.throws(()=>nominalNpmSlices({...next,nominalSubtypeNpm: {sha256: sha256(raw)}},()=>raw));
	const comparison = JSON.parse(bytes("predecessor-reconciliation"));
	assert.equal(comparison.predecessor,ledger.candidate); assert.equal(comparison.candidate,next.candidate);
	assert.notEqual(comparison.engines[next.candidate].identitySha256,comparison.engines[ledger.candidate].identitySha256);
	const expected = [...ledger.receipts, {lane: "javascript-owned-subtype",...ledger.npmOwnedSubtype}];
	assert.deepEqual(comparison.previousReceipts.map(r=>[r.lane,r.receiptSha256]),expected.map(r=>[r.lane,r.sha256]));
	assert.ok(comparison.previousReceipts.every(r=>r.currentComponentMatches===0));
	assert.equal(comparison.carriedForward,0);
});

test("default gap report selects only the repaired candidate's twelve nominal Node cells", () => {
	const {candidate,families} = JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--summary"]));
	assert.equal(candidate,"226b7fe8db2bfef130b0587bcfabd9b218e1f759");
	assert.equal(families["checked-value"].withCandidateSlice,12);
	assert.equal(Object.values(families).reduce((n,f)=>n+f.withCandidateSlice,0),12);
	assert.equal(Object.values(families).reduce((n,f)=>n+f.withoutCandidateReceipt,0),6720);
});
