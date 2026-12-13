import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {finReplayLane} from "../scripts/lib/candidate-fin-replay-lanes.mjs";
import {checkNamedPortableFin,stockPortableFinReview} from "../scripts/lib/stock-portable-fin-reviews.mjs";
import {stockPortableCaller,stockPortableProgram} from "../scripts/lib/stock-portable-caller.mjs";
import {portableFinBaseline} from "../scripts/lib/stock-portable-fin-origin.mjs";
const historical=s=>JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/"+s+".json",import.meta.url)));
test("the submitted callback-argument and optional callback-reply contracts are distinct historical author inputs",async()=>{
	for(const suite of ["language-fin","option-fin"]){
		const lane=finReplayLane(suite),review=await stockPortableFinReview(suite);
		assert.equal(sha256(canonicalJson(review)),lane.reviewSha);
		for(const r of historical(suite).routes){
			assert.equal(r.sourceSet,lane.sourceSet);assert.deepEqual(lane.contract(review),r.contract);
		}
	}
	await assert.rejects(stockPortableFinReview("unknown"));
});
test("a successful callback argument cannot satisfy a callback reply or hide an incorrect relocated result",()=>{
	const inputs={};
	for(const suite of ["language-fin","option-fin"]){
		const r=historical(suite).routes[0],name=finReplayLane(suite).packageName,full=name+"-1.0.0-x86_64-linux";
		const trace=structuredClone(r.runs.ruby),pkg={name,version:"1.0.0",artifacts:[{path:"archives/"+full+".gem",sha256:r.packages.ruby.archive}]};
		assert.throws(()=>checkNamedPortableFin(suite,{profile:"ruby",trace,pkg,client:trace.source,bounds:trace.bounds}));
		// A resolver fixture exercises the oracle only; no historical by-name installation is implied.
		trace.resolution={requested:[name+"=1.0.0"],selected:name,version:"1.0.0",file:full+".gem",archive:trace.archive,manager:"gem",
			toolVersion:"3.5.22",stdout:"Successfully installed "+full+"\n1 gem installed\n",specs:[full+".gemspec"]};
		inputs[suite]={profile:"ruby",trace,pkg,client:trace.source,bounds:trace.bounds};checkNamedPortableFin(suite,inputs[suite]);
	}
	assert.throws(()=>checkNamedPortableFin("option-fin",inputs["language-fin"]));
	const v=structuredClone(inputs["option-fin"]);v.trace.observations[1].outputs[1]="invalid reply accepted";assert.throws(()=>checkNamedPortableFin("option-fin",v));
});
test("the offline guest ships the exact original and boundary programs, with the correct package and call direction",async()=>{
	for(const suite of ["language-fin","option-fin"]){
		const old=portableFinBaseline(suite),lane=finReplayLane(suite);
		for(const host of ["python","ruby","rust"]){
			const caller=stockPortableCaller(suite,host),{source,bounds,policy}=await stockPortableProgram(suite,host,p=>readFileSync(new URL("../"+p,import.meta.url)));
			assert.equal(caller.name,lane.packageName);assert.equal(caller.negative,null);assert.equal(policy.resolvePython,true);
			for(const row of old.routes)for(const run of host==="python"?row.runs.python:[row.runs[host]]){
				assert.deepEqual([sha256(source),sha256(bounds)],[run.source,run.bounds]);
				const outputs=[policy.success+":"+policy.checks+"\n",policy.boundary];
				assert.deepEqual(run.observations,[false,true].map(relocated=>({relocated,outputs})));
				assert.deepEqual(outputs,lane.expected(host));
			}
		}
	}
});
