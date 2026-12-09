import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {perlEnvelopeObservation} from "../scripts/lib/candidate-perl-envelope.mjs";
import {perlEnvelopeClient} from "../scripts/lib/candidate-perl-envelope-clients.mjs";
import {perlProofConfigs,perlProofModes} from "../scripts/lib/candidate-perl-proof.mjs";
const make=c=>{
	const [perl,kind]=c.split("-"),threaded=kind==="threaded",arch=threaded?"x86_64-linux-thread-multi":"x86_64-linux";
	return {result:{checks:threaded?213:212,exports:18,perl,threaded,wordBits:64,pointerBits:64,threadRejections:Number(threaded)},
		boundary:{api:arch+"/LeanBridge/Recursive.pm",runtime:arch+"/LeanBridge/Runtime.pm",empty:0,nested:12,cycle:"rejected",recovered:0}};
};
test("CPAN recursive observations require the correct ABI, actual installed modules and field boundaries",()=>{
	for(const cfg of perlProofConfigs){
		const {result,boundary}=make(cfg);assert.deepEqual(perlEnvelopeObservation(cfg,result,boundary),{result,boundary});
		for(const x of [{...boundary,runtime:"../LeanBridge/Runtime.pm"},{...boundary,api:"/source/Recursive.pm"},{...boundary,nested:0},{...boundary,cycle:"accepted"},{...boundary,recovered:1}])
			assert.throws(()=>perlEnvelopeObservation(cfg,result,x));
		assert.throws(()=>perlEnvelopeObservation(cfg,{...result,threaded:!result.threaded},boundary));
	}
});
test("one Perl field requires eight separate installs, both exact archives, the frozen fixture and each relocated application",()=>{
	const inputs={client:{perl:Buffer.from("caller")},setup:Buffer.from("fixture"),bounds:{perl:Buffer.from("boundary")}};
	const c={component:sha256("component"),runtime:sha256("runtime")};
	c.installs=perlProofConfigs.flatMap(configuration=>perlProofModes.map(mode=>({
		configuration,mode,caller:sha256(inputs.client.perl),setup:sha256(inputs.setup),probe:sha256(inputs.bounds.perl),
		cold:make(configuration),relocated:make(configuration),traces:Object.fromEntries(["component","runtime"].map(r=>[r,{archive:c[r],operation:mode==="build-xs"?"generated-xs-only":"prebuilt-xs"}]))})));
	assert.equal(perlEnvelopeClient(c,inputs).observations.length,8);
	for(const change of [x=>x.installs.pop(),x=>x.installs.reverse(),x=>{x.installs[1]=x.installs[0];},x=>{x.installs[0].setup=x.component;},
		x=>{x.installs[0].relocated.boundary.cycle="accepted";},x=>{x.installs[1].traces.runtime.operation="prebuilt-xs";},x=>{x.installs[0].traces.component.archive=x.runtime;}]){
		const bad=structuredClone(c);change(bad);assert.throws(()=>perlEnvelopeClient(bad,inputs));
	}
});
