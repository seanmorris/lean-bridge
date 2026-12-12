/** @file Exercise attribution independently of runner authentication. No constructed record counts as hosted evidence. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {jvmCollectionRejections} from "./helpers/jvm-collection-fixture.mjs";
import {jvmAliasRejections} from "./helpers/jvm-alias-fixture.mjs";
import {jvmVariantRejections} from "./helpers/jvm-variant-fixture.mjs";
import {repairedJvmFieldProducer,repairedJvmFieldInventory} from "../scripts/lib/repaired-jvm-field-inventory.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";

test("field accounting rejects a missing public check, wrong archive, or a historical upload",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/"+f,import.meta.url)),parent=await read("successor-c601940/jvm-fields-hosted.json");
	const old=JSON.parse(parent),controls=JSON.parse(await read("package-repair-f3376a0/jvm-field-install-controls.json"));
	const token=sha256("unit test only"),suites={},sharedArchives={};
	for(const [suite,p] of Object.entries(old.suites))
	{
		const col=suite==="collections",routes={},ids=[],originals={};
		const reject=col?jvmCollectionRejections:suite==="aliases"?jvmAliasRejections:jvmVariantRejections;
		for(const pass of ["first","second"])originals[pass]={...p.originals[pass],test: p.test??p.originals[pass].test};
		for(const path of ["ordinary-source","reviewed-ir"])
		{
			const source=col?p.routes.find(v=>v.path===path):p.routes[path],callers={};
			for(const [h,c] of Object.entries(source.callers))
			{
				const fields=c.fields.map(f=>col?f:f.shape);
				callers[h]={...c,fields,rejections: reject(h).map(v=>v.id)};ids.push(...fields.map(f=>[h,f,path,"field"].join("/")));
			}
			routes[path]={...source,callers};
		}
		sharedArchives[suite]=token;suites[suite]={routes,positions: ids.sort(),originals,restores: controls.suites[suite].restores};
	}
	const fixture={scope: "repaired-jvm-installed-field-corpus",product: workshopPackageProduct,verifier: repairedJvmFieldProducer,suites,comparison: token,sharedArchives,hosted: {attempt: 1,run: 1,job: 2,upload: 3,bytes: 4,digest: "sha256:"+token,log: token}};
	const check=r=>repairedJvmFieldInventory(parent,r);
	assert.equal(check(fixture).positions.length,96);assert.throws(()=>check(old));
	for(const mutate of [
		v=>{v.hosted.run=old.hosted.run;}
		, v=>{v.hosted.upload=old.hosted.uploads.collections.id;}
		, v=>{v.suites.variants.routes["reviewed-ir"].callers.kotlin.rejections[0]="different-rejection";}
		, v=>{v.suites.aliases.routes["ordinary-source"].callers.java.fields=[];}
		, v=>{v.suites.collections.routes["reviewed-ir"].archive=token;}
		, v=>{delete v.suites.collections.originals.second;}
		, v=>{v.suites.collections.positions.pop();}
	]){
		const bad=structuredClone(fixture);mutate(bad);assert.throws(()=>check(bad));
	}
});
