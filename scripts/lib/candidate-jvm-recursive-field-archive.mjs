/** @file Authenticate the field-bearing JAR itself, not just the logged assertion counts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {checkTrialBuildOrder} from "./candidate-trial-origin.mjs";
import {fieldInputs,fieldRoutes} from "./candidate-jvm-recursive-field.mjs";
import {recursiveFieldSites} from "./candidate-portable-recursive-field.mjs";
export const fieldProducer={verifier: "5cd0962a724c40102c544e32680e92dc3a0a5832",run: 48374363501,job: 148554965193};
const start="build Recursive and exercise Envelope.tree in Java and Kotlin",finish="Verified Maven recursive field groups: ";
/**
 * Check the sequence of field builds in the producer log.
 *
 * @param events - Ordered events from the hosted job.
 */
export function fieldBuildOrder(events)
{
	const prefix=/^((?:ordinary-source|reviewed-ir)\/(?:first|second)) installed Envelope\.tree ([a-f0-9]{64})$/u;
	// Only this exact success marker can stand in for the shared order check's "verified" marker.
	assert.ok(!events.some(e=>/^(ordinary-source|reviewed-ir)\/(first|second) verified /u.test(e)));
	return checkTrialBuildOrder(events.map(e=>e.replace(prefix,"$1 verified $2")),fieldRoutes,start,finish);
}
export const fieldOrigin={
	verifier: fieldProducer.verifier
	, groups: fieldRoutes
	, workflow: "candidate-jvm-recursive-field.yml"
	, tag: "ci/vo1224-jvm-recursive-field/"
	, title: "Install Recursive and exercise Envelope.tree in Java and Kotlin"
	, checkOrder: fieldBuildOrder
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Authenticate inputs and prepare Java, Kotlin and Lean"
		, "Verify all offline Maven prerequisites"
		, "Build each author route twice and exercise both public Envelope fields"
		, ...fieldRoutes.map(r=>"Retain "+r+" Recursive JARs, POMs and observations")]
	, uploads: Object.fromEntries(fieldRoutes.map(r=>[r,["jvm-recursive-field-"+r+"-",192]]))};
/**
 * Inspect the JAR contents and the corresponding field project.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param pkg - Package record from the release receipt.
 * @param tree - Expected source tree digest.
 * @param reviewed - Reviewed binding selection for the author project.
 */
export async function inspectFieldJar(dir,receipt,pkg,tree,reviewed)
{
	const read=async ext=>{const a=pkg.artifacts.find(x=>x.path.endsWith(ext)),b=await readFile(join(dir,"handoff",a.path));assert.deepEqual([b.length,sha256(b)],[a.bytes,a.sha256]);return b;};
	const zip=readClosedPackageZip(await read(".jar")),get=n=>{assert.ok(zip.has(n),n);return zip.get(n);};
	const json=n=>{const b=get(n),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
	const base="META-INF/lean-bridge/",innerPath=base+"package-receipt.json",m=json(innerPath);
	assert.deepEqual([...zip.keys()].sort(),[innerPath,...Object.keys(m.files)].sort());
	for(const [n,v] of Object.entries(m.files))
	{const b=get(n);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},n);}
	const raw=get(base+"component/model.json"),model=json(base+"component/model.json"),ir=json(base+"component/binding-ir.json"),binding=hashBindingIr(ir);
	assert.deepEqual(raw,await readFile(join(dir,"model.json")));assert.deepEqual(ir,model.bindingIr);assert.deepEqual(m.sourceIdentity,model.sourceIdentity);
	assert.deepEqual([model.bindingIrSha256,m.sourceIdentity.sourceTreeSha256,m.sourceIdentity.reviewedBindingIr?.sourceSha256??null,recursiveFieldSites(ir)],[binding,tree,reviewed?fieldInputs.review:null,fieldInputs.sites]);
	assert.deepEqual([m.kind,m.namespace,m.name,m.version,m.kotlin,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256],
		["lean-bridge-ordinary-maven-package","org.leanbridge.recursive",pkg.name,pkg.version,{namespace: "org.leanbridge.recursive.kotlin",standardLibraryVersion: "2.2.0"},"2.38",pkg.runtimeIdentity,binding]);
	assert.deepEqual([receipt.source,receipt.profiles],[{treeSha256: tree},[{id: pkg.profile,bindingIrSha256: binding,runtimeIdentity: pkg.runtimeIdentity}]]);
	assert.deepEqual(get("META-INF/maven/org.leanbridge/recursive/pom.xml"),await read(".pom"));
	const libs={},facades={};for(const n of Object.keys(m.files).filter(n=>n.startsWith(base+"native/linux-x64/")))
	{
		const b=get(n);assert.deepEqual([...b.subarray(0,6)],[127,69,76,70,2,1]);assert.deepEqual([b.readUInt16LE(16),b.readUInt16LE(18)],[3,62]);libs[basename(n)]=sha256(b);
	}
	assert.ok(Object.keys(libs).length>=3&&libs["libleanshared.so"]);
	for(const lang of ["","kotlin/"])for(const cls of ["Api","Envelope","Tree","TreeBranch"])
	{
		const b=get("org/leanbridge/recursive/"+lang+cls+".class");assert.deepEqual([b.readUInt32BE(0),b.readUInt16BE(6)],[0xcafebabe,66]);facades[lang+cls]=sha256(b);
	}
	return {ir,binding,model: sha256(raw),inner: sha256(get(innerPath)),facades,libs};
}
