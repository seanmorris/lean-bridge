/** @file Count only the observable record member, on both authors and distinct installed SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {nativeContainerField} from "../scripts/lib/candidate-native-container-fields.mjs";
import {containerSpec} from "../scripts/lib/successor-native-container-sites.mjs";

for(const [name,shape] of [["aliases","alias"],["lists","list"]])test(name+" requires both original callers to read the named member on each author route",async()=>{
	const spec=await containerSpec(name),ref=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/native-"+name+"-fields.json",import.meta.url)));
	const rows=[];
	for(const r of ref.rows)
	{
		const route=r.path==="reviewed-ir"?"reviewed":"ordinary",b=await spec.caller(route,r.profile);
		const fact=nativeContainerField(spec.review(),name,r.profile,b);
		assert.equal(sha256(b),r.caller);assert.deepEqual(fact,r.member);assert.throws(()=>nativeContainerField(spec.review(),name,r.profile,Buffer.from("unused member")));
		rows.push({...r,tree: r.sourceTree,sites: [fact.shape+"/"+fact.position]});
	}
	const positions=spec.positions(rows);
	assert.deepEqual(positions,["c","cpp"].flatMap(h=>["ordinary-source","reviewed-ir"].map(a=>[h,shape,a,"field"].join("/"))));
	for(const mutate of [rr=>rr.pop(),rr=>{rr[0]=rr[1];},rr=>{rr[2].sites=[shape+"/result"];},rr=>{rr[1].caller=rr[0].caller;},rr=>{rr[1].stdout=rr[0].stdout;}])
	{const other=structuredClone(rows);mutate(other);assert.throws(()=>spec.positions(other));}
});
