/** @file Reject path substitutions, mixed builds, incomplete installs and counting a repeated array field. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {repairedDotnetCollectionPositions} from "../scripts/lib/repaired-collection-inventory.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
test("the two counterchecked NuGet releases supply forty new field cases",()=>{
	const base="package-repair-f3376a0/dotnet-collections",old=read("successor-c601940/dotnet-collections-hosted.json"),control=read(base+"-control.json"),r=JSON.parse(read(base+".json"));
	const overlap=new Set(["dotnet/array/ordinary-source/field","dotnet/array/reviewed-ir/field"]),check=x=>repairedDotnetCollectionPositions(old,control,x,overlap);
	const ids=check(r);assert.equal(new Set(ids).size,40);assert.ok(ids.every(id=>!overlap.has(id)));
	for(const change of [
		x=>{x.product=JSON.parse(old).product;}
		, x=>{x.named.reverse();}
		, x=>{x.hosted.upload=JSON.parse(old).hosted.upload;}
		, x=>{x.named[0].resolved.requested={"Build.Tree": "1.0.0"};}
		, x=>{x.named[1].resolved.archiveSha512=x.named[0].resolved.archiveSha512;}
		, x=>{delete x.named[1].relocated;}
		, x=>{x.routes[0].calls[0].checks--;}
		, x=>{delete x.originals.second;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
	overlap.add(ids[0]);assert.throws(()=>check(r));
});
