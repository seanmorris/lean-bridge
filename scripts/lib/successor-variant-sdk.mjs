/** @file Reconcile all selected native providers and the actual variant-record field for each compiler route. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {variantPacketFields} from "./candidate-variant-packet-fields.mjs";
import {cVariantReviewedIr,cVariantSignatures} from "../../tests/helpers/c-variant-fixture.mjs";
import {nativeVariantReviewedIr,nativeVariantSignatures} from "../../tests/helpers/native-variant-fixture.mjs";

export const variantProduct="c601940973e36c37c08b118f29538180f435b2ae",variantHarness="f5bd9d3ae53cb5e0e4db17f1db0ae14a5950a63e";
export const variantOrigin={run: 48891130304,job: 150357660621,verifier: "011082a6a9cfc28cc2527f5556bd63ae5cdd6315"};
export const variantTitles={c: "installed C and C/GMP variants preserve named constructors and copied payloads",cpp: "installed C++ variants preserve every named constructor and copied payload"};
export const variantSites=variantPacketFields(nativeVariantReviewedIr());
const groups=["plain","gmp","cpp"],routes=["ordinary-source","reviewed-ir"],names=["variant-config","variant-pkg"];
const controls={c: "b989789ced365c9ad114e44e104665377f96b2507cfbcf442b9b2c0e3f2ca3c8",cpp: "9ccdbc259f0d2ea06b7c1e9dbae40a3fc349a08bf49bd454a2f502cab371c0ff"};
const hex=d=>assert.match(d,/^[a-f0-9]{64}$/u);
/**
 * Read the historical caller identities and behavioral expectations, not the old package bytes.
 *
 * @param host - C or C++.
 */
export async function variantReferences(host)
{
	assert.ok(Object.hasOwn(controls,host));
	const b=await readFile(new URL("../../docs/evidence/"+host+"-variants-20260921.json",import.meta.url));assert.equal(sha256(b),controls[host]);return JSON.parse(b).executions;
}
/**
 * Validate the independent author's expected API and the actual package source.
 *
 * @param group - Plain C, GMP C, or C++.
 * @param route - Ordinary Lean project or independently reviewed IR.
 */
export function variantAuthor(group,route)
{
	assert.ok(groups.includes(group)&&routes.includes(route));const cpp=group==="cpp",review=cpp?nativeVariantReviewedIr():cVariantReviewedIr(group==="gmp");
	const signatures=cpp?nativeVariantSignatures:cVariantSignatures(group==="gmp"),names=signatures.map(v=>v.name);
	assert.deepEqual(variantPacketFields(review),variantSites);
	const cfg={schemaVersion: 1,modules: cpp?["Variants"]:["Variants","Variants.Extra"],targets: {[cpp?"cpp":"c"]: {name: "variants",version: "1.0.0"}},...route==="ordinary-source"?{exports: names}:{}};
	return {review,cfg,names};
}
/**
 * Validate public callers' results against archived expectations, for each link method and after each move.
 *
 * @param r - One original report entry.
 * @param prior - Historic consumer source, counts and source tree; not current release evidence.
 * @param files - Verified current SDK file inventory.
 */
export function variantDeployment(r,prior,files)
{
	const host=r.profile,group=r.transport??"cpp",old=prior.runs[0],prefix="variants-1.0.0-"+host;
	assert.deepEqual([host,group,r.path,r.sourceTreeSha256,r.sourceApiSha256,r.consumerSha256],[prior.profile,prior.transport??"cpp",prior.path,prior.sourceTreeSha256,prior.sourceApiSha256,prior.consumerSha256]);
	const libs=Object.keys(files).filter(k=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)).sort();
	assert.equal(libs.length,group==="gmp"?6:4);assert.ok(libs.includes("lib/libvariants.so")&&libs.includes("lib/libleanshared.so")&&libs.includes("lib/liblean_bridge_native.so"));
	assert.equal(libs.filter(k=>/^lib\/libcomponent_[a-f0-9]{20}\.so$/u.test(k)).length,1);
	if(group==="gmp")assert.ok(libs.includes("lib/libvariants_gmp.so")&&libs.includes("lib/libgmp.so.10"));
	const {loadedLibraries,...counts}=old;assert.equal(loadedLibraries.length,libs.length);
	const expected={...counts,loadedLibraries: libs.map(path=>({path,...files[path]}))};
	assert.deepEqual(r.runs,[expected,expected]);assert.deepEqual(Object.keys(r.deployment.binaries).sort(),names);
	assert.equal(r.executableSha256,r.deployment.binaries["variant-pkg"]);Object.values(r.deployment.binaries).forEach(hex);
	assert.deepEqual(Object.keys(r.deployment.stages).sort(),["installed","moved","reoccupied"]);
	for(const [stage,methods] of Object.entries(r.deployment.stages))
	{
		assert.deepEqual(Object.keys(methods).sort(),names);
		const provider=stage==="installed"?prefix:"moved sdk";
		const providers=Object.fromEntries(libs.map(k=>[k.slice(4),{file: provider+"/"+k,sha256: files[k].sha256}]));
		for(const v of Object.values(methods))assert.deepEqual(v,{providers,run: expected});
	}
	for(const k of ["sourceRemovedBeforeInstallation","handoffRemovedBeforeExecution","offlineInstall","compilerFreePath","relocatedInstallation","installedFilesUnchanged","repeatExecution"])assert.equal(r[k],true,k);
	for(const fault of [r.faultChecks,...group==="gmp"?[r.faultChecks.gmp]:[]])
	{
		const ref=fault===r.faultChecks?prior.faultChecks:prior.faultChecks.gmp;
		for(const k of ["checks","allocationFailures","rejected","sanitizers","consumerSha256","realLeanExecution"])assert.deepEqual(fault[k],ref[k],k);
		assert.equal(fault.startupLeakBaseline.unchangedAfterConversions,true);
	}
	assert.equal(r.faultChecks.malformedNativeTags,1);return counts;
}
/**
 * Credit the record member, not incidental types in its declaration, for both author's real downstream callers.
 *
 * @param r - Independently replayed original hosted receipt.
 */
export async function verifiedVariantPositions(r)
{
	const {hosted: h,product,harness,verifier,hashes,roots,rows}=r;
	assert.deepEqual([r.scope,product,harness,verifier,h.run,h.job,h.attempt],["successor-installed-native-variant-fields",variantProduct,variantHarness,variantOrigin.verifier,variantOrigin.run,variantOrigin.job,1]);
	assert.match(h.digest,/^sha256:[a-f0-9]{64}$/u);hex(h.log);
	assert.equal(sha256(canonicalJson({product,harness,verifier,hashes,roots,rows})),r.comparison);
	assert.equal(roots.length,4);assert.equal(new Set(roots).size,4);roots.forEach(hex);
	const expected=groups.flatMap(g=>routes.map(path=>[g,path]));
	assert.deepEqual(rows.map(v=>[v.group,v.path]),expected);assert.equal(new Set(rows.map(v=>v.archive.sha256)).size,6);
	for(const pass of ["first","second"])
	{
		assert.deepEqual(Object.keys(r.deployments[pass]).sort(),expected.map(p=>p.join("/")).sort());
		for(const host of ["c","cpp"])
		{hex(r.taps[pass][host]);hex(r.reports[pass][host]);}
	}
	const keys=new Set();
	for(const v of rows)
	{
		const host=v.group==="cpp"?"cpp":"c",prior=(await variantReferences(host)).find(p=>(p.transport??"cpp")===v.group&&p.path===v.path);
		const {loadedLibraries,...counts}=prior.runs[0];assert.equal(loadedLibraries.length,v.group==="gmp"?6:4);
		assert.deepEqual([v.host,v.caller,v.tree,v.counts,v.sites],[host,prior.consumerSha256,prior.sourceTreeSha256,counts,variantSites]);
		for(const pass of ["first","second"])hex(r.deployments[pass][v.group+"/"+v.path]);
		keys.add([host,"variant",v.path,"field"].join("/"));
	}
	const ids=[...keys].sort();assert.equal(ids.length,4);assert.deepEqual(ids,r.positions);return ids;
}
