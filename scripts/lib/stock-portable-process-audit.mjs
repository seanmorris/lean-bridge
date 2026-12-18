/** @file Compare complete named installs with separate identities for local binaries and directories. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {repairedPortableFinPositions} from "./repaired-portable-direct-fin-inventory.mjs";
import {verifiedRepairedNestedCases} from "./repaired-portable-nested-observations.mjs";
import {repairedPortableReceipts,verifiedPortableRepairCases} from "./repaired-portable-receipts.mjs";
import {repairedRecursiveReceiptPositions} from "./repaired-portable-recursive-receipt.mjs";
import {repairedPortableAliasCases} from "./repaired-portable-alias.mjs";
import {repairedPortableTicketPositions} from "./repaired-portable-ticket-inventory.mjs";
import {installedSpecializationCases} from "./repaired-specialization-inventory.mjs";
import {scriptingNullProcessAudit} from "./stock-scripting-null-process-audit.mjs";
import {languageProofPositions,languageProofReceipts} from "./repaired-language-proof-inventory.mjs";
import {installedRustWorkerInventory} from "./repaired-rust-worker-installs.mjs";
import {repairedCpanInventory} from "./repaired-cpan-inventory.mjs";
import {repairedTariffPositions} from "./repaired-perl-tariff.mjs";
import {installedStockPortableFinPositions} from "./stock-portable-fin-install-index.mjs";
import {installedPortableOwnerFields} from "./portable-owner-installs.mjs";
import {installedPortableSignatures} from "./repaired-portable-signature-installs.mjs";
import {installedPacketPositions} from "./repaired-packet-installs.mjs";
import {perlNamedAudit,perlProcessAudit,perlValueAudit} from "./stock-perl-process-audit.mjs";

const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file+".json",import.meta.url));
const hash=value=>sha256(canonicalJson(value));
const rust=run=>run.rust[0].executables;
const localBinaries=app=>app.profile==="rust"?app.trials.map(t=>t.executables):[];

/**
 * Bind each source-free caller to its authenticated application, preserving
 * both Python interpreter reports and the local Rust binary identities.
 *
 * @param check - Compare all host-specific report fields against the release.
 * @param family - Signature or record-field installers use the same clients.
 */
async function portableApplications(check,family)
{
	const fields=family==="packet-fields",inputs=new Map();
	const validate=fields?installedPacketPositions:installedPortableSignatures;
	const positions=await validate(async file=>{
		const raw=await read(file.slice(0,-5));
		if(file.endsWith("-control.json")||file.endsWith("-installs.json"))inputs.set(file,JSON.parse(raw));
		return raw;
	},new Set());
	assert.equal(inputs.size,fields?6:4);
	for(const [file,record] of inputs)
	{
		const stage=file.endsWith("-control.json")?"control":"repaired";
		for(const {route,applications} of fields?record.routes:record.rows)
			for(const app of applications)
				await check([stage,record.suite,route,app.profile].join("-"),app,localBinaries);
	}
	return positions;
}

/**
 * Compare both releases of each bounded argument and optional reply client.
 *
 * @param check - Compare each entire installation with its authenticated row.
 */
async function boundedCallbacks(check)
{
	const raw=await read("portable-bounded-callback-installs");
	const positions=await installedStockPortableFinPositions(()=>raw,new Set());
	for(const [suite,{controls,repairs}] of Object.entries(JSON.parse(raw).suites))
		for(const [stage,rows] of [["control",controls],["repair",repairs]])
			for(const row of rows)
				await check([suite,row.route,stage].join("-"),row,r=>r.hosts.rust.trials.map(t=>t.executables));
	return positions;
}

/**
 * Verify every owned-field host in full and result-only mode, before and
 * after relocation. Only Rust's two downstream binaries are locally built.
 *
 * @param check - Reconstruct a fresh guest report from its own release.
 */
async function ownerFields(check)
{
	const control=await read("portable-owner-controls"),repair=await read("portable-owner-installs");
	const positions=installedPortableOwnerFields(control,repair,new Set());
	for(const [stage,raw] of [["control",control],["repair",repair]])
		for(const [route,{hosts}] of Object.entries(JSON.parse(raw).routes))
			for(const [host,row] of Object.entries(hosts))
				await check([route,stage,host].join("-"),row,r=>host==="rust"?r.trials.map(t=>t.executables):[]);
	return positions;
}

/**
 * Reconstruct each historical nested control from the old upload and the common named observations.
 * This is possible only because all twelve archives and the installed client contracts agree.
 *
 * @param check - Compare the full report and retain separate executable identities.
 */
async function nested(check)
{
	const previous=await read("../candidate-226b7fe8/portable-nested-records"),old=JSON.parse(previous);
	const raw=await read("portable-nested"),repaired=JSON.parse(raw);
	const positions=verifiedRepairedNestedCases(previous,raw);
	for(const row of repaired.routes)
	{
		const {route,mode,local}=row,name=route+"-"+mode;
		const upload=old.hosted.uploads[name].id;
		const baseline={scope: "historical-nested-by-name-control",product: old.candidate,route,mode,parent: sha256(previous),upload,local};
		await check("nested-"+name+"-control",baseline,v=>[rust(v.local)]);
	}
	await check("nested-repaired",repaired,v=>v.routes.map(row=>rust(row.local)));
	return positions;
}

/**
 * Check the paired controls and both original producer trials, including language-specific refusals.
 *
 * @param check - Compare the full report and retain separate executable identities.
 */
async function directFin(check)
{
	const previous=await read("../candidate-226b7fe8/portable-direct-fin");
	const controls=await read("portable-direct-fin-install-controls"),raw=await read("portable-direct-fin");
	assert.equal(sha256(raw),"43d810e78b7dfec41bcaa480ad1ce7144f62a52f15649b7b3ec37f94d9f18af1");
	const repaired=JSON.parse(raw),positions=repairedPortableFinPositions(previous,controls,repaired,new Set());
	await check("controls",JSON.parse(controls),v=>Object.values(v.controls).map(c=>rust(c.runs)));
	await check("portable-direct-fin",repaired,v=>Object.values(v.routes).map(row=>rust(row.reinstalled)));
	return positions;
}

/**
 * Check the Ticket exchange, field and ownership programs against both authenticated products.
 *
 * @param check - Compare the full named installations, including the ownership probe.
 */
async function ticket(check)
{
	const earlier={
		base: await read("../successor-c601940/portable-exchange-base-hosted")
		, fields: await read("../successor-c601940/portable-fields-hosted")
		, control: await read("portable-ticket-install-controls")
	};
	const raw=await read("portable-ticket-installs");
	assert.equal(sha256(raw),"7e7a53ac265b72b36da9f5f6d7d7d09c8d23c358e5e1eb6b3da4bcf9ef51ea45");
	const current=JSON.parse(raw);
	const positions=repairedPortableTicketPositions(earlier,await read("managed-exchange"),await read("portable-ticket-hosted"),current,new Set());
	const outputs=v=>Object.values(v.rows).map(row=>row.rust[0].witness.executables);
	await check("old-portable-installs",JSON.parse(earlier.control),outputs);
	await check("portable-installs",current,outputs);
	return positions;
}

/**
 * Verify the original uninstantiated-name refusals as well as all valid specializations.
 *
 * @param check - Compare the fresh control and repaired named installations.
 */
async function specializations(check)
{
	const positions=await installedSpecializationCases("portable",file=>read(file.slice(0,-5)),new Set());
	const current=JSON.parse(await read("portable-specializations"));
	for(const {route} of current.routes)
	{
		const control=JSON.parse(await read("portable-specializations-"+route+"-control"));
		await check("control-"+route,control,v=>[rust(v.installed.runs)]);
	}
	await check("repaired-portable",current,v=>v.routes.map(row=>rust(row.installed.runs)));
	return positions;
}

/**
 * Match the fresh installed callbacks to the exact release, leaving hosted executables untouched.
 *
 * @param check - Compare each full report with its original.
 * @param suite - Checked callback, recursive value or alias.
 */
async function callback(check,suite)
{
	const name="portable-"+suite,raw=await read(name),record=JSON.parse(raw);
	let positions;
	if(suite==="recursive")
	{
		assert.equal(sha256(raw),"2b7a4195565515438801bf9a1e28f10f8482159bec8c99e843df13a3a1b9dac0");
		positions=repairedRecursiveReceiptPositions(record);
	}
	else if(suite==="alias-callbacks")
	{
		assert.equal(sha256(raw),"703d7acdeabf7e32c13e4bc981b25cc940271af78f368f84dd0bd7d42fb9ad14");
		positions=repairedPortableAliasCases(await read("portable-recursive"),record);
		assert.deepEqual(positions,record.positions);
	}
	else positions=verifiedPortableRepairCases(suite,raw);
	const key=suite==="alias-callbacks"?"runs":"local";
	await check(name,record,v=>Object.values(v.routes).map(row=>row[key].rust.executables));
	return positions;
}

/**
 * Check only the new outer interpreter workers; the isolated Rust guard is separate.
 *
 * @param source - Complete fresh application reports or the compact audit to reconstruct.
 */
async function proofWorkers(source)
{
	const full=typeof source==="function",reports={},positions=[];
	for(const profile of ["python","ruby"])
	{
		const raw=await read("language-proof-"+profile);
		assert.equal(sha256(raw),languageProofReceipts[profile]);
		const {releases,positions: original}=JSON.parse(raw);
		for(const [age,{application}] of Object.entries(releases))
		{
			const name="proof-"+age+"-"+profile;
			const baseline=hash(application),fresh=full?await source(name):null;
			const callers=r=>r.installs.flatMap(row=>row.applications);
			const targets=profile==="python"?callers(application):[];
			const files=full?(profile==="python"?callers(fresh).map(client=>client.files):[]):source.reports[name].files;
			assert.equal(files.length,targets.length);
			for(const [i,digest] of files.entries())
			{
				assert.match(digest,/^[a-f0-9]{64}$/u);
				targets[i].files=digest;
			}
			if(full)assert.deepEqual(fresh,application,name);
			reports[name]={baseline,files,observed: hash(application)};
		}
		const verified=languageProofPositions(profile,releases,new Set(positions));
		assert.deepEqual(verified,original);positions.push(...verified);
	}
	const receipt={suite: "language-proof",positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

/**
 * Verify both Cargo consumers without replacing their package graph or either run.
 *
 * @param source - Fresh application reports or the retained worker comparison.
 */
async function rustWorkerAudit(source)
{
	const control=await read("rust-worker-install-control"),current=await read("rust-workers");
	assert.equal(sha256(control),"92bc8a79c203ee61ee481ddf3de5370a3ec574a2c15c06e8c96436dd9da1342a");
	const positions=await installedRustWorkerInventory(current,new Set());
	const full=typeof source==="function",reports={};
	for(const [name,raw] of [["rust-worker-install-control",control],["rust-workers",current]])
	{
		const expected=JSON.parse(raw),fresh=full?await source(name):null,binaries={};
		for(const route of ["ordinary","reviewed"])
		{
			const binary=full?fresh.extraConsumers[route].binary:source.reports[name].binaries[route];
			assert.match(binary,/^[a-f0-9]{64}$/u);
			binaries[route]=binary;
			expected.extraConsumers[route].binary=binary;
		}
		if(full)assert.deepEqual(fresh,expected,name);
		reports[name]={baseline: sha256(raw),binaries,observed: hash(expected)};
	}
	const receipt={suite: "rust-workers",positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

/**
 * CPAN writes local installation metadata. Retain the new prefix digests while
 * binding the caller, both archives, ABI, XS mode and complete observation.
 *
 * @param suite - CPAN corpus or independent Tariff application.
 * @param source - Fresh canonical reports or the retained comparison.
 */
async function cpanAudit(suite,source)
{
	const reports={},full=typeof source==="function";
	const load=async(name,pin,rows,count)=>{
		const raw=await read(name);
		assert.equal(sha256(raw),pin);
		const expected=JSON.parse(raw),traces=rows(expected);
		const fresh=full?await source(name):null;
		const files=full?rows(fresh).map(row=>row.files):source.reports[name].files;
		assert.equal(traces.length,count);
		assert.equal(files.length,count);
		for(const [i,trace] of traces.entries())
		{
			assert.match(files[i],/^[a-f0-9]{64}$/u);
			trace.files=files[i];
		}
		if(full)assert.deepEqual(fresh,expected,name);
		reports[name]={baseline: pin,files,observed: hash(expected)};
		return expected;
	};
	const positions=suite==="perl-tariff"?await repairedTariffPositions(await load(
		"perl-tariff","e6ddd600d6a44ad8c11b2b1f4daf7aef969a5066ef4bde6eefdcfc0264df9478",
		r=>Object.values(r.independent),16
	)):await cpanCorpusPositions(load);
	const receipt={suite,positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

/**
 * Rederive the corpus inventory from the independent and hosted applications.
 *
 * @param load - Pinned baseline comparison with local installation directories.
 */
async function cpanCorpusPositions(load)
{
	await load("cpan-install-controls","d9593cbe0540134de44fc04a8f7f1c6e277617da902a286b9a2fda22fdcf2146",
		r=>r.controls.map(v=>v.local),4);
	const record=await load("cpan-corpus-hosted","ef3f0e36d23b1b57ab16da2046bd3e56bd83675699281272d325871487d18072",
		r=>Object.values(r.suites).flatMap(s=>Object.values(s.fresh).flat()),48);
	const earlier={};
	for(const suite of Object.keys(record.suites))
		earlier[suite]=await read("../successor-c601940/"+suite+"-hosted");
	const positions=repairedCpanInventory(earlier,await read("../successor-c601940/direct-callable-sites"),record.suites);
	assert.deepEqual(positions,record.positions);
	return positions;
}

/**
 * Require every original record with only the specified local output identities substituted.
 *
 * @param suite - Named portable application family.
 * @param source - Fresh canonical reports or an offline audit to reconstruct.
 */
export async function portableProcessAudit(suite,source)
{
	if(suite==="scripting-null")return scriptingNullProcessAudit(source);
	if(suite==="language-proof")return proofWorkers(source);
	if(suite==="rust-workers")return rustWorkerAudit(source);
	if(["perl-owned","perl-recursive"].includes(suite))return perlNamedAudit(suite,source);
	if(["perl-signatures","perl-fin","perl-proof","perl-direct-fin"].includes(suite))return perlValueAudit(suite,source);
	if(["perl-checked","perl-direct-subtype","perl-envelope","perl-cursor","perl-pair"].includes(suite))
		return perlProcessAudit(suite,source);
	if(["cpan-corpus","perl-tariff"].includes(suite))return cpanAudit(suite,source);
	const handlers={
		nested,"direct-fin": directFin,ticket,specializations
		, signatures: portableApplications,"packet-fields": portableApplications
		, recursive: callback,"alias-callbacks": callback
		, "bounded-callbacks": boundedCallbacks,"owner-fields": ownerFields
	};
	assert.ok(Object.hasOwn(handlers,suite)||Object.hasOwn(repairedPortableReceipts,suite));
	const full=typeof source==="function",reports={};
	const check=async(name,baseline,outputs)=>{
		const expected=structuredClone(baseline),targets=outputs(expected),fresh=full?await source(name):null;
		const executables=full?outputs(fresh):source.reports[name].executables;
		assert.equal(executables.length,targets.length,name);
		for(const [i,binaries] of executables.entries())
		{
			const names=suite==="ticket"?["bounds","consumer","observed"]:["bounds","consumer"];
			assert.deepEqual(Object.keys(binaries).sort(),names);
			assert.equal(new Set(Object.values(binaries)).size,names.length);
			for(const key of names)
			{
				assert.match(binaries[key],/^[0-9a-f]{64}$/u);
				targets[i][key]=binaries[key];
			}
		}
		if(full)assert.deepEqual(fresh,expected,name);
		reports[name]={baseline: hash(baseline),executables,observed: hash(expected)};
	};
	const qualify=handlers[suite]??callback;
	const positions=await qualify(check,suite);
	const receipt={suite,positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}
