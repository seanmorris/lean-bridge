/** @file Check Workshop calls across the installed host profiles. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {originalHostWorkshops,checkWorkshopBuild,checkWorkshopClient,hostWorkshopConfig} from "../scripts/lib/repaired-workshop-hosts.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("stock Workshop controls bind twelve distinct builds and all sixteen actual co-installation trials",async()=>{
	const old=await originalHostWorkshops(),seen=new Set();
	for(const pass of ["first","second"])for(const r of old.data.rows)
{
		const {host,route}=r,base=pass+"/"+host+"/"+route;
		const cap={
			pass
			, host
			, route
			, product: workshopPackageProduct
			, root: sha256(base)
			, author: sha256(base+"/author")
			, output: sha256(base+"/output")
			, targets: [host]
			, cache: {policy: "off",directory: null}
			, tree: r.tree
			, config: hostWorkshopConfig[host][route]
			, review: route==="reviewed"?r.document:null
			, binding: r.binding,receipt: r.receipt,archive: r.archive.sha256};
		checkWorkshopBuild(old,pass,host,route,r,cap,seen);
		assert.throws(()=>checkWorkshopBuild(old,pass,host,route,r,cap,seen),/reused/u);
		for(const change of [c=>c.config=sha256("wrong"),c=>c.archive=undefined,c=>c.cache.policy="read",c=>c.receipt=r.runtime])
{
			const b=structuredClone(cap);change(b);assert.throws(()=>checkWorkshopBuild(old,pass,host,route,r,b,new Set()));
}
}
	assert.equal(seen.size,36);for(const pair of old.data.pairs)checkWorkshopClient(old,pair);
	for(const change of [
		p=>p.peer=p.row.receipt
		, p=>p.order.reverse()
		, p=>delete p.trial.reoccupied.pkg
		, p=>p.trial.relocated.config.initialized.pop()

		, p=>p.row.caller=sha256("worker not Workshop")
		, p=>p.trial.installed.pkg.componentOrder.reverse()]){
		const bad=structuredClone(old.data.pairs[0]);change(bad);assert.throws(()=>checkWorkshopClient(old,bad));
		}
});
