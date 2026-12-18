/** @file Reconstruct guarded pip, RubyGems and callback SDK installations on both releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedRepairedScriptedCases} from "./repaired-scripted-receipts.mjs";
import {repairedSdkUploads,verifiedRepairedSdkCases} from "./repaired-field-sdk-receipts.mjs";
import {compareNativeSdkDeliveries} from "./repaired-callback-sdk-observations.mjs";
import {nativeValueDeliveries,valueParents} from "./repaired-native-value-deliveries.mjs";
import {repairedNativeValueInventory} from "./repaired-native-value-inventory.mjs";
import {installedNativeUnitPositions,nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {unitInputs,unitPasses} from "./successor-native-unit.mjs";
import {nativeEffectControl} from "./repaired-native-effect-builds.mjs";
import {installedNativeEffectReceipt} from "./repaired-native-effect-installs.mjs";
import {installedGaugeFields} from "./repaired-gauge-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeSiteControl} from "./repaired-native-site-builds.mjs";
import {installedNativeSiteInventory,repairedNativeSitePins} from "./repaired-native-site-inventory.mjs";
import {recursiveSdkControl,repairedRecursiveInstalls} from "./repaired-recursive-sdk.mjs";
import {repairedNativeFunctionPositions} from "./repaired-native-function-inventory.mjs";
import {repairedTariffFieldPositions} from "./repaired-tariff-field-inventory.mjs";
import {repairedOwnerPositions} from "./repaired-owner-inventory.mjs";
import {repairedOwnedWitPositions} from "./repaired-owned-wit-installs.mjs";
import {installedStockSignatures} from "./repaired-native-signature-inventory.mjs";
import {installedDependentSdks} from "./repaired-dependent-sdk-inventory.mjs";
import {installedIteratorSdks} from "./repaired-iterator-inventory.mjs";
import {installedStockWorkshopCases} from "./stock-workshop-evidence.mjs";
import {installedPairedWorkerPositions} from "./repaired-paired-worker-installs.mjs";
import {installedNativeCallbackSubtypes} from "./repaired-native-subtype-installs.mjs";
import {installedStockVariantFields} from "./stock-variant-evidence.mjs";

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

const contractTrials=(suite,r)=>{
	switch(suite)
	{
		case "functions": return r.independent??r.rows;
		case "fields": return r.data.trials;
		case "owner": return r.independent;
		case "wit": return r.installs;
		case "gauge": return r.applications;
		case "pulse":
		case "journal": return r.rows.map(({path,profile},i)=>({route: path,host: profile,trial: r.installs[i]}));
		case "c":
		case "cpp": return r.rows.flatMap(({route,trials})=>unitPasses.map(pass=>({route,host: suite,trial: trials[pass]})));
		default: throw new Error("Unknown native contract "+suite);
	}
};

// Derive only the path-sensitive downstream hashes from the new historical
// run. Require the same bytes in both products and on every repeated pass.
const bindContractClients=(suite,expected,fresh,binaries,retained)=>{
	for(const [i,{route,host,trial}] of contractTrials(suite,expected).entries())
	{
		const key=[suite,route,host??"wit-wasi"].join("/");
		if(!Object.hasOwn(binaries,key))
		{
			const source=fresh&&contractTrials(suite,fresh)[i].trial;
			binaries[key]=fresh?{
				...source.binaries
				, ...trial.sanitized?{sanitizer: source.sanitized.installed.binary}:{}
			}:retained[key];
		}
		const {sanitizer,...hashes}=binaries[key];
		// Only C++ ownership and Gauge embed the source path in pkg-config builds.
		if(!(host==="cpp"&&["owner","gauge"].includes(suite)))assert.equal(hashes.pkg,trial.binaries.pkg,key);
		bindClient(trial,hashes,host,key);
		if(trial.sanitized)
		{
			assert.match(sanitizer,/^[a-f0-9]{64}$/u);
			for(const stage of Object.values(trial.sanitized))stage.binary=sanitizer;
		}
		else assert.equal(sanitizer,undefined);
	}
};

const nativePairs=input=>{
	const collecting=typeof input==="function",binaries={},reports={},seen=new Set();
	const check=async(suite,control,repair,ids)=>{
		for(const id of ids)
		{
			assert.ok(!seen.has(id),id);
			seen.add(id);
		}
		for(const [mode,original] of [["control",control],["repair",repair]])
		{
			const name=mode+"-"+suite,expected=JSON.parse(original);
			const bytes=collecting?await input(name):null;
			const fresh=collecting&&mode==="control"?JSON.parse(bytes):null;
			bindContractClients(suite,expected,fresh,binaries,collecting?null:input.binaries);
			reports[name]=digest(expected);
			if(collecting)assert.equal(sha256(bytes),reports[name],name+" guarded applications changed");
		}
	};
	const finish=(scope,cases,clients)=>{
		const positions=[...seen].sort();
		assert.equal(positions.length,cases);
		assert.equal(Object.keys(binaries).length,clients);
		const record={
			scope,image: nativeUnitImage,compilers: stockNativeCompilers
			, reports,binaries,clientBuildDirectory,positions: digest(positions)
		};
		if(!collecting)assert.deepEqual(input,record);
		return {record,positions};
	};
	return {check,seen,finish};
};

/**
 * Verify both products against the full application, Tariff and ownership
 * controls. Keep parent upload digests and sanitizer observations unchanged.
 *
 * @param input - Fresh report reader or a retained native contract audit.
 */
export async function nativeContractAudit(input)
{
	const {check,seen,finish}=nativePairs(input);
	const app=await current("native-functions"),appControl=await current("native-functions-install-controls");
	assert.equal(sha256(app),"1c89b52026a78db978f81afa1fcb71d65d51863ecd0d2bbf62cf3e904e3d93f4");
	await check("functions",appControl,app,repairedNativeFunctionPositions(await earlier("native-functions-hosted"),appControl,JSON.parse(app),seen));
	const fields=await current("native-tariff-fields"),fieldControl=await current("native-tariff-field-controls");
	assert.equal(sha256(fields),"948a643af546eda11f25088147cbef7498798e232aba6bafe0a5497dfacf3e4e");
	await check("fields",fieldControl,fields,await repairedTariffFieldPositions(await earlier("native-tariff-fields-hosted"),fieldControl,app,JSON.parse(fields),seen));
	const owner=await current("native-ownership"),ownerControl=await current("native-ownership-install-controls");
	assert.equal(sha256(owner),"0b0f904d90b27b5ca072dac084ecb312988d92825b4c80bd516693a17d777502");
	await check("owner",ownerControl,owner,repairedOwnerPositions(await earlier("native-ownership-hosted"),ownerControl,JSON.parse(owner),seen).positions);
	const wit=await current("owned-wit"),witControl=await current("owned-wit-install-controls");
	assert.equal(sha256(wit),"9c2446091d0e8713df4b797e2407a492a36756a223140823bb5d0e31a93509da");
	await check("wit",witControl,wit,await repairedOwnedWitPositions(witControl,wit,seen));
	return finish("stock-native-contracts-process-audit",112,24);
}

/**
 * Authenticate distinct Gauge, Journal, Pulse and Unit uploads. The older
 * effect and Unit producers did not bundle independent installer reports:
 * reconstruct those controls only after proving the SDK rows are identical.
 *
 * @param input - Fresh report reader or a retained process audit.
 */
export async function nativeEffectAudit(input)
{
	const {check,seen,finish}=nativePairs(input);
	const bytes=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
	const gauge=await installedGaugeFields(bytes,seen);
	if(typeof input==="function")assert.equal(sha256(await input("gauge-producer")),sha256(await current("native-gauge-producer")));
	await check("gauge",await current("native-gauge-install-control"),await current("native-gauge-installs"),gauge);
	for(const suite of ["journal","pulse"])
	{
		const repair=await current("native-"+suite),ids=await installedNativeEffectReceipt(suite,repair,seen);
		const old=await nativeEffectControl(suite),{rows,installs,image}=JSON.parse(repair);
		assert.deepEqual(old.rows,rows);
		await check(suite,canonicalJson({...old,suite,image,installs}),repair,ids);
	}
	const units=await installedNativeUnitPositions(bytes,seen);
	for(const host of ["c","cpp"])
	{
		const repair=await current(host+"-unit-installs"),{parent,pin}=await unitInputs(host);
		const sdk=JSON.parse(await current(host+"-callables-sdk"));
		assert.deepEqual(parent.routes,sdk.routes);
		const old={
			...JSON.parse(repair),scope: "historical-native-unit-installs"
			, product: parent.product,parent: pin,hosted: parent.hosted
		};
		await check(host,canonicalJson(old),repair,units.filter(id=>id.startsWith(host+"/")));
	}
	return finish("stock-native-effects-process-audit",32,16);
}

/**
 * Match all eight guarded application reports to the authenticated paired
 * SDKs. Compare the application bytes, not just the producer summaries.
 *
 * @param input - Reader of installer outputs or the compact audit.
 */
export async function nativeSignatureAudit(input)
{
	const collecting=typeof input==="function",reports={},seen=new Set();
	const bytes=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
	for(const verify of [installedStockSignatures,installedDependentSdks,installedIteratorSdks])
	{
		for(const id of await verify(bytes,seen))
		{
			assert.ok(!seen.has(id),id);
			seen.add(id);
		}
	}
	const compare=async(name,expected)=>{
		reports[name]=sha256(expected);
		if(collecting)assert.equal(sha256(await input(name)),reports[name],name+" application report changed");
	};
	for(const family of ["optional","proof","dependent"])
	{
		const stem="native-"+family+"-signature";
		await compare(stem+"-control",await current(stem+"-control"));
		await compare(stem,canonicalJson(JSON.parse(await current(stem)).applications));
	}
	const iterator=JSON.parse(await current("iterator-sdks"));
	await compare("iterator-control",canonicalJson(iterator.previousStock));
	await compare("iterator-repaired",canonicalJson(iterator.apps));
	const positions=[...seen].sort();
	assert.equal(positions.length,30);
	const record={scope: "stock-native-signature-process-audit",reports,positions: digest(positions)};
	if(!collecting)assert.deepEqual(input,record);
	return {record,positions};
}

/**
 * Compare independently linked clients without discarding any producer or
 * runtime observation. Only downstream build-path-dependent hashes can vary.
 *
 * @param input - Fresh guarded report reader or the retained compact audit.
 */
export async function nativeDeploymentAudit(input)
{
	const collecting=typeof input==="function",reports={},seen=new Set();
	const bytes=name=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+name,import.meta.url));
	const verifiers=[
		installedStockWorkshopCases
		, installedNativeCallbackSubtypes
		, installedStockVariantFields
		, installedPairedWorkerPositions.bind(null,"c")
		, installedPairedWorkerPositions.bind(null,"cpp")
	];
	for(const verify of verifiers)
	{
		for(const id of await verify(bytes,seen))
		{
			assert.ok(!seen.has(id),id);
			seen.add(id);
		}
	}
	for(const stem of ["workshop-stock","native-host-worker-c","native-host-worker-cpp","native-variant-stock"])
	{
		const variant=stem==="native-variant-stock";
		for(const suffix of ["install-control","installs"])
		{
			const name=stem+"-"+suffix,expected=JSON.parse(await current(name));
			const raw=collecting?await input(name):null;
			const extract=report=>variant?report.records.map(r=>r.deployment.binaries):report.pairs.map(p=>p.trial.binaries);
			const binaries=collecting?extract(JSON.parse(raw)):input.reports[name].binaries;
			const rows=variant?expected.records:expected.pairs;
			assert.ok(Array.isArray(binaries),name);
			assert.equal(binaries.length,rows.length,name);
			for(const [i,row] of rows.entries())
			{
				const hashes=binaries[i],original=(variant?row.deployment:row.trial).binaries;
				assert.deepEqual(Object.keys(hashes).sort(),Object.keys(original).sort());
				for(const hash of Object.values(hashes))assert.match(hash,/^[a-f0-9]{64}$/u);
				// GCC's pkg-config invocation for C does not embed the random build path.
				const pkg=variant?"variant-pkg":"pkg";
				if((row.host??expected.host)==="c")assert.equal(hashes[pkg],original[pkg],name);
				if(variant)row.executableSha256=hashes[pkg];
				Object.assign(original,hashes);
			}
			const report=digest(expected);
			if(collecting)assert.equal(sha256(raw),report,name+" deployment changed");
			reports[name]={binaries,report};
		}
	}
	for(const suffix of ["control","installs"])
	{
		const name="native-callback-subtype-fixed-"+suffix;
		reports[name]=sha256(await current(name));
		if(collecting)assert.equal(sha256(await input(name)),reports[name],name+" fixed build changed");
	}
	const positions=[...seen].sort();
	assert.equal(positions.length,28);
	const record={scope: "stock-native-deployment-process-audit",reports,positions: digest(positions)};
	if(!collecting)assert.deepEqual(input,record);
	return {record,positions};
}
