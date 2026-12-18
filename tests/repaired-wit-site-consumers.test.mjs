/** @file Validate original host program sources, exact outputs and library selection independently of paired producer success. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {checkWitSiteConsumers} from "../scripts/lib/repaired-wit-site-consumers.mjs";
import {checkWitSiteInstallerControl,installedWitSitePins,installedWitSitePositions,repairedWitSitePositions,witSiteControl} from "../scripts/lib/repaired-wit-sites.mjs";
import {repairedWitSiteLane} from "../scripts/lib/repaired-wit-site-consumers.mjs";
const read=file=>readFile(new URL("../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
for(const [key,{stem,hosted}] of Object.entries(installedWitSitePins))
	test(key+" uses its own cache-disabled builds before attributing any repaired positions",async()=>{
		const ids=await installedWitSitePositions(key,read,new Set()),r=JSON.parse(await read("wit-sites-"+stem+".json"));
		assert.deepEqual(r.positions,ids);await assert.rejects(installedWitSitePositions(key,read,new Set(ids)));
		for(const mutate of [v=>v.captures[0].builds.pop(),v=>{v.captures[1].builds[0].output=v.captures[0].builds[0].output;},v=>{v.hosted.job++;},v=>v.positions.pop(),v=>{delete v.installs.original;}])
{
			const copy=structuredClone(r);mutate(copy);await assert.rejects(repairedWitSitePositions(key,copy,repairedWitSiteLane(key,hosted.run,hosted.job),new Set()));
}
	});
test("each Wasmtime site suite selects its own historical public positions",async()=>{
	const keys=["specialized-wit","fixed-fin-wit","fields-wit-aliases","fields-wit-lists","fields-wit-variants","values-wit-subtype","values-wit-fin-field","values-wit-subtype-callback","values-wit-fin-callback","values-wit-fin-reply","values-wit-recursive-field"];
	const unique=new Set();for(const key of keys)
{const r=await witSiteControl(key);for(const id of r.positions)
{assert.ok(id.startsWith("wit-wasi/"));assert.ok(!unique.has(id),id);unique.add(id);}}
	assert.equal(unique.size,32);
});
test("Subtype checks include the original rejected inputs and snapshot controls after relocation",async()=>{
	const key="values-wit-subtype",r=JSON.parse(await read("wit-sites-subtype.json"));
	for(const row of r.installs.original.rows)for(const stage of row.stages)
		assert.deepEqual(JSON.parse(stage.observed.stdout),{checks: 9262,rejections: 1042,snapshotControls: 12});
	const changed=structuredClone(r.installs);
	changed.original.rows[1].stages[2].observed.stdout='{"checks":9262,"rejections":0,"snapshotControls":12}\n';
	assert.throws(()=>checkWitSiteConsumers(key,r.rows,changed));
});
test("the stock specialized caller rejects wrong package, library, output or lost relocation evidence",async()=>{
	const key="specialized-wit",raw=await read("wit-specialized-install-control.json"),pin="394c1bd6cb45dc0a835a9ede453dc382e97d1c178e1665ce88325a3c9e5ca747";
	const old=await checkWitSiteInstallerControl(key,raw,pin),r=JSON.parse(raw);assert.equal(old.positions.length,6);
	await assert.rejects(checkWitSiteInstallerControl("fixed-fin-wit",raw,pin));
	for(const mutate of [
		s=>{s.original.rows[1]=s.original.rows[0];}
		, s=>{s.original.rows[0].stages.pop();}
		, s=>{s.original.rows[1].decoy=s.original.rows[1].archive;}
		, s=>{s.original.rows[1].caller=s.original.rows[1].binary;}
		, s=>{s.original.rows[1].stages[1].observed.stdout="specialization-ok:1\n";}
		, s=>{delete s.original.rows[0].stages[2].selected["lib/libwasmtime.so"];}
	]){const copy=structuredClone(r.installs);mutate(copy);assert.throws(()=>checkWitSiteConsumers(key,r.rows,copy));}
});
test("both fixed-bound Wasmtime clients must exercise the original result and boundary cases",async()=>{
	const key="fixed-fin-wit",raw=await read("wit-fixed-fin-install-control.json"),pin="eb23cfd76163ee51cd672c62345fb871755cd94351ff5d721b43a02db8af4571";
	const old=await checkWitSiteInstallerControl(key,raw,pin),{installs}=JSON.parse(raw);assert.equal(old.positions.length,4);
	assert.deepEqual(Object.keys(installs).sort(),["boundary","original"]);
	for(const mutate of [s=>{delete s.boundary;},s=>{s.boundary=s.original;},s=>{s.original.rows[0].stages[2].observed.rejections--;},s=>{s.boundary.rows[1].stages[0].observed.results=[];}])
{
		const copy=structuredClone(installs);mutate(copy);assert.throws(()=>checkWitSiteConsumers(key,old.rows,copy));
}
});
test("the Wasmtime alias-field application returns its full value and rejects the original invalid calls",async()=>{
	const key="fields-wit-aliases",raw=await read("wit-aliases-install-control.json"),pin="f27c08ee9d9a46cb25c18340b5726381291776f1324b13e2b75707684fe8695f";
	const old=await checkWitSiteInstallerControl(key,raw,pin),{installs}=JSON.parse(raw);assert.equal(old.positions.length,2);
	const observed=installs.original.rows[0].stages[0].observed;assert.deepEqual([observed.aliases,observed.calls,observed.rejections],[27,2653,43]);
	for(const change of [x=>{x.original.rows[0].stages[2].observed.aliases--;},x=>{x.original.rows[1].stages[0].observed.rejections--;}])
	{const x=structuredClone(installs);change(x);assert.throws(()=>checkWitSiteConsumers(key,old.rows,x));}
});
test("the relocated Wasmtime list-field clients preserve data after close and reject invalid calls",async()=>{
	const key="fields-wit-lists",{control}=installedWitSitePins[key],raw=await read("wit-lists-install-control.json"),old=await checkWitSiteInstallerControl(key,raw,control);
	const {installs}=JSON.parse(raw),observed=installs.original.rows[0].stages[0].observed;
	assert.deepEqual([observed.primitives,observed.calls,observed.rejections,observed.copiesSurviveSessionClose],[19,2651,60,true]);
	for(const change of [x=>{x.original.rows[0].stages[1].observed.copiesSurviveSessionClose=false;},x=>{x.original.rows[1].stages[2].observed.rejections--;}])
	{const x=structuredClone(installs);change(x);assert.throws(()=>checkWitSiteConsumers(key,old.rows,x));}
});
