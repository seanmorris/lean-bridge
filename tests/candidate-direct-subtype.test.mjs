import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {structuralSubtypeReview} from "./helpers/structural-subtype-installed-fixture.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,directOutput,subtypeHosts,subtypeObserved,subtypePins} from "../scripts/lib/candidate-direct-subtype.mjs";

test("the candidate review names exactly the direct input constructor, not a produced-result check",()=>{
	const review=structuralSubtypeReview();assert.equal(sha256(canonicalJson(review)),subtypePins.review);checkSubtypeDeclaration(review);
	for(const change of [
		d=>{d.parameters=[];},d=>{d.parameters[0].type.name="int";},d=>{d.source.declaration+="Other";},
		d=>{d.source.extensions["lean-lang.org/refinements"].parameters[0].constructor=null;},
		d=>{d.source.extensions["lean-lang.org/refinements"].result.constructor="StructuralSubtypes.checkedPositive";}
	]){
		const copy=structuredClone(review);change(copy.declarations.find(d=>d.name==="scalar"));assert.throws(()=>checkSubtypeDeclaration(copy));
	}
});
for(const [h,host] of Object.entries(subtypeHosts)){
	test(h+": the focused caller checks both the accepted value and exact refusal on either author route",async()=>{
		const path=new URL("./fixtures/candidate-direct-subtype/"+host.boundary,import.meta.url),bytes=await readFile(path);
		assert.deepEqual(adaptSubtypeCaller(bytes,"ordinary-source"),bytes);
		assert.equal(adaptSubtypeCaller(bytes,"reviewed-ir").toString(),bytes.toString().replace("arg0 was rejected","value0 was rejected"));
		assert.match(bytes.toString(),/arg0 was rejected by StructuralSubtypes\.checkedPositive/u);
		assert.ok(bytes.includes("checkedPositive rejected zero"));assert.throws(()=>adaptSubtypeCaller(bytes,"other"));
	});
	test(h+": every installed mode must report the full corpus and the recovery call after rejection",()=>{
		const full='{"checks":4119,"rejections":1042,"snapshotControls":6}\n',out=[full,directOutput],portable=h==="ruby"||h==="rust",php=h==="php-native";
		const create=()=>({archive:"a".repeat(64),source:"b".repeat(64),bounds:"c".repeat(64),observations:portable?
			[false,true].map(relocated=>({relocated,outputs:[...out]})):
			out.map((s,i)=>({id:i?"boundary":"original",source:(i?"c":"b").repeat(64),...php?{cold:{weak:s,strict:s},relocated:{weak:s,strict:s}}:{original:s,relocated:s}}))});
		assert.equal(subtypeObserved(h,create()).checks,4119);
		for(const [i,bad] of [[0,full.replace("1042","1041")],[1,directOutput.replace("zero\n1","zero\n0")],[1,directOutput.replace(/^[0-9]+/u,"7")]]){
			const c=create();if(portable)c.observations[1].outputs[i]=bad;else if(php)c.observations[i].relocated.strict=bad;else c.observations[i].relocated=bad;
			assert.throws(()=>subtypeObserved(h,c));
		}
		const c=create();c.observations.pop();assert.throws(()=>subtypeObserved(h,c));
	});
}
