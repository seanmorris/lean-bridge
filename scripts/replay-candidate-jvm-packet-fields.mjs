/** @file Replay the six packet uploads and, on the successor, the installed collections from the same job. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {frozenPacketInputs,packetIds,packetOrigin,packetPasses,packetSuites,replayPacketBuild} from "./lib/candidate-jvm-packet-replay.mjs";
import {replayJvmCollections} from "./lib/candidate-jvm-field-replay.mjs";
import {successorJvmFieldSpec} from "./lib/successor-jvm-field-origin.mjs";

const args=process.argv.slice(2),successor=args[0]==="--successor";
const ids=successor?{run: Number(args[1]),job: Number(args[2])}:packetIds;
const [checkout,out,...extra]=successor?args.slice(3):args;assert.ok(checkout&&out&&!extra.length,"Expected [--successor RUN JOB] CLEAN_CANDIDATE NEW_RECEIPT");
const cwd=await realpath(checkout),candidate=successor?successorNpmProduct:corpusCandidate,spec=successor?successorJvmFieldSpec:packetOrigin;
const clean=()=>{
	assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),candidate);
	assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
};
clean();
if(successor)for(const host of ["java","kotlin"])
{
	const path="docs/consume/"+host+".md",file=await readFile(join(cwd,path)).catch(e=>{
		if(e.code==="ENOENT")e.message+="; include docs/consume in the fixed product checkout before replay";throw e;
	});
	assert.deepEqual(file,execFileSync("git",["show",candidate+":"+path],{cwd}));
}
const origin=fetchCandidateTrialOrigin(spec,ids),suites={},uploads={};
const inspect=(key,fn)=>{
	const a=origin.uploads[key];uploads[key]={id: a.id,digest: a.digest,bytes: a.size_in_bytes};
	return withBoundedCandidateArchive(a,null,spec.uploads[key][1],fn);
};
if(successor)
	suites.collections=await inspect("collections",root=>replayJvmCollections(root,null,cwd,origin.comparison.collections));
for(const fixture of packetSuites)
{
	const inputs=await frozenPacketInputs(cwd,fixture,candidate),originals={};let first;
	for(const [i,pass] of packetPasses.entries())
	{
		const b=await inspect(fixture+"-"+pass,root=>replayPacketBuild(root,fixture,inputs));
		assert.equal(sha256(canonicalJson(b.rows)),origin.builds[fixture].packet[i]);
		if(i===0)first=b;else
		{assert.deepEqual(b.rows,first.rows);assert.deepEqual(b.routes,first.routes);}
		originals[pass]=b.original;console.log("Verified original "+fixture+"/"+pass+" handoffs");
	}
	const comparison=await inspect(fixture+"-control",async root=>{
		await assertTrialNames(root,["comparison.json",fixture]);
		const c=await readTrialJson(join(root,"comparison.json"));
		assert.deepEqual(c,{candidate,verifier: spec.verifier,results: {[fixture]: first.rows},failures: []});
		await assertTrialNames(join(root,fixture),packetPasses);
		for(const pass of packetPasses)
{
			const dir=join(root,fixture,pass);await assertTrialNames(dir,["run.tap","test.sha256"]);
			assert.equal(sha256(await readFile(join(dir,"run.tap"))),originals[pass].tap);
			assert.equal(await readFile(join(dir,"test.sha256"),"utf8"),inputs.test+"\n");
}
		return sha256(canonicalJson(c));
	});
	assert.equal(comparison,origin.comparison[fixture]);
	suites[fixture]={comparison,build: origin.builds[fixture].packet[0],routes: first.routes,originals};
}
clean();
const scope=successor?"successor-installed-jvm-collection-and-packet-fields":"installed-jvm-packet-members";
const raw=canonicalJson({schemaVersion: 1,scope,candidate,verifier: spec.verifier,hosted: {...origin.hosted,uploads},log: origin.log,suites});
await writeFile(out,raw,{flag: "wx"});console.log("Verified JVM packet member receipt "+sha256(raw));
