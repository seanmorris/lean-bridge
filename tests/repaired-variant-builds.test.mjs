import test from "node:test";
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkVariantCapture,originalVariantBuilds} from "../scripts/lib/repaired-variant-builds.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {variantAuthor} from "../scripts/lib/successor-variant-sdk.mjs";
test("each variant compiler invocation must bind its actual SDK, profile and independent route",async()=>{
	const {rows}=await originalVariantBuilds(),seen=new Set(),hash=v=>sha256(canonicalJson(v));
	for(const pass of ["first","second"])for(const row of rows){
		const {host,group,path,tree,binding,model,receipt,archive}=row,{cfg,review}=variantAuthor(group,path);
		const c={product:workshopPackageProduct,pass,host,group,path,tree,binding,model,receipt,archive,author:hash([pass,group,path,"author"]),output:hash([pass,group,path,"out"]),
			targets:[host],cache:{policy:"off",directory:null},config:hash(cfg),review:path==="reviewed-ir"?hash(review):null};
		checkVariantCapture(pass,row,c,seen);assert.throws(()=>checkVariantCapture(pass,row,c,seen),/reused/u);
		for(const edit of [v=>v.cache.policy="use",v=>v.review=c.review?null:hash(review),v=>v.group="different",v=>v.archive=rows.find(other=>other.path!==path).archive]){
			const bad=structuredClone(c);edit(bad);assert.throws(()=>checkVariantCapture(pass,row,bad,new Set()));
		}
	}assert.equal(seen.size,24);
});
