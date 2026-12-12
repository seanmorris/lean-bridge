/** @file Keep six real, independent publisher calls distinct from the separate JVM installations. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkJvmWorkerInstalls,repairedJvmWorkerBuildReceipt,repairedJvmWorkerPositions} from "../scripts/lib/repaired-jvm-worker-inventory.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
test("the recovered JVM releases qualify forty distinct installed positions without borrowing host, route or cursor evidence",async()=>{
	const h=k=>raw("candidate-226b7fe8/jvm-"+k),r=k=>raw("package-repair-f3376a0/jvm-worker-"+k);
	const receipts={old: await h("workers"),delivery: await h("worker-delivery"),oldCursors: await h("async-iterators"),builds: await r("builds"),control: await r("install-controls"),cursors: await r("cursor-interfaces"),fresh: await r("installs")};
	assert.equal(sha256(receipts.fresh),"3c8abc19128293f83e572c2dd7484d21d6fd8caf66c35edbc4790b57b263c0bd");
	const check=(v,existing=new Set())=>repairedJvmWorkerPositions(v,existing),keys=check(receipts);
	assert.equal(keys.length,40);assert.equal(keys.filter(k=>k.includes("/async-iterator/")).length,4);
	assert.throws(()=>check(receipts,new Set([keys[0]])));
	for(const edit of [
		v=>{v.groups.reviewed[1]=v.groups.ordinary[1];}
		, v=>{v.groups.ordinary[0].semantic.outputs.pop();}
		, v=>{v.groups.reviewed[0].semantic.compiled["InstalledKtClientKt.class"]="f".repeat(64);}
	]){
		const d=JSON.parse(receipts.fresh);edit(d);assert.throws(()=>check({...receipts,fresh: canonicalJson(d)}));
	}
});
test("verified repaired cursor declarations and earlier clients do not establish a repaired installed call",async()=>{
	const old=await raw("candidate-226b7fe8/jvm-workers"),builds=await raw("package-repair-f3376a0/jvm-worker-builds");
	const delivery=await raw("candidate-226b7fe8/jvm-worker-delivery"),control=await raw("package-repair-f3376a0/jvm-worker-install-controls");
	const cursors=await raw("package-repair-f3376a0/jvm-worker-cursor-interfaces"),oldCursors=await raw("candidate-226b7fe8/jvm-async-iterators");
	assert.equal(sha256(cursors),"e64dfb5918f965c5003c2e47f295eccec1c23b54211bdcdceba5c8d63d1fd111");
	const c=JSON.parse(cursors),before=JSON.parse(oldCursors),p=repairedJvmWorkerBuildReceipt(old,builds);
	for(const route of ["ordinary","reviewed"])
	{
		const v=c.routes[route],b=before.routes[route],pkg=p.packs[route];
		assert.deepEqual([v.facades,v.sites,v.jar,v.pom,v.upload],[b.facades,b.sites,pkg.artifacts[0].sha256,pkg.artifacts[1].sha256,p.hosted.uploads[route].id]);
	}
	assert.throws(()=>repairedJvmWorkerPositions({old,builds,delivery,control,cursors,oldCursors,fresh: control},new Set()));
});
test("repaired Maven worker publications match all original JARs and POMs and retain six genuine build identities",async()=>{
	const previous=await raw("candidate-226b7fe8/jvm-workers"),bytes=await raw("package-repair-f3376a0/jvm-worker-builds");
	const r=repairedJvmWorkerBuildReceipt(previous,bytes);assert.equal(Object.keys(r.packs).length,3);assert.notEqual(r.packs.peer.component,r.packs.ordinary.component);
	assert.throws(()=>repairedJvmWorkerBuildReceipt(previous,previous));
	const bad=structuredClone(r);bad.passes[1].builds=bad.passes[0].builds;assert.throws(()=>repairedJvmWorkerBuildReceipt(previous,canonicalJson(bad)));
});
test("four standalone Java/Kotlin control installs reproduce the original compiled clients, dependencies and lifecycle behavior",async()=>{
	const old=JSON.parse(await raw("candidate-226b7fe8/jvm-workers")),prior=await raw("candidate-226b7fe8/jvm-worker-delivery");
	const control=await raw("package-repair-f3376a0/jvm-worker-install-controls");
	assert.equal(sha256(control),"a2e8730d454d9db4a95f1dcb356b052e9c5e3863711f3c9f30a84bddb4fca79e");
	const r=JSON.parse(control);checkJvmWorkerInstalls(prior,old,r,false);assert.throws(()=>checkJvmWorkerInstalls(prior,old,r,true));
	for(const edit of [
		v=>v.groups.reviewed.pop()
		, v=>v.groups.ordinary[0].semantic.outputs.pop()
		, v=>{v.groups.reviewed[0].semantic.compiled["Installed.class"]="0".repeat(64);}
	]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>checkJvmWorkerInstalls(prior,old,bad,false));
	}
});
