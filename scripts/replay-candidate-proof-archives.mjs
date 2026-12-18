/** @file Bind hosted package-surface replays back to both routes in each original producer ZIP. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,rm,statfs,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { callbackSubtypeHostedDigest as hashFile } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { directProofErasureHostedLanes } from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { validateDirectProofErasureManagedReport } from "../tests/helpers/direct-proof-erasure-managed-report.mjs";
import { validateDirectProofErasureWitReport } from "../tests/helpers/direct-proof-erasure-wit-report.mjs";
import { validateDirectProofErasurePhpReport } from "../tests/helpers/direct-proof-erasure-php-report.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { candidateProofId,candidateProofJob,checkProofRouteTap } from "./lib/candidate-proof-jobs.mjs";
import { downloadOwnedCandidateZip } from "./lib/owned-candidate-replay.mjs";
import { checkProofArchiveCells } from "./lib/candidate-proof-archive-cells.mjs";

const pins={
	"managed-jvm": [147309502194,16148363719,"760291dc2f54d69fcb48718d561c748d4625e88c137e70b079c042690171565f",validateDirectProofErasureManagedReport]
	, wit: [147309502277,16147394701,"7df3f918e9ddef3005b97271d9139c35e94001516cf43bb5ca0f7914959bd20f",validateDirectProofErasureWitReport]
	, php: [147312497999,16149818305,"4d1f71d421f4d2c0a6c9caab42dcd0705b6e9a8986200695bf40cbf08f6f145e",validateDirectProofErasurePhpReport]
};
const [verifier,id,output,previous,...args]=process.argv.slice(2); assert.ok(output && !args.length);
const {root,extracted,hostedRun}=await openCorpusUpload("proof-archives",verifier,id,output,previous);
try
{
	const log=corpusApi("jobs/"+hostedRun.job.id+"/logs"),run=JSON.parse(corpusApi("runs/"+candidateProofId));
	for(const [key,[jobId,upload,hash,validate]] of Object.entries(pins))
	{
		const read=name=>readFile(join(extracted.root,key,name)),raw=await read("acceptance.json"),r=JSON.parse(raw);
		assert.equal(r.key,key); assert.equal(r.candidate,corpusCandidate); assert.equal(r.scope,"installed-direct-proof-parameter-and-signature");
		assert.ok(log.toString().split(/\r?\n/u).some(s=>s.endsWith("Z "+key+" evidence: "+sha256(raw))));
		const job=JSON.parse(corpusApi("jobs/"+jobId)); assert.deepEqual(candidateProofJob(run,job,key),r.hosted);
		assert.equal(sha256(await read("job.json")),r.jobSha256); assert.equal(r.logSha256,sha256(corpusApi("jobs/"+jobId+"/logs")));
		const a=JSON.parse(corpusApi("artifacts/"+upload)),archived=JSON.parse(await read("artifact.json"));
		assert.equal(a.workflow_run.head_sha,corpusCandidate); assert.equal(a.workflow_run.id,candidateProofId); assert.equal(a.expired,false);
		assert.equal(a.digest,"sha256:"+hash); assert.equal(a.digest,archived.digest); assert.equal(archived.id,upload);
		assert.deepEqual(r.artifact,{id: upload,name: a.name,bytes: a.size_in_bytes,digest: a.digest});
		const space=await statfs(tmpdir()); assert.ok(space.bsize*space.bavail>a.size_in_bytes+128*1024**2);
		// One bounded, digest-checked compressed ZIP at a time. No local full extraction.
		const scratch=await mkdtemp(join(tmpdir(),"lb-proof-origin-"));
		try
		{
			const zip=join(scratch,"original.zip"); await downloadOwnedCandidateZip(a,zip); assert.equal(await hashFile(zip),hash);
			const member=n=>execFileSync("unzip",["-p",zip,n],{maxBuffer: 4<<20}),lane=directProofErasureHostedLanes.find(l=>l.key===key);
			assert.deepEqual(r.profiles,lane.profiles); assert.deepEqual(r.routes.map(o=>o.route),["ordinary","reviewed"]);
			for(const row of r.routes)
			{
				const route=row.route,prefix=route+"/records/",b=member(prefix+"report.json"),report=JSON.parse(b);
				assert.deepEqual(b,await read(route+"-report.json")); assert.equal(sha256(b),row.report);
				const meta=member(prefix+"handoff/package-set-receipt.json"); assert.deepEqual(meta,await read(route+"-package-receipt.json"));
				assert.equal(sha256(meta),row.receipt); assert.deepEqual(JSON.parse(meta),report.receipt);
				assert.deepEqual(report.builds,[row.build,row.build]); assert.deepEqual(row.surface.files,row.build.archives);
				assert.equal(row.surface.receipt,row.receipt); assert.deepEqual(row.surface.observation,report.observations??[report.observation]);
				const verified=validate(report,{route,producerCommit: corpusCandidate,group: lane.group});
				assert.deepEqual(verified,row.verified); assert.deepEqual(JSON.parse(member(route+"/verified.json")),verified);
				checkProofArchiveCells(key,row,corpusCandidate);
				const tap=member(route+"/run.tap"); checkProofRouteTap(tap,lane,route); assert.equal(sha256(tap),row.tap);
				assert.equal(row.checker,sha256(execFileSync("git",["show",corpusCandidate+":scripts/check-direct-proof-erasure-"+lane.checker+"-ci.mjs"])));
			}
		}
		finally
		{ await rm(scratch,{recursive: true,force: true}); }
		r.supplement={verifier,hosted: hostedRun,receipt: sha256(raw),log: sha256(log)};
		const compact=canonicalJson(r); await writeFile(join(root,"direct-proof-"+key+".json"),compact,{flag: "wx"});
		console.log(key+": "+sha256(compact));
	}
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }
