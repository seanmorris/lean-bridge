/** @file Cross-reference dedicated application process audits, without awarding installed credit. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedCursorPositions} from "./repaired-cursor-inventory.mjs";
import {structuralNpmPositions} from "./repaired-structural-npm-inventory.mjs";
import {repairedRecordInventory} from "./repaired-npm-record-inventory.mjs";
import {stockFieldOrigin,stockFieldSuites} from "./stock-npm-field-origin.mjs";
import {verifiedRepairedFieldCases} from "./repaired-field-sdk-receipts.mjs";
import {repairedNpmCheckedCases} from "./repaired-npm-checked-receipts.mjs";
import {installedManagedNullReceipt} from "./repaired-managed-null-inventory.mjs";
import {installedStockClrPacketPositions} from "./stock-clr-packet-installs.mjs";
import {installedCpanWorkerInventory} from "./repaired-cpan-worker-receipts.mjs";
import {installedRustDialsCases} from "./rust-dials-keys.mjs";
import {installedRustJournalCases} from "./rust-journal-keys.mjs";
import {installedStockRustPairCases} from "./rust-pair-installed-keys.mjs";
import {managedCorpusAudit} from "./stock-managed-corpus-audit.mjs";
import {nativeContractAudit,nativeCorpusAudit,nativeDeploymentAudit,nativeEffectAudit,nativeSignatureAudit,nativeSiteAudit,nativeValueAudit} from "./stock-native-corpus-audit.mjs";
import {phpWasmCallableAudit,phpWasmFieldAudit,phpWasmNullAudit} from "./stock-php-wasm-callable-audit.mjs";
import {phpExactAudit,zendAuthorAudit,zendInstallAudit} from "./stock-php-exact-audit.mjs";
import {zendProcessAudit} from "./stock-zend-process-audit.mjs";
import {stockPacketAudit} from "./stock-perl-packet-process-audit.mjs";
import {checkWitProcessAudit,witSiteProcessAudit,witObjectProcessAudit} from "./stock-wit-process-audit.mjs";
import {checkStockRustStderrAudit} from "./stock-rust-stderr-audit.mjs";
import {checkStockCpanWorkerProcessAudit} from "./stock-cpan-worker-process-audit.mjs";
import {checkExchangeAudit} from "./stock-npm-exchange-audit.mjs";
import {checkStockSignatureAudit} from "./stock-npm-signature-audit.mjs";
import {checkFieldAuditBatch} from "./stock-npm-field-audit.mjs";
import {stockCorpusAudit} from "./stock-npm-corpus-audit.mjs";
import {nugetPathAudit} from "./stock-nuget-path-audit.mjs";
import {oracleProcessAudit} from "./stock-oracle-process-audit.mjs";
import {checkComposerProcessAudit} from "./stock-composer-process-audit.mjs";
import {originalProcessGroups} from "./stock-original-process-groups.mjs";
import {directProcessAudit} from "./stock-direct-process-audit.mjs";
import {exactInstallAudit} from "./stock-exact-install-audit.mjs";
import {portableProcessAudit} from "./stock-portable-process-audit.mjs";
import {managedProcessAudit} from "./stock-managed-process-audit.mjs";
import {repairedPortableResultCases} from "./repaired-portable-result.mjs";
import {repairedWorkshopCases,repairedWorkshopSettlementCases} from "./workshop-package-repair-observations.mjs";

const evidence=new URL("../../docs/evidence/package-repair-f3376a0/",import.meta.url);
const bytes=name=>readFile(new URL(name,evidence));
const positions=async name=>JSON.parse(await bytes(name+".json")).positions;
const checked=(ids,digest)=>{
	assert.equal(sha256(canonicalJson(ids)),digest);
	return ids;
};

/**
 * Recover the field cases from the original pair of releases.
 *
 * @param record - Hosted audit keyed by field suite.
 */
async function npmFields(record)
{
	await checkFieldAuditBatch(record);
	const corpus=await bytes("npm-original-corpus.json"),ids=[];
	assert.deepEqual(Object.keys(record).sort(),stockFieldSuites.toSorted());
	for(const suite of stockFieldSuites)
	{
		const repair=await stockFieldOrigin(suite,"repair"),control=await stockFieldOrigin(suite,"control");
		const check=repair.callback?repairedNpmCheckedCases:verifiedRepairedFieldCases;
		ids.push(...checked(check(suite,repair.raw,control.raw,corpus),record[suite].positions));
	}
	return ids;
}

/**
 * Recover record cases and compare their canonical digest.
 *
 * @param name - Report stem for this npm suite.
 * @param record - Paired hosted audit.
 */
async function npmRecords(name,record)
{
	const control=await bytes(name+"-install-control.json"),repair=await bytes(name+".json");
	assert.equal(record.suite,name.slice(4));
	const {positions: ids}=repairedRecordInventory(record.suite,await bytes("../successor-c601940/"+name+"-hosted.json")
		,control,await bytes("npm-original-corpus.json"),repair,new Set());
	assert.deepEqual(record.records,{control: sha256(control),repair: sha256(repair),positions: sha256(canonicalJson(ids))});
	return ids;
}

/** Resolve both author routes for each of the three audited Rust clients. */
async function rustClients()
{
	const ids=[];
	for(const [key,check] of Object.entries({dials: installedRustDialsCases,journal: installedRustJournalCases,pair: installedStockRustPairCases}))
		ids.push(...check(await bytes("rust-"+key+"-control.json"),await bytes("rust-"+key+"-installs.json"),new Set(ids)));
	return ids;
}

/**
 * Match the complete row digests printed by the two Workshop client replays.
 *
 * @param record - Original successful replay digests recorded in VO 1224, comment 6885.
 */
export async function workshopProcessCases(record)
{
	const objects=await bytes("npm-workshop-objects-hosted.json"),tasks=await bytes("workshop-settlements-hosted.json");
	const ids=[...repairedWorkshopCases(objects),...repairedWorkshopSettlementCases(objects,tasks)];
	assert.deepEqual(record,{
		objects: sha256(canonicalJson(JSON.parse(objects).named.rows))
		, settlements: sha256(canonicalJson(JSON.parse(tasks).report.rows))
		, runner: sha256(await readFile(new URL("../replay-stock-workshop-clients.mjs",import.meta.url)))
		, verifier: "08e570fca1e69d40de73c1bab9d34433825f1f1c"
	});
	return ids;
}

/**
 * Require the separate installed observation for the outer result or field.
 * Callback coverage alone cannot establish either position.
 *
 * @param suite - Guarded parent application.
 * @param record - Paired callback process audit with fresh binary identities.
 */
export async function portableSiteCases(suite,record)
{
	const field=suite==="callback-checked-record";
	assert.ok(field||suite==="callback-subtype");
	const guarded=await portableProcessAudit(suite,record);
	const name=field?"weighted-subtype-field":"subtype-export-result";
	const raw=await bytes("portable-"+name+".json");
	assert.equal(sha256(raw),field
		?"4f184bc61c79222c0512b9be8dbd761d30d7b5c56bd7e937f377c306ea903ade"
		:"627aa5b323b58ae6a2236b7c357ae898e26152ff8dbd3cff477dab7e23c29139");
	const site=JSON.parse(raw),key="portable-"+suite;
	assert.equal(site.parent,guarded.reports[key].baseline);
	const ids=repairedPortableResultCases(await bytes(key+".json"),site,field);
	assert.deepEqual(ids,site.positions);
	return [...guarded.positions,...ids];
}

// These reports use case IDs from a separate authenticated release. Check
// the application transcript too, even if deleting it would not change the IDs.
const transcripts={
	composer: r=>checkComposerProcessAudit(r,true)
	, "npm-corpus": async r=>assert.deepEqual(await stockCorpusAudit(r),r)
	, "npm-signature": checkStockSignatureAudit
	, "npm-exchange": checkExchangeAudit
	, "nuget-path": async r=>assert.deepEqual(await nugetPathAudit(r),r)
	, oracle: r=>assert.deepEqual(oracleProcessAudit(r.rows),r)
	, "perl-worker": checkStockCpanWorkerProcessAudit
	, rust: checkStockRustStderrAudit
	, wit: checkWitProcessAudit
};

const derived={
	composer: async record=>checked(await positions("native-php-corpus-hosted"),record.positions)
	, "managed-corpus": async record=>(await managedCorpusAudit(record)).positions
	, "native-corpus": async record=>(await nativeCorpusAudit(record)).positions
	, "native-values": async record=>(await nativeValueAudit(record)).positions
	, "native-sites": async record=>(await nativeSiteAudit(record)).positions
	, "native-contracts": async record=>(await nativeContractAudit(record)).positions
	, "native-effects": async record=>(await nativeEffectAudit(record)).positions
	, "native-signature": async record=>(await nativeSignatureAudit(record)).positions
	, "native-deployment": async record=>(await nativeDeploymentAudit(record)).positions
	, "php-wasm-callable": phpWasmCallableAudit
	, "php-wasm-fields": phpWasmFieldAudit
	, "php-wasm-null": phpWasmNullAudit
	, "php-exact": async record=>(await phpExactAudit(record)).positions
	, "zend-subtype": async record=>(await zendAuthorAudit("subtype",record)).positions
	, "zend-callbacks": async record=>(await zendAuthorAudit("callbacks",record)).positions
	, "zend-workers": async record=>(await zendInstallAudit("workers",record)).positions
	, "zend-recursive": async record=>(await zendInstallAudit("recursive",record)).positions
	, "zend-owners": async record=>(await zendInstallAudit("owners",record)).positions
	, "npm-corpus": ()=>positions("npm-named-corpus")
	, "npm-workshop": workshopProcessCases
	, "direct-callable": async record=>(await directProcessAudit(record)).positions
	, "exact-install": async record=>(await exactInstallAudit(record)).positions
	, "portable-callback-subtype": record=>portableSiteCases("callback-subtype",record)
	, "portable-callback-checked-record": record=>portableSiteCases("callback-checked-record",record)
	, "npm-field": npmFields
	, "npm-direct-proof": record=>npmRecords("npm-direct-proof",record)
	, "npm-nested-records": record=>npmRecords("npm-nested-records",record)
	, "npm-signature": async()=>[
		...await positions("npm-signatures")
		, ...structuralNpmPositions(JSON.parse(await bytes("structural-npm.json")),await bytes("npm-original-corpus.json"),new Set())
	]
	, "npm-exchange": async()=>[
		...await positions("npm-exchanges"),...await positions("npm-ticket-field")
		, ...await positions("npm-sync-gaps")
		, ...await positions("workshop-immediate-io")
		, ...repairedCursorPositions(await bytes("../candidate-226b7fe8/npm-workshop-cursor.json"),JSON.parse(await bytes("async-cursor.json")),new Set())
	]
	, "nuget-path": async()=>[
		...await installedManagedNullReceipt(await bytes("dotnet-host-null.json"),"dotnet",new Set())
		, ...await installedStockClrPacketPositions(bytes,new Set())
	]
	, oracle: ()=>positions("native-oracles")
	, "perl-worker": async()=>installedCpanWorkerInventory(await bytes("perl-worker-installs.json"),new Set())
	, rust: rustClients
	, wit: async()=>[...await positions("wit-sdk"),...await positions("wit-recursive-sdk")]
	, "wit-sites": async record=>(await witSiteProcessAudit(record)).positions
	, "wit-objects": async record=>(await witObjectProcessAudit(record)).positions
};

for(const [prefix,verify,suites] of [
	["managed",managedProcessAudit,[
		"callbacks","clr-workers","collections","envelope","jvm-fields"
		, "jvm-workers","option-fin","ownership","proof","signatures"
		, "specializations","subtype","ticket","ticket-fields"
	]]
	, ["portable",portableProcessAudit,[
		"alias-callbacks","bounded-callbacks","cpan-corpus","direct-fin"
		, "language-proof","nested","owner-fields","packet-fields"
		, "perl-checked","perl-cursor","perl-direct-fin"
		, "perl-direct-subtype","perl-envelope"
		, "perl-fin","perl-owned","perl-pair","perl-proof"
		, "perl-recursive","perl-signatures","perl-tariff"
		, "recursive","rust-workers","scripting-null","signatures"
		, "specializations","ticket"
	]]
	, ["zend",zendProcessAudit,["envelope","gauge","ticket"]]
]) {
	for(const suite of suites)
		derived[prefix+"-"+suite]=async record=>(await verify(suite,record)).positions;
}
derived["perl-packet"]=async record=>{
	const checked=await stockPacketAudit(record.reports);
	assert.deepEqual(record,checked);
	return checked.positions;
};

/**
 * Only a registered verifier can contribute cases. A new file with a
 * plausible list of installed IDs must not fill in a missing replay.
 *
 * @param name - Receipt stem without the process or stderr audit suffix.
 * @param record - Decoded retained application observations.
 */
export async function verifiedProcessCases(name,record)
{
	assert.ok(Object.hasOwn(derived,name),"Unknown process audit "+name);
	if(Object.hasOwn(transcripts,name))await transcripts[name](record);
	return derived[name](record);
}

/** Read the companion index for the stock audit tests. These files confer no credit on their own. */
export async function retainedProcessGroups()
{
	const groups=new Map();
	for(const file of (await readdir(evidence)).sort())
	{
		const match=/^(.+)-(?:process|stderr)-audit\.json(\.gz)?$/u.exec(file);
		if(!match)continue;
		const [,name,gzip]=match,raw=await bytes(file);
		assert.ok(!groups.has(name),"Duplicate audit "+name);
		const record=JSON.parse(gzip?gunzipSync(raw,{maxOutputLength: 16<<20}):raw);
		groups.set(name,await verifiedProcessCases(name,record));
	}
	for(const name of Object.keys(derived))assert.ok(groups.has(name),"Missing audit "+name);
	return {groups,original: await originalProcessGroups(bytes)};
}

/**
 * Final release check. Exploratory reports may list gaps and overlaps; the
 * release must have exactly one process attribution for each installed case.
 *
 * @param index - Reconstructed process index, never a caller-supplied file.
 * @param installed - Number of cases in the authenticated installed matrix.
 */
export function requireCompleteProcessAudit(index,installed)
{
	const duplicate=Object.keys(index.overlaps);
	assert.equal(duplicate.length,0,"Overlapping process audits: "+duplicate.join(", "));
	const missing=Object.entries(index.profiles).filter(([,p])=>p.unclassified>0)
		.map(([profile,p])=>profile+"="+p.unclassified);
	assert.equal(index.unclassified,0,"Missing process evidence: "+missing.join(", ")+"; use --process-audits --ids to list cases");
	assert.equal(index.indexed+index.original,installed,"Process index does not match the installed matrix");
}

/**
 * Partition verified installed IDs by presence in a dedicated process audit.
 * Other evidence (including original checked runners) is outside this index.
 *
 * @param installed - IDs already accepted by requireInstalledMatrix, excluding compiler controls.
 * @param sources - Separate maps for dedicated audits and already strict launchers.
 * @param detailed - Include case IDs for follow-up.
 */
export function reconcileProcessGroups(installed,sources,detailed=false)
{
	const {groups,original}=sources;
	const calls=new Set(installed),owners=new Map(),profiles={},reports={};
	assert.equal(calls.size,installed.length,"Repeated installed ID");
	for(const [name,ids] of groups)
	{
		assert.ok(Array.isArray(ids)&&ids.length>0,name+" needs a case list");
		assert.equal(new Set(ids).size,ids.length,name+" repeats a case");
		reports[name]=ids.length;
		for(const id of ids)
		{
			assert.ok(calls.has(id),name+" references a non-installed case: "+id);
			if(!owners.has(id))owners.set(id,[]);
			owners.get(id).push(name);
		}
	}
	const strict=new Set(),originalReports={};
	for(const [name,ids] of original)
	{
		assert.ok(Array.isArray(ids)&&ids.length>0,name+" needs original cases");
		originalReports[name]=ids.length;
		for(const id of ids)
		{
			assert.ok(calls.has(id),name+" references a non-installed case: "+id);
			assert.ok(!owners.has(id)&&!strict.has(id),"Duplicate original process attribution: "+id);
			strict.add(id);
		}
	}
	const notIndexed=[],unclassified=[];
	for(const id of installed)
	{
		const profile=profiles[id.split("/")[0]]??={indexed: 0,notIndexed: 0,original: 0,unclassified: 0};
		if(owners.has(id))profile.indexed++;
		else
		{
			profile.notIndexed++;
			notIndexed.push(id);
			if(strict.has(id))profile.original++;
			else
			{
				profile.unclassified++;
				unclassified.push(id);
			}
		}
	}
	const overlaps=Object.fromEntries([...owners].filter(([,names])=>names.length>1));
	return {reports,profiles,overlaps
		, indexed: owners.size,notIndexed: notIndexed.length
		, originalReports,original: strict.size,unclassified: unclassified.length
		, ...detailed?{
			cases: Object.fromEntries(groups)
			, other: notIndexed.sort()
			, originalCases: Object.fromEntries(original)
			, remaining: unclassified.sort()
		}:{}};
}
