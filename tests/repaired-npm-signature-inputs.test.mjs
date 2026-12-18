/** @file Derived package type support needs the real value/checker and both independently authored sources. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {signatureInputs,signatureReceiptInputs} from "../scripts/lib/repaired-npm-signature-inputs.mjs";
import {checkSignatureControl,compareSignatureDeliveries,repairedSignatureInventory} from "../scripts/lib/repaired-npm-signature-deliveries.mjs";
test("140 repaired positions require every authentic upload and its own installed results",()=>{
	const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
	const prior=read("successor-c601940/npm-signatures-hosted.json"),bundle=JSON.parse(read("package-repair-f3376a0/npm-signatures.json"));
	assert.equal(repairedSignatureInventory(prior,bundle).length,140);
	for(const change of [
		b=>{delete b.suites.specializations;}
		, b=>{b.suites.specializations.hosted=b.suites["host-null"].hosted;}
		, b=>{b.suites["direct-dependent"].positions.pop();}
		, b=>{b.suites["fin-callbacks"].hosted.attempt++;}
		, b=>{b.positions.pop();}
	]){
		const bad=structuredClone(bundle);change(bad);assert.throws(()=>repairedSignatureInventory(prior,bad));
	}
});
test("ten named historical installs match both independent Node callers and all original browser phases",()=>{
	const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
	const prior=read("successor-c601940/npm-signatures-hosted.json"),controls=read("package-repair-f3376a0/npm-signature-install-controls.json");
	assert.equal(sha256(controls),"614b89f52d67a11171c6335707822e5bc6ac578710443233ad81a7a7eab218b0");
	const before=JSON.parse(prior).suites,all=JSON.parse(controls).suites;assert.deepEqual(Object.keys(all).sort(),Object.keys(before).sort());
	for(const [suite,r] of Object.entries(all))
	{
		const old=before[suite];checkSignatureControl(r,old);assert.throws(()=>compareSignatureDeliveries(prior,old));
		for(const mutate of [p=>p.replays.reverse(),p=>{p.replays[0].browserPhases["browser-worker"]--;},p=>{p.replays[1].ts={};},p=>{p.replays[1].installed.direct["@lean-bridge/runtime"]="1.0.0";}])
		{const bad=structuredClone(r);mutate(bad);assert.throws(()=>checkSignatureControl(bad,old));}
	}
});
test("the five npm signature preflights match the actual accepted author trees and callers",()=>{
	const bytes=readFileSync(new URL("../docs/evidence/successor-c601940/npm-signatures-hosted.json",import.meta.url));
	assert.equal(sha256(bytes),"1f10e0a4808b33c622a80b6e813966d9eff8c7253939a35468274d397ca1d6f8");
	const {suites}=JSON.parse(bytes);assert.deepEqual(Object.keys(suites).sort(),Object.keys(signatureInputs).sort());
	for(const [suite,r] of Object.entries(suites))
	{
		assert.equal(signatureReceiptInputs(suite,r),signatureInputs[suite]);
		const wrong=structuredClone(r);if(wrong.rows)wrong.rows.reverse();else wrong.caller=wrong.test;
		assert.throws(()=>signatureReceiptInputs(suite,wrong));
	}
});
