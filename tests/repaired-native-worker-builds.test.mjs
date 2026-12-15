/** @file Validate native worker builds and their shared runtime. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkWorkerPair,checkWorkerRebuild,originalNativeWorker,workerConfigDigests} from "../scripts/lib/repaired-native-worker-builds.mjs";
import {workerPins} from "../scripts/lib/successor-native-worker-project.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
for(const h of ["c","cpp"])test(h+" host-worker qualification rejects substituted peer SDKs, stale configs and wrong link order",async()=>{
	const old=await originalNativeWorker(h),roots=new Set();
	for(const pass of ["first","second"])
{
		for(const entry of old.passes[pass].builds)
{
			const {root,facts: f}=entry,{route}=f,c={
				product: workshopPackageProduct
				, host: h
				, route
				, pass
				, root
				, author: sha256(root+"/project")
				, output: sha256(root+"/release")
				, targets: [h]
				, cache: {policy: "off",directory: null}
				, config: workerConfigDigests[h][route]
				, review: route==="reviewed"?workerPins[h].review:null
				, tree: f.tree
				, binding: f.binding
				, receipt: f.receipt
				, archive: f.archive.sha256};
			checkWorkerRebuild(old,pass,entry,c,roots);assert.throws(()=>checkWorkerRebuild(old,pass,entry,c,roots),/reused/u);
			for(const x of [{...c,archive: "0".repeat(64)},{...c,config: workerConfigDigests[h][route==="peer"?"ordinary":"peer"]}])assert.throws(()=>checkWorkerRebuild(old,pass,entry,x,new Set()));
}
		for(const p of old.passes[pass].pairs)
{
			checkWorkerPair(old,pass,p);for(const edit of [x=>x.order.reverse(),x=>x.peer=x.row.receipt,x=>x.trial.reoccupied.config.componentOrder.reverse()])
{
				const changed=structuredClone(p);edit(changed);assert.throws(()=>checkWorkerPair(old,pass,changed));
}
}
}
	assert.equal(roots.size,18);
});
