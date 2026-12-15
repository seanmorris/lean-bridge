/** @file Retain every full WIT original/repaired replay and reject altered sources, deployment, provider and process-audit evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkWitProcessAudit,readWitProcessAuditSources,witProcessAuditSources} from "../scripts/lib/stock-wit-process-audit.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/wit-process-audit.json",import.meta.url)),accepted=JSON.parse(raw);
test("ten fresh original/repaired WIT replay records match their full accepted contracts under the actual guarded workers",()=>{
	assert.equal(raw.toString(),canonicalJson(accepted));
	assert.deepEqual(accepted.sources,witProcessAuditSources);
	checkWitProcessAudit(accepted);
});
test("fresh WIT reports must bind the actual workers, never a mix of past and current observers",()=>{
	const sources=readWitProcessAuditSources();
	for(const [path,digest] of Object.entries(sources))
		assert.equal(digest,sha256(readFileSync(new URL("../"+path,import.meta.url))),path);
	const fresh={...accepted,sources};
	checkWitProcessAudit(fresh,true);
	assert.throws(()=>checkWitProcessAudit(accepted,true));
	assert.throws(()=>checkWitProcessAudit(fresh));
	const path="scripts/reinstall-recursive-wit-sdk.mjs";
	const mixed={...accepted,sources: {...sources,[path]: accepted.sources[path]}};
	for(const mode of [false,true])assert.throws(()=>checkWitProcessAudit(mixed,mode));
});
test("missing, extra, stale-source or modified WIT process audit records reject",()=>{
	for(const damage of [
		r=>{delete r.records["wit-recursive-control"];}
		, r=>{r.records.extra=r.records["wit-callables-control"];}
		, r=>{r.sources["scripts/lib/stock-clean-exec.mjs"]="0".repeat(64);}
		, r=>{r.baselines["wit-sdk.json"]="0".repeat(64);}
		, r=>{r.records["wit-callables-repair"].sha256="0".repeat(64);}
	]) {
		const bad=structuredClone(accepted);damage(bad);assert.throws(()=>checkWitProcessAudit(bad));
	}
});
test("rehashed forged WIT observations, hosted provenance and relocation/library selections still reject",()=>{
	for(const [key,damage]of [
		["wit-callables-control",r=>{r.fresh.rows[0].stages[2].selected={};}]
		, ["wit-structured-callables-repair",r=>{r.hosted.job++;}]
		, ["wit-collections-repair",r=>{r.fresh.rows[1].stages.pop();}]
		, ["wit-compounds-control",r=>{r.observedPositions.pop();}]
		, ["wit-recursive-control",r=>{delete r.installs[0].stages.reoccupied;}]
		, ["wit-recursive-repair",r=>{r.installs[1].probes={};}]
	]) {
		const bad=structuredClone(accepted),row=bad.records[key];damage(row.receipt);row.sha256=sha256(canonicalJson(row.receipt));assert.throws(()=>checkWitProcessAudit(bad));
	}
});
