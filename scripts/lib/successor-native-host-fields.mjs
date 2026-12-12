/** @file Credit the Gauge.flip host-object field only after both stock consumer builds exercise the original owners. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {gaugeNative,gaugePublicApi} from "./successor-gauge-contract.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {inspectHostSdk} from "./successor-workshop-sdk.mjs";

const checks=["two-original-owners","copied-payload","rejected-call","partial-output-reclaimed","surviving-owner"];
const hex=s=>assert.match(s,/^[0-9a-f]{64}$/u);
/**
 * Match a rebuilt stock SDK to its pinned public shape, not to an old execution result.
 *
 * @param dir - Compiler records and package receipt for this build.
 * @param h - Native host.
 * @param route - Ordinary or reviewed authoring route.
 * @param blobs - Directory retaining the original compressed archive.
 */
export const inspectGauge=async(dir,h,route,blobs=join(dir,"handoff"))=>{
	const p=gaugeNative[h],ref={binding: p.bindings[Number(route==="reviewed")],sourceTree: p[route],review: route==="reviewed"?p.review:null};
	const {record,manifest,manifestSha256,archivePath}=await inspectHostSdk({dir,blobs,ref,host: h,route,expectedApi: ir=>gaugePublicApi(h,ir,route),caller: p.caller});
	const {library,hostDomain}=manifest,libraries=[library,hostDomain,"liblean_bridge_native.so","libleanshared.so"].sort();
	const publicHeader="include/workshop."+(h==="c"?"h":"hpp");const header=manifest.files[publicHeader].sha256;
	const row={...record,profile: h,path: route==="ordinary"?"ordinary-source":"reviewed-ir",header,caller: p.caller,manifest: manifestSha256,checks,stdout: sha256(p.output),libraries,library};
	return {row,archivePath,selected: Object.fromEntries(libraries.map(n=>[n,manifest.files["lib/"+n].sha256]))};
};
/**
 * Reject a substituted provider or a trace from before the installation was relocated.
 *
 * @param trial - Original executable observations.
 * @param row - Compiler and caller identities.
 * @param selected - Library digests from the authenticated archive.
 */
export const checkGaugeTrial=(trial,row,selected)=>{
	checkValueTrial(trial,row,"host-fields",selected);
	for(const o of [trial.buildTree,...[trial.installed,trial.relocated,trial.reoccupied].flatMap(s=>[s.pkg,s.config])])
	{assert.deepEqual(o.componentOrder,[row.library]);assert.deepEqual(o.initialized,Object.values(o.providers).sort());assert.deepEqual(o.selected,selected);}
};
/**
 * Both independently compiled builds must exercise the field in a paired ordinary and reviewed installation of each host.
 *
 * @param passes - Both sets of validated compiler records, archive identities and observations.
 */
export function gaugePositions(passes)
{
	assert.deepEqual(Object.keys(passes).sort(),["first","second"]);const roots=[],ids=[];
	for(const pass of ["first","second"])
	{
		const list=passes[pass];assert.deepEqual(list.map(v=>[v.row.host,v.row.route]),["c","cpp"].flatMap(h=>["ordinary","reviewed"].map(r=>[h,r])));
		for(const [i,{root,row: r,trial,selected}] of list.entries())
		{
			hex(root);roots.push(root);const {host: h,route}=r,p=gaugeNative[h],rev=route==="reviewed";
			assert.deepEqual([r.tree,r.binding,r.caller,r.checks,r.stdout,r.profile,r.path],[p[route],p.bindings[Number(rev)],p.caller,checks,sha256(p.output),h,rev?"reviewed-ir":"ordinary-source"]);
			assert.equal(r.archive.path,"archives/workshop-1.0.0-"+h+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
			for(const v of [r.archive.sha256,r.receipt,r.document,r.runtime,r.elaboration,r.manifest,r.header])hex(v);
			assert.equal(r.libraries.length,4);assert.equal(new Set(r.libraries).size,4);assert.ok(r.libraries.includes(r.library));assert.ok(r.libraries.includes("liblean_bridge_native.so")&&r.libraries.includes("libleanshared.so"));
			checkGaugeTrial(trial,r,selected);
			if(pass==="first")ids.push([h,"host-object",r.path,"field"].join("/"));else
			{assert.deepEqual(r,passes.first[i].row);assert.deepEqual(selected,passes.first[i].selected);}
		}
	}
	assert.equal(new Set(roots).size,8);assert.equal(new Set(passes.first.map(o=>o.row.archive.sha256)).size,4);return ids.sort();
}
