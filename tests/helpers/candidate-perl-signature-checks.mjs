import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "../../scripts/lib/candidate-perl-proof.mjs";
import {perlSignatureInputs,perlSignatureObserved,perlSignaturePins,perlSignatureSpec} from "../../scripts/lib/candidate-perl-signatures.mjs";
import {composerDeclarations} from "../../scripts/lib/candidate-composer-signatures.mjs";
const hash=x=>sha256(canonicalJson(x));
test("all three frozen signature modules pass both real CPAN gates; unrelated modules still fail",()=>{
	for(const id of Object.keys(perlSignaturePins)){
		const module=perlSignatureSpec(id).module;
		checkPerlEvidenceModule(module);checkPerlEvidenceModule(module,{archive:true});
	}
	for(const name of ["LeanBridge::Runtime","OptionalParameters","LeanBridge::Unknown","LeanBridge::DependentFin::Extra"])for(const archive of [false,true])assert.throws(()=>checkPerlEvidenceModule(name,{archive}));
	assert.throws(()=>checkPerlEvidenceModule("LeanBridge::Recursive"));checkPerlEvidenceModule("LeanBridge::Recursive",{archive:true});
});
for(const [id,pins] of Object.entries(perlSignaturePins)){
	test(id+" requires the original and relocated outputs for each ABI and CPAN installation mode",()=>{
		const s=perlSignatureSpec(id),inputs={client:{perl:Buffer.from("client")},bounds:{perl:Buffer.from("boundary")}};
		const component=sha256("component"),runtime=sha256("runtime"),installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>{
			const operation=mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only",result=[s.original,s.boundary];
			return {configuration,mode,checks:s.checks,caller:sha256(inputs.client.perl),probe:sha256(inputs.bounds.perl),cold:result,relocated:[...result],
				traces:{component:{archive:component,operation},runtime:{archive:runtime,operation}}};
		}));
		const client={component,runtime,installs};assert.equal(perlSignatureObserved(id,inputs,"perl",client).observations.length,8);
		for(const change of [c=>c.installs.pop(),c=>c.installs.reverse(),c=>{c.installs[1].probe=c.installs[1].caller;},c=>{c.installs[1].relocated[1]="";},c=>{c.installs[0].traces.runtime.archive=component;},c=>{c.installs[0].traces.component.operation="unknown";}]){
			const bad=structuredClone(client);change(bad);assert.throws(()=>perlSignatureObserved(id,inputs,"perl",bad));
		}
	});
	const cwd=process.env.LEAN_BRIDGE_PERL_SIGNATURE_INPUT;
	if(cwd)test(id+" pins both frozen CPAN author trees and syntax-checks both Perl programs",async t=>{
		const i=await perlSignatureInputs(cwd,id),s=perlSignatureSpec(id),{inspectLeanProject}=await i.load("src/analyze/lean-project.mjs");
		assert.equal(hash(i.sources),pins.sources);assert.equal(hash(i.review),pins.reviewSha);composerDeclarations(id,i.review);
		const scratch=await mkdtemp(join(tmpdir(),"lb-cpan-signature-input-"));t.after(()=>rm(scratch,{recursive:true,force:true}));
		for(const [route,tree] of Object.entries(pins.trees)){const root=join(scratch,route);await i.configure(root,route);assert.equal((await inspectLeanProject(root)).sourceTreeSha256,tree);}
		// Only parse here. The hosted lane loads the genuine installed module and checks the return values.
		const modulePath=s.module.replaceAll("::","/")+".pm";for(const bytes of [i.client.perl,i.bounds.perl]){
			const body="BEGIN { $INC{'"+modulePath+"'} = __FILE__; }\n"+bytes;execFileSync("perl",["-c","-"],{input:body,stdio:["pipe","pipe","pipe"]});
		}
	});
}
