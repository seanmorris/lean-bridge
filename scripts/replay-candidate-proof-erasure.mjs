/** @file Verify an original candidate proof-erasure job or package lane without copying the entire matrix to disk. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,mkdtemp,readFile,realpath,rm,stat,statfs,symlink,writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { candidateProofId,candidateProofJob,checkProofRouteTap,proofControlTap } from "./lib/candidate-proof-jobs.mjs";
import { runStrictNpmCaller } from "./lib/candidate-ts-records.mjs";
import { proofLanguageRecord } from "./lib/candidate-proof-languages.mjs";
import { directProofErasureHostedLanes,directProofErasureHostedRefusal } from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { callbackSubtypeHostedDigest,extractCallbackSubtypeHostedArtifact } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { downloadOwnedCandidateZip } from "./lib/owned-candidate-replay.mjs";

const [checkout,key,dest,retained,...rest]=process.argv.slice(2);
assert.ok(dest && !rest.length); assert.ok(key==="refusal" || directProofErasureHostedLanes.some(l=>l.key===key));
const cwd=await realpath(checkout), git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const run=JSON.parse(corpusApi("runs/"+candidateProofId)), jobs=JSON.parse(corpusApi("runs/"+candidateProofId+"/attempts/"+run.run_attempt+"/jobs?per_page=100"));
const lane=directProofErasureHostedLanes.find(l=>l.key===key), matches=jobs.jobs.filter(j=>j.name===(lane?.job??directProofErasureHostedRefusal.jobName));
assert.equal(matches.length,1); const jobBytes=corpusApi("jobs/"+matches[0].id), job=JSON.parse(jobBytes), hosted=candidateProofJob(run,job,key);
await mkdir(dest); const root=await realpath(dest);
const save=(name,bytes)=>writeFile(join(root,name),bytes,{flag: "wx"}), log=corpusApi("jobs/"+job.id+"/logs");
await save("job.json",jobBytes); await save("job.log",log);
const receipt={schemaVersion: 1,candidate: corpusCandidate,key,hosted,jobSha256: sha256(jobBytes),logSha256: sha256(log)};
if(key==="refusal")
{
	assert.equal(retained,undefined); const {tap,compiler}=proofControlTap(log);
	const file="tests/elaborated-metadata.test.mjs", source=git("show",corpusCandidate+":"+file).toString();
	const segment=source.slice(source.indexOf('test("'+directProofErasureHostedRefusal.testName),source.indexOf('test("fresh Lean preserves literal defaults'));
	for(const s of ["Shop.keep_eq","runtime.parameters.length, 1",'["proof-only", "unsupported-proof-obligation"]',"Shop.conditional","Shop.proofValue",'"unsupported-proof-obligation");','"proof-only");']) assert.ok(segment.includes(s));
	await save("run.tap",tap); Object.assign(receipt,{scope: "compiler-control-no-host-cells",test: directProofErasureHostedRefusal.testName,testFile: file,testFileSha256: sha256(source),tapSha256: sha256(tap),compiler});
}
else
{
	const list=JSON.parse(corpusApi("runs/"+candidateProofId+"/artifacts?per_page=100"));
	const artifacts=list.artifacts.filter(a=>a.name===lane.artifactPrefix+"-"+corpusCandidate); assert.equal(artifacts.length,1);
	const artifactBytes=corpusApi("artifacts/"+artifacts[0].id), a=JSON.parse(artifactBytes);
	assert.equal(a.name,artifacts[0].name); assert.equal(a.id,artifacts[0].id); assert.equal(a.expired,false);
	assert.equal(a.workflow_run.id,run.id); assert.equal(a.workflow_run.head_sha,corpusCandidate);
	assert.ok(Date.parse(hosted.started)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(hosted.completed));
	assert.ok(a.size_in_bytes>0 && a.size_in_bytes<=384*1024**2); assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	const zip=retained ? await realpath(retained) : join(root,"artifact.zip"), reserve=900*1024**2;
	const free=async d=>{const s=await statfs(d); return s.bavail*s.bsize;};
	if(!retained)
	{
		assert.ok(await free(root)>a.size_in_bytes+reserve,"Insufficient space for original ZIP"); await downloadOwnedCandidateZip(a,zip);
	}
	assert.equal((await stat(zip)).size,a.size_in_bytes); assert.equal("sha256:"+await callbackSubtypeHostedDigest(zip),a.digest);
	await save("artifact.json",artifactBytes);
	const listing=execFileSync("unzip",["-Z","-t",zip],{encoding: "utf8",env: {...process.env,LC_ALL: "C"}});
	const bytes=Number(listing.match(/(\d+) bytes uncompressed/u)?.[1]); assert.ok(bytes>0 && bytes<=520*1024**2 && await free(tmpdir())>bytes+reserve);
	const extracted=await extractCallbackSubtypeHostedArtifact(zip);
	try
	{
		// Export code from the pinned tree. A sparse release checkout may omit even
		// an indirectly imported browser helper. Never borrow a checker from HEAD.
		const code=await mkdtemp(join(extracted.root,"checker-"));
		execFileSync("bash",["-c",'set -euo pipefail; git archive "$1" scripts src schema config tests/helpers tests/fixtures site package.json package-lock.json | tar -xf - -C "$2"',"candidate-checker",corpusCandidate,code],{cwd});
		const req=createRequire(join(cwd,"package.json")), ts=req.resolve("typescript/package.json");
		const lock=JSON.parse(await readFile(join(code,"package-lock.json")));
		assert.equal(JSON.parse(await readFile(ts)).version,lock.packages["node_modules/typescript"].version);
		await symlink(dirname(dirname(ts)),join(code,"node_modules"),"dir");
		const routes=[];
		for(const route of ["ordinary","reviewed"])
		{
			const dir=join(extracted.root,route), records=join(dir,"records"), checker="scripts/check-direct-proof-erasure-"+lane.checker+"-ci.mjs";
			const tap=await readFile(join(dir,"run.tap")); checkProofRouteTap(tap,lane,route);
			const entry=join(code,checker); assert.deepEqual(await readFile(entry),git("show",corpusCandidate+":"+checker));
			const args=[entry,...lane.group ? ["--group",lane.group] : [],...lane.profile ? ["--profile",lane.profile] : [],"--route",route,"--producer",corpusCandidate,"--directory",records,"--tap",join(dir,"run.tap")];
			const actual=execFileSync(process.execPath,args,{cwd,timeout: 300000,maxBuffer: 16<<20});
			assert.deepEqual(actual,await readFile(join(dir,"verified.json")));
			const verified=JSON.parse(actual); assert.equal(verified.producerCommit,corpusCandidate); assert.equal(verified.route,route);
			const raw=await readFile(join(records,"report.json")), report=JSON.parse(raw);
			assert.equal(report.producerCommit,corpusCandidate); assert.equal(report.route,route); assert.equal(report.builds.length,2);
			assert.deepEqual(report.builds[0],report.builds[1]); assert.equal(report.independentBuilds,2);
			for(const flag of ["relocatedInstallation","offlineInstall","compilerFreePath","sourceRemovedBeforeInstallation","reproducible"]) assert.equal(report[flag],true);
			const meta=await readFile(join(records,"handoff",lane.checker==="npm" ? "component-package-receipt.json" : "package-set-receipt.json"));
			assert.deepEqual(JSON.parse(meta),report.receipt); await save(route+"-report.json",raw); await save(route+"-package-receipt.json",meta);
			const handoff=JSON.parse(meta);
			const typescript=lane.checker==="npm" ? await runStrictNpmCaller(join(records,"handoff"),"direct-proof-erasure") : null;
			if(typescript)
			{
				assert.deepEqual([typescript.component,typescript.runtime,typescript.declarationsSha256],[handoff.package.sha256,handoff.runtime.sha256,report.declarationsSha256]);
				assert.equal(typescript.receiptSha256,sha256(meta));
			}
			const language=["ruby","rust"].includes(lane.profile) ? proofLanguageRecord(lane.profile,report,log,records) : null;
			routes.push({route,verified,report: sha256(raw),checker: sha256(git("show",corpusCandidate+":"+checker)),receipt: sha256(meta),build: report.builds[0],tap: sha256(tap),...typescript ? {typescript} : {},...language ? {language} : {}});
		}
		Object.assign(receipt,{scope: "installed-direct-proof-parameter-and-signature",profiles: lane.profiles,artifact: {id: a.id,name: a.name,bytes: a.size_in_bytes,digest: a.digest},routes});
	}
	finally
	{ await rm(extracted.root,{recursive: true,force: true}); }
}
const raw=canonicalJson(receipt); await save("acceptance.json",raw); console.log(key+" evidence: "+sha256(raw));
