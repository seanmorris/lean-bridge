/** @file Check attribution separately from the hosted downstream programs that actually exercise the SDKs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {leasedClosureFieldReviewedIr} from "./helpers/owned-aggregate-fixture.mjs";
import {tariffFieldSites,tariffFieldPositions,tariffHash,tariffOrigin,tariffTrialInputs} from "../scripts/lib/successor-tariff-fields.mjs";
import {verifiedTariffPositions} from "../scripts/lib/successor-tariff-upload.mjs";
import {tariffControls,repairedTariffFieldPositions} from "../scripts/lib/repaired-tariff-field-inventory.mjs";

const ir=()=>leasedClosureFieldReviewedIr({staged: true,hostFunctions: true,ticketExchange: true});
test("repaired field receipts reject an earlier SDK, a sibling caller, a changed relocated run or previously credited positions",async()=>{
	const raw=name=>readFile(new URL("../docs/evidence/"+name+".json",import.meta.url));
	const [old,controls,parent,fields,oldParent]=await Promise.all(["successor-c601940/native-tariff-fields-hosted","package-repair-f3376a0/native-tariff-field-controls","package-repair-f3376a0/native-functions","package-repair-f3376a0/native-tariff-fields","successor-c601940/native-functions-hosted"].map(raw));
	const receipt=JSON.parse(fields),check=(r,p=parent,existing=new Set())=>repairedTariffFieldPositions(old,controls,p,r,existing);
	const ids=await check(receipt);assert.equal(ids.length,30);
	await assert.rejects(check(receipt,oldParent));await assert.rejects(check(receipt,parent,new Set([ids[0]])));
	for(const change of [ts=>{ts[0].trial.caller=ts[1].trial.caller;},ts=>{ts[11].trial.reoccupied.pkg.stdout="0".repeat(64);}])
	{
		const altered=structuredClone(receipt);change(altered.data.trials);await assert.rejects(check(altered));
	}
});
test("third-party field clients match both historical linkers and test sites distinct from the parent applications",async()=>{
	const raw=name=>readFile(new URL("../docs/evidence/"+name+".json",import.meta.url));
	const c=await tariffControls(await raw("successor-c601940/native-tariff-fields-hosted"),await raw("package-repair-f3376a0/native-tariff-field-controls"));
	const p=await tariffOrigin();assert.equal(c.positions.length,30);assert.ok(c.positions.every(k=>!p.positions.includes(k)));
	for(const mutate of [
		d=>{d.trials.pop();}
		, d=>{d.trials[1].sites[0]="closure/result";}
		, d=>{d.trials[0].trial.relocated.config.providers={};}
	]) {const data=structuredClone(c.data);mutate(data);await assert.rejects(tariffFieldPositions(data,p));}
	await assert.rejects(tariffFieldPositions(c.data,{...p,product: "different-product"}));
});
test("Tariff proof of placement requires an actual function field, borrowed visitor argument and leased callback result",()=>{
	assert.deepEqual(tariffFieldSites(ir()),["callback/field","closure/field","closure/parameter","closure/callback-parameter","closure/callback-result"]);
	for(const corrupt of [
		r=>{r.types.find(t=>t.name==="Tariff").fields[0].type={kind: "primitive",name: "uint32"};}
		, r=>{const d=r.declarations.find(d=>d.name==="visitApplicationQuote");r.types.find(t=>t.id===d.parameters[1].type.id).callable.parameters[0].ownership="lease";}
		, r=>{const d=r.declarations.find(d=>d.name==="stagedQuote");r.types.find(t=>t.id===d.parameters[0].type.id).callable.result.type={kind: "primitive",name: "uint32"};}
	]){const model=ir();corrupt(model);assert.throws(()=>tariffFieldSites(model));}
});
test("six real archives, two author routes, three different public interfaces and the original providers",async()=>{
	const parent=await tariffOrigin(),callers=new Set(),archives=new Set();
	for(const [i,p] of parent.rows.entries())
	{
		const {row,caller,selected}=await tariffTrialInputs(parent,i,"first");
		callers.add(row.caller);archives.add(row.archive.sha256);
		assert.deepEqual(await tariffTrialInputs(parent,i,"second"),{row,caller,selected});
		assert.equal(row.libraries.includes("libwasmtime.so"),p.host==="wit-wasi");
		assert.equal(caller.toString().startsWith("#define TARIFF_WIT 1"),p.host==="wit-wasi");
	}
	assert.equal(callers.size,3);assert.equal(archives.size,6);
});
test("a recomputed receipt cannot substitute a sibling caller, provider or numeric trace",async()=>{
	const r=JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/native-tariff-fields-hosted.json",import.meta.url)));
	assert.equal((await verifiedTariffPositions(r)).length,30);
	for(const mutate of [
		t=>{t[0].trial.caller=t[1].trial.caller;}
		, t=>{const p=t[0].trial.reoccupied.pkg.providers;p["libgmp.so.10"]="installed sdk/lib/libgmp.so.10";}
		, t=>{t[0].trial.installed.config.stdout="0".repeat(64);}
		, t=>{t[6].route=t[9].route;}
	]){
		const altered=structuredClone(r);mutate(altered.data.trials);altered.comparison=tariffHash(altered.data);
		await assert.rejects(verifiedTariffPositions(altered));
	}
});
