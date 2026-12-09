/** @file Negative controls on installed JS, strict TypeScript and engine-specific cursor/field observations. */
import assert from "node:assert/strict";
import test from "node:test";
import {gapResult,gapTyped,gapClientFiles,checkGapRow} from "../../scripts/lib/candidate-npm-gap-clients.mjs";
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
