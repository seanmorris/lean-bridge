/** @file Compare portable signature builds across author routes. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "../scripts/lib/workshop-package-repair.mjs";
import {checkPortableSignatureBuild,checkPortableSignatureInputs,portableSignatureHistory} from "../scripts/lib/repaired-portable-signature-builds.mjs";
for(const suite of ["dependent","defaults"])test(suite+" binds all three original packages, author roots and unchanged public callers",async()=>{
	const h=await portableSignatureHistory(suite),roots=new Set();
	const sources={...h.groups["ordinary-source"].sources,"tests/helpers/copied-fixture-install.mjs": "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"};
	if(suite==="dependent")sources["tests/managed-dependent-fin.test.mjs"]="4ff43b94dd99ea011bced35327c9f3cec5812bc24febc949a2da4834dbfd2469";
	checkPortableSignatureInputs(suite,h,sources);
	for(const k of Object.keys(sources).filter(p=>p.startsWith("verifier:")||p.endsWith(".lean")||p.endsWith(".rs")))
{
		assert.throws(()=>checkPortableSignatureInputs(suite,h,{...sources,[k]: sha256("changed")}));
}
	for(const [route,trials] of Object.entries(h.records))for(const [pass,{trial: t}] of Object.entries(trials))
{
		const {release}=t,seed=route+pass,config=sha256("config"),review=route==="reviewed-ir"?sha256("reviewed"):null;
		const capture={
			product
			, pass
			, route
			, author: sha256(seed+"author")
			, output: sha256(seed+"output")
			, cache: {policy: "off",directory: null}
			, targets: ["pypi","rubygems","cargo"]
			, config
			, review
			, tree: release.sourceTree
			, binding: release.binding
			, model: release.model
			, receipt: release.receipt
			, archives: release.archives};
		checkPortableSignatureBuild(capture,t,config,review,roots);
		for(const change of [c=>c.product=h.candidate,c=>c.output=c.author,c=>c.cache.policy="use",c=>c.archives.cargo.bytes++,c=>c.targets.pop(),c=>c.config=sha256("other")])
{
			const bad=structuredClone(capture);change(bad);assert.throws(()=>checkPortableSignatureBuild(bad,t,config,review,new Set()));
}
}
	assert.equal(roots.size,8);
});
