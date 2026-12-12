/** @file Verify the actual C/C++ alias and list members read by the installed Packet consumers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {nativeAliasConsumer} from "../../tests/helpers/native-alias-consumers.mjs";
import {nativeAliasReviewedIr,nativeAliasSignatures} from "../../tests/helpers/native-alias-fixture.mjs";
import {nativeListConsumer} from "../../tests/helpers/native-list-consumers.mjs";
import {listReviewedIr,listSignatures} from "../../tests/helpers/list-fixture.mjs";
import {nativeContainerField} from "./candidate-native-container-fields.mjs";
import {inspectStockValueSdk,nestedHosts,nestedRoutes} from "./successor-native-nested.mjs";

const info={
	aliases: ["native-aliases","Aliases","alias","29856b6d40ab2165b968c4a96d10dabac3b00ab2bdc3253f0f28e3fb68449e9b","d9db93f45774ffab11d9144d33402d8ae6aa325c2887c95b0788fa90b7b87d7d"]
	, lists: ["npm-lists","Lists","list","410007916439f78046c9fcb45672ceab64b8020d66e19f940dd58e787888ee38","3167630ad968b014f86afe3f36e39016fd153918261c74ca8bab4b6d9831cd4f"]
};
/**
 * Reconstruct the two original author projects and the caller identities checked against their fixture.
 *
 * @param name - Original public package.
 */
export async function containerSpec(name)
{
	assert.ok(Object.hasOwn(info,name));const [folder,module,shape,source,pin]=info[name],alias=name==="aliases";
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/native-"+name+"-fields.json",import.meta.url));
	assert.equal(sha256(raw),pin);const ref=JSON.parse(raw),old=(route,h)=>ref.rows.find(r=>r.path===(route==="ordinary"?"ordinary-source":"reviewed-ir")&&r.profile===h);
	const pins=Object.fromEntries(nestedRoutes.map(r=>[r,old(r,"c").sourceTree])),review=alias?nativeAliasReviewedIr:listReviewedIr;
	const fixture="tests/fixtures/onboarding/"+folder,config=route=>({schemaVersion: 1,modules: [module],targets: Object.fromEntries(nestedHosts.map(h=>[h,{name,version: "1.0.0"}])),...route==="ordinary"?{exports: (alias?nativeAliasSignatures:listSignatures).map(s=>s.name)}:{}});
	const caller=async (route,h)=>{
		const b=Buffer.from(await (alias?nativeAliasConsumer:nativeListConsumer)(h));assert.equal(sha256(b),old(route,h).caller);return b;
	};
	const positions=rows=>{
		assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);const ids=[];
		for(const route of nestedRoutes)
		{
			const path=old(route,"c").path,rr=rows.filter(r=>r.path===path);assert.deepEqual(rr.map(r=>r.profile).sort(),nestedHosts);
			for(const key of ["receipt","tree","binding","model"])assert.equal(new Set(rr.map(r=>r[key])).size,1,key);
			for(const r of rr)
			{
				const prior=old(route,r.profile);assert.deepEqual([r.tree,r.model,r.binding,r.caller,r.header,r.checks,r.stdout,r.sites],[pins[route],prior.model,prior.binding,prior.caller,prior.header,prior.checks,prior.stdout,[shape+"/field"]]);
				assert.equal(r.archive.path,prior.archive.path);assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
				for(const d of [r.archive.sha256,r.receipt,r.runtime,r.manifest])assert.match(d,/^[0-9a-f]{64}$/u);
				ids.push([r.profile,shape,path,"field"].join("/"));
			}
		}
		assert.equal(new Set(ids).size,4);return ids.sort();
	};
	const inspect=async (dir,route,read,visit,blobs=dir)=>{
		const callers=Object.fromEntries(await Promise.all(nestedHosts.map(async h=>[h,await caller(route,h)])));
		return inspectStockValueSdk(dir,route,visit,blobs,{
			name,module,source,expected: review(),configuration: config(route)
			, tree: pins[route]
			, lean: read(fixture+"/"+module+".lean")
			, header: h=>"include/"+name+(h==="c"?".h":".hpp")
			, witness: (ir,h,header)=>{
				const b=callers[h],prior=old(route,h),fact=nativeContainerField(ir,name,h,b);
				assert.deepEqual(fact,prior.member);assert.equal(sha256(header),prior.header);
				const checks=prior.checks,stdout=shape+"-ok:"+checks+"\n";assert.equal(sha256(stdout),prior.stdout);
				return {caller: b,sites: [fact.shape+"/"+fact.position],values: {checks},stdout,checks};
			}
		});
	};
	return {fixture,pins,review,config,caller,reviewFile: "reviewed.binding-ir.json",positions,inspect};
}
