/** @file Replay managed reports without discarding path-dependent deployment hashes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedManagedProof} from "./repaired-managed-proof-inventory.mjs";
import {managedRefinementReceiptCases} from "./repaired-managed-refinement-deliveries.mjs";
import {installedManagedSignatures} from "./repaired-managed-signature-inventory.mjs";
import {repairedManagedOwnedPositions} from "./repaired-managed-owned-inventory.mjs";
import {installedOptionReplyCases} from "./stock-option-reply-installs.mjs";
import {installedDirectSubtype} from "./repaired-direct-subtype-installs.mjs";
import {installedStockEnvelope} from "./stock-recursive-envelope-evidence.mjs";
import {compareNugetDeployments} from "./stock-nuget-path-audit.mjs";
import {repairedJvmWorkerPositions} from "./repaired-jvm-worker-inventory.mjs";
import {installedSpecializationCases} from "./repaired-specialization-inventory.mjs";

const hash=value=>sha256(canonicalJson(value));
const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
const clients=app=>app.installs.flatMap(({clients: {dotnet}})=>dotnet?dotnet.results??[dotnet]:[]);

/**
 * Rebuild the eight historical Maven/Composer controls and compare both repaired four-host reports.
 * The original local NuGet control already required empty stderr and was not re-executed here.
 *
 * @param check - Full fresh report comparison or offline receipt reconstruction.
 */
async function recheckCallbacks(check)
{
	const raw=await read("managed-refinement-install-controls.json");
	assert.equal(sha256(raw),"fa41870a25be6b3d71406ca0c08121d7615723dbeb177b1b6da499971f5f732c");
	const {controls,parents}=JSON.parse(raw),positions=[];
	for(const kind of ["fin","subtype"])
	{
		const file="managed-callback-"+kind+".json";
		const old=await read("../candidate-226b7fe8/"+file),repaired=await read(file);
		positions.push(...managedRefinementReceiptCases(kind,old,repaired));
		const previous=JSON.parse(old);assert.equal(sha256(old),parents[kind]);
		for(const route of ["ordinary","reviewed"])for(const target of ["maven","php-native"])
		{
			const local=controls[kind][route][target==="maven"?"maven":"composer"];
			const upload=previous.hosted.uploads["first-"+route].upload;
			const report={scope: "historical-managed-callback-named-"+target,kind,route,parent: parents[kind],product: previous.candidate,upload,local};
			await check(kind+"-"+route+"-"+target,report,()=>[]);
		}
		await check("managed-callback-"+kind,JSON.parse(repaired),report=>
			["ordinary","reviewed"].map(route=>report.local[route].nuget));
	}
	return positions;
}

/**
 * Reauthenticate the full and result-only ownership packages for each installer.
 *
 * @param check - Compare the complete fresh reports or reconstruct the recorded observations.
 */
async function recheckOwnership(check)
{
	const positions=[];
	for(const [group,manager] of [["dotnet","nuget"],["jvm","maven"],["php","composer"]])
	{
		const stem="owned-"+manager;
		const old=await read("../candidate-226b7fe8/owned-"+(group==="php"?"native-php":manager)+".json");
		const control=await read(stem+"-install-controls.json"),fresh=await read(stem+"-installs.json");
		const builds=await read(stem+".json");
		positions.push(...repairedManagedOwnedPositions(group,old,control,builds,fresh,new Set(positions)));
		const deployments=report=>group==="dotnet"?report.installs.map(row=>row.trace):[];
		await check(stem+"-install-controls",JSON.parse(control),deployments);
		await check(stem+"-installs",JSON.parse(fresh),deployments);
	}
	return positions;
}

/**
 * Compare both public programs per callback result, including strict and weak PHP.
 *
 * @param check - Full report comparison or offline reconstruction.
 */
async function recheckOptionReplies(check)
{
	const positions=await installedOptionReplyCases(read,new Set());
	for(const group of ["dotnet","jvm","php-native"])for(const suffix of ["install-control","installs"])
	{
		const name="managed-option-fin-"+group+"-"+suffix;
		await check(name,JSON.parse(await read(name+".json")),report=>
			group==="dotnet"?report.rows.flatMap(row=>row.results.map(result=>result.trace)):[]);
	}
	return positions;
}

/**
 * Recheck the three changed transports, excluding the separate unchanged Rust launcher.
 *
 * @param check - Full report comparison or offline reconstruction.
 */
async function recheckSubtype(check)
{
	const original=await installedDirectSubtype(read,new Set());
	const profiles=["dotnet","php-native","ruby"];
	for(const age of ["control","repaired"])
	{
		const suffix=age==="control"?"install-control":"installs";
		const {apps}=JSON.parse(await read("direct-subtype-"+suffix+".json"));
		for(const profile of profiles)await check("direct-subtype-"+age+"-"+profile,apps[profile],report=>
			profile==="dotnet"?report.rows.flatMap(row=>row.app.applications):[]);
	}
	const positions=original.filter(id=>profiles.includes(id.split("/")[0]));
	assert.equal(positions.length,6);
	return positions;
}

/**
 * Match both source routes, including the unchanged Composer calls in each report.
 *
 * @param check - Full report comparison or offline reconstruction.
 */
async function recheckEnvelope(check)
{
	const positions=await installedStockEnvelope(read,new Set());
	for(const [age,suffix] of [["control","controls"],["repaired","installs"]])
	{
		const {records}=JSON.parse(await read("recursive-envelope-stock-"+suffix+".json"));
		for(const record of records)
		{
			const name="envelope-"+age+"-"+record.route;
			await check(name,record,value=>[value.stock.dotnet.original,value.stock.dotnet.boundary]);
		}
	}
	return positions;
}

/**
 * Keep the original and boundary deployments for each managed specialization.
 *
 * @param check - Full report comparison or offline reconstruction.
 */
async function recheckSpecializations(check)
{
	const positions=await installedSpecializationCases("managed",read,new Set());
	const name="managed-specializations",repaired=JSON.parse(await read(name+".json"));
	for(const {route} of repaired.routes)
	{
		const control=name+"-"+route+"-control";
		await check(control,JSON.parse(await read(control+".json")),row=>row.installed.dotnet);
	}
	await check(name,repaired,report=>report.routes.flatMap(row=>row.installed.dotnet));
	return positions;
}

/**
 * Keep a complete file index whenever the authenticated source includes one.
 *
 * @param trace - Original application trace to reconstruct.
 * @param entry - Local deployment digest or complete deployment record.
 */
function applyDeployment(trace,entry)
{
	if(Object.hasOwn(trace,"deployment"))
	{
		assert.deepEqual(Object.keys(entry).sort(),["deployed","deployment"]);
		const {deployed,deployment}=entry;
		compareNugetDeployments(trace,{...trace,deployed,deployment});
		trace.deployment=deployment;
		trace.deployed=deployed;
		return;
	}
	assert.match(entry,/^[a-f0-9]{64}$/u);
	trace.deployed=entry;
}

/**
 * Every class, dependency, invocation and output must match. The verifier revision
 * identifies the new launcher, not the immutable release it tested.
 *
 * @param source - Fresh worker reports or the retained comparison.
 */
async function jvmWorkerAudit(source)
{
	const earlier=key=>read("../candidate-226b7fe8/jvm-"+key+".json");
	const current=key=>read("jvm-worker-"+key+".json");
	const control=await current("install-controls"),fresh=await current("installs");
	assert.equal(sha256(fresh),"3c8abc19128293f83e572c2dd7484d21d6fd8caf66c35edbc4790b57b263c0bd");
	const positions=repairedJvmWorkerPositions({
		old: await earlier("workers"),delivery: await earlier("worker-delivery")
		, oldCursors: await earlier("async-iterators"),builds: await current("builds")
		, cursors: await current("cursor-interfaces"),control,fresh
	},new Set());
	const full=typeof source==="function",reports={};
	for(const [name,raw] of [["jvm-worker-install-controls",control],["jvm-worker-installs",fresh]])
	{
		const original=JSON.parse(raw),observed=full?await source(name):null;
		const verifier=full?observed.verifier:source.reports[name].verifier;
		assert.match(verifier,/^[0-9a-f]{40}$/u);
		assert.notEqual(verifier,original.verifier);
		const expected={...original,verifier};
		if(full)assert.deepEqual(observed,expected,name);
		reports[name]={parent: sha256(raw),verifier,report: hash(expected)};
	}
	const receipt={family: "jvm-workers",positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

/**
 * Compare whole application reports, recording rather than erasing the local deployment digests.
 *
 * @param family - Installed client family whose original inventory is independently authenticated.
 * @param source - Full fresh client reader during collection, retained receipt during offline verification.
 */
export async function managedProcessAudit(family,source)
{
	if(family==="jvm-workers")return jvmWorkerAudit(source);
	const handlers={
		callbacks: recheckCallbacks,ownership: recheckOwnership
		, "option-fin": recheckOptionReplies,subtype: recheckSubtype
		, envelope: recheckEnvelope,specializations: recheckSpecializations
	};
	assert.ok(["proof","signatures"].includes(family)||Object.hasOwn(handlers,family));
	const full=typeof source==="function",reports={};
	const check=async(name,original,deployments=clients)=>{
		const expected=structuredClone(original),traces=deployments(expected);
		const fresh=full?await source(name):null;
		const deployed=full?deployments(fresh).map(({deployed,deployment})=>
			deployment?{deployed,deployment}:deployed):source.reports[name].deployed;
		assert.equal(deployed.length,traces.length,name);
		for(const [i,trace] of traces.entries())applyDeployment(trace,deployed[i]);
		if(full)assert.deepEqual(fresh,expected,name);
		reports[name]={parent: hash(original),deployed,report: hash(expected)};
	};
	const positions=await (Object.hasOwn(handlers,family)?handlers[family](check):recheckApplications(family,check));
	const receipt={family,positions,reports};
	if(!full)assert.deepEqual(receipt,source);
	return receipt;
}

/**
 * Reauthenticate both versions before comparing the standalone applications.
 *
 * @param family - Proof erasure or managed signatures.
 * @param check - Compare fresh reports or reconstruct the recorded observations.
 */
async function recheckApplications(family,check)
{
	const proof=family==="proof";
	const positions=await (proof?installedManagedProof:installedManagedSignatures)(read,new Set());
	for(const group of ["dotnet","jvm"])
	{
		if(proof)
		{
			const {releases}=JSON.parse(await read("managed-proof-"+group+".json"));
			for(const [key,value] of Object.entries(releases))await check("proof-"+key+"-"+group,value.application);
			continue;
		}
		for(const suite of ["direct-fin","defaults","dependent"])
		{
			const stem="managed-"+suite+"-";
			const {applications}=JSON.parse(await read(stem+"install-controls.json"));
			const {repaired}=JSON.parse(await read(stem+group+"-installs.json"));
			await check("sig-control-"+suite+"-"+group,applications[group]);
			await check("sig-repaired-"+suite+"-"+group,repaired.application);
		}
	}
	return positions;
}
