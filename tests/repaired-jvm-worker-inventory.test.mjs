/** @file Keep six real, independent publisher calls distinct from the separate JVM installations. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkJvmWorkerInstalls,repairedJvmWorkerBuildReceipt} from "../scripts/lib/repaired-jvm-worker-inventory.mjs";
const raw=p=>readFile(new URL("../docs/evidence/"+p+".json",import.meta.url));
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
