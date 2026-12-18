/** @file Reconstruct the three authors and independently replay the two Maven trials, one original Actions archive at a time. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkJvmWorkerBuilds,checkJvmWorkerInputs} from "./lib/repaired-jvm-worker-builds.mjs";
import {checkJvmWorkerPeer,jvmWorkerRoutes,jvmWorkerSourceWitness,readJvmWorkerHandoff,workerInputPaths} from "./lib/candidate-jvm-worker-evidence.mjs";
import {checkWorkerTrial,workerComparison} from "./lib/candidate-jvm-worker-replay.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();const [checkout,dest,...extra]=args;assert.ok(checkout&&dest&&!extra.length);
const candidate=repair?"f3376a057d6bef9e0a88ea157d7e21c4245dfcf9":corpusCandidate;
const cwd=await realpath(checkout),out=resolve(dest),previous=process.cwd(),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p))),hash=v=>sha256(canonicalJson(v)),parse=b=>{const v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const [verifier,id,jobId]=repair?["d9f4c1b1eb38ca596e9c71f14b56d2ab4497c7b6",49015229304,150763652839]:["17f2e5c03cc98b0b85517e5f79acc3c74e3cef90",48245180656,148101765747];
const inputs={},sources=jvmWorkerSourceWitness(blob),routes=jvmWorkerRoutes,parts=[...routes,"observations"],passes=["first","second"];
for(const p of workerInputPaths)
{
	const raw=blob(p);inputs[p]=sha256(raw);
	// The publisher's CLI inventory is provenance, not an executable input to this replay.
	if(p==="config/cli-package.v1.json" && git("ls-files","-t","--",p).toString().startsWith("S "))continue;
	assert.deepEqual(await readFile(join(cwd,p)),raw);
}
if(repair)checkJvmWorkerInputs(inputs);else assert.equal(hash(inputs),"f916f993b5906b043dfd782d6d345b8a7dcd9813dc6b8830838ace7117b09a1c");
const scratch=await mkdtemp(join(tmpdir(),"lb-worker-replay-")),authors={};
try
{
	process.chdir(cwd);
	const {prepareJvmWorkerProject}=await load("tests/helpers/jvm-worker-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	/**
	 * Stage a JVM worker author project and its selected binding input.
	 *
	 * @param route - Author route or peer to prepare.
	 * @param ordinaryIr - Binding model from the ordinary author.
	 */
	async function author(route,ordinaryIr)
	{
		const root=join(scratch,route),cfg=await prepareJvmWorkerProject(root,route==="peer");
		if(route==="reviewed")
		{
			delete cfg.exports;await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg));
			await writeFile(join(root,"public.binding-ir.json"),canonicalJson(ordinaryIr),{flag: "wx"});
		}
		authors[route]={
			tree: (await inspectLeanProject(root)).sourceTreeSha256
			, lean: sha256(await readFile(join(root,"Jobs.lean"))),config: hash(cfg)
		};
	}
	await author("ordinary");await author("peer");
	assert.notEqual(authors.ordinary.tree,authors.peer.tree);assert.notEqual(authors.ordinary.lean,authors.peer.lean);
	if(dest==="--preflight")console.log(JSON.stringify({sources,inputs: hash(inputs),authors}));
	else
	{
		const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+id),job=singleAttemptJob(api,run);assert.equal(job.id,jobId);
		const list=api("runs/"+id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[4,4]);
		const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
		const uploads={},packs={},trials=[],identity={candidate,verifier,inputs,sources};let comparison;
		for(const part of parts)
		{
			const suite="jvm-workers-"+part,name="candidate-"+suite+"-"+candidate+"-"+verifier,hits=list.artifacts.filter(a=>a.name===name);assert.equal(hits.length,1);
			const a=api("artifacts/"+hits[0].id),maxMiB=part==="observations"?2:160;
			const lane={
				run: id
				, job: jobId
				, verifier
				, artifactProduct: candidate
				, tag: repair?"repaired-jvm-workers":"jvm-workers"
				, only: suite
				, workflow: "candidate-jvm-workers.yml"
				, title: "Paired offline Java and Kotlin worker installations"
				, setup: ["Check out the verifier","Check out the immutable candidate","Install pinned JVM tools and prepare the offline worker dependency seed"]
				, execution: "Build all three worker packages twice and execute both installed JVM clients"
				, uploadStep: "Retain "+part+" Maven worker evidence"
				, requireSuccess: true
				, maxMiB};
			checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);uploads[part]={id: a.id,digest: a.digest,bytes: a.size_in_bytes};
			assert.equal(job.runner_group_name,"GitHub Actions");
			assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.head_repository.id]);
			await withBoundedCandidateArchive(a,null,maxMiB,async root=>{
				const read=p=>readFile(join(root,p));
				if(part!=="observations")
{
					const pack=await readJvmWorkerHandoff(root,part);packs[part]=pack;
					assert.deepEqual(await nativeArtifactPaths(root),["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json",...pack.artifacts.map(v=>v.path)].sort());
					if(part==="ordinary")await author("reviewed",parse(await read("binding-ir.json")));
					assert.equal(pack.tree,authors[part].tree);
}else
{
					checkJvmWorkerPeer(packs);assert.equal(authors.ordinary.lean,authors.reviewed.lean);
					const expected=["comparison.json"];
					for(const pass of passes)
{
						const observations={},receipts={},file=async n=>{const p=pass+"/"+n;expected.push(p);return read(p);};
						for(const r of routes)receipts[r]=await file(r+"-receipt.json");
						for(const r of ["ordinary","reviewed"])observations[r]=parse(await file(r+".json"));
						trials.push(checkWorkerTrial(pass,packs,sources,await file("run.tap"),observations,receipts));
}
					const raw=await read("comparison.json"),c=parse(raw);
					if(repair)
{for(const [i,t] of trials.entries())t.builds=c.trials[i].builds;checkJvmWorkerBuilds(trials);}
					workerComparison(c,identity,trials,events);comparison=sha256(raw);
					assert.deepEqual(await nativeArtifactPaths(root),expected.sort());
}
			});
		}
		clean();
		const compact=canonicalJson({schemaVersion: 1
			, scope: repair?"repaired-java-kotlin-worker-builds":"installed-java-kotlin-worker-objects"
			, ...identity,authors,packs
			, calls: trials[0].facts.observations
			, passes: trials.map(t=>({pass: t.pass,digest: hash(t),tap: t.tap,...repair?{builds: t.builds}:{}}))
			, comparison
			, hosted: {run: id,job: jobId,attempt: 1,uploads,log: sha256(log)}});
		await writeFile(out,compact,{flag: "wx"});console.log("Verified original JVM worker uploads: "+sha256(compact));
	}
}finally
{process.chdir(previous);await rm(scratch,{recursive: true});}
