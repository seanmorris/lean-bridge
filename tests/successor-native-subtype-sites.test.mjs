/** @file Protect the distinction between a subtype-valued parameter and a record parameter with subtype members. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {generateGmpProjection} from "../src/backends/c/gmp-projection.mjs";
import {generateCppBindingPackage} from "../src/backends/cpp/generate.mjs";
import {sha256} from "../src/capsule/node.mjs";
import {checkNominalSubtypeFields,subtypeSiteFamily,subtypeSitePositions,subtypeSiteWitness} from "../scripts/lib/successor-native-subtype-sites.mjs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("direct subtype and nineteen nominal field constructors require different declarations and different callers",()=>{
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
	}
	assert.ok(all.scalar.every(s=>!s.endsWith("/field")));assert.ok(all.field.every(s=>s.endsWith("/field")));
	assert.equal(new Set([...all.scalar,...all.field]).size,12);
	assert.throws(()=>checkNominalSubtypeFields(subtypeSiteFamily("scalar").review()));
	const invalid=subtypeSiteFamily("field").review(),d=invalid.declarations.find(x=>x.name==="echoB");
	d.source.extensions["lean-lang.org/refinements"].parameters[0].fields[10].refinement.constructor=null;
	assert.throws(()=>checkNominalSubtypeFields(invalid));
});
