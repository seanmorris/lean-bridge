/** @file Reconstruct guarded pip, RubyGems and callback SDK installations on both releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedScriptedCases} from "./repaired-scripted-receipts.mjs";
import {repairedSdkUploads,verifiedRepairedSdkCases} from "./repaired-field-sdk-receipts.mjs";
import {compareNativeSdkDeliveries} from "./repaired-callback-sdk-observations.mjs";

const earlier=name=>readFile(new URL("../../docs/evidence/successor-c601940/"+name+".json",import.meta.url));
const current=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));
const digest=value=>sha256(canonicalJson(value));
// SHA-256 of each first-attempt job log in the original 48879891829 release.
const controlLogs={
	"c-callables": "f0b4519ca956180f5e27d62fa61e5ff8ccfac8b676f0725630be854dd460996c"
	, "cpp-callables": "f51507b048d3faed06152a5b64ccf4316299656bf2dd66e0ddfd327731e19d85"
	, "c-structured-callables": "54d934346750d874e0e4f9e48ec66052af5d904bbb7d2521af5fc28358049fda"
	, "cpp-structured-callables": "1aabf0c3fa926d128058ddab9954ae57aeaf7e8ccead858fdbda8c45e8082195"
};

/**
 * Compare complete fresh files, or reconstruct their digests from the pinned paired observations.
 * Oracle cases stay with their existing report even when another package exercises them too.
 *
 * @param input - Fresh report reader by stem, or the compact retained audit.
 */
export async function nativeCorpusAudit(input)
{
	const oracle=await current("native-oracles");
	assert.equal(sha256(oracle),"4bb278ad37cc19a41f40fc592f70ae2c9047203d8e7dec74aa27fdda410533ec");
	const covered=new Set(JSON.parse(oracle).positions),reports={},positions=[];
	const collect=async(target,ids,control,repaired,stem)=>{
		if(typeof input==="function")
		{
			assert.equal(sha256(await input(target+"-control")),control,target+" historical installs changed");
			assert.equal(sha256(await input(stem)),sha256(repaired),target+" repaired installs changed");
		}
		const distinct=ids.filter(id=>!covered.has(id));
		positions.push(...distinct);
		reports[target]={control,repaired: sha256(repaired),installed: ids.length,oracle: ids.length-distinct.length};
	};
	for(const [profile,target] of [["python","pypi"],["ruby","rubygems"]])
	{
		const historical=await earlier(target+"-corpus-hosted");
		const repaired=await current(target+"-corpus-hosted");
		const ids=verifiedRepairedScriptedCases(profile,repaired,historical);
		const {earlierDeliveries,installs}=JSON.parse(repaired);
		// A shared installation transcript is reconstructible only while every
		// archive, input and caller observation is identical across products.
		assert.equal(earlierDeliveries.rows.length,6);
		for(const row of earlierDeliveries.rows)
		{
			assert.equal(row.earlier,row.repaired);
			assert.deepEqual(row.changed,[]);
		}
		const control=digest({
			scope: "historical-"+profile+"-control-no-repair-credit"
			, product: JSON.parse(historical).product,parent: sha256(historical),installs
		});
		await collect(target,ids,control,repaired,target);
	}
	for(const suite of Object.keys(repairedSdkUploads))
	{
		const historical=await earlier("native-callbacks/"+suite+"-hosted");
		const repaired=await current(suite+"-sdk");
		const ids=verifiedRepairedSdkCases(suite,repaired,historical);
		const {installs,deliveries}=JSON.parse(repaired);
		for(const row of deliveries.rows)assert.deepEqual(row.changed,[]);
		const control={
			...JSON.parse(historical),scope: "historical-native-sdk-control"
			, log: controlLogs[suite],installs,controlParent: sha256(historical)
		};
		control.deliveries=compareNativeSdkDeliveries(suite,historical,control,true);
		await collect(suite,ids,digest(control),repaired,suite+"-repair");
	}
	positions.sort();
	assert.equal(new Set(positions).size,positions.length);
	const record={scope: "stock-native-corpus-process-audit",reports,positions: digest(positions)};
	if(typeof input!=="function")assert.deepEqual(input,record);
	return {record,positions};
}
