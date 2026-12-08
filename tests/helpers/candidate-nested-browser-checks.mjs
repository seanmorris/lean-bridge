/** @file Verifier controls only: never treat historical browser counts or synthetic executions as candidate evidence. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addNestedBrowserCells,checkNestedBrowserSelection } from "../../scripts/lib/candidate-nested-browser-cells.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { nestedCheckedRecordNpmPositions } from "./nested-checked-record-npm-fixture.mjs";

const file=relative=>readFileSync(new URL(relative,import.meta.url)),hash=sha256("synthetic verifier control");
const historical=JSON.parse(file("../../docs/evidence/nested-checked-record-browser-20261016/index.json"));
/**
 * Exercise the verifier with historical counts and explicitly synthetic execution hashes.
 *
 * @param old - Original archived counts; this is not a candidate observation.
 */
function simulated(old)
{
	const {counts,controls,route,mode}=old;
	const accepted={...counts,producerCommit: corpusCandidate,consumerCommit: corpusCandidate,controls};
	const result={fields: ["digit","word"],digits: ["0","0"],words: ["5","6"]};
	return {
		accepted,route,original: sha256(canonicalJson(accepted))
		, positions: nestedCheckedRecordNpmPositions[mode]
		, callers: {"check.mjs": sha256(file("../fixtures/nested-checked-record-consumers/javascript.mjs"))}
		, build: {receiptSha256: hash,componentArchiveSha256: hash,runtimeArchiveSha256: hash,bindingIrSha256: hash,authorInputsSha256: hash}
		, typescript: {
			receiptSha256: hash,component: hash,runtime: hash
			, sourceSha256: sha256(file("../fixtures/candidate-npm-consumers/nested-"+mode+".ts"))
			, declarationsSha256: hash
			, emittedSha256: hash
			, compilerSha256: hash
			, tsc: "Version 6.0.0"
			, result: mode==="full" ? {...result,rejected: ["proof","digit","word","relation"],recovered: "3",nested: "13"} : {...result,noInput: true}
		}
	};
}

test("nested verifier rejects a missing engine, ignored proof, foreign package or compile-only TypeScript",()=>{
	const row=simulated(historical.runs[0]); checkNestedBrowserSelection(row);
	for(const alter of [
		r=>{r.accepted.engines.pop();}
		, r=>{r.accepted.consumerCommit=historical.consumerCommit;}
		, r=>{r.typescript.result.rejected.shift();}
		, r=>{delete r.typescript.emittedSha256;}
		, r=>{r.typescript.component=sha256("wrong package");}
		, r=>{r.positions.pop();}
	]){
		const bad=structuredClone(row); alter(bad); bad.original=sha256(canonicalJson(bad.accepted));
		assert.throws(()=>checkNestedBrowserSelection(bad));
	}
});

test("four nested package selections count forty distinct cells; partial or mismatched uploads add none",()=>{
	const verifier="a".repeat(40),pin={verifier,run: 123,job: 456,upload: 789,digest: "sha256:"+hash,voComment: 1};
	const r={
		schemaVersion: 1
		, candidate: corpusCandidate
		, scope: "installed-nested-record-npm"
		, verifier
		, checker: sha256(file("../../scripts/check-nested-checked-record-browser-ci.mjs"))
		, hosted: {
			runId: pin.run
			, runAttempt: 1
			, event: "create"
			, repository: "seanmorris/lean-bridge"
			, workflow: ".github/workflows/candidate-npm-corpus.yml"
			, job: {id: pin.job,name: "Four nested checked-record selections from the sparse candidate"}
			, artifact: {id: pin.upload,sha256: hash,apiDigest: pin.digest,name: "candidate-npm-nested-records-"+corpusCandidate+"-"+verifier}
		}
		, routes: historical.runs.map(simulated)
	};
	const join=(map,body,p)=>{const raw=canonicalJson(body); return addNestedBrowserCells(map,{candidate: corpusCandidate,nestedBrowser: {...pin,sha256: sha256(raw),...p}},()=>raw);};
	const exact=new Map(); assert.equal(addNestedBrowserCells(exact,{},()=>assert.fail()),0); assert.equal(join(exact,r),40);
	assert.ok(exact.has("browser-worker/proof/reviewed-ir/field")); assert.ok(exact.has("node-typescript/checked-record/ordinary-source/parameter"));
	assert.ok(!exact.has("browser-react/checked-record/reviewed-ir/callback-result"));
	const empty=new Map(); assert.throws(()=>join(empty,{...r,routes: r.routes.slice(1)}));
	assert.throws(()=>join(empty,r,{upload: 321})); assert.equal(empty.size,0);
});
