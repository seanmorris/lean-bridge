/** @file Negative controls on installed JS, strict TypeScript and engine-specific cursor/field observations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {gapResult,gapTyped,gapClientFiles,checkGapRow} from "../../scripts/lib/candidate-npm-gap-clients.mjs";
import {addNpmGapCells} from "../../scripts/lib/candidate-npm-gap-cells.mjs";
import {checkGapReceipt} from "../../scripts/lib/candidate-npm-gap-receipt.mjs";
import {npmContractProfiles} from "../../scripts/lib/candidate-npm-contracts.mjs";
const h=n=>String(n).repeat(64);
for(const module of ["Pulls","Gauge","Workshop"]) test(module+" cannot substitute a host, a build, or a different behavior",()=>{
	const facts={route: "reviewed",receipt: h(1),main: h(2),side: h(3)},peer=module==="Gauge"?{side: h(4),broker: h(5)}:null;
	const base={route: facts.route,receipt: facts.receipt,sources: Object.fromEntries(Object.keys(gapClientFiles(module)).map(f=>[f,h(6)])),emitted: h(7),driver: h(8),compiler: h(9),tsc: "5.9.3"};
	const js={js: gapResult(module,false),typed: gapTyped(module)},node={...base,before: js,after: structuredClone(js)};
	checkGapRow(module,node,facts,peer,true);assert.throws(()=>checkGapRow(module,node,facts,peer,false));
	const realm={version: "1.2.3",observations: {page: gapResult(module,false),react: gapResult(module,true),worker: gapResult(module,true)}};
	const browser={...node,wasm: [facts.main,facts.side,...peer?[peer.side,peer.broker]:[]],engines: Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,structuredClone(realm)]))};
	checkGapRow(module,browser,facts,peer,false);assert.throws(()=>checkGapRow(module,browser,facts,peer,true));
	for(const alter of [
		r=>{delete r.after.typed;}
		, r=>{delete r.engines.webkit;}
		, r=>{r.engines.firefox.observations.worker=r.engines.firefox.observations.page;}
		, r=>{delete r.sources["calls.mjs"];}
		, r=>{r.wasm.pop();}
		, r=>{r.receipt=h(7);}
		, r=>{const v=r.engines.chromium.observations.react;if(module==="Pulls") v.cost--;else if(module==="Gauge") v.rejected.pop();else v.cleanup.beforeReturn.writes=0;}
	]){
		const bad=structuredClone(browser);alter(bad);assert.throws(()=>checkGapRow(module,bad,facts,peer,false));
	}
});

test("an async cursor is not a task, callback, object field or a release from another author",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir));
	const ledger=JSON.parse(read("ledger")),r=JSON.parse(read("npm-workshop-cursor")),model={candidate: ledger.candidate,npmWorkshopCursor: ledger.npmWorkshopCursor};
	const map=new Map();assert.equal(addNpmGapCells(map,{},()=>assert.fail("unselected report read")),0);
	assert.equal(addNpmGapCells(map,model,read),10);assert.ok([...map.keys()].every(k=>k.includes("/async-iterator/") && k.endsWith("/signature")));
	const collision=new Map([[Array.from(map.keys()).at(-1),{}]]);assert.throws(()=>addNpmGapCells(collision,model,read));assert.equal(collision.size,1);
	for(const change of [
		x=>{x.report.rows[1].engines.firefox.observations.worker.cleanup.beforeReturn.writes=0;}
		, x=>{delete x.report.rows[0].engines.chromium;}
		, x=>{x.local.rows[0].emitted=x.local.rows[0].sources["typed.mts"];}
		, x=>{x.report.original.builds[1].tree=x.report.original.builds[0].tree;x.local.original=x.report.original;}
		, x=>{x.report.original.upload=x.hosted.upload.id;}
		, x=>{x.report.rows[1].receipt=x.report.rows[0].receipt;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>checkGapReceipt("Workshop",bad.report,bad.local));
	}
});

test("the five npm profiles have only the explicitly refused proof-result positions left without an install",()=>{
	const gaps=execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--gaps"],{encoding: "utf8",maxBuffer: 32<<20}).trim().split("\n").map(JSON.parse);
	for(const p of npmContractProfiles)
	{
		const rs=gaps.filter(r=>r.profile===p);assert.deepEqual(rs.map(r=>r.path).sort(),["ordinary-source","reviewed-ir"]);
		for(const r of rs)
{assert.deepEqual([r.shape,r.position,r.requirement],["proof","result","required-erasure"]);assert.ok(r.compilerRefusal);}
	}
});

test("the sibling release or browser upload cannot stand in for either synchronous package",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir));
	const ledger=JSON.parse(read("ledger")),map=new Map();assert.equal(addNpmGapCells(map,ledger,read),30);
	const pulls=JSON.parse(read("npm-pulls")),gauge=JSON.parse(read("npm-gauge"));
	assert.equal(pulls.hosted.job,gauge.hosted.job);assert.notEqual(pulls.hosted.upload.id,gauge.hosted.upload.id);
	for(const edit of [l=>{l.npmGauge.upload=l.npmPulls.upload;},l=>{l.npmPulls.producerUpload=l.npmGauge.producerUpload;},l=>{l.npmGauge.sha256=l.npmWorkshopCursor.sha256;}])
	{const bad=structuredClone(ledger),out=new Map();edit(bad);assert.throws(()=>addNpmGapCells(out,bad,read));assert.equal(out.size,0);}
	const stripped=structuredClone(gauge);stripped.report.original.builds.shift();stripped.local.original=stripped.report.original;
	assert.throws(()=>checkGapReceipt("Gauge",stripped.report,stripped.local));
});
