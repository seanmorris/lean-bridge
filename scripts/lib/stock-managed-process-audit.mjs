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
import {installedClrWorkerPositions} from "./repaired-clr-worker-inventory.mjs";
import {clrDeliveryOutput} from "./candidate-clr-worker-delivery.mjs";
import {installedSpecializationCases} from "./repaired-specialization-inventory.mjs";
import {repairedManagedTicketPositions} from "./repaired-managed-ticket-inventory.mjs";
import {ticketFieldAudit} from "./stock-ticket-field-audit.mjs";
import {recheckJvmFields} from "./stock-jvm-field-audit.mjs";
import {collectionProcessAudit} from "./stock-collection-process-audit.mjs";

const hash=value=>sha256(canonicalJson(value));
const read=file=>readFile(new URL("../../docs/evidence/package-repair-f3376a0/"+file,import.meta.url));
const clients=app=>app.installs.flatMap(({clients: {dotnet}})=>dotnet?dotnet.results??[dotnet]:[]);

/**
 * The JVM exchange reports bind all compiled classes and output. PHP also
 * reran the independent field caller. Do not count JVM fields or C# here.
 *
 * @param check - Compare both guarded transcripts against the corresponding releases.
 */
async function recheckTicket(check)
{
	const historical=await read("../successor-c601940/managed-exchange-hosted.json"),repaired=await read("managed-exchange.json");
	assert.equal(sha256(repaired),"19bc549fc913eb0af6a35d43af7cdb56b980f2e344d6ef71e31204255751c29a");
	const repair=JSON.parse(repaired);
	const positions=repairedManagedTicketPositions(historical,await read("managed-ticket-install-controls.json"),repair);
	const observed=new Set();
	for(const [mode,raw] of Object.entries({historical,repaired}))
	{
		const parent=JSON.parse(raw),php={};
		for(const route of ["ordinary","reviewed"])
		{
			const author=route==="ordinary"?"ordinary-source":"reviewed-ir";
			for(const host of ["java","kotlin"])
				for(const site of parent.callers.jvm.facts[route][host].positions)
				{
					const [shape,slot]=site.split("/");
					observed.add([host,shape,author,slot].join("/"));
				}
			const caller=parent.callers.php.facts[route]["php-native"];
			const field=parent.fields.reports.php.rows[route].facts["php-native"];
			const {baseline,held,closed,values}=caller.observations;
			const counts={baseline,held,expired: baseline,forward: baseline,nested: baseline,ticket42: baseline,ticket71: baseline,afterShutdown: closed};
			const exchange={php: caller.hostFacts.php,counts,values};
			const sources=[caller.program,parent.inputs["tests/fixtures/structured-types/tariff-application-observer.php"],field.program];
			const observations={installed: {exchange,sources,fields: field.runs[0]},relocated: {exchange,sources,fields: field.runs[1]}};
			const {direct,resolved}=repair.fields.reports.php.rows[route].resolution;
			php[route]={direct,resolved,php: exchange.php,phpSha256: caller.hostFacts.interpreter,composerSha256: field.composer,observations};
		}
		await check("ticket-"+mode,{mode,parent: sha256(raw),jvm: parent.callers.jvm.reports,php},()=>[]);
	}
	for(const id of positions)if(id.startsWith("php-native/"))observed.add(id);
	assert.ok([...observed].every(id=>positions.includes(id)));
	assert.equal(observed.size,52);
	return [...observed].sort();
}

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
	return workerAudit("jvm-workers",source,positions,[["jvm-worker-install-controls",control],["jvm-worker-installs",fresh]]);
}

/**
 * Only the delivery report is produced by each independent CLR consumer.
 * Verify the enclosing hosted evidence before comparing either application.
 *
 * @param source - Guarded CLR reports or the offline comparison.
 */
async function clrWorkerAudit(source)
{
	const inputs=[];
	const positions=await installedClrWorkerPositions(async file=>{
		const raw=await read(file);
		if(file.endsWith("/clr-worker-delivery.json"))inputs.push(["clr-workers-control",raw]);
		if(file==="clr-worker-delivery.json")inputs.push(["clr-workers-repair",raw]);
		return raw;
	},new Set());
	assert.equal(inputs.length,2);
	return workerAudit("clr-workers",source,positions,inputs);
}

/**
 * Preserve the exact starting counts printed by DrainNative. A notification
 * lease may still be live on entry, but every call must reach zero.
 *
 * @param expected - Authenticated delivery report being reconstructed.
 * @param observed - Newly executed client report during collection.
 * @param retained - Previously collected drain lines during offline replay.
 */
function clrDrainLines(expected,observed,retained)
{
	const drains=[];
	for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
		for(const mode of ["installed","relocated"])
		{
			const outputs=expected.records[pass][route].outputs[mode];
			for(const order of ["ab","ba"])
			{
				const line=observed?observed.records[pass][route].outputs[mode][order][0]:retained[drains.length];
				const match=/^retired native drain: (0|[1-9][0-9]{0,9}) -> 0$/u.exec(line);
				assert.ok(match&&Number(match[1])<=0xffffffff,"invalid CLR native drain");
				outputs[order][0]=line;
				drains.push(line);
			}
			clrDeliveryOutput(outputs);
		}
	return drains;
}

/**
 * Require the complete worker report from its new verifier revision.
 *
 * @param family - CLR delivery or JVM installation.
 * @param source - Fresh output reader or stored comparison.
 * @param positions - Existing cases derived from validated releases.
 * @param inputs - Named parent receipts for both releases.
 */
async function workerAudit(family,source,positions,inputs)
{
	const full=typeof source==="function",reports={};
	for(const [name,raw] of inputs)
	{
		const parent=JSON.parse(raw),original=family==="clr-workers"?parent.report:parent;
		const observed=full?await source(name):null;
		const verifier=full?observed.verifier:source.reports[name].verifier;
		assert.match(verifier,/^[0-9a-f]{40}$/u);
		assert.notEqual(verifier,original.verifier);
		const expected={...original,verifier};
		const extra=family==="clr-workers"?{drains: clrDrainLines(expected,observed,full?null:source.reports[name].drains)}:{};
		if(full)assert.deepEqual(observed,expected,name);
		reports[name]={parent: sha256(raw),verifier,...extra,report: hash(expected)};
	}
	const receipt={family,positions,reports};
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
	if(family==="ticket-fields")return ticketFieldAudit(source);
	if(family==="jvm-workers")return jvmWorkerAudit(source);
	if(family==="clr-workers")return clrWorkerAudit(source);
	if(family==="collections")return collectionProcessAudit(source);
	const handlers={
		callbacks: recheckCallbacks,ownership: recheckOwnership
		, "option-fin": recheckOptionReplies,subtype: recheckSubtype
		, envelope: recheckEnvelope,specializations: recheckSpecializations
		, ticket: recheckTicket,"jvm-fields": recheckJvmFields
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
