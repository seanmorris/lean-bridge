/** @file Authenticate bounded integer builds for Perl. */
import test from "node:test";
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkPerlFinAuthor,checkPerlFinRepair,originalPerlFinBuilds} from "../scripts/lib/repaired-perl-fin-builds.mjs";
import {optionRepliesConfig} from "../scripts/lib/candidate-fin-option-replies.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("the repaired Fin gate demands four clean builds and all 32 independent mode and ABI results",async()=>{
	const old=await originalPerlFinBuilds(),r=structuredClone(old.report),a=r.producer,hash=v=>sha256(canonicalJson(v));
	a.revision=r.revision=workshopPackageProduct;a.captures=[];
	for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
{
		const cfg={...optionRepliesConfig(route),targets: {cpan: {module: "LeanBridge::FinReplies",version: "0.001"}}};
		a.captures.push({
			pass
			, route
			, product: a.revision
			, author: hash([pass,route,"author"])
			, output: hash([pass,route,"output"])
			, targets: ["cpan"]
			, cache: {policy: "off",directory: null}
			, config: hash(cfg)
			, review: route==="reviewed"?a.review:null,...a.passes[pass][route]});
}r.author=hash(a);checkPerlFinRepair(old,r);
	for(const edit of [
		b=>b.captures.pop()
		, b=>b.captures[2].author=b.captures[0].author
		, b=>b.captures[1].review=null
		, b=>b.captures[0].cache.policy="use"
		, b=>b.passes.second.ordinary.archives.component=b.passes.second.reviewed.archives.component]){
		const b=structuredClone(a);edit(b);assert.throws(()=>checkPerlFinAuthor(old,b));
		}
	for(const edit of [b=>b.runs.pop(),b=>b.runs[1]=b.runs[0],b=>b.runs[0].locations.pop(),b=>b.runs[0].caller=b.caller["boundary.pl"]])
{
		const bad=structuredClone(r);edit(bad);assert.throws(()=>checkPerlFinRepair(old,bad));
}
});
