/** @file Reopen the original Actions handoffs, install by public name and authenticate one independent npm suite. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {successorNpmProduct as candidate} from "./lib/candidate-npm-corpus.mjs";
import {inspectNpmContract} from "./lib/candidate-npm-contract-build.mjs";
import {npmContractSuites} from "./lib/candidate-npm-contracts.mjs";
import {replayDependentPackages} from "./lib/candidate-dependent-replay.mjs";
import {npmSignatureProducer as verifier,signatureLane,signatureArtifact} from "./lib/successor-npm-signature-origin.mjs";
import {replayNamedSignatureConsumers} from "./lib/successor-npm-signature-replay.mjs";
import {signatureClaims} from "./lib/successor-npm-signature-claims.mjs";

const [suite,runId,jobId,checkout,output,zip,...extra]=process.argv.slice(2);
assert.ok(output&&!extra.length);
const lane=signatureLane(suite,Number(runId),Number(jobId)),cwd=await realpath(checkout);
const clean=()=>{
	const git=(...args)=>execFileSync("git",args,{cwd}).toString().trim();
	assert.equal(git("rev-parse","HEAD"),candidate);
	assert.equal(git("status","--porcelain","--untracked-files=no"),"");
};clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
const a=signatureArtifact(lane,run,job,api("runs/"+run.id+"/artifacts?per_page=100"));
const fresh=api("artifacts/"+a.id);
assert.deepEqual([fresh.id,fresh.name,fresh.digest,fresh.size_in_bytes,fresh.expired],[a.id,a.name,a.digest,a.size_in_bytes,false]);
const log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(x=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(x)).map(x=>x.slice(x.indexOf("Z ")+2));
checkUploadEvent(events,a);
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),comparison=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(comparison));
	assert.deepEqual([comparison.candidate,comparison.verifier],[candidate,verifier]);
	const suffix="/signatures/"+suite+"/comparison.json";
	const digests=events.filter(e=>/^[a-f0-9]{64} {2}\//u.test(e)&&e.endsWith(suffix)).map(e=>e.slice(0,64));
	assert.deepEqual(digests,[sha256(raw)]);
	let record;
	if(Object.hasOwn(npmContractSuites,suite))
	{
		const replay=options=>{
			const matches=comparison.routes.filter(r=>r.path===options.route);
			assert.equal(matches.length,1);return replayNamedSignatureConsumers(options,matches[0].named);
		};
		record=await inspectNpmContract(root,suite,cwd,candidate,replay);
		assert.deepEqual({candidate,suite,verifier,...record},comparison);
	}
	else record=await replayDependentPackages(root,cwd,comparison,suite==="specializations",suite==="fin-callbacks",true);
	const hosted={run: run.id,job: job.id,attempt: run.run_attempt,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,digest: a.digest,bytes: a.size_in_bytes};
	const result={schemaVersion: 1,scope: "installed-by-name-npm-"+suite,candidate,verifier,suite,hosted,log: sha256(log),comparison: sha256(raw),...record};
	const receipt=canonicalJson({...result,positions: signatureClaims(result)});
	clean();await writeFile(resolve(output),receipt,{flag: "wx"});console.log(suite+" verified: "+sha256(receipt));
});
