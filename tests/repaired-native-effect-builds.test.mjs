import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {effectUploads} from "../scripts/lib/successor-effect-upload.mjs";
import {nativeEffectBuilds,nativeEffectConfig,nativeEffectControl} from "../scripts/lib/repaired-native-effect-builds.mjs";

for(const suite of ["pulse","journal"])test(suite+" requires eight uncached compiler calls for the four original SDKs",async()=>{
	const old=await nativeEffectControl(suite),{rows}=old,spec=effectUploads[suite].spec;
	const caps=["first","second"].flatMap(pass=>rows.map(row=>{
		const host=row.profile,route=row.path==="ordinary-source"?"ordinary":"reviewed",key=[pass,route,host].join("/");
		return {pass,host,route,author:sha256(key+"/author"),output:sha256(key+"/release"),tree:row.tree,config:nativeEffectConfig[suite][host],
			review:route==="reviewed"?spec.binding:null,profile:"native-"+host+"-"+spec.kind+"-v1",targets:[host],cache:{policy:"off",directory:null},
			binding:row.binding,runtime:row.runtime,receipt:row.receipt,archive:row.archive};
	}));
	assert.match(nativeEffectBuilds(suite,caps,rows,old),/^[a-f0-9]{64}$/u);
	for(const change of [c=>c.pop(),c=>{c[4].author=c[0].author;},c=>{c[0].config=c[0].tree;},c=>{c[1].targets=["c"];},c=>{c[2].review=null;},c=>{c[6].archive=c[0].archive;}]){const c=structuredClone(caps);change(c);assert.throws(()=>nativeEffectBuilds(suite,c,rows,old));}
});
