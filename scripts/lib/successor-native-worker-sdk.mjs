/** @file Authenticate the public Box → Dial callback, its consumer, and the separately built peer sharing its owner. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workerPins} from "./successor-native-worker-project.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {inspectHostSdk} from "./successor-workshop-sdk.mjs";

const hex=s=>assert.match(s,/^[a-f0-9]{64}$/u);
export const workerOrders=[["workshop","peer"],["peer","workshop"]],workerRoutes=["ordinary","peer","reviewed"];
export const workerSupport="14a558ee2c82fafcdab0d0899563334e80a69d6bf723ac6a0858a43d68bf1c13";
/**
 * Observable identity and lifecycle assertions of the unmodified application.
 *
 * @param h - Installed host.
 */
export const workerOutput=h=>"object positions: immediate Box identity; callback received Box and returned the original Dial\n"+(h==="c"?"installed C workers: identity, callbacks, errors and cleanup":"installed C++ bound futures and streams")+"\n";
/**
 * Load the exact, previously reviewed document instead of deriving the reviewed route from today's ordinary build.
 *
 * @param h - Native owner.
 */
export const workerReviewBytes=h=>{
	assert.ok(Object.hasOwn(workerPins,h));const b=readFileSync(new URL("../../tests/fixtures/successor-host-workers/"+h+".binding-ir.json",import.meta.url));assert.equal(sha256(b),workerPins[h].review);return b;
};
/**
 * Verify the leased callback argument and reply, their nominal owners and declared errors.
 *
 * @param h - Native owner.
 * @param ir - Public compiled interface.
 */
export const checkWorkerHandoff=(h,ir)=>{
	assert.ok(Object.hasOwn(workerPins,h));const one=(array,id)=>{const found=array.filter(x=>x.id===id);assert.equal(found.length,1,id);return found[0];};
	const nominal=name=>"host:meter."+name,box=nominal("Box"),dial=nominal("Dial");
	for(const [id,identity] of [[box,"weak-canonical"],[dial,"strong-canonical"]])
	{const t=one(ir.types,id);assert.deepEqual([t.kind,t.representation,t.host],["resource","identity",{identity,dynamic: false,targets: [h]}]);}
	const d=one(ir.declarations,"lean:Jobs.handoff"),[arg,lookup,measure]=d.parameters;assert.equal(d.parameters.length,3);
	assert.deepEqual([arg.type,arg.ownership,d.resultMode,d.result.type],[{kind: "named",id: box},"lease","promise",{kind: "primitive",name: "uint32"}]);
	for(const [param,input,output] of [[lookup,box,{kind: "named",id: dial}],[measure,dial,{kind: "primitive",name: "uint32"}]])
	{
		const t=one(ir.types,param.type.id),cb=t.callable;
		assert.deepEqual([t.kind,t.representation,param.ownership,t.source.extensions["lean-bridge.dev/callback-scheduler"]],["callback","identity","lease","owner-event-loop"]);
		assert.deepEqual(cb.parameters.map(p=>[p.type,p.ownership]),[[{kind: "named",id: input},"lease"]]);
		assert.deepEqual([cb.result.type,cb.result.ownership,cb.resultMode,cb.failure.errors],[output,output.kind==="named"?"lease":"copy","value",["error:"+(h==="c"?"CCallbackError":"CppCallbackException")]]);
	}
};
const inspectApi=(h,route,imports)=>{
	const p=workerPins[h],ir=JSON.parse(workerReviewBytes(h));
	if(route==="peer")
	{ir.component={id: "peer@1.0.0",name: "peer",version: "1.0.0"};ir.documentation.summary="Compiled host-object API for peer.";}
	assert.equal(hashBindingIr(ir),route==="peer"?p.peerBinding:p.binding);checkWorkerHandoff(h,ir);
	const d=ir.declarations.find(f=>f.id==="lean:Jobs.handoff");assert.equal(d.source.extensions["lean-bridge.dev/host-imports-sha256"],hashBindingIr(imports));return ir;
};
/**
 * Inspect an exact package and the resources it shares with its peer.
 *
 * @param dir - Compiler and receipt directory.
 * @param h - Native owner.
 * @param route - Ordinary, peer or reviewed.
 * @param blobs - Directory retaining the compressed SDK.
 */
export const inspectWorker=async(dir,h,route,blobs=join(dir,"handoff"))=>{
	const p=workerPins[h],ref={sourceTree: p[route],binding: route==="peer"?p.peerBinding:p.binding,review: route==="reviewed"?p.review:null};
	const sdk=await inspectHostSdk({dir,blobs,host: h,route,ref,expectedApi: imports=>inspectApi(h,route,imports),caller: p.caller}),m=sdk.manifest;
	assert.match(m.workerLedger,/^liblb_task_resources_[0-9a-f]{64}\.so$/u);assert.ok(m.files["share/lean-bridge/generated-workers.lean"]);if(h==="cpp")assert.equal(m.cppTaskSupportAbi,2);
	const libs=[m.library,m.hostDomain,m.workerLedger,"liblean_bridge_native.so","libleanshared.so"];
	const facts={...sdk.record,manifest: sdk.manifestSha256,library: m.library,domain: m.hostDomain,ledger: m.workerLedger,selected: Object.fromEntries(libs.map(n=>[n,m.files["lib/"+n].sha256]))};
	return {sdk,facts};
};
/**
 * Count only callback argument and result, from both builds, applications, linkers and link orders.
 *
 * @param passes - Retained builds and installation trials.
 * @param h - Native owner.
 */
export const workerPositions=(passes,h)=>{
	const pin=workerPins[h],roots=[],ids=[];assert.deepEqual(Object.keys(passes).sort(),["first","second"]);
	for(const pass of ["first","second"])
	{
		const {builds,pairs}=passes[pass];assert.deepEqual(builds.map(b=>b.facts.route),workerRoutes);assert.equal(pairs.length,4);
		for(const {root,facts: r} of builds)
		{
			hex(root);roots.push(root);const name=r.route==="peer"?"peer":"workshop";
			assert.deepEqual([r.host,r.tree,r.binding,r.archive.path],[h,pin[r.route],name==="peer"?pin.peerBinding:pin.binding,"archives/"+name+"-1.0.0-"+h+".tar.gz"]);
			assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);for(const v of [r.archive.sha256,r.document,r.elaboration,r.receipt,r.runtime,r.manifest,...Object.values(r.selected)])hex(v);
			assert.match(r.ledger,/^liblb_task_resources_[0-9a-f]{64}\.so$/u);assert.deepEqual(Object.keys(r.selected).sort(),[r.library,r.domain,r.ledger,"liblean_bridge_native.so","libleanshared.so"].sort());
		}
		if(pass==="second")assert.deepEqual(builds.map(b=>b.facts),passes.first.builds.map(b=>b.facts));
		const [ordinary,peer,reviewed]=builds.map(b=>b.facts);assert.equal(new Set([ordinary,peer,reviewed].map(b=>b.archive.sha256)).size,3);let i=0;
		for(const r of [ordinary,reviewed])
		{
			assert.deepEqual([r.domain,r.ledger,r.runtime],[peer.domain,peer.ledger,peer.runtime]);assert.notEqual(r.library,peer.library);
			for(const n of [r.domain,r.ledger,"liblean_bridge_native.so","libleanshared.so"])assert.equal(r.selected[n],peer.selected[n]);
			const selected={...r.selected,...peer.selected},row={profile: h,caller: pin.caller,binding: r.binding,archive: r.archive,receipt: r.receipt,manifest: r.manifest,checks: 1,stdout: sha256(workerOutput(h)),libraries: Object.keys(selected).sort()};
			for(const order of workerOrders)
			{
				const pair=pairs[i++];assert.deepEqual([pair.route,pair.order,pair.peer,pair.peerManifest,pair.support,pair.row,pair.selected],[r.route,order,peer.receipt,peer.manifest,h==="c"?workerSupport:null,row,selected]);hex(pair.project);
				checkValueTrial(pair.trial,row,"host-worker",selected);
				for(const o of [pair.trial.buildTree,...[pair.trial.installed,pair.trial.relocated,pair.trial.reoccupied].flatMap(s=>[s.pkg,s.config])])
				{assert.deepEqual(o.selected,selected);assert.deepEqual(o.initialized,Object.values(o.providers).sort());assert.deepEqual(o.componentOrder,order.map(n=>n==="peer"?peer.library:r.library));}
			}
			if(pass==="first")for(const position of ["callback-parameter","callback-result"])ids.push([h,"host-object",r.route==="ordinary"?"ordinary-source":"reviewed-ir",position].join("/"));
		}
	}
	assert.equal(new Set(roots).size,6);return ids.sort();
};
/**
 * Hash canonical evidence for comparison with the original job log.
 *
 * @param x - Structured evidence.
 */
export const workerHash=x=>sha256(canonicalJson(x));
