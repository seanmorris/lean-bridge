/** @file Require separate uncached Perl compiles even for identical CPAN archives. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "../../scripts/lib/candidate-perl-proof.mjs";
import {perlSignatureInputs,perlSignatureObserved,perlSignaturePins,perlSignatureSpec,repairedPerlSignatureHashes} from "../../scripts/lib/candidate-perl-signatures.mjs";
import {workshopPackageProduct} from "../../scripts/lib/workshop-package-repair.mjs";
import {composerDeclarations} from "../../scripts/lib/candidate-composer-signatures.mjs";
import {checkGeneratedPerlSources,checkSignatureColdBuild} from "../../scripts/lib/candidate-perl-signature-replay.mjs";
const hash=x=>sha256(canonicalJson(x));
test("deduplicated CPAN archives still require a distinct second uncached compiler invocation",()=>{
	const id="defaults",route="reviewed-ir",config={selection: "test"},packages={runtime: {runtime: sha256("native"),bindingRuntime: sha256("perl")}};
	const release={sourceTree: sha256("tree"),binding: sha256("ir"),model: sha256("model"),receipt: sha256("receipt"),archives: {component: {sha256: sha256("component")},runtime: {sha256: sha256("runtime")}}};
	const capture=pass=>({
		product: workshopPackageProduct
		, pass
		, route
		, targets: ["cpan"]
		, cache: {policy: "off",directory: null}
		, author: sha256(pass+" author")
		, output: sha256(pass+" release")
		, tree: release.sourceTree
		, model: release.model
		, binding: release.binding
		, config: hash(config)
		, review: perlSignaturePins[id].reviewSha
		, nativeRuntime: packages.runtime.runtime
		, perlRuntime: packages.runtime.bindingRuntime
		, receipt: release.receipt
		, archives: release.archives});
	const check=(c,pass,roots)=>checkSignatureColdBuild({id,config,route,pass,packages,release,trial: {capture: c}},roots);
	const a=capture("first"),b=capture("second"),roots=new Set();check(a,"first",roots);check(b,"second",roots);assert.equal(roots.size,4);
	for(const edit of [c=>c.cache.policy="use",c=>c.review=null,c=>c.archives.component=c.archives.runtime,c=>c.pass="first",c=>c.receipt=c.binding,c=>c.output=a.author])
{
		const bad=structuredClone(b);edit(bad);const seen=new Set();check(a,"first",seen);assert.throws(()=>check(bad,"second",seen));
}
});
test("the CPAN archive must ship the frozen generator's XS and module with the exact runtime pin",()=>{
	const source="use LeanBridge::Runtime;\nour $VERSION = '0.001';",version="1.000",runtime="0.002123";
	const full="use LeanBridge::Runtime;\ndie \"Incompatible shared Lean runtime package version\\n\" unless $LeanBridge::Runtime::VERSION eq '0.002123';\nour $VERSION = '1.000';";
	const generator=(_model,rec)=>{assert.equal(rec.runtimeIdentity,"bound");return {"Component.xs": "compiled adapter","lib/M.pm": source};};
	const check=files=>checkGeneratedPerlSources(files,{runtimeIdentity: "bound"},{},{},version,runtime,generator);
	const files=new Map([["lib/M.pm",Buffer.from(full)],["Component.xs",Buffer.from("compiled adapter")]]);check(files);
	for(const [key,replacement] of [["lib/M.pm",source],["lib/M.pm",full.replace("0.002123","0.002124")],["Component.xs","other code"]])
{
		const corrupt=new Map(files);corrupt.set(key,Buffer.from(replacement));assert.throws(()=>check(corrupt));
}
});
test("all three frozen signature modules pass both real CPAN gates; unrelated modules still fail",()=>{
	for(const id of Object.keys(perlSignaturePins))
{
		const module=perlSignatureSpec(id).module;
		checkPerlEvidenceModule(module);checkPerlEvidenceModule(module,{archive: true});
}
	for(const name of ["LeanBridge::Runtime","OptionalParameters","LeanBridge::Unknown","LeanBridge::DependentFin::Extra"])for(const archive of [false,true])assert.throws(()=>checkPerlEvidenceModule(name,{archive}));
	checkPerlEvidenceModule("LeanBridge::Recursive");checkPerlEvidenceModule("LeanBridge::Recursive",{archive: true});
	assert.throws(()=>checkPerlEvidenceModule("LeanBridge::ReviewedCallbacks"));checkPerlEvidenceModule("LeanBridge::ReviewedCallbacks",{archive: true});
});
for(const [id,pins] of Object.entries(perlSignaturePins))
{
	test(id+" requires the original and relocated outputs for each ABI and CPAN installation mode",()=>{
		const s=perlSignatureSpec(id),inputs={client: {perl: Buffer.from("client")},bounds: {perl: Buffer.from("boundary")}};
		const component=sha256("component"),runtime=sha256("runtime"),installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>{
			const operation=mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only",result=[s.original,s.boundary];
			return {
				configuration
				, mode
				, checks: s.checks
				, caller: sha256(inputs.client.perl)
				, probe: sha256(inputs.bounds.perl)
				, cold: result
				, relocated: [...result]
				, traces: {component: {archive: component,operation},runtime: {archive: runtime,operation}}};
		}));
		const client={component,runtime,installs};assert.equal(perlSignatureObserved(id,inputs,"perl",client).observations.length,8);
		const slice={...client,installs: installs.slice(0,2)};
		assert.equal(perlSignatureObserved(id,inputs,"perl",slice,[perlProofConfigs[0]]).observations.length,2);
		assert.throws(()=>perlSignatureObserved(id,inputs,"perl",slice));assert.throws(()=>perlSignatureObserved(id,inputs,"perl",slice,[perlProofConfigs[1]]));
		for(const change of [c=>c.installs.pop(),c=>c.installs.reverse(),c=>{c.installs[1].probe=c.installs[1].caller;},c=>{c.installs[1].relocated[1]="";},c=>{c.installs[0].traces.runtime.archive=component;},c=>{c.installs[0].traces.component.operation="unknown";}])
{
			const bad=structuredClone(client);change(bad);assert.throws(()=>perlSignatureObserved(id,inputs,"perl",bad));
}
	});
	const cwd=process.env.LEAN_BRIDGE_PERL_SIGNATURE_INPUT;
	if(cwd)test(id+" pins both frozen CPAN author trees and syntax-checks both Perl programs",async t=>{
		const repair=process.env.LEAN_BRIDGE_REPAIRED_PERL_SIGNATURES==="1";
		const i=await perlSignatureInputs(cwd,id,repair?workshopPackageProduct:undefined),s=perlSignatureSpec(id),{inspectLeanProject}=await i.load("src/analyze/lean-project.mjs");
		assert.equal(hash(i.sources),repair?repairedPerlSignatureHashes[id]:pins.sources);assert.equal(hash(i.review),pins.reviewSha);composerDeclarations(id,i.review);
		const scratch=await mkdtemp(join(tmpdir(),"lb-cpan-signature-input-"));t.after(()=>rm(scratch,{recursive: true,force: true}));
		for(const [route,tree] of Object.entries(pins.trees))
{const root=join(scratch,route);await i.configure(root,route);assert.equal((await inspectLeanProject(root)).sourceTreeSha256,tree);}
		// Only parse here. The hosted lane loads the genuine installed module and checks the return values.
		const modulePath=s.module.replaceAll("::","/")+".pm";for(const bytes of [i.client.perl,i.bounds.perl])
{
			const body="BEGIN { $INC{'"+modulePath+"'} = __FILE__; }\n"+bytes;execFileSync("perl",["-c","-"],{input: body,stdio: ["pipe","pipe","pipe"]});
}
	});
}
