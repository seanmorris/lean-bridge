/** @file Bind Perl Envelope field claims to installed modules and producer receipts. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {perlEnvelopeObservation,perlEnvelopePins} from "../scripts/lib/candidate-perl-envelope.mjs";
import {perlEnvelopeClient} from "../scripts/lib/candidate-perl-envelope-clients.mjs";
import {checkEnvelopeLoadedFiles,perlEnvelopeSpec} from "../scripts/lib/candidate-perl-envelope-replay.mjs";
import {checkTrialBuildOrder} from "../scripts/lib/candidate-trial-origin.mjs";
import {checkCompactPerlEnvelope,envelopeOriginAuthority} from "../scripts/lib/candidate-perl-envelope-receipt.mjs";
import {envelopeSite} from "../scripts/lib/candidate-recursive-envelope.mjs";
import {envelopeReinstallSpec} from "../scripts/lib/candidate-perl-envelope-origin.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
const make=c=>{
	const [perl,kind]=c.split("-"),threaded=kind==="threaded",arch=threaded?"x86_64-linux-thread-multi":"x86_64-linux";
	return {result: {checks: threaded?213:212,exports: 18,perl,threaded,wordBits: 64,pointerBits: 64,threadRejections: Number(threaded)}
		, boundary: {api: arch+"/LeanBridge/Recursive.pm",runtime: arch+"/LeanBridge/Runtime.pm",empty: 0,nested: 12,cycle: "rejected",recovered: 0}};
};
test("the producer authority binds each route to its own uploads, builds and terminal log",()=>{
	const a={id: 1,size_in_bytes: 42,digest: "sha256:"+sha256("source")},b={id: 2,size_in_bytes: 43,digest: "sha256:"+sha256("IR")};
	const o={uploads: {"ordinary-source": a,"reviewed-ir": b},builds: {"ordinary-source": ["a","a"],"reviewed-ir": ["b","b"]},log: "terminal",hosted: {attempt: 1},comparison: "group hash"};
	const expected=envelopeOriginAuthority(o);
	for(const change of [
		x=>x.uploads["reviewed-ir"]=a
		, x=>x.uploads["ordinary-source"].id++
		, x=>x.uploads["ordinary-source"].size_in_bytes++

		, x=>x.uploads["ordinary-source"].digest=b.digest
		, x=>x.builds["ordinary-source"].pop()
		, x=>x.log="partial"
		, x=>x.hosted.attempt++
		, x=>x.comparison="other"]){
		const x=structuredClone(o);change(x);assert.notEqual(envelopeOriginAuthority(x),expected);
		}
});
test("the independent CPAN job must report the two reinstalled routes before the exact final receipt",()=>{
	const ordered=["ordinary-source","reviewed-ir"].map(r=>r+": authenticated both CPAN Envelope builds and reran all eight installed field callers");
	ordered.push("Verified independent CPAN Envelope field receipt "+sha256("receipt"));
	assert.equal(envelopeReinstallSpec.checkOrder(ordered).comparison,sha256("receipt"));
	for(const e of [ordered.slice(1),ordered.toReversed(),[...ordered,ordered[2]],[ordered[0],ordered[0],...ordered.slice(1)],ordered.slice(0,2)])
{
		assert.throws(()=>envelopeReinstallSpec.checkOrder(e));
}
});
test("the compact field claim requires the exact runtime dependency, record member, source tree and CPAN archive coordinates",()=>{
	const route="ordinary-source",h=sha256("fixture"),packages={interpreters: {}};
	const release={sourceTree: perlEnvelopePins.trees[route],contract: {sites: structuredClone(envelopeSite),symbol: "lb_fixture_lean"},binding: h,model: h,receipt: h,archives: {}};
	for(const [role,name,version] of [["runtime","LeanBridge-Runtime","0.1"],["component","LeanBridge-Recursive","0.001"]])
{
		const archive=sha256(name);packages[role]={
			name
			, version
			, archive
			, runtime: h
			, bindingRuntime: h
			, manifest: h
			, files: h
			, module: h
			, xs: h
			, requires: role==="runtime"?[]:[{ecosystem: "cpan",name: "LeanBridge-Runtime",version: "0.1"}]};
		release.archives[role]={sha256: archive,bytes: 40,path: "archives/"+name+"-"+version+".tar.gz"};
}
	checkCompactPerlEnvelope(route,release,packages,h);
	for(const change of [
		(r,p)=>p.component.requires=[]
		, r=>r.contract.sites[0].member="root"
		, r=>r.sourceTree=perlEnvelopePins.trees["reviewed-ir"]

		, r=>r.archives.component.path=r.archives.runtime.path
		, (r,p)=>p.component.module="unknown"
		, (r,p)=>p.runtime.bindingRuntime=sha256("different runtime")]){
		const r=structuredClone(release),p=structuredClone(packages);change(r,p);assert.throws(()=>checkCompactPerlEnvelope(route,r,p,h));
		}
});
test("both actually loaded CPAN modules must come from their checksummed distribution on this interpreter's ABI",()=>{
	const arch="x86_64-linux-thread-multi",b=make("5.36.3-threaded").boundary,ds={api: sha256("api"),runtime: sha256("runtime")};
	const files=Object.fromEntries(Object.entries(ds).map(([k,h])=>["lib/perl5/"+b[k],{sha256: h,bytes: 13}]));
	checkEnvelopeLoadedFiles(b,files,ds,arch);
	for(const [change,mods,a] of [[{...b,api: b.runtime},files,arch],[b,{...files,["lib/perl5/"+b.runtime]: {bytes: 13,sha256: ds.api}},arch],[b,files,"other-arch"]])
		assert.throws(()=>checkEnvelopeLoadedFiles(change,mods,ds,a));
});
test("CPAN Envelope producer must complete both clean builds for both routes in order",()=>{
	const {start,finish,groups}=perlEnvelopeSpec,events=groups.flatMap(r=>["first","second"].flatMap(p=>[r+"/"+p+": "+start,r+"/"+p+" verified "+sha256(r)]));
	events.push(finish+sha256("comparison"));assert.equal(checkTrialBuildOrder(events,groups,start,finish).comparison,sha256("comparison"));
	for(const e of [events.slice(1),events.toReversed(),[...events,events[3]]])assert.throws(()=>checkTrialBuildOrder(e,groups,start,finish));
});
test("CPAN recursive observations require the correct ABI, actual installed modules and field boundaries",()=>{
	for(const cfg of perlProofConfigs)
{
		const {result,boundary}=make(cfg);assert.deepEqual(perlEnvelopeObservation(cfg,result,boundary),{result,boundary});
		for(const x of [{...boundary,runtime: "../LeanBridge/Runtime.pm"},{...boundary,api: "/source/Recursive.pm"},{...boundary,nested: 0},{...boundary,cycle: "accepted"},{...boundary,recovered: 1}])
			assert.throws(()=>perlEnvelopeObservation(cfg,result,x));
		assert.throws(()=>perlEnvelopeObservation(cfg,{...result,threaded: !result.threaded},boundary));
}
});
test("one Perl field requires eight separate installs, both exact archives, the frozen fixture and each relocated application",()=>{
	const inputs={client: {perl: Buffer.from("caller")},setup: Buffer.from("fixture"),bounds: {perl: Buffer.from("boundary")}};
	const c={component: sha256("component"),runtime: sha256("runtime")};
	c.installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({
		configuration
		, mode
		, caller: sha256(inputs.client.perl)
		, setup: sha256(inputs.setup)
		, probe: sha256(inputs.bounds.perl)
		, cold: make(configuration)
		, relocated: make(configuration)
		, traces: Object.fromEntries(["component","runtime"].map(r=>[r,{archive: c[r],operation: mode==="build-xs"?"generated-xs-only":"prebuilt-xs"}]))})));
	assert.equal(perlEnvelopeClient(c,inputs).observations.length,8);
	for(const change of [
		x=>x.installs.pop()
		, x=>x.installs.reverse()
		, x=>{x.installs[1]=x.installs[0];}
		, x=>{x.installs[0].setup=x.component;}

		, x=>{x.installs[0].relocated.boundary.cycle="accepted";}
		, x=>{x.installs[1].traces.runtime.operation="prebuilt-xs";}
		, x=>{x.installs[0].traces.component.archive=x.runtime;}]){
		const bad=structuredClone(c);change(bad);assert.throws(()=>perlEnvelopeClient(bad,inputs));
		}
});
