/** @file Authenticate the two CPAN distributions and the public field actually exercised by the Gauge caller. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlPairBindings,perlPairReview,perlPairTrees} from "./candidate-perl-pair-project.mjs";
import {verifiedPerlDistribution} from "./candidate-perl-proof-install-check.mjs";
import {workerInstallerText} from "./candidate-perl-worker-contract.mjs";

const hash=v=>sha256(canonicalJson(v)),named=id=>({kind: "named",id}),profile="native-perl-host-v1";
const one=(xs,id)=>{const matches=xs.filter(x=>x.id===id);assert.equal(matches.length,1,id);return matches[0];};
/**
 * Identify public Gauge and Inspector sites in the Perl API.
 *
 * @param ir - Public binding IR for this author route.
 * @param peer - Independent peer package or project selection.
 */
export function perlPairSites(ir,peer)
{
	const box="host:meter.Box",b=one(ir.types,box);
	assert.deepEqual([b.kind,b.representation,b.host.targets,b.host.identity],["resource","identity",["perl"],"weak-canonical"]);
	if(peer)
	{
		assert.deepEqual(ir.declarations.map(d=>d.id),["lean:Inspector.increment"]);const d=ir.declarations[0];
		assert.deepEqual([d.parameters.map(p=>p.type),d.result.type],[[named(box)],named(box)]);
		return {peer: d.id,member: box};
	}
	const record="lean:Gauge.Pair",p=one(ir.types,record),d=one(ir.declarations,"lean:Gauge.flip");
	assert.equal(ir.schemaVersion,4);assert.deepEqual([p.kind,p.representation,p.aggregate.ownership],["record","owned","lease"]);
	assert.deepEqual(p.fields.map(f=>[f.name,f.type,f.mutability]),[
		["lead",named(box),"immutable"]
		, ["sample",{kind: "primitive",name: "bytes"},"immutable"]
		, ["sequence",{kind: "primitive",name: "nat"},"immutable"]
		, ["spare",named(box),"immutable"]]);
	assert.deepEqual([d.source.declaration,d.parameters.map(v=>[v.type,v.ownership]),d.result.type,d.result.ownership],["Gauge.flip",[[named(record),"borrow"]],named(record),"lease"]);
	return {record,fields: ["lead","spare"],member: box,operation: d.id,position: "field"};
}
/**
 * Verify the paired CPAN packages for this author route.
 *
 * @param receipt - Authenticated package receipt.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkPerlPairRelease(receipt,route)
{
	assert.ok(Object.hasOwn(perlPairTrees,route));assert.equal(receipt.source.treeSha256,perlPairTrees[route]);
	assert.equal(receipt.profiles.length,1);const pr=receipt.profiles[0],peer=route==="peer";
	assert.deepEqual([pr.id,pr.bindingIrSha256],[profile,perlPairBindings[route]]);
	assert.deepEqual(receipt.packages.map(p=>[p.role,p.target,p.name,p.runtimeIdentity]),[
		["component","cpan",peer?"LeanBridge-Inspector":"LeanBridge-Gauge",pr.runtimeIdentity]
		, ["runtime","cpan","LeanBridge-Runtime",pr.runtimeIdentity]]);
	const [component,runtime]=receipt.packages;assert.deepEqual(runtime.requires,[]);
	assert.deepEqual(component.requires,[{ecosystem: "cpan",name: runtime.name,version: runtime.version}]);
	return {component,runtime};
}
/**
 * Inspect the retained Gauge and Inspector release.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param load - Load a helper from the immutable product checkout.
 * @param get - Read the named input from the candidate.
 */
export async function inspectPerlPairHandoff(dir,route,load,get)
{
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{verifyPerlHostFiles}=await load("src/release/perl-host-payload.mjs");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")}),pkgs=checkPerlPairRelease(receipt,route);
	const mod=route==="peer"?"LeanBridge::Inspector":"LeanBridge::Gauge",reviewed=route==="reviewed-ir";
	const ir=await readFile(join(dir,"binding-ir.json")),ev=await readFile(join(dir,"host-export-evidence.json")),api=JSON.parse(ir),e=JSON.parse(ev);
	assert.equal(hostPublicHash(api),perlPairBindings[route]);assert.equal(e.sourceTreeSha256,perlPairTrees[route]);assert.equal(e.reviewedSourceSha256,reviewed?sha256(ir):null);
	const sites=perlPairSites(api,route==="peer"),packs={},manifests={};let loader;
	for(const role of ["runtime","component"])
	{
		const pkg=pkgs[role],{manifest: m,archive}=await verifiedPerlDistribution(dir,pkg,mod,async(files,m)=>{
			if(role==="runtime")return;
			assert.deepEqual(files.get("binding-ir.json"),ir);assert.deepEqual(files.get("elaboration.json"),ev);
			assert.equal(files.has("reviewed-api.json"),reviewed);if(reviewed)assert.deepEqual(perlPairReview(files.get("reviewed-api.json")),api);
			await verifyPerlHostFiles(m,files,workerInstallerText(get("src/backends/perl/Build.pm")));
			assert.deepEqual([m.hostImports.profile,m.hostImports.bindingIrSha256,m.hostImports.elaborationSha256],[profile,perlPairBindings[route],sha256(ev)]);
			assert.ok(!m.hostImports.resourceLedger&&!m.ownedValues);
			loader=files.get("lib/"+mod.replaceAll("::","/")+".pm");assert.ok(Buffer.isBuffer(loader));
		});
		manifests[role]=m;packs[role]={
			archive
			, artifact: pkg.artifacts[0]
			, name: pkg.name
			, version: pkg.version
			, module: m.module
			, runtime: m.runtimeIdentity
			, native: pkg.runtimeIdentity
			, manifest: hash(m)
			, files: hash(m.files)
			, variants: m.prebuilt.map(v=>({abi: v.abi,sha256: m.files[v.path]}))};
	}
	assert.equal(packs.component.runtime,packs.runtime.runtime);assert.equal(packs.component.native,packs.runtime.native);
	return {fact: {receipt: result.receiptSha256,tree: receipt.source.treeSha256,binding: hostPublicHash(api),ir: sha256(ir),elaboration: sha256(ev),sites,packs},manifests,loader};
}
