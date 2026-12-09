/** @file Independently read all six authenticated uploads, retaining only bounded original digests and evidence. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {frozenPacketInputs,packetIds,packetOrigin,packetPasses,packetSuites,packetVerifier,replayPacketBuild} from "./lib/candidate-jvm-packet-replay.mjs";

const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),origin=fetchCandidateTrialOrigin(packetOrigin,packetIds),suites={},uploads={};
const inspect=(key,fn)=>{
	const a=origin.uploads[key];uploads[key]={id:a.id,digest:a.digest,bytes:a.size_in_bytes};
	return withBoundedCandidateArchive(a,null,packetOrigin.uploads[key][1],fn);
};
for(const fixture of packetSuites){
	const inputs=await frozenPacketInputs(cwd,fixture),originals={};let first;
	for(const [i,pass] of packetPasses.entries()){
		const b=await inspect(fixture+"-"+pass,root=>replayPacketBuild(root,fixture,inputs));
		assert.equal(sha256(canonicalJson(b.rows)),origin.builds[fixture].packet[i]);
		if(i===0)first=b;else{assert.deepEqual(b.rows,first.rows);assert.deepEqual(b.routes,first.routes);}
		originals[pass]=b.original;console.log("Verified original "+fixture+"/"+pass+" handoffs");
	}
	const comparison=await inspect(fixture+"-control",async root=>{
		await assertTrialNames(root,["comparison.json",fixture]);
		const c=await readTrialJson(join(root,"comparison.json"));
		assert.deepEqual(c,{candidate,verifier:packetVerifier,results:{[fixture]:first.rows},failures:[]});
		await assertTrialNames(join(root,fixture),packetPasses);
		for(const pass of packetPasses){
			const dir=join(root,fixture,pass);await assertTrialNames(dir,["run.tap","test.sha256"]);
			assert.equal(sha256(await readFile(join(dir,"run.tap"))),originals[pass].tap);
			assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),inputs.test+"\n");
		}
		return sha256(canonicalJson(c));
	});
	assert.equal(comparison,origin.comparison[fixture]);
	suites[fixture]={comparison,build:origin.builds[fixture].packet[0],routes:first.routes,originals};
}
const raw=canonicalJson({schemaVersion:1,scope:"installed-jvm-packet-members",candidate,verifier:packetVerifier,hosted:{...origin.hosted,uploads},log:origin.log,suites});
await writeFile(out,raw,{flag:"wx"});console.log("Verified JVM packet member receipt "+sha256(raw));
