import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "../../scripts/lib/candidate-perl-proof.mjs";
import {perlSignatureInputs,perlSignatureObserved,perlSignaturePins,perlSignatureSpec} from "../../scripts/lib/candidate-perl-signatures.mjs";
import {composerDeclarations} from "../../scripts/lib/candidate-composer-signatures.mjs";
import {checkGeneratedPerlSources} from "../../scripts/lib/candidate-perl-signature-replay.mjs";
import {addPerlSignatureCells,perlSignatureKeys} from "../../scripts/lib/candidate-perl-signature-cells.mjs";
const hash=x=>sha256(canonicalJson(x));
const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
test("three CPAN receipts qualify exactly ten signature cells; a late collision cannot credit earlier suites",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map(),want=["optional-parameter","dependent","generic","implicit","instance"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"perl/"+s+"/"+r+"/signature"));
	assert.equal(addPerlSignatureCells(m,{},()=>assert.fail()),0);assert.equal(addPerlSignatureCells(m,ledger,read),10);
	assert.deepEqual([...m.keys()].sort(),want.sort());
	const key="perl/instance/reviewed-ir/signature",collision=new Map([[key,"prior"]]);assert.throws(()=>addPerlSignatureCells(collision,ledger,read));assert.deepEqual([...collision],[[key,"prior"]]);
	const subset={...ledger};delete subset.cpanDefaultsSignature;delete subset.cpanDependentSignature;
	assert.equal(addPerlSignatureCells(new Map(),subset,read),6);
});
for(const [id,pin] of [["defaults","cpanDefaultsSignature"],["dependent","cpanDependentSignature"],["specializations","cpanFiniteSignatures"]]){
	test(id+" rejects a substituted Perl executable, mismatched ABI, missing release and rehashed evidence",()=>{
		const name="cpan-"+id,ledger=JSON.parse(read("ledger"));
		for(const change of [
			r=>{const x=r.routes["ordinary-source"].trials.first.clients.perl.installs;x[0].interpreter.executableSha256=x[2].interpreter.executableSha256;},
			r=>{const x=r.routes["reviewed-ir"].packages.runtime.prebuilt;x[0].abi={...x[1].abi};},
			r=>{delete r.routes["ordinary-source"].trials.second;},
			r=>{r.hosted.uploads["reviewed-ir"].id=r.hosted.uploads["ordinary-source"].id;},
			r=>{r.routes["ordinary-source"].trials.second.clients.perl.installs[0].relocated.pop();}
		]){const r=JSON.parse(read(name));change(r);assert.throws(()=>perlSignatureKeys(r,id));}
		const x=JSON.parse(read(name));x.log="a".repeat(64);const b=Buffer.from(canonicalJson(x)),cells=new Map();
		assert.throws(()=>addPerlSignatureCells(cells,{...ledger,[pin]:{...ledger[pin],sha256:sha256(b),log:x.log}},n=>n===name?b:read(n)));assert.equal(cells.size,0);
	});
}
test("the CPAN archive must ship the frozen generator's XS and module with the exact runtime pin",()=>{
	const source="use LeanBridge::Runtime;\nour $VERSION = '0.001';",version="1.000",runtime="0.002123";
	const full="use LeanBridge::Runtime;\ndie \"Incompatible shared Lean runtime package version\\n\" unless $LeanBridge::Runtime::VERSION eq '0.002123';\nour $VERSION = '1.000';";
	const generator=(_model,rec)=>{assert.equal(rec.runtimeIdentity,"bound");return {"Component.xs":"compiled adapter","lib/M.pm":source};};
	const check=files=>checkGeneratedPerlSources(files,{runtimeIdentity:"bound"},{},{},version,runtime,generator);
	const files=new Map([["lib/M.pm",Buffer.from(full)],["Component.xs",Buffer.from("compiled adapter")]]);check(files);
	for(const [key,replacement] of [["lib/M.pm",source],["lib/M.pm",full.replace("0.002123","0.002124")],["Component.xs","other code"]]){
		const corrupt=new Map(files);corrupt.set(key,Buffer.from(replacement));assert.throws(()=>check(corrupt));
	}
});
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
