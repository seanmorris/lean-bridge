/** @file Check independent Composer worker installs before and after relocation. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {phpWorkerKeys} from "../scripts/lib/candidate-php-worker-cells.mjs";
import {checkPhpWorkerInstallPair,installedPhpWorkerInventory,phpWorkerInstallControl,repairedPhpWorkerPositions} from "../scripts/lib/repaired-php-worker-inventory.mjs";
const {old,installs,ids}=await phpWorkerInstallControl(),trial=old.trials[0];
test("the old PHP installation cannot claim the repaired SDK runner even with a recomputed comparison",()=>{
	const record=structuredClone(old);
	record.pins["tests/helpers/native-effect-consumers.mjs"]="3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285";
	const {scope,hosted,comparison,log,...control}=record;
	const changed=sha256(canonicalJson(control));
	assert.notEqual(changed,comparison);
	assert.throws(()=>phpWorkerKeys({scope,hosted,log,...control,comparison: changed}),/native-effect-consumers/u);
});

test("both source-free Composer applications exercise the original client before and after moving",()=>{
	assert.equal(new Set(ids).size,20);checkPhpWorkerInstallPair(installs,trial);
	for(const i of Object.values(installs))
{
		const o=i.result.observations.relocated;assert.equal(Object.keys(o.libraries).length,5);
		assert.deepEqual(o.result,{php: "8.3.6",fork: true,checks: 43,livePhpReferences: 0});
}
});
test("only two real cache-off builds per author route and exact reinstalled repaired packages qualify",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/php-workers.json",import.meta.url)),r=JSON.parse(raw);
	assert.deepEqual(await installedPhpWorkerInventory(raw,new Set()),ids);await assert.rejects(installedPhpWorkerInventory(raw,new Set([ids[0]])));
	for(const change of [
		x=>{x.hosted.attempt++;}
		, x=>{x.candidate=old.candidate;}
		, x=>{x.trials[1].runs.ordinary.original.fork=false;}

		, x=>{x.captures[0].builds[1].author=x.captures[1].builds[1].author;}
		, x=>{x.captures.forEach(c=>{c.builds[0].binding=c.builds[0].receipt;});}
		, x=>{x.trials[0].packs.reviewed.sites={};}
		, x=>{x.installs.reviewed=x.installs.ordinary;}]){
		const x=structuredClone(r);change(x);
		const control={...x};for(const key of ["scope","hosted","log","comparison","installs"])delete control[key];x.comparison=sha256(canonicalJson(control));
		await assert.rejects(repairedPhpWorkerPositions(x));
		}
});
test("a different archive, client, scheduler, interpreter or loaded worker library is not a witness",()=>{
	for(const change of [
		x=>delete x.reviewed
		, x=>{x.ordinary=x.reviewed;}
		, x=>{x.ordinary.caller=x.ordinary.receipt;}
		, x=>{x.reviewed.scheduler.pop();}
		, x=>{delete x.ordinary.result.resolved["revolt/event-loop"];}
		, x=>{x.ordinary.result.direct["amphp/amp"]="v3.1.3";}
		, x=>{x.reviewed.result.phpSha256=x.reviewed.result.composerSha256;}
		, x=>{delete x.ordinary.result.observations.installed.libraries["libleanshared.so"];}
		, x=>{x.reviewed.result.observations.relocated.result.livePhpReferences=1;}]){const x=structuredClone(installs);change(x);assert.throws(()=>checkPhpWorkerInstallPair(x,trial));}
});
