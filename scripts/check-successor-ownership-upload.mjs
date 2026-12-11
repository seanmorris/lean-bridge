/** @file Independently check the immutable ownership job and inspect its uploads without running code from them. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkSecondReceipt} from "./lib/successor-subtype-upload.mjs";
import {ownerProduct,ownerHarness,ownerOrigin,inspectOwnerBuild,verifiedOwnershipPositions} from "./lib/successor-owned-native.mjs";
import {nativePerlNewPositions} from "./lib/candidate-native-perl-pair-cells.mjs";

const [output,saved,...extra]=process.argv.slice(2);assert.ok(output&&!extra.length);
const {verifier}=ownerOrigin,selection="native-ownership",tag="unified-owned-native";
const lane={
	...ownerOrigin,tag,only: selection,artifactProduct: ownerProduct
	, artifactPrefix: ""
	, workflow: "successor-native-ownership.yml"
	, title: "C and C++ ownership from two independent package builds"
	, setup: ["Check out the verifier and frozen caller identities","Check out only the repaired test harness","Check out the immutable product","Preflight product, harness and both author routes"]
	, execution: "Build, install, move and recheck both package sets"
	, uploadStep: "Retain original callers' results and the two package manifests"
	, requireSuccess: true,maxMiB: 470
};
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
const list=api("runs/"+run.id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const [a]=list.artifacts;checkInstalledSuiteOrigin(lane,selection,run,job,a);
assert.equal(job.runner_group_name,"GitHub Actions");
assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],[run.head_branch,run.repository.id,run.repository.id]);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));checkUploadEvent(events,a);
const hash=v=>sha256(canonicalJson(v)),git=(id,p)=>execFileSync("git",["show",id+":"+p]),read=p=>git(ownerProduct,p);
const observed=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),r=JSON.parse(raw),inventory=["comparison.json"],order=[];
	assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual([r.schemaVersion,r.product,r.verifier,r.harness],[1,ownerProduct,verifier,ownerHarness]);
	const inputs={};for(const path of ["tests/owned-checked-record-native-packaging.test.mjs",...["copied-fixture-install","owned-native-relocation","pkg-config-arguments"].map(f=>"tests/helpers/"+f+".mjs")])inputs[path]=sha256(git(ownerHarness,path));
	assert.deepEqual(r.inputs,inputs);assert.notEqual(r.roots.first,r.roots.second);
	for(const pass of ["first","second"])
	{
		const dir=join(root,pass),first=join(root,"first");assert.match(r.roots[pass],/^[0-9a-f]{64}$/u);
		const actual=await inspectOwnerBuild(dir,read,first);assert.deepEqual(actual,r.results[pass]);
		inventory.push(pass+"/report.json",pass+"/run.tap");order.push("Owned native "+pass+" started "+r.roots[pass],"Owned native "+pass+" verified "+hash(actual));
		for(const [route,set] of Object.entries(actual.sets))
		{
			const hand=join("evidence",route,"handoff");for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])inventory.push(join(pass,hand,f));
			if(pass==="first")for(const archive of Object.values(set.archives))inventory.push(join(pass,hand,archive.path));
			else await checkSecondReceipt(join(first,hand),join(dir,hand),set.receipt);
		}
	}
	assert.deepEqual(r.results.first.sets,r.results.second.sets);assert.deepEqual(r.results.first.sites,r.results.second.sites);order.push("Owned native paired "+sha256(raw));
	assert.deepEqual(events.filter(s=>/^Owned native (first|second) (started|verified) |^Owned native paired /u.test(s)),order);
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());return r;
});
const hosted={run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const positions=nativePerlNewPositions("native").sort();assert.equal(positions.length,28);
const receipt={...observed,scope: "successor-stock-native-ownership",hosted,positions};verifiedOwnershipPositions(receipt);
await writeFile(output,canonicalJson(receipt),{flag: "wx"});
console.log("Verified all four ownership APIs from two independent releases; 28 deployment positions");
