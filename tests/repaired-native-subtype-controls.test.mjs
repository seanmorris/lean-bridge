/** @file Check earlier native Subtype controls separately from repaired installs. */
import assert from "node:assert/strict";
import test from "node:test";
import {nativeSubtypeControl,repairedNativeSubtypeCalls,repairedNativeSubtypeInputs} from "../scripts/lib/repaired-native-subtype-controls.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("callback Subtype builders keep both original authors, public C/C++ callers and the reviewed proposition",async()=>{
	const h=await nativeSubtypeControl(),s={
		product: workshopPackageProduct,authors: h.authors,contract: h.contract
	, inputs: {...h.inputs,
		"tests/helpers/copied-fixture-install.mjs": "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707"
		, "tests/helpers/pkg-config-arguments.mjs": "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"}};
	repairedNativeSubtypeInputs(h,s);for(const edit of [x=>x.authors.reviewed.review=null,x=>delete x.inputs["tests/helpers/pkg-config-arguments.mjs"],x=>x.contract.positions.pop()])
{
		const copy=structuredClone(s);edit(copy);assert.throws(()=>repairedNativeSubtypeInputs(h,copy));
}
});
test("each callback Subtype job must reproduce the actual C and C++ SDKs and relocation behaviors twice",async()=>{
	const h=await nativeSubtypeControl();
	for(const t of h.trials)for(const route of ["ordinary","reviewed"])
{
		const packs=t.packs[route],obs=h.observations[t.pass].traces[route];repairedNativeSubtypeCalls(h,t.pass,route,packs,obs);
		const changed=structuredClone(packs);changed.packs.c.archive.sha256="0".repeat(64);assert.throws(()=>repairedNativeSubtypeCalls(h,t.pass,route,changed,obs));
		for(const stage of ["installed","relocated","reoccupied"])
{const bad=structuredClone(obs);delete bad.cpp[stage].config;assert.throws(()=>repairedNativeSubtypeCalls(h,t.pass,route,packs,bad));}
}
});
