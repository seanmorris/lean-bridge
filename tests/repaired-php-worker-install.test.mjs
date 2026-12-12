import assert from "node:assert/strict";
import test from "node:test";
import {checkPhpWorkerInstallPair,phpWorkerInstallControl} from "../scripts/lib/repaired-php-worker-inventory.mjs";
const {old,installs,ids}=await phpWorkerInstallControl(),trial=old.trials[0];
test("both source-free Composer applications exercise the original client before and after moving",()=>{
	assert.equal(new Set(ids).size,20);checkPhpWorkerInstallPair(installs,trial);
	for(const i of Object.values(installs)){
		const o=i.result.observations.relocated;assert.equal(Object.keys(o.libraries).length,5);
		assert.deepEqual(o.result,{php:"8.3.6",fork:true,checks:43,livePhpReferences:0});
	}
});
test("a different archive, client, scheduler, interpreter or loaded worker library is not a witness",()=>{
	for(const change of [x=>delete x.reviewed,x=>{x.ordinary=x.reviewed;},x=>{x.ordinary.caller=x.ordinary.receipt;},
		x=>{x.reviewed.scheduler.pop();},x=>{delete x.ordinary.result.resolved["revolt/event-loop"];},
		x=>{x.ordinary.result.direct["amphp/amp"]="v3.1.3";},x=>{x.reviewed.result.phpSha256=x.reviewed.result.composerSha256;},
		x=>{delete x.ordinary.result.observations.installed.libraries["libleanshared.so"];},
		x=>{x.reviewed.result.observations.relocated.result.livePhpReferences=1;}])
	{const x=structuredClone(installs);change(x);assert.throws(()=>checkPhpWorkerInstallPair(x,trial));}
});
