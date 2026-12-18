/** @file Stage the four authenticated C/C++ and Wasmtime handoffs for independent downstream installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {defaultsUploadSpec,proofSdkUploadSpec,replayDefaultsUpload} from "./lib/successor-native-defaults-upload.mjs";
import {checkSignatureCaptures,signatureControl} from "./lib/repaired-signature-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [mode,family,dest,saved,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&dest&&!extra.length);
const old=await signatureControl(family),proof=family==="direct-proof-erasure",spec=proof?proofSdkUploadSpec:defaultsUploadSpec,repo=fileURLToPath(new URL("..",import.meta.url));
const readGit=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]),hash=o=>sha256(canonicalJson(o));
/**
 * Load the original signature installation control.
 */
function original()
{
	if(!repair)return singleSuccessorUpload(spec.lane);
	const api=p=>JSON.parse(corpusApi(p)),verifier="cff98c930313f69936d89a811767d386046ab639",run=api("runs/49057311340"),job=singleAttemptJob(api,run);
	assert.equal(job.id,150900417436);const suite=proof?"native-proof-sdk":"native-defaults";
	const lane={...spec.lane
		, run: run.id
		, job: job.id
		, verifier
		, only: suite
		, tag: "repaired-native-signatures"
		, artifactPrefix: "repaired-"
		, artifactProduct: workshopPackageProduct
		, workflow: "repaired-native-signatures.yml"
		, title: "Installed optional parameters and proof-erased signatures"
		, requireSuccess: false
		, independentSuite: true
		, setup: ["Check out verifier","Check out immutable product","Match the public callers and install the pinned toolchains"]
		, execution: proof?"Build and install proof erasure twice on both author routes":"Build and install optional parameters twice on both author routes"
		, uploadStep: proof?"Retain the proof-erased signatures and exact SDKs":"Retain the optional signatures and exact SDKs"};
	const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(list.artifacts.length,list.total_count);assert.ok(list.total_count>=1&&list.total_count<=2);
	const matches=list.artifacts.filter(a=>a.name==="repaired-"+suite+"-"+workshopPackageProduct+"-"+verifier);assert.equal(matches.length,1);const a=api("artifacts/"+matches[0].id);
	checkInstalledSuiteOrigin(lane,suite,run,job,a);assert.equal(job.runner_group_name,"GitHub Actions");
	const step=n=>job.steps.find(s=>s.name===n).number;
	assert.ok(lane.setup.every(n=>step(n)<step(lane.execution))&&step(lane.execution)<step(lane.uploadStep));
	assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
	const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkUploadEvent(events,a);return {a,log,events,run,job};
}
const {a,log,events,run,job}=original(),hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
if(!repair)assert.deepEqual(hosted,old.hosted);
/**
 * Reconstruct the signature installation trials and their test results.
 *
 * @param root - Root directory for this isolated replay.
 */
async function reconstruct(root)
{
	const rows=[],captures=[],tests={},taps={},order=[];
	assert.deepEqual((await readdir(root)).sort(),["comparison.json","native","wit"]);
	for(const kind of ["native","wit"])
	{
		const dir=join(root,kind);assert.deepEqual((await readdir(dir)).sort(),["ordinary","ordinary-builds","ordinary.tap","reviewed","reviewed-builds","reviewed.tap"]);
		tests[kind]=sha256(readGit(workshopPackageProduct,"tests/"+family+"-"+kind+"-installed.test.mjs"));assert.equal(tests[kind],old.tests[kind]);
		for(const route of ["ordinary","reviewed"])
		{
			const at=join(dir,route),rr=await spec.inspect(at,kind,route,workshopPackageProduct),where=at+"-builds";rows.push(...rr);
			assert.deepEqual((await readdir(where)).sort(),["0.json","1.json"]);const builds=[];
			for(const i of [0,1])
			{
				const b=await readFile(join(where,i+".json")),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));
				assert.equal(v.config,sha256(await readFile(join(at,"build-"+i,"configuration.json"))));
				const model=JSON.parse(await readFile(join(at,"build-"+i,"model.json")));assert.equal(v.review,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null);
				builds.push(v);
			}
			taps[kind+"/"+route]=sha256(await readFile(at+".tap"));captures.push({kind,route,builds});
			order.push(family+" "+kind+" "+route+" started "+tests[kind],family+" "+kind+" "+route+" verified "+hash({rows: rr,builds}));
		}
	}
	const c={family,product: workshopPackageProduct,verifier: run.head_sha,tests,taps,rows,captures,captureHash: checkSignatureCaptures(captures,rows,old)},bytes=await readFile(join(root,"comparison.json"));
	assert.equal(bytes.toString(),canonicalJson(c));order.push(family+" paired "+sha256(bytes));
	assert.deepEqual(events.filter(e=>e.startsWith(family+" ")&&!e.includes("--preflight")&&!e.includes("no builds claimed")),order);
	return {...c,hosted,comparison: sha256(bytes)};
}
const out=resolve(dest),temp=await mkdtemp(join(dirname(out),".signature-stage-"));
try
{
	await withBoundedCandidateArchive(a,saved&&resolve(saved),spec.lane.maxMiB,async root=>{
		let certificate;if(repair)certificate=await reconstruct(root);else
{
			const checked=await replayDefaultsUpload(root,events,readGit,spec);certificate={scope: spec.scope,hosted,...checked};assert.deepEqual(certificate,old);
}
		for(const kind of ["native","wit"])for(const route of ["ordinary","reviewed"])
{
			const src=join(root,kind,route,"handoff"),to=join(temp,kind+"-"+route);await mkdir(to);await cp(src,join(to,"handoff"),{recursive: true,force: false,errorOnExist: true});
}
		await writeFile(join(temp,"producer.json"),canonicalJson(certificate),{flag: "wx"});
	});await mkdir(out);await rename(temp,out);
}finally
{await rm(temp,{recursive: true,force: true});}
console.log("Staged",mode,family,"from",run.id,"upload",a.id);
