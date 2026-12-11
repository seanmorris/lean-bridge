/** @file Protect the distinction between a subtype-valued parameter and a record parameter with subtype members. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {generateGmpProjection} from "../src/backends/c/gmp-projection.mjs";
import {generateCppBindingPackage} from "../src/backends/cpp/generate.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedProduct} from "../scripts/lib/successor-native-nested.mjs";
import {stockSdkReplaySpec,verifiedNestedSdkPositions} from "../scripts/lib/successor-native-nested-upload.mjs";
import {checkNominalSubtypeFields,subtypeSiteFamily,subtypeSitePositions,subtypeSiteWitness} from "../scripts/lib/successor-native-subtype-sites.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url));
const digest=x=>sha256(canonicalJson(x));
const rowTrial=row=>{
	const selected=Object.fromEntries(row.libraries.map(n=>[n,sha256(n)]));
	const observe=prefix=>({status: "passed",exit: 0,checks: row.checks,stdout: row.stdout,selected,search: [{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}],providers: Object.fromEntries(row.libraries.map(n=>[n,prefix+"/lib/"+n]))});
	const original=observe("installed sdk"),moved=observe("moved sdk"),pair={pkg: moved,config: moved};
	return {receipt: row.receipt,caller: row.caller,binding: row.binding,manifest: row.manifest,archive: row.archive.sha256,unchangedExecutables: true,buildTree: original,installed: {pkg: original,config: original},relocated: pair,reoccupied: pair,binaries: {pkg: digest("pkg"),config: digest("config")}};
};
test("direct subtype and nineteen nominal field constructors require different declarations and different callers",async ()=>{
	const all={};
	for(const family of ["scalar","field"])
	{
		const f=subtypeSiteFamily(family),ir=f.review(),name=f.module.toLowerCase(),rows=[];
		const headers={c: generateGmpProjection(ir).files["include/detail/"+name+"_gmp.h"],cpp: generateCppBindingPackage(ir)["include/"+name+".hpp"]};
		for(const route of ["ordinary","reviewed"])for(const profile of ["c","cpp"])
		{
			const w=subtypeSiteWitness(family,route,ir,profile,headers[profile],read),path=route==="reviewed"?"reviewed-ir":"ordinary-source";
			rows.push({profile,path,caller: sha256(w.caller),tree: f.trees[route],sites: w.sites,checks: w.checks,stdout: sha256(w.stdout),binding: sha256(route+"ir"),model: sha256(route),receipt: sha256(route+"receipt"),header: sha256(headers[profile]),manifest: sha256(profile+"manifest"),runtime: sha256("runtime"),archive: {path: "archives/"+name+"-1.0.0-"+profile+".tar.gz",sha256: sha256(route+profile)}});
			assert.throws(()=>subtypeSiteWitness(family,route,ir,profile,"",read));
			assert.throws(()=>subtypeSiteWitness(family,route,ir,profile,headers[profile],()=>Buffer.from("different caller")));
		}
		const ids=subtypeSitePositions(family,rows);all[family]=ids;
		assert.equal(ids.length,family==="scalar"?8:4);
		assert.throws(()=>subtypeSitePositions(family,rows.slice(1)));
		const drift=structuredClone(rows);drift[0].sites.push("subtype/callback-result");assert.throws(()=>subtypeSitePositions(family,drift));
		const suite="subtype-"+family,sibling=family==="scalar"?"subtype-field":"subtype-scalar",{scope,lane,trees}=stockSdkReplaySpec(suite);
		rows.forEach(r=>{r.libraries=["libcomponent.so"];});
		const roots={},trials={},deployments={};
		for(const pass of ["first","second"])
		{
			roots[pass]={ordinary: digest(pass+"ordinary"),reviewed: digest(pass+"reviewed")};
			deployments[pass]=rows.map(rowTrial);trials[pass]=deployments[pass].map(digest);
		}
		const c={product: nestedProduct,verifier: lane.verifier,trees,roots,rows,trials};
		const hosted={run: lane.run,job: lane.job,attempt: 1,upload: 1,bytes: 1,digest: "sha256:"+digest(0),log: digest(1)};
		const r={...c,scope,comparison: digest(c),deployments,hosted,positions: ids};
		assert.deepEqual(await verifiedNestedSdkPositions(r,suite),ids);
		await assert.rejects(verifiedNestedSdkPositions(r,sibling));
		await assert.rejects(verifiedNestedSdkPositions({...r,hosted: {...hosted,job: stockSdkReplaySpec(sibling).lane.job}},suite));
		await assert.rejects(verifiedNestedSdkPositions({...r,hosted: {...hosted,attempt: 2}},suite));
		await assert.rejects(verifiedNestedSdkPositions({...r,positions: [...ids,ids[0]]},suite));
		const stale=structuredClone(r);stale.deployments.second[0].reoccupied=stale.deployments.second[0].installed;
		stale.trials.second=stale.deployments.second.map(digest);stale.comparison=digest({...c,trials: stale.trials});
		await assert.rejects(verifiedNestedSdkPositions(stale,suite));
	}
	assert.ok(all.scalar.every(s=>!s.endsWith("/field")));assert.ok(all.field.every(s=>s.endsWith("/field")));
	assert.equal(new Set([...all.scalar,...all.field]).size,12);
	assert.throws(()=>checkNominalSubtypeFields(subtypeSiteFamily("scalar").review()));
	const invalid=subtypeSiteFamily("field").review(),d=invalid.declarations.find(x=>x.name==="echoB");
	d.source.extensions["lean-lang.org/refinements"].parameters[0].fields[10].refinement.constructor=null;
	assert.throws(()=>checkNominalSubtypeFields(invalid));
});
