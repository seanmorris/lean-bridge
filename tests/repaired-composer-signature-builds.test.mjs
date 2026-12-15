/** @file Authenticate the Composer signature package builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkComposerSignatureBuild,composerSignatureHistory} from "../scripts/lib/repaired-composer-signature-builds.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
test("cold PHP builds must match the original signature package, model, route and actual compiler roots",async()=>{
	const h=await composerSignatureHistory(),roots=new Set();
	for(const [suite,pair] of Object.entries(h.suites))for(const [route,{pkg}] of Object.entries(pair))for(const pass of ["first","second"])
{
		const config=sha256("config"),review=route==="ordinary-source"?null:sha256("review"),stem=suite+route+pass;
		const {tree,binding,model,runtime,receipt,artifact}=pkg;
		const capture={
			product
			, route
			, pass
			, tree
			, author: sha256(stem+"in")
			, output: sha256(stem+"out")
			, cache: {policy: "off",directory: null}
			, targets: ["php-native"]
			, config
			, review
			, binding
			, model
			, runtime
			, receipt
			, archives: {"php-native": [artifact]}};
		const check=(r,seen)=>checkComposerSignatureBuild(r,pkg,config,review,route,pass,seen);
		check(capture,roots);assert.throws(()=>check(capture,roots));
		for(const mutate of [
			r=>r.product="226b"
			, r=>r.cache.policy="read"
			, r=>r.targets=["npm"]
			, r=>r.review=sha256("other")

			, r=>r.output=r.author
			, r=>r.archives["php-native"][0].bytes++
			, r=>r.tree=sha256("another author")]){
			const bad=structuredClone(capture);mutate(bad);assert.throws(()=>check(bad,new Set()));
			}
}
	assert.equal(roots.size,24);
});
