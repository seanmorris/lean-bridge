/** @file Negative controls on installed JS, strict TypeScript and engine-specific cursor/field observations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {gapResult,gapTyped,gapClientFiles,checkGapRow} from "../../scripts/lib/candidate-npm-gap-clients.mjs";
import {addNpmGapCells} from "../../scripts/lib/candidate-npm-gap-cells.mjs";
import {checkGapReceipt} from "../../scripts/lib/candidate-npm-gap-receipt.mjs";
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
