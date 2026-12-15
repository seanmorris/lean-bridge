/** @file Verify portable signature installations against the original controls. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {installedPortableSignatures,qualifyStockPortableSignature} from "../scripts/lib/repaired-portable-signature-installs.mjs";
import {checkStockPortableSignatures} from "../scripts/lib/stock-portable-signatures.mjs";
import {portableSignatureHistory} from "../scripts/lib/repaired-portable-signature-builds.mjs";
const bytes=f=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+f,import.meta.url)),get=async(s,f)=>JSON.parse(await bytes("portable-"+s+"-"+f+".json"));
test("a different deployed component, a reused cold root, and a repeated signature cannot qualify",async()=>{
	const keys=await installedPortableSignatures(bytes,new Set());assert.ok(keys.includes("ruby/optional-parameter/reviewed-ir/signature"));
	await assert.rejects(installedPortableSignatures(bytes,new Set([keys[0]])),/already credited/u);
	const s="defaults",h=await get(s,"install-control"),p=await get(s,"producer"),r=await get(s,"installs"),pin={hosted: p.hosted,log: p.log};
	for(const edit of [
		v=>v.groups["ordinary-source"].compilations[1].author=v.groups["reviewed-ir"].compilations[0].author
		, v=>v.records["ordinary-source"].second.trial.clients.rust[0].probes.lines.pop()
		, (v,w)=>w.rows[1].applications[0].trials[0].resolution.selected[0].sha256="f".repeat(64)
		, (v,w)=>w.rows[0].applications[1].trials[0].observations.pop()
	]){const a=structuredClone(p),b=structuredClone(r);edit(a,b);await assert.rejects(qualifyStockPortableSignature(s,h,a,b,pin,new Set()));}
	await assert.rejects(qualifyStockPortableSignature(s,h,p,h,pin,new Set()));
});
test("the dependent control covers all public bounds without qualifying a repaired release",async()=>{
	const b=await bytes("portable-dependent-install-control.json");assert.equal(sha256(b),"133a16a98234fa2f17d0a005da928eabe362d5cb5d13ed34cca90530d27ffbe5");
	const p=await portableSignatureHistory("dependent"),c=JSON.parse(b);assert.equal(c.product,p.candidate);
	const keys=await checkStockPortableSignatures("dependent",p,c.rows);assert.equal(keys.length,6);
	const bad=structuredClone(c.rows);bad[0].applications[2].trials[0].observations[1].outputs.pop();await assert.rejects(checkStockPortableSignatures("dependent",p,bad));
});
test("dependent arguments must preserve the earlier value-sensitive bounds and the original resolver observations on each author route",async()=>{
	const s="dependent",c=await get(s,"install-control"),p=await get(s,"producer"),r=await get(s,"installs"),pin={hosted: p.hosted,log: p.log};
	const ids=await qualifyStockPortableSignature(s,c,p,r,pin,new Set());
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(route=>["python","ruby","rust"].map(h=>h+"/dependent/"+route+"/signature")));
	for(const edit of [
		v=>v.contract=Object.create(null)
		, (v,t)=>t.rows[1].applications[0].trials[1].observations[0].outputs.pop()

		, v=>v.groups["reviewed-ir"].compilations[0].review=null
		, (v,t)=>delete t.rows[0].applications[2].trials[0].resolution.selected["dependentfin-1.0.0"]]){
		const a=structuredClone(p),b=structuredClone(r);edit(a,b);await assert.rejects(qualifyStockPortableSignature(s,c,a,b,pin,new Set()));
		}
	await assert.rejects(installedPortableSignatures(bytes,new Set([ids[5]])),/already credited/u);
});
