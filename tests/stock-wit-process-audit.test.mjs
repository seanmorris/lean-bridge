/** @file Retain every full WIT original/repaired replay and reject altered sources, deployment, provider and process-audit evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkWitProcessAudit,readWitProcessAuditSources,witProcessAuditSources,witSiteProcessAudit,witObjectProcessAudit} from "../scripts/lib/stock-wit-process-audit.mjs";
import {installedWitSitePins} from "../scripts/lib/repaired-wit-sites.mjs";
const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/wit-process-audit.json",import.meta.url)),accepted=JSON.parse(raw);
test("all eleven WIT site pairs reproduce the complete application reports",async()=>{
	const raw=readFileSync(new URL("../docs/evidence/package-repair-f3376a0/wit-sites-process-audit.json",import.meta.url));
	assert.equal(sha256(raw),"1119fecf80046277ace960a2de448b74b34e84f8e083e31b6f54a1518c0edb51");
	const audit=JSON.parse(raw),{positions}=await witSiteProcessAudit(audit);
	assert.equal(positions.length,32);assert.equal(new Set(positions).size,32);
	assert.equal(Object.keys(audit.reports).length,22);
	for(const damage of [
		r=>{delete r.reports["control-subtype"];}
		, r=>{r.reports["repair-variants"]=r.reports["control-variants"];}
		, r=>{r.sources["scripts/lib/stock-clean-exec.mjs"]="0".repeat(64);}
		, r=>{r.positions=sha256(canonicalJson(positions.slice(2)));}
	]) {
		const bad=structuredClone(audit);damage(bad);
		await assert.rejects(witSiteProcessAudit(bad),assert.AssertionError);
	}
});

test("WIT collection rejects missing boundary programs and changed moved libraries",async()=>{
	const records={};
	for(const {stem} of Object.values(installedWitSitePins))
	{
		const read=name=>readFileSync(new URL("../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));
		records["control-"+stem]=read("wit-"+stem+"-install-control");
		records["repair-"+stem]=read("wit-sites-"+stem);
	}
	const collect=()=>witSiteProcessAudit(key=>records[key]);
	const {record}=await collect();assert.equal(sha256(canonicalJson(record)),"1119fecf80046277ace960a2de448b74b34e84f8e083e31b6f54a1518c0edb51");
	for(const [name,change] of [
		["control-fixed-fin",v=>{delete v.installs.boundary;}]
		, ["repair-lists",v=>{v.installs.original.rows[1].stages[2].selected={};}]
	]) {
		const before=records[name],bad=JSON.parse(before);change(bad);
		records[name]=canonicalJson(bad);
		await assert.rejects(collect(),new RegExp(name+" guarded WIT replay changed","u"));
		records[name]=before;
	}
});

test("the WIT object replay requires both producers and the original Workshop failure probes",async()=>{
	const read=name=>readFileSync(new URL("../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));
	const raw=read("wit-objects-process-audit"),audit=JSON.parse(raw);
	assert.equal(sha256(raw),"fe40b7dc128665072bcb3a0f75d42ca643b8dfd669ed1f6c214f2854f5787b56");
	const {positions}=await witObjectProcessAudit(audit);
	assert.equal(positions.length,22);
	const earlier=read("../successor-c601940/wit-objects-hosted"),repair=read("wit-objects");
	const collect=bytes=>witObjectProcessAudit(name=>name==="control-objects"?earlier:bytes);
	assert.deepEqual((await collect(repair)).record,audit);
	await assert.rejects(collect(earlier),/repair-objects guarded WIT replay changed/u);
	const changed=JSON.parse(repair);
	delete changed.suites.exchange.client.effects.ordinary;
	changed.suites.exchange.independent=sha256(canonicalJson(changed.suites.exchange.client));
	await assert.rejects(collect(canonicalJson(changed)),/repair-objects guarded WIT replay changed/u);
	audit.sources["scripts/run-candidate-wit-meters.mjs"]="0".repeat(64);
	await assert.rejects(witObjectProcessAudit(audit),assert.AssertionError);
});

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
