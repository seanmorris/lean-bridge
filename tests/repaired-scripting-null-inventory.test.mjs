/** @file Historical installations are tied to the one original upload, not just to the same script and API. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkHistoricalScriptingNull,repairedScriptingNullPositions} from "../scripts/lib/repaired-scripting-null-inventory.mjs";
const raw=name=>readFile(new URL("../docs/evidence/"+name+".json",import.meta.url));
for(const [route,pin] of [["ordinary","76018b986a6a493a0346f2b85c2b6afa6120a86b074dbc13b1fe6c9e0f59dc72"],["reviewed","2fb17b1fdf62cc96dedede839a5abdb1752fe1fe579e472d8d6c73d34f3991d6"]])test(route+": actual scripting control resolves both CPython installs, Ruby and all eight Perl modes from the original upload",async()=>{
	const old=await raw("successor-c601940/scripting-host-null-hosted"),buf=await raw("package-repair-f3376a0/scripting-null-"+route+"-control");
	assert.equal(sha256(buf),pin);
	const c=JSON.parse(buf);checkHistoricalScriptingNull(old,route,c);assert.throws(()=>checkHistoricalScriptingNull(old,route==="ordinary"?"reviewed":"ordinary",c));
	for(const change of [v=>{v.fresh.perl[0]=v.fresh.perl[1];},v=>{v.fresh.python.reverse();},v=>{v.upload.id++;}])
	{
		const bad=structuredClone(c);change(bad);assert.throws(()=>checkHistoricalScriptingNull(old,route,bad));
	}
});
test("both repaired routes contribute thirty distinct scripting cases only after all stock re-installs and relocated outcomes match",async()=>{
	const parent=await raw("successor-c601940/scripting-host-null-hosted"),base="package-repair-f3376a0/scripting-";
	const controls=Object.fromEntries(await Promise.all(["ordinary","reviewed"].map(async k=>[k,await raw(base+"null-"+k+"-control")])));
	const bytes=await raw(base+"host-null");assert.equal(sha256(bytes),"a79c9d0302c1052ad11c97e8afe84f60ff3ed49bc36a0a6dff0d4e4eae2380fd");
	const r=JSON.parse(bytes),check=(r,existing=new Set())=>repairedScriptingNullPositions(parent,controls,r,existing);
	const {positions,deliveries}=check(r);assert.equal(new Set(positions).size,30);for(const v of deliveries)assert.deepEqual(v.earlier,v.repaired);
	assert.throws(()=>check(r,new Set([positions[0]])));assert.throws(()=>check(JSON.parse(parent)));
	for(const edit of [
		v=>{v.rows[1].fresh.perl[7]=v.rows[1].fresh.perl[6];}
		, v=>{v.rows[0].fresh.python[1].relocated="unverified";}
		, v=>{v.hosted.uploads.reviewed=v.hosted.uploads.ordinary;}
	]){
		const bad=structuredClone(r);edit(bad);assert.throws(()=>check(bad));
	}
});
