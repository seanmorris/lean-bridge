/** @file Do not credit another suite, historical release, or unrelocated SDK to the repaired release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {repairedFieldUploads,verifiedRepairedFieldCases,verifiedRepairedSdkCases} from "../scripts/lib/repaired-field-sdk-receipts.mjs";
const bytes=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
const old=p=>bytes("successor-c601940/"+p+"-hosted.json"),now=p=>bytes("package-repair-f3376a0/"+p+".json");
test("each field package requires its own repaired upload, earlier comparison and installed runtime",()=>{
	const corpus=now("npm-original-corpus"),ids=[];
	for(const suite of Object.keys(repairedFieldUploads))
	{
		const name="npm-"+suite+"-fields",receipt=now(name),earlier=old(name);
		ids.push(...verifiedRepairedFieldCases(suite,receipt,earlier,corpus));
		assert.throws(()=>verifiedRepairedFieldCases(suite,earlier,earlier,corpus));
		assert.throws(()=>verifiedRepairedFieldCases(suite,receipt,corpus,earlier));
	}
	assert.equal(ids.length,70);assert.equal(new Set(ids).size,70);
});
test("a hosted native SDK must also demonstrate both independent relocated consumer interfaces",()=>{
	const suite="cpp-callables",receipt=now(suite+"-sdk"),earlier=old("native-callbacks/"+suite);
	assert.equal(verifiedRepairedSdkCases(suite,receipt,earlier).length,154);
	assert.throws(()=>verifiedRepairedSdkCases("c-callables",receipt,earlier));
	assert.throws(()=>verifiedRepairedSdkCases(suite,receipt,old("native-callbacks/c-callables")));
	assert.throws(()=>verifiedRepairedSdkCases(suite,earlier,earlier));
	const c=verifiedRepairedSdkCases("c-callables",now("c-callables-sdk"),old("native-callbacks/c-callables"));
	assert.equal(c.length,154);assert.equal(new Set([...c,...verifiedRepairedSdkCases(suite,receipt,earlier)]).size,308);
	const structured="cpp-structured-callables",sites=verifiedRepairedSdkCases(structured,now(structured+"-sdk"),old("native-callbacks/"+structured));
	assert.equal(sites.length,60);assert.equal(new Set([...sites,...verifiedRepairedSdkCases(suite,receipt,earlier)]).size,214);
	const cStructured="c-structured-callables",cs=verifiedRepairedSdkCases(cStructured,now(cStructured+"-sdk"),old("native-callbacks/"+cStructured));
	assert.equal(cs.length,60);assert.equal(new Set([...cs,...sites,...c,...verifiedRepairedSdkCases(suite,receipt,earlier)]).size,428);
	assert.throws(()=>verifiedRepairedSdkCases(cStructured,now(cStructured+"-sdk"),old("native-callbacks/"+structured)));
});
