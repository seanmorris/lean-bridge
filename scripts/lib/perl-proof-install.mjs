/** @file Inspect both proof distributions and resolve only the component name inside isolated downstream consumers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
import {runOfflineCpanConsumer} from "./repaired-perl-tariff-container.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {checkRepairedPerlProofModel,checkPerlProofClient} from "./repaired-perl-proof-inputs.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Check the arity guard and payload-only native dispatch, independently of proof metadata.
 *
 * @param xs - Loaded native XS image.
 * @param pm - Generated Perl module.
 * @param model - Binding model emitted for this route.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkPerlProofSurface(xs,pm,model,route)
{
	checkRepairedPerlProofModel(model,route);assert.equal(model.exports[0].publicName,"keep");
	assert.match(pm,/^package LeanBridge::DirectProofErasure;/mu);assert.ok(pm.includes("Calls C<DirectProofErasure.keep>"));
	assert.doesNotMatch(xs,/_before|_after/u);assert.doesNotMatch(pm,/_before|_after/u);
	const split=xs.split("\nkeep(...)\n");assert.equal(split.length,2);const end=split[1].indexOf("XSRETURN(1);");assert.ok(end>0);
	const body=split[1].slice(0,end),guard='if (items != 1) croak("keep expects 1 arguments");',call=model.exports[0].symbol+"(a0)";
	assert.ok(body.indexOf(guard)>=0&&body.indexOf(guard)<body.indexOf(call));
	assert.ok(body.includes(call));assert.deepEqual([...new Set([...body.matchAll(/ST\((\d+)\)/gu)].map(m=>m[1]))],["0"]);
	return {arity: 1,proofSlots: 0,erasedProofs: 2,dispatch: sha256(body)};
}
/**
 * Reopen all original archive members and bind the generated public surface to the retained compiler records.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param receipt - Authenticated package receipt.
 * @param model - Binding model emitted for this route.
 * @param component - Published component package.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export async function openPerlProofPackages(handoff,receipt,model,component,route)
{
	const packages={};
	for(const p of receipt.packages)
	{
		const inspected=await verifiedPerlDistribution(handoff,p,"LeanBridge::DirectProofErasure",(files,m)=>{
			if(p.role!=="component")return;
			assert.deepEqual(files.get("model.json"),Buffer.from(canonicalJson(model)));
			for(const [file,key] of [["model.json","modelSha256"],["binding-ir.json","bindingIrFileSha256"],["generated.lean","generatedLeanSha256"],["metadata.json","metadataSha256"],["native-component.json","nativeComponentReceiptSha256"],["artifacts.json","artifactsSha256"]])assert.equal(sha256(files.get(file)),component[key]);
			packages.surface=checkPerlProofSurface(files.get(m.xs).toString(),files.get("lib/LeanBridge/DirectProofErasure.pm").toString(),model,route);
		});packages[p.role]=inspected;
	}
	assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
	const rt=packages.runtime.manifest,cm=packages.component.manifest;
	assert.deepEqual([cm.runtimeIdentity,cm.runtimeVersion,cm.nativeRuntimeIdentity],[rt.runtimeIdentity,rt.version,rt.nativeRuntimeIdentity]);
	const p=receipt.packages.find(p=>p.role==="component");assert.deepEqual(p.requires,[{ecosystem: "cpan",name: rt.distribution,version: rt.version}]);
	assert.deepEqual(receipt.packages.find(p=>p.role==="runtime").requires,[]);return packages;
}
/**
 * Run both installation modes on every ABI; the public module is the only requested CPAN component.
 *
 * @param options - Perl proof packages, interpreters and original callers.
 * @param options.cwd - Working directory of the source checkout.
 * @param options.bins - Interpreter and tool paths.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.receipt - Authenticated package receipt.
 * @param options.receiptSha - Expected receipt digest.
 * @param options.caller - Downstream worker application to install.
 * @param options.bounds - Expected boundary cases for the public client.
 * @param options.worker - Worker application used for installation.
 * @param options.files - Files supplied to the downstream application.
 * @param options.opened - Verified package contents.
 * @param options.source - Source of the downstream client.
 * @param options.boundary - Expected boundary cases for the client.
 */
export async function installPerlProofPackages({cwd,bins,handoff,receipt,receiptSha,caller,bounds,worker,files,opened,source,boundary})
{
	assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,perlOwnerAppImage);
	const archives=receipt.packages.map(p=>join(handoff,p.artifacts[0].path)),path=join(handoff,"package-set-receipt.json"),executions=[],interpreters={},rows=[];
	for(const abi of perlProofConfigs)
	{
		const r=runOfflineCpanConsumer(worker,[cwd,handoff,bins,"proof",abi,receiptSha,caller,bounds,"--signature"],[...files,path,path+".sha256",...archives,join(bins,abi)],perlOwnerAppImage);
		assert.deepEqual([r.suite,r.abi,r.expected,r.tools],["proof",abi,receiptSha,cpanResolverToolPins]);assert.equal(r.resolutions.length,2);
		assert.deepEqual(r.client.installs.map(row=>row.mode),perlProofModes);
		for(const [i,row] of r.client.installs.entries())
		{
			assert.equal(row.resolution,hash(r.resolutions[i]));checkCpanResolution(r.resolutions[i],receipt.packages,"LeanBridge::DirectProofErasure",r.tools);rows.push(row);
		}
		interpreters[abi]=sha256(await readFile(join(bins,abi,"bin/perl")));executions.push(r);
		console.log(abi+": both proof CPAN modes and both relocated programs passed");
	}
	const client={component: opened.component.archive,runtime: opened.runtime.archive,installs: rows};checkPerlProofClient(client,source,boundary);
	const identities={interpreters,...Object.fromEntries(["component","runtime"].map(role=>[role,{archive: opened[role].archive,prebuilt: opened[role].manifest.prebuilt.map(v=>({abi: v.abi,payload: opened[role].manifest.files[v.path]}))}]))};
	checkPerlInstallBindings(client,identities,interpreters);
	return {image: perlOwnerAppImage,entries: receipt.packages,interpreters,executions,client};
}
