/** @file Check reproducible builds for direct Subtype mappings. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDirectSubtypeCapture} from "../scripts/lib/repaired-direct-subtype-builds.mjs";
import {originalDirectSubtype,repairedSubtypeSources} from "../scripts/lib/repaired-direct-subtype-inputs.mjs";
import {subtypePins} from "../scripts/lib/candidate-direct-subtype.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const h=await originalDirectSubtype(),hash=x=>sha256(canonicalJson(x));
test("only the unrelated C-family installer change is allowed in all four original consumers and both authors",()=>{
	const inputs=h.records["ordinary-source"].group.sources;assert.deepEqual(inputs,h.records["reviewed-ir"].group.sources);
	const next=repairedSubtypeSources(inputs),helper="tests/helpers/copied-fixture-install.mjs";
	assert.deepEqual(Object.keys(next).filter(k=>next[k]!==inputs[k]),[helper]);assert.notEqual(hash(next),subtypePins.sources);
	for(const f of ["tests/fixtures/structural-subtype-consumers/dotnet.cs","verifier:boundary.rb","verifier:boundary.php","verifier:boundary.rs",helper])
{
		const bad={...inputs,[f]: "0".repeat(64)};assert.throws(()=>repairedSubtypeSources(bad));
}
});
test("each real package model is bound to four exact archives, isolated build roots, and its submitted review",()=>{
	const roots=new Set();
	for(const [route,old] of Object.entries(h.records))for(const pass of ["first","second"])
{
		const cfg=hash({route}),rel=old.release,c={
			product: workshopPackageProduct
			, route
			, pass
			, author: hash([pass,route,"author"])
			, output: hash([pass,route,"out"])
			, cache: {policy: "off",directory: null}
			, tree: rel.sourceTree
			, review: route==="reviewed-ir"?subtypePins.review:null
			, config: cfg
			, model: rel.model
			, binding: rel.binding
			, runtime: old.packages.nuget.runtime
			, receipt: rel.receipt
			, archives: rel.archives
			, targets: Object.keys(rel.archives).sort()};
		const check=(v,seen)=>checkDirectSubtypeCapture(v,old,route,pass,cfg,seen);check(c,roots);assert.throws(()=>check(c,roots));
		for(const change of [
			v=>v.review=v.review===null?subtypePins.review:null
			, v=>v.cache.policy="read"
			, v=>v.output=v.author

			, v=>delete v.archives.rubygems
			, v=>v.archives.cargo[0].sha256=v.archives.nuget[0].sha256
			, v=>v.tree=h.records[route==="reviewed-ir"?"ordinary-source":"reviewed-ir"].release.sourceTree]){
			const bad=structuredClone(c);change(bad);assert.throws(()=>check(bad,new Set()));
			}
}assert.equal(roots.size,8);
});
