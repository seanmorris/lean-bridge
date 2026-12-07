/** @file Candidate evidence is scoped to actual archives, source routes, positions and profiles. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { candidateGapRows,checkedCandidateSlices } from "../../scripts/lib/candidate-release-gaps.mjs";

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
	const {candidate,families} = JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--summary"]));
	assert.equal(candidate,ledger.candidate);
	const sum = k=>Object.values(families).reduce((n,f)=>n+f[k],0);
	assert.equal(sum("excluded"),0);
	assert.equal(sum("required"),6732);
	assert.equal(sum("historicalInstalledPassed"),5888);
	assert.equal(sum("withCandidateSlice"),180);
	assert.equal(families["checked-value"].withCandidateSlice,180);
	assert.equal(sum("withoutCandidateReceipt"),6552);
});
