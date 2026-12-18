/** @file Verify a complete pair of installed checked-callback author routes without compiling Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,stat,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkedReplayLane,portableCheckedOrigin,repairedPortableOrigin} from "./lib/candidate-checked-replay-lanes.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {replayLanguageFinRoute} from "./lib/candidate-language-fin-replay.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {reinstallPortableCheckedRoute} from "./lib/successor-portable-checked-replay.mjs";
import {portableRepairPositions} from "./lib/successor-portable-checked-positions.mjs";
import {portableChecked,readPortableCheckedReview} from "./lib/candidate-portable-checked.mjs";

const args=process.argv.slice(2),repaired=args[0]==="--successor",candidate=repaired?workshopPackageProduct:corpusCandidate;
const [checkout,suite,reviewFile,dest,...extra]=repaired?args.slice(1):args;assert.ok(checkout && Object.hasOwn(portableChecked,suite) && reviewFile && dest && !extra.length);
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),blob=(commit,path)=>git("show",commit+":"+path);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const review=await readPortableCheckedReview(suite,reviewFile),cfg=checkedReplayLane(suite,review),origin=repaired?repairedPortableOrigin:portableCheckedOrigin;
const sources={};for(const p of ["LICENSE",cfg.leanFile,"lakefile.toml","lean-toolchain","package.json"])
{const path=cfg.fixture+"/"+p;sources[path]=sha256(blob(candidate,path));}
for(const [host,ext] of [["python","py"],["ruby","rb"],["rust","rs"]])
{const p=cfg.source(host,ext),q=cfg.bounds(ext);sources[p]=sha256(blob(candidate,p));sources[q]=sha256(blob(origin.verifier,q));}
assert.equal(sha256(canonicalJson(sources)),cfg.sourceSet);
if(dest==="--preflight")
{console.log(suite+" authenticated original review "+cfg.reviewSha+" and public clients "+cfg.sourceSet);process.exit(0);}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+origin.run),job=singleAttemptJob(api,run),list=api("runs/"+origin.run+"/artifacts?per_page=100");
const log=corpusApi("jobs/"+origin.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const uploads={},routes={},tag=repaired?"unified-portable-checked":"portable-checked";if(run.conclusion==="success")assert.equal(list.total_count,4);
if(repaired)assert.equal(run.conclusion,"success");
for(const route of ["ordinary","reviewed"])
{
	const selection="portable-"+suite+"-"+route,name="candidate-"+selection+"-"+candidate+"-"+origin.verifier;
	const found=list.artifacts.filter(a=>a.name===name);assert.equal(found.length,1,"No completed "+suite+" "+route+" package upload");
	const a=api("artifacts/"+found[0].id),build="Build and install "+suite+" "+route+" twice",uploadStep="Retain "+suite+" "+route+" installed results";
	const lane={...origin,host: "portable",tag,only: selection,artifactProduct: candidate,requireSuccess: repaired,workflow: "candidate-portable-checked.yml",title: "Installed checked callbacks on two CPythons, MRI and Rust",setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Verify author inputs and install pinned Lean and Rust","Recover author inputs and validate both independent routes","Select pinned downstream tools"],execution: "Require both author routes and all portable clients",uploadStep,maxMiB: 205};
	checkInstalledSuiteOrigin(lane,selection,run,job,a);checkUploadEvent(events,a);assert.equal(a.id,found[0].id);
	const parts=job.steps.filter(s=>s.name===build);assert.equal(parts.length,1);assert.ok(["success","failure"].includes(parts[0].conclusion));
	assert.ok(lane.setup.every(n=>job.steps.find(s=>s.name===n).number<parts[0].number));assert.ok(parts[0].number<job.steps.find(s=>s.name===uploadStep).number);
	let saved=null;
	if(repaired)
	{
		assert.equal(parts[0].conclusion,"success");
		assert.deepEqual([job.runner_group_name,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],["GitHub Actions",run.head_branch,run.repository.id,run.head_repository.id]);
		if(process.env.LEAN_BRIDGE_CHECKED_ZIP_DIR)
		{
			const path=resolve(process.env.LEAN_BRIDGE_CHECKED_ZIP_DIR,a.id+".zip");
			if(await stat(path).then(()=>true,e=>{if(e.code!=="ENOENT")throw e;return false;}))saved=path;
		}
	}
	const row=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
		const facts=await replayLanguageFinRoute(root,route,blob,events,suite,review,repaired);
		if(repaired)facts.local=await reinstallPortableCheckedRoute({cwd,root,suite,reviewFile: resolve(reviewFile),row: facts});
		return facts;
	});
	if(parts[0].conclusion==="failure")assert.ok(row.unavailable.length>0);
	if(row.unavailable.length)assert.equal(run.conclusion,"failure");
	uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest,comparison: row.comparison};routes[route]=row;
}
const {ordinary,reviewed}=routes;for(const key of ["sourceTree","receipt","model"])assert.notEqual(ordinary[key],reviewed[key]);
for(const key of ["sourceSet","contract","tools","vendor"])assert.deepEqual(ordinary[key],reviewed[key]);
const qualified=Object.keys(ordinary.runs).filter(h=>Object.hasOwn(reviewed.runs,h));assert.ok(qualified.length);
assert.equal(new Set(Object.values(routes).flatMap(r=>Object.values(r.packages).map(p=>p.archive))).size,6);clean();
const record={schemaVersion: 1,candidate,scope: (repaired?"reinstalled-named-portable-":"installed-portable-")+suite,...origin,attempt: 1,conclusion: job.conclusion,donorReview: cfg.reviewSha,log: sha256(log),uploads,routes,qualified};
const raw=canonicalJson(repaired?{...record,positions: portableRepairPositions(suite,record)}:record);
await writeFile(resolve(dest),raw,{flag: "wx"});console.log("Authenticated "+suite+" "+qualified.join(",")+" "+sha256(raw));
