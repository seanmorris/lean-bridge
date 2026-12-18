/** @file Qualify four proof-erasure sites only after exact archive and all-ABI installed checks. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {checkRepairedPerlProofCapture} from "./repaired-perl-proof-capture.mjs";
import {checkPerlProofClient,checkRepairedPerlProofModel,checkPerlProofTools,repairedPerlProofPins,repairedPerlProofRoutes} from "./repaired-perl-proof-inputs.mjs";
import {perlProofConfigs,perlProofModes,requireProofPerlVariants} from "./candidate-perl-proof.mjs";
import {checkPerlInstallBindings} from "./candidate-perl-install-bindings.mjs";
import {checkCpanResolution} from "./successor-perl-corpus.mjs";
import {cpanResolverToolPins,perlOwnerAppImage} from "./repaired-perl-owned-installs.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const scope="independent-installed-four-abi-perl-proof",verifier="4d5c84abfd7b29b01684b37a9cb5c13507976fae",controlVerifier="de600cdf37f34fe527fb2f5eeccf2cea2fcf6e71";
export const perlProofUploads={
	"ordinary-source": {id: 16718855471,bytes: 51615595,digest: "sha256:a4770a4e8e8ea00c831ea32c205a16af66dd9292e2108885c04ba3f6d97f14eb"}
	, "reviewed-ir": {id: 16718840594,bytes: 51633938,digest: "sha256:963fcf3edb7df925c2061ab2e21688453e39573edbc401322a60abff06d531a6"}
};
/**
 * Recheck archive/model identity and every installed ABI, forced mode, resolver result and relocated observation.
 *
 * @param row - Recorded evidence for one author route.
 * @param sources - Pinned source identities.
 * @param route - Selected author route.
 */
function checkInstalledProof(row,sources,route)
{
	const {receipt,opened,model,component,stock: s}=row;checkRepairedPerlProofModel(model,route);assert.equal(s.image,perlOwnerAppImage);assert.deepEqual(s.entries,receipt.packages);
	const originalPath="tests/fixtures/direct-proof-erasure-consumers/perl.pl",original=readFileSync(new URL("../../"+originalPath,import.meta.url)),boundary=readFileSync(new URL("../../tests/fixtures/candidate-perl-proof/boundary.pl",import.meta.url));
	assert.equal(sha256(original),sources[originalPath]);assert.equal(sha256(boundary),sources["verifier:boundary.pl"]);
	assert.deepEqual([component.modelSha256,component.bindingIrFileSha256,component.bindingIrSha256,component.runtimeParameters,component.erasedProofs],[hash(model),hash(model.bindingIr),model.bindingIrSha256,1,2]);
	assert.deepEqual([opened.surface.arity,opened.surface.proofSlots,opened.surface.erasedProofs],[1,0,2]);hex(opened.surface.dispatch);
	const roles=["component","runtime"];assert.deepEqual(receipt.packages.map(p=>p.role).sort(),roles);
	const identities={interpreters: s.interpreters};
	for(const role of roles)
	{
		const p=receipt.packages.find(p=>p.role===role),o=opened[role],m=o.manifest;requireProofPerlVariants(m);
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity,p.runtimeDelivery,p.artifacts.length],["cpan","cpan","native-library-v1",m.nativeRuntimeIdentity,role==="component"?"dependency":"provided",1]);
		assert.deepEqual([p.name,p.version,p.artifacts[0].sha256],[m.distribution,m.version,o.archive]);assert.equal(p.artifacts[0].path,"archives/"+p.name+"-"+p.version+".tar.gz");hex(o.archive);
		identities[role]={archive: o.archive,prebuilt: m.prebuilt.map(v=>({abi: v.abi,payload: m.files[v.path]}))};
	}
	const cm=opened.component.manifest,rt=opened.runtime.manifest,cp=receipt.packages.find(p=>p.role==="component");
	assert.deepEqual([cm.module,rt.module,cm.runtimeIdentity,cm.runtimeVersion,cm.nativeRuntimeIdentity],["LeanBridge::DirectProofErasure","LeanBridge::Runtime",rt.runtimeIdentity,rt.version,rt.nativeRuntimeIdentity]);
	assert.deepEqual(cp.requires,[{ecosystem: "cpan",name: rt.distribution,version: rt.version}]);assert.deepEqual(receipt.packages.find(p=>p.role==="runtime").requires,[]);
	for(const [file,key] of [["model.json","modelSha256"],["binding-ir.json","bindingIrFileSha256"],["generated.lean","generatedLeanSha256"],["metadata.json","metadataSha256"],["native-component.json","nativeComponentReceiptSha256"],["artifacts.json","artifactsSha256"]])assert.equal(cm.files[file],component[key]);
	assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: model.bindingIrSha256,runtimeIdentity: rt.nativeRuntimeIdentity}]);assert.deepEqual(receipt.source,{treeSha256: model.sourceIdentity.sourceTreeSha256});assert.deepEqual(receipt.component,model.component);
	assert.deepEqual(s.executions.map(x=>x.abi),perlProofConfigs);const rows=[];
	for(const x of s.executions)
	{
		assert.deepEqual([x.suite,x.expected,x.tools],["proof",hash(receipt),cpanResolverToolPins]);assert.deepEqual(x.client.installs.map(r=>r.mode),perlProofModes);assert.equal(x.resolutions.length,2);
		assert.deepEqual([x.client.component,x.client.runtime],[opened.component.archive,opened.runtime.archive]);checkPerlProofClient(x.client,original,boundary,[x.abi]);
		for(const [i,r] of x.client.installs.entries())
		{assert.equal(r.resolution,hash(x.resolutions[i]));checkCpanResolution(x.resolutions[i],receipt.packages,"LeanBridge::DirectProofErasure",x.tools);rows.push(r);}
	}
	assert.deepEqual(s.client,{component: opened.component.archive,runtime: opened.runtime.archive,installs: rows});checkPerlProofClient(s.client,original,boundary);checkPerlInstallBindings(s.client,identities,s.interpreters);
}
/**
 * Historical four-ABI controls demonstrate the verifier, never repaired-product support.
 *
 * @param r - Recorded evidence for the selected release.
 */
export function checkPerlProofControl(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,scope,corpusCandidate,controlVerifier]);assert.deepEqual(Object.keys(r.records).sort(),repairedPerlProofRoutes);
	assert.deepEqual([r.provenance.kind,r.provenance.receipt],["authenticated-historical-control","2dc142839a00e7ff7dd5c5a77c84f155a16a33261239557262af396b0e613d2b"]);
	assert.deepEqual([r.provenance.hosted.runId,r.provenance.hosted.job.id,r.provenance.hosted.runAttempt],[48018021590,147311780489,1]);
	assert.deepEqual(r.provenance.artifact,{id: 16147964953,bytes: 103356666,digest: "sha256:81376baba78f31be114d95c05672bc41a12ff6f1c895c8d14eab94283b341f83"});
	for(const route of repairedPerlProofRoutes)checkInstalledProof(r.records[route],r.sources,route);return r;
}
/**
 * Combine actual cold compiler captures with both installed distributions before counting mathematical sites.
 *
 * @param control - Original installation evidence for comparison.
 * @param r - Recorded evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function perlProofCases(control,r,occupied)
{
	checkPerlProofControl(control);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,scope,product,verifier]);assert.equal(hash(r.sources),repairedPerlProofPins.sources);
	assert.equal(r.provenance.kind,"authenticated-repaired-producer");assert.deepEqual(r.provenance.hosted,{run: 49214080398,job: 151400316632,attempt: 1});hex(r.provenance.log);
	assert.deepEqual(r.provenance.uploads,perlProofUploads);assert.equal(new Set(Object.values(r.provenance.uploads).map(x=>x.id)).size,2);assert.deepEqual(Object.keys(r.records).sort(),repairedPerlProofRoutes);
	const roots=new Set(),groups={},ids=[];
	for(const route of repairedPerlProofRoutes)
	{
		const row=r.records[route],{group,trials,opened}=row,data=withoutEvidenceFields(row,"group","trials","opened","stock");assert.deepEqual([group.product,group.verifier,group.route,group.sources],[product,verifier,route,r.sources]);checkPerlProofTools(group.tools);
		assert.equal(trials.length,2);assert.deepEqual(trials.map(t=>t.capture.pass),["first","second"]);assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);
		for(const t of trials)checkRepairedPerlProofCapture(t.capture,t.data,roots);
		assert.deepEqual(group.trials,trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)})));groups[route]=hash(group);
		for(const role of ["component","runtime"])assert.deepEqual(opened[role].manifest,data.packages[role]);
		checkInstalledProof(row,r.sources,route);
		for(const site of ["parameter","signature"])
		{const id=["perl","proof",route,site].join("/");assert.ok(!occupied.has(id),"already counted: "+id);ids.push(id);}
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),r.provenance.comparison);return ids;
}
/**
 * Count only the exact separately executed control and repaired receipts in the full release ledger.
 *
 * @param control - Original installation evidence for comparison.
 * @param raw - Raw bytes of the installed release receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedPerlProofCases(control,raw,occupied)
{
	assert.equal(sha256(control),"65d0165b88afde9c6befab2860ee28118eec7fa19f50afb1fd1ddb50a794f4d0");
	assert.equal(sha256(raw),"a56081295835194ca1737c90113fdd4ee8bfe431755d756dbee91310b3840083");
	const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));
	return perlProofCases(c,r,occupied);
}
