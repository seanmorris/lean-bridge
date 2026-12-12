/** @file Reject path substitutions, mixed builds, incomplete installs and counting a repeated array field. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {checkNamedCollectionCargo,checkNamedScriptedCollections,repairedDotnetCollectionPositions,repairedRustCollectionPositions,repairedScriptedCollectionPositions} from "../scripts/lib/repaired-collection-inventory.mjs";
import {sha256} from "../src/capsule/node.mjs";
const read=f=>readFileSync(new URL("../docs/evidence/"+f,import.meta.url));
for(const host of ["ruby","python"])test(host+" named installs add 32 fields without recounting the ten already verified",()=>{
	const base="package-repair-f3376a0/"+host+"-collections",old=read("successor-c601940/"+host+"-collections-hosted.json"),controls=read(base+"-control.json"),r=JSON.parse(read(base+".json"));
	const overlap=new Set(["bool","string","int","nat","array"].flatMap(t=>["ordinary-source","reviewed-ir"].map(p=>[host,t,p,"field"].join("/"))));
	const check=x=>repairedScriptedCollectionPositions(host,old,controls,x,overlap);
	assert.equal(check(r).length,32);assert.ok(check(r).every(id=>!overlap.has(id)));
	for(const change of [
		x=>{x.named[1][0].resolution.requested=[];}
		, x=>{x.named[0][0].stages.pop();}
		, x=>{x.named[0][0].stages[1].observation=x.routes[0].inner;}
		, x=>{x.named[0][0].archive=x.named[1][0].archive;}
		, x=>{x.hosted.digest=JSON.parse(old).hosted.digest;}
	]){
		const bad=structuredClone(r);change(bad);assert.throws(()=>check(bad));
	}
	overlap.delete(host+"/int/reviewed-ir/field");assert.throws(()=>check(r));
});
test("the rebuilt Rust fields require a named, locked registry install on both routes",()=>{
	const old=read("successor-c601940/rust-collections-hosted.json"),base="package-repair-f3376a0/rust-collections",control=read(base+"-control.json"),r=JSON.parse(read(base+".json"));
	const overlap=new Set(["rust/array/ordinary-source/field","rust/array/reviewed-ir/field"]);
	const check=x=>repairedRustCollectionPositions(old,control,x,overlap);assert.equal(check(r).length,40);
	for(const mutate of [
		x=>{x.named[0].resolution.source="path";}
		, x=>{delete x.named[0].resolution.selected["collections-api-1.0.0"];}
		, x=>{x.named[1].observations.pop();}
		, x=>{x.named[1].sourceRemoved=false;}
		, x=>{x.routes.reverse();}
		, x=>{x.hosted.job=JSON.parse(old).hosted.job;}
	]){
		const bad=structuredClone(r);mutate(bad);assert.throws(()=>check(bad));
	}
});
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
for(const [host,pin] of [["rust","4bd6a62de83dbe414dc0443c7b12a02faa89fb6ca68a9267dc697f02e26c2095"],["ruby","2629ebabc94bee314e7beb215ebb4434c16c9168253923792e59790be12eff1e"],["python","ecf5a0cff939235652d44822335b023c2b6b0e29e5fc1c51e3ba81dd0aa21dd0"]])
	test(host+" collection controls used the closed registry and repeated both public programs or stages",()=>{
		const old=JSON.parse(read("successor-c601940/"+host+"-collections-hosted.json")),raw=read("package-repair-f3376a0/"+host+"-collections-control.json"),r=JSON.parse(raw);
		assert.equal(sha256(raw),pin);assert.equal(r.product,old.product);assert.equal(r.scope,"historical-collection-"+host+"-installs");
		const check=host==="rust"?checkNamedCollectionCargo:checkNamedScriptedCollections;
		for(const [i,row] of old.routes.entries())
		{
			const before=r.named[i];check(row,before,before);assert.throws(()=>check(row,r.named[1-i],before));
			const bad=structuredClone(before);
			if(host==="rust")bad.resolution.source="path";else bad[0].stages.pop();
			assert.throws(()=>check(row,bad,bad));
		}
	});
