/** @file Reconstruct guarded pip, RubyGems and callback SDK installations on both releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedScriptedCases} from "./repaired-scripted-receipts.mjs";
import {repairedSdkUploads,verifiedRepairedSdkCases} from "./repaired-field-sdk-receipts.mjs";
import {compareNativeSdkDeliveries} from "./repaired-callback-sdk-observations.mjs";
import {nativeValueDeliveries,valueParents} from "./repaired-native-value-deliveries.mjs";
import {repairedNativeValueInventory} from "./repaired-native-value-inventory.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeSiteControl} from "./repaired-native-site-builds.mjs";
import {installedNativeSiteInventory,repairedNativeSitePins} from "./repaired-native-site-inventory.mjs";
import {recursiveSdkControl,repairedRecursiveInstalls} from "./repaired-recursive-sdk.mjs";

const earlier=name=>readFile(new URL("../../docs/evidence/successor-c601940/"+name+".json",import.meta.url));
const current=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name+".json",import.meta.url));
const digest=value=>sha256(canonicalJson(value));
const clientBuildDirectory="/tmp/callback-sdk-repro/app";
const bindClient=(trial,hashes,profile,key)=>{
	assert.deepEqual(Object.keys(hashes).sort(),["config","pkg"]);
	for(const hash of Object.values(hashes))assert.match(hash,/^[a-f0-9]{64}$/u);
	// C's pkg-config binary is path independent even in the random-path originals.
	if(profile==="c")assert.equal(hashes.pkg,trial.binaries.pkg,key);
	trial.binaries=hashes;
	trial.clientBuildDirectory=clientBuildDirectory;
};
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

/**
 * Compare every C/C++ value trial, including binaries, provider selection and
 * reoccupied prefixes. The callback and oracle reports own their shared IDs.
 *
 * @param input - Reader of the two assembled fresh reports, or the retained audit.
 */
export async function nativeValueAudit(input)
{
	const control=await current("native-value-install-controls"),repair=await current("native-values");
	assert.equal(sha256(control),"c002a2f6c232822762ee212cc36c70dee85fb2ae0c0bf78310acc0a702d8f0d0");
	assert.equal(sha256(repair),"4464aa5de06eb9bd8ede66adbec94e19dd104c2647b6850dfa22b1af90415f54");
	const parents={},historical=JSON.parse(control),repaired=JSON.parse(repair);
	for(const suite of Object.keys(valueParents))
	{
		parents[suite]=await earlier("native-values/"+suite+"-hosted");
		nativeValueDeliveries(parents[suite],historical.suites[suite],true);
	}
	const corpus=await nativeCorpusAudit(JSON.parse(await current("native-corpus-process-audit")));
	const callback=new Set(corpus.positions),oracle=new Set(JSON.parse(await current("native-oracles")).positions);
	const values=repairedNativeValueInventory(parents,repaired,callback);
	const positions=values.filter(id=>!oracle.has(id));
	assert.equal(positions.length,76);
	const collecting=typeof input==="function",binaries={},reports={};
	for(const [name,parent] of Object.entries({"native-value-install-controls": historical,"native-values": repaired}))
	{
		const raw=collecting?await input(name):null;
		const rows=collecting?JSON.parse(raw).suites:null;
		const expected=structuredClone(parent);
		for(const [suite,product] of Object.entries(expected.suites))
		{
			for(const [i,{profile,path,trial}] of product.fresh.entries())
			{
				const key=[suite,path,profile].join("/");
				const hashes=collecting?rows[suite].fresh[i].trial.binaries:input.binaries[key];
				bindClient(trial,hashes,profile,key);
				if(parent===historical)binaries[key]=hashes;
				else
				{
					assert.deepEqual(product.changes[i].changed,[],key);
					assert.deepEqual(hashes,binaries[key],key+" independent builds differ");
				}
			}
		}
		reports[name]=digest(expected);
		if(collecting)assert.equal(sha256(raw),reports[name],name+" guarded installs changed");
	}
	assert.equal(Object.keys(binaries).length,8);
	const record={
		scope: "stock-native-values-process-audit"
		, image: nativeUnitImage,compilers: stockNativeCompilers
		, reports,binaries,clientBuildDirectory,positions: digest(positions)
	};
	if(!collecting)assert.deepEqual(input,record);
	return {record,positions};
}

/**
 * Reconstruct both independent installations from authenticated, identical SDK
 * rows. The products retain distinct producer records, upload IDs and logs.
 *
 * @param input - Reader of complete paired reports, or the compact process audit.
 */
export async function nativeSiteAudit(input)
{
	const collecting=typeof input==="function",binaries={},reports={},seen=new Set();
	const compare=async(suite,control,repaired,recursive=false)=>{
		const {rows,installs,image}=repaired;
		assert.deepEqual(rows,control.rows,suite);
		const historical=recursive?{...control,image,installs}:{...control,suite,image,installs,scope: "historical-native-site-installer-control"};
		const original=collecting?await input("control/"+suite):null;
		const fresh=collecting?JSON.parse(original).installs:null;
		if(collecting)assert.deepEqual(Object.keys(fresh).sort(),Object.keys(installs).sort(),suite+" historical installs changed");
		for(const [i,{path,profile}] of rows.entries())
		{
			const key=[suite,path,profile].join("/"),index=recursive?path+"/"+profile:i;
			assert.ok(!Object.hasOwn(binaries,key),key);
			binaries[key]=collecting?fresh[index].binaries:input.binaries[key];
			bindClient(installs[index],binaries[key],profile,key);
		}
		// The shared expected installs require exact equality on both releases,
		// including specializations' rejection probes and both link interfaces.
		const pair={control: digest(historical),repair: digest(repaired)};
		if(collecting)
		{
			assert.equal(sha256(original),pair.control,suite+" historical installs changed");
			assert.equal(sha256(await input("repair/"+suite)),pair.repair,suite+" repaired installs changed");
		}
		reports[suite]=pair;
	};
	for(const suite of Object.keys(repairedNativeSitePins))
	{
		const raw=await current("native-sites-"+suite);
		for(const id of await installedNativeSiteInventory(suite,raw,seen))seen.add(id);
		await compare(suite,await nativeSiteControl(suite),JSON.parse(raw));
	}
	const raw=await current("native-recursive-sdk");
	assert.equal(sha256(raw),"854b08df2094abf43557ec7d885bd6c18248e44ad56ea20f1d48ee4756cae1e3");
	const recursive=JSON.parse(raw);
	for(const id of await repairedRecursiveInstalls(recursive))
	{
		assert.ok(!seen.has(id),id);
		seen.add(id);
	}
	await compare("recursive-native-sdk",await recursiveSdkControl(),recursive,true);
	const positions=[...seen].sort();
	assert.equal(positions.length,96);
	assert.equal(Object.keys(binaries).length,44);
	const record={
		scope: "stock-native-sites-process-audit"
		, image: nativeUnitImage,compilers: stockNativeCompilers
		, reports,binaries,clientBuildDirectory,positions: digest(positions)
	};
	if(!collecting)assert.deepEqual(input,record);
	return {record,positions};
}
