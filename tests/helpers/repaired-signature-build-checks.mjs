/** @file Verify repaired signature builds against their package and compiler receipts. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {signatureControl,checkSignatureCaptures} from "../../scripts/lib/repaired-signature-builds.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {proofPositions} from "../../scripts/lib/successor-proof-sdks.mjs";
for(const family of ["optional-parameter","direct-proof-erasure"])test(family+" requires eight compiler calls tied to six public SDKs",async()=>{
	const old=await signatureControl(family),rows=old.rows.map(r=>({...r,summary: {...r.summary,producerCommit: workshopPackageProduct}}));
	const trials=["native","wit"].flatMap(kind=>["ordinary","reviewed"].map(route=>{
		const rr=rows.filter(r=>r.route===route&&(r.profile==="wit-wasi")===(kind==="wit")),[a]=rr;
		return {kind,route
		, builds: [0,1].map(i=>({
			route
			, author: sha256([kind,route,i,"src"].join())
			, output: sha256([kind,route,i,"out"].join())
			, config: sha256(kind+route)
			, review: route==="ordinary"?null:sha256(route)
			, cache: {policy: "off",directory: null}
			, tree: a.tree
			, binding: a.binding
			, runtime: a.runtime
			, receipt: a.receipt
			, packages: rr.map(r=>({profile: r.profile,name: r.stem.split("-")[0],version: "1.0.0",archive: r.archive}))}))};
	}));
	const check=t=>checkSignatureCaptures(t,rows,old);assert.match(check(trials),/^[a-f0-9]{64}$/u);
	for(const edit of [
		t=>t[3].builds[1].output=t[0].builds[0].output
		, t=>t[1].builds.pop()
		, t=>t[0].builds[0].packages.pop()
		, t=>t[3].builds.forEach(b=>b.cache.policy="read")
		, t=>t[2].builds.forEach(b=>b.tree=t[0].builds[0].tree)
		, t=>t[0].builds.forEach(b=>b.receipt=t[1].builds[0].receipt)
		, t=>t[1].builds.forEach(b=>b.review=null)
	]){const bad=structuredClone(trials);edit(bad);assert.throws(()=>check(bad),undefined,String(edit));}
	assert.throws(()=>checkSignatureCaptures(trials,old.rows,old));
	if(family==="direct-proof-erasure")
{
		assert.equal(proofPositions(old.rows).length,12);assert.equal(proofPositions(rows,workshopPackageProduct).length,12);
		assert.throws(()=>proofPositions(old.rows,workshopPackageProduct));
}
});
