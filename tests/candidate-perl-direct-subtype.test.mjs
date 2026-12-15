/** @file Verify the Perl mappings for direct Subtype inputs and results. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {adaptSubtypeCaller,directOutput} from "../scripts/lib/candidate-direct-subtype.mjs";
import {perlSubtypeObserved} from "../scripts/lib/candidate-perl-direct-subtype.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
import {checkedPerlSubtypeTrial} from "../scripts/lib/candidate-perl-subtype-replay.mjs";

for(const route of ["ordinary-source","reviewed-ir"])test(route+": require the original public Perl caller on every ABI and XS mode",async()=>{
	const inputs={client: {perl: await readFile(new URL("./fixtures/structural-subtype-consumers/perl.pl",import.meta.url))}
		, bounds: {perl: await readFile(new URL("./fixtures/candidate-direct-subtype/boundary.pl",import.meta.url))}};
	const [caller,probe]=[inputs.client.perl,inputs.bounds.perl].map(b=>sha256(adaptSubtypeCaller(b,route)));
	const output=['{"checks":4119,"rejections":1042,"snapshotControls":6}\n',directOutput];
	const c={component: "a".repeat(64),runtime: "b".repeat(64)};
	c.installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({
		configuration
		, mode
		, caller
		, probe
		, checks: 4119
		, cold: [...output]
		, relocated: [...output]
		, traces: Object.fromEntries(["component","runtime"].map(role=>[role,{archive: c[role],operation: mode==="build-xs"?"generated-xs-only":"prebuilt-xs"}]))})));
	const check=x=>perlSubtypeObserved("perl",x,inputs,route);assert.equal(check(c).observations.length,8);
	checkPerlEvidenceModule("LeanBridge::StructuralSubtypes");assert.throws(()=>checkPerlEvidenceModule("LeanBridge::StructuralSubtypesOther"));
	for(const edit of [
		x=>x.installs.pop()
		, x=>{x.installs[1]=x.installs[0];}
		, x=>{x.installs[2].caller=probe;}

		, x=>{x.installs[5].traces.component.operation="prebuilt-xs";}
		, x=>{x.installs[7].relocated[1]=directOutput.replace("zero\n1","zero\n0");}
		, x=>{x.installs[0].cold[0]=x.installs[0].relocated[0]='{"checks":4119}';}
		, x=>{x.runtime=x.component;}]){
		const changed=structuredClone(c);edit(changed);assert.throws(()=>check(changed));
		}
	const abiFor=config=>{const threaded=config.endsWith("-threaded")?"define":"";
		return {api_revision: "5",api_version: config.split(".")[1],archname: "x86_64-linux"+(threaded?"-thread-multi":""),useithreads: threaded,usemultiplicity: threaded,ivsize: "8",ptrsize: "8"};};
	const interpreters=Object.fromEntries(perlProofConfigs.map(s=>[s,sha256(s)])),packages={interpreters};c.route=route;
	for(const role of ["component","runtime"])packages[role]={archive: c[role],prebuilt: perlProofConfigs.map(s=>({abi: abiFor(s),payload: sha256(role+s)}))};
	for(const r of c.installs)
{
		r.files=sha256(r.configuration+r.mode);r.interpreter={configuration: r.configuration,executableSha256: interpreters[r.configuration],identity: {version: r.configuration.split("-")[0],...abiFor(r.configuration)}};
		for(const role of ["component","runtime"])Object.assign(r.traces[role],{receipt: sha256(role+"-receipt"),trace: sha256(role+"-trace")});
}
	const t={pass: "first",route,release: {receipt: sha256("receipt")},clients: {perl: c}};
	const verify=(v,p)=>checkedPerlSubtypeTrial(v,route,"first",t.release,p,inputs);
	assert.match(verify(t,packages).semantic,/^[a-f0-9]{64}$/u);
	for(const edit of [
		(v,p)=>{p.component.prebuilt[0].abi.api_version="38";}
		, (v,p)=>{p.interpreters[perlProofConfigs[0]]=sha256("wrong interpreter");}

		, v=>{v.clients.perl.installs[0].interpreter.identity.ptrsize="4";}
		, v=>{v.clients.perl.route="not-the-route";}]){
		const copy=structuredClone(t),p=structuredClone(packages);edit(copy,p);assert.throws(()=>verify(copy,p));
		}
});
