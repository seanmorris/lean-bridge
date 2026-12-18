/** @file Verify the Station field evidence for the original callers. */
import assert from "node:assert/strict";
import {mkdtemp,writeFile,symlink,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {stationFieldSites,stationHash,stationLanes} from "../scripts/lib/candidate-station-fields.mjs";
import {checkStationInstall} from "../scripts/lib/candidate-station-field-archives.mjs";

for(const [lane,s] of Object.entries(stationLanes))
{
	test(lane+": only the two declared identity fields qualify; swapped or copied fields do not",()=>{
		const record="lean:Station.Panel",box="host:meter.Box",named=id=>({kind: "named",id});
		const fields=s.fields.map((name,i)=>({name,mutability: "immutable",type: i===0||i===s.fields.length-1?named(box):{kind: "primitive",name: "uint32"}}));
		const ir={schemaVersion: 4
		, types: [{id: record,kind: "record",representation: "owned",aggregate: {ownership: "lease"},fields}
			, {id: box,kind: "resource",representation: "identity",host: {targets: [lane]}}]
			, declarations: [{id: "lean:Station."+s.method,parameters: [{type: named(record),ownership: "borrow"}],result: {type: named(record),ownership: "lease"}}]};
		const site=stationFieldSites(lane,ir);assert.deepEqual(site.members,[s.fields[0],s.fields.at(-1)]);assert.equal(site.position,"field");
		for(const change of [
			x=>x.types[0].fields.reverse()
			, x=>{x.types[0].fields[0].type=named(record);}
			, x=>{x.types[0].fields.at(-1).mutability="mutable";}

			, x=>{x.types[1].host.targets=["python"];}
			, x=>{x.declarations[0].result.ownership="borrow";}
			, x=>{x.declarations[0].parameters=[];}]){
			const bad=structuredClone(ir);change(bad);assert.throws(()=>stationFieldSites(lane,bad));
			}
	});
}
test("a relocated install has to contain exactly the archive-backed files, not replacements or links",async()=>{
	const root=await mkdtemp(join(tmpdir(),"station-install-"));
	try
{
		await writeFile(join(root,"api"),"public");const files={api: {bytes: 6,sha256: sha256("public")}};
		assert.equal(await checkStationInstall(root,files),stationHash(files));
		await writeFile(join(root,"api"),"forged");await assert.rejects(checkStationInstall(root,files));
		await writeFile(join(root,"extra"),"public");await assert.rejects(checkStationInstall(root,files));
		await rm(join(root,"api"));await symlink("extra",join(root,"api"));
		await assert.rejects(checkStationInstall(root,{...files,extra: files.api}));
}finally
{await rm(root,{recursive: true});}
});
