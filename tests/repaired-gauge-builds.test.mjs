/** @file Reject substituted Gauge builds and incomplete installation records. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {gaugeNative} from "../scripts/lib/successor-gauge-contract.mjs";
import {originalGaugeSdk,checkGaugeRebuild,gaugeConfigHashes} from "../scripts/lib/repaired-gauge-builds.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("Gauge cold builds require the right owner, reviewed config, provider path and both installed interfaces",async()=>{
	const h=await originalGaugeSdk(),roots=new Set();
	for(const pass of ["first","second"])for(const entry of h.passes[pass])
{
		const r=entry.row,host=r.host,route=r.route;
		const c={
			product: workshopPackageProduct
			, pass
			, route
			, host
			, root: entry.root
			, author: sha256(entry.root+"/author")
			, output: sha256(entry.root+"/output")
			, targets: [host]
			, cache: {policy: "off",directory: null}
			, config: gaugeConfigHashes[host][route]
			, review: route==="reviewed"?gaugeNative[host].review:null
			, tree: r.tree
			, binding: r.binding
			, receipt: r.receipt
			, archive: r.archive.sha256};
		checkGaugeRebuild(h,pass,entry,c,roots);assert.throws(()=>checkGaugeRebuild(h,pass,entry,c,roots),/reused/u);
		for(const edit of [
			(e,b)=>b.config=gaugeConfigHashes[host][route==="ordinary"?"reviewed":"ordinary"]
			, (e,b)=>b.archive="0".repeat(64)

			, e=>delete e.trial.reoccupied.config
			, e=>delete e.trial.relocated.pkg.initialized]){
			const e=structuredClone(entry),b=structuredClone(c);edit(e,b);assert.throws(()=>checkGaugeRebuild(h,pass,e,b,new Set()));
			}
}
	assert.equal(roots.size,24);
});
