/** @file Independently replay the iterator archive checks without executing anything from the upload. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {frozenNativeDials,nativeDialsVerdict} from "./lib/candidate-native-dials-verdict.mjs";
import {dialsDeploymentVerdict,frozenDialsFinding} from "./lib/candidate-wit-dials-verdict.mjs";
import {checkIteratorHandoff} from "./lib/successor-iterator-handoff.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkIteratorCompiles,iteratorControl} from "./lib/repaired-iterator-compiles.mjs";

const args=process.argv.slice(2),stage=args[0]==="--stage",mode=stage?args.splice(0,2)[1]:"--control";
assert.ok(["--control","--repair"].includes(mode));const [out,saved,...extra]=args;assert.ok(out&&!extra.length,"Expected [--stage --control|--repair] OUTPUT [ORIGINAL_ZIP]");
const repair=mode==="--repair",candidate=repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae",verifier=repair?"89615cc1b5868b92012eaea469d014b9dbcbc165":"d2ff6eb8a2aa7e0f1688fbc7bd0b3e626a129d75",runId=repair?49059792837:48879036841;
const prefix=(repair?"repaired":"successor")+"-systems-iterators",tag="ci/vo1224-"+prefix+"/"+verifier,repo="seanmorris/lean-bridge",api=p=>JSON.parse(corpusApi(p)),only=xs=>{assert.equal(xs.length,1);return xs[0];};
const run=api("runs/"+runId),job=singleAttemptJob(api,run);assert.equal(job.id,repair?150908398668:150315374079);assert.equal(job.runner_group_name,"GitHub Actions");assert.ok(job.labels.includes("ubuntu-24.04"));
assert.deepEqual([run.id,run.head_sha,run.head_branch,run.run_attempt,run.event,run.status,run.conclusion,run.path,run.repository.full_name,run.head_repository.full_name],
	[runId,verifier,tag,1,"create","completed","success",".github/workflows/successor-systems-iterators.yml",repo,repo]);
assert.deepEqual([job.run_id,job.head_sha,job.status,job.conclusion,job.name],[runId,verifier,"completed","success","Installed C, C++ and WIT iterator lifecycles"]);
let last=0;for(const n of ["Install pinned build and consumer tools","Build exact ordinary and reviewed iterator packages twice without cache","Exercise original installed, moved and old-prefix-occupied iterator clients","Retain original packages, both sets of receipts and observed lifecycles"])
{
	const s=only(job.steps.filter(s=>s.name===n));assert.equal(s.conclusion,"success");assert.ok(s.number>last);last=s.number;
}
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.equal(list.total_count,1);const a=api("artifacts/"+only(list.artifacts).id);
assert.deepEqual([a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
	[prefix+"-"+candidate+"-"+verifier,false,runId,verifier,tag,run.repository.id,run.repository.id]);
const log=corpusApi("jobs/"+job.id+"/logs"),lines=log.toString("utf8").split(/\r?\n/u);
checkUploadEvent(lines.filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2)),a);
const frozen=async name=>readFile(new URL("../docs/evidence/candidate-226b7fe8/"+name+"-dials-deployment.json",import.meta.url));
const c=await frozen("native"),w=await frozen("wit");assert.equal(frozenNativeDials(c).status,"blocked");assert.equal(frozenDialsFinding(w).status,"blocked");
const original={...JSON.parse(c).builds,"wit-wasi": JSON.parse(w).author};
const destination=resolve(out),scratch=stage?await mkdtemp(join(dirname(destination),".iterator-stage-")):null;
try
{
	const hosted={run: runId,attempt: 1,job: job.id,artifact: a.id,bytes: a.size_in_bytes,digest: a.digest,logSha256: sha256(log)},prior=await iteratorControl();
	if(!repair)assert.deepEqual(hosted,prior.hosted);
	const observed=await withBoundedCandidateArchive(a,saved,420,async root=>{
	const inventory=[],pins={};
	const pinned=async name=>{
		inventory.push(name);const raw=await readFile(join(root,name)),h=sha256(raw);pins[name]=h;
		only(lines.filter(l=>l.endsWith("Z "+h+"  "+name)));return JSON.parse(raw);
	};
	const native=await pinned("native.json"),wit=await pinned("wit.json");
	assert.deepEqual([native.scope,wit.scope],["native-synchronous-cursor-deployment","local-wit-synchronous-iterator-deployment"]);
	assert.deepEqual(nativeDialsVerdict(native.builds,native.runs,true),{status: "passed",failures: []});
	assert.deepEqual(dialsDeploymentVerdict(wit.author,wit.runs,true),{status: "passed",blocked: []});
	assert.deepEqual([native.status,native.failures,wit.status,wit.blocked],["passed",[],"passed",[]]);
	const installations=[],positions=[],authors={};
	for(const target of ["c","cpp","wit-wasi"])
	{
		const isWit=target==="wit-wasi",author=await pinned(target+"/author.json"),baseline=original[target];
		authors[target]=author;
		assert.deepEqual(author,isWit?wit.author:native.builds[target]);assert.equal(author.candidate,candidate);
		if(isWit)assert.equal(wit.producer,pins[target+"/author.json"]);
		assert.deepEqual([author.source,author.reviewSource,author.review],[baseline.source,baseline.reviewSource,baseline.review]);
		for(const route of ["ordinary","reviewed"])
		{
			const ref=author.rows.first[route],observation=(isWit?wit.runs:native.runs[target]).first[route];
			installations.push(await checkIteratorHandoff({folder: join(root,target),target,route,ref,observation,tree: baseline.rows.first[route].tree,review: author.review}));
			for(const pass of ["first","second"])for(const suffix of ["",".sha256"])inventory.push([target,pass,route,"package-set-receipt.json"+suffix].join("/"));
			inventory.push([target,"first",route,installations.at(-1).archive.path].join("/"));
			positions.push(target+"/iterator/"+(route==="ordinary"?"ordinary-source":"reviewed-ir")+"/signature");
		}
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	assert.equal(new Set(installations.map(r=>r.archive.sha256)).size,6);
	const observed={pins,installations,positions: positions.sort(),native: native.runs,wit: wit.runs,...repair?{authors,captureHash: checkIteratorCompiles(authors,installations,prior)}:{}};
	if(!repair)assert.deepEqual({candidate,verifier,hosted,...observed},prior);
	if(stage)for(const target of ["c","cpp","wit-wasi"])
{
		const dir=join(scratch,target);await mkdir(dir);await cp(join(root,target,"author.json"),join(dir,"author.json"),{errorOnExist: true,force: false});
		for(const route of ["ordinary","reviewed"])await cp(join(root,target,"first",route),join(dir,route),{recursive: true,errorOnExist: true,force: false});
}
	return observed;
	});
	await writeFile(stage?join(scratch,"producer.json"):destination,canonicalJson({candidate,verifier,hosted,...observed}),{flag: "wx"});
	if(stage)
	{await mkdir(destination);await rename(scratch,destination);}
}finally
{if(stage)await rm(scratch,{recursive: true,force: true});}
console.log("Authenticated six installed iterator positions, including the restored-prefix controls");
