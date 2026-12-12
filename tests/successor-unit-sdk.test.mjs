/** @file A verified general callback package supplies artifact identity, never the dedicated Unit caller's behavior. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {unitInputs,unitRow,unitRoutes,unitContract,nativeUnitPositions} from "../scripts/lib/successor-native-unit.mjs";
import {unitLane,unitScope,verifiedUnitPositions} from "../scripts/lib/successor-native-unit-upload.mjs";
import {nestedProduct as product} from "../scripts/lib/successor-native-nested.mjs";

const trial=r=>{
	const stage=prefix=>({status: "passed",exit: 0,checks: 5,stdout: r.stdout,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}],selected: r.selected,providers: Object.fromEntries(r.libraries.map(n=>[n,prefix+"/lib/"+n]))});
	const a=stage("installed sdk"),b=stage("moved sdk"),moved={pkg: b,config: b};
	return {receipt: r.receipt,caller: r.caller,binding: r.binding,archive: r.archive.sha256,manifest: r.manifest,unchangedExecutables: true,buildTree: a,installed: {pkg: a,config: a},relocated: moved,reoccupied: moved,binaries: {pkg: sha256("pkg"),config: sha256("cmake")}};
};
test("Unit admission binds both passes of each original release to the small Unit program, not its parent callback workload",async()=>{
	const rows=[];for(const host of ["c","cpp"])
	{
		const {pin,parent,caller}=await unitInputs(host);
		for(const route of unitRoutes)
		{
			const original=parent.routes[route],row=unitRow(host,route,original);assert.equal(row.caller,sha256(caller));assert.notEqual(row.caller,original.caller);
			assert.equal(row.archive.path,host==="c"?"archives/callables-1.0.0-c.tar.gz":"archives/callables-api-1.0.0-cpp.tar.gz");
			rows.push({parent: pin,row,contract: unitContract,trials: {first: trial(row),second: trial(row)}});
		}
	}
	const ids=await nativeUnitPositions(rows);assert.equal(ids.length,4);assert.ok(ids.every(id=>id.endsWith("/callback-parameter")));
	const compilers=Object.fromEntries(["c","cpp"].map(h=>[h,{command: "/usr/bin/"+(h==="c"?"cc":"c++"),version: "13.3.0",sha256: sha256(h)}]));
	const data={product,verifier: unitLane.verifier,compilers,rows},hosted={run: unitLane.run,job: unitLane.job,attempt: 1,upload: 1,bytes: 100,log: sha256("log"),digest: "sha256:"+sha256("zip")};
	const receipt={...data,scope: unitScope,hosted,comparison: sha256(canonicalJson(data)),positions: ids};assert.deepEqual(await verifiedUnitPositions(receipt),ids);
	for(const job of [150428155833,150428649775])await assert.rejects(verifiedUnitPositions({...receipt,hosted: {...hosted,job}}));
	await assert.rejects(verifiedUnitPositions({...receipt,comparison: sha256("other input")}));
	for(const bad of [r=>{r[0].parent=r[2].parent;},r=>{r[1].trials.second.reoccupied=r[1].trials.second.installed;},r=>{delete r[3].trials.first;},r=>{r[0].row.checks=47037;}])
	{const copy=structuredClone(rows);bad(copy);await assert.rejects(nativeUnitPositions(copy));}
});
