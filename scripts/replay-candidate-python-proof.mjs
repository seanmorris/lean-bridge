/** @file Verify the supplemental interpreter runs against the originating job and exact original wheel upload. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { candidateProofId,candidateProofJob,checkProofRouteTap } from "./lib/candidate-proof-jobs.mjs";
import { checkProofPythonRoute } from "./lib/candidate-proof-python.mjs";
import { downloadOwnedCandidateZip } from "./lib/owned-candidate-replay.mjs";
import { callbackSubtypeHostedDigest } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { directProofErasureHostedLanes } from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { validateDirectProofErasureLanguageReport } from "../tests/helpers/direct-proof-erasure-language-report.mjs";

const [verifier,id,output,...rest]=process.argv.slice(2); assert.ok(output && !rest.length);
const {hostedRun,extracted,root}=await openCorpusUpload("python-proof",verifier,id,output);
try
{
	const read=name=>readFile(join(extracted.root,name)), raw=await read("acceptance.json"), r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r)); assert.equal(r.candidate,corpusCandidate);
	assert.equal(r.key,"language-python"); assert.deepEqual(r.profiles,["python"]);
	assert.deepEqual(r.routes.map(row=>row.route),["ordinary","reviewed"]);
	for(const row of r.routes) assert.deepEqual(row.python.rows.map(x=>x.version),["3.11.18","3.12.16"]);
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs");
	assert.ok(log.toString().split(/\r?\n/u).some(s=>s.endsWith("Z language-python evidence: "+sha256(raw))));
	const origJob=JSON.parse(corpusApi("jobs/147305159831")), run=JSON.parse(corpusApi("runs/"+candidateProofId));
	assert.deepEqual(candidateProofJob(run,origJob,r.key),r.hosted);
	assert.equal(sha256(await read("job.json")),r.jobSha256); assert.equal(sha256(corpusApi("jobs/"+origJob.id+"/logs")),r.logSha256);
	const a=JSON.parse(corpusApi("artifacts/16147124319")), archived=JSON.parse(await read("artifact.json"));
	assert.equal(a.expired,false); assert.equal(a.workflow_run.head_sha,corpusCandidate); assert.equal(a.workflow_run.id,candidateProofId);
	assert.equal(a.digest,"sha256:f429040399815aa35a93acd755071a4e9f9ccef7443a68e8bf4102371eaa38d3"); assert.equal(a.size_in_bytes,102530940);
	assert.deepEqual([archived.id,archived.digest,r.artifact],[a.id,a.digest,{id: a.id,name: a.name,bytes: a.size_in_bytes,digest: a.digest}]);
	const space=await statfs(tmpdir()); assert.ok(space.bsize*space.bavail>a.size_in_bytes+128*1024**2);
	const scratch=await mkdtemp(join(tmpdir(),"two-floor-origin-"));
	try
	{
		const zip=join(scratch,"original.zip"); await downloadOwnedCandidateZip(a,zip); assert.equal("sha256:"+await callbackSubtypeHostedDigest(zip),a.digest);
		const member=name=>execFileSync("unzip",["-p",zip,name],{maxBuffer: 2<<20});
		const lane=directProofErasureHostedLanes.find(x=>x.key===r.key);
		for(const row of r.routes)
		{
			const route=row.route, prefix=route+"/records/", bytes=member(prefix+"report.json"), report=JSON.parse(bytes);
			assert.deepEqual(await read(route+"-report.json"),bytes); assert.equal(row.report,sha256(bytes));
			const meta=member(prefix+"handoff/package-set-receipt.json");
			assert.deepEqual(await read(route+"-package-receipt.json"),meta); assert.equal(row.receipt,sha256(meta));
			assert.deepEqual(JSON.parse(meta),report.receipt); assert.deepEqual(report.builds[0],row.build);
			assert.equal(row.build.packageSetReceiptSha256,row.receipt);
			const verified=validateDirectProofErasureLanguageReport(report,{profile: "python",route,producerCommit: corpusCandidate});
			assert.deepEqual(JSON.parse(member(route+"/verified.json")),verified); assert.deepEqual(verified,row.verified);
			const tap=member(route+"/run.tap"); checkProofRouteTap(tap,lane,route); assert.equal(sha256(tap),row.tap);
			const checker=execFileSync("git",["show",corpusCandidate+":scripts/check-direct-proof-erasure-language-ci.mjs"]);
			assert.equal(row.checker,sha256(checker));
			const p=row.python; assert.equal(p.caller,sha256(member(prefix+"python/consumer.py")));
			assert.equal(report.observation.closure.python,"3.12.16"); checkProofPythonRoute(p,route,row.build);
		}
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
	r.supplement={verifier,hosted: hostedRun,receipt: sha256(raw),log: sha256(log)};
	const combined=canonicalJson(r); await writeFile(join(root,"acceptance.json"),combined,{flag: "wx"}); console.log("Verified Python two-floor receipt: "+sha256(combined));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }
