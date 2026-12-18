/** @file Verify six original NuGet handoffs plus the raw TAP and Actions upload records, without compiling Lean or C#. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRepairedClrWorkerBuilds} from "./lib/repaired-clr-worker-builds.mjs";
import {clrDeliverySites} from "./lib/candidate-clr-worker-delivery.mjs";
import {clrCursorPackage} from "./lib/candidate-clr-worker-cursors.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {clrWorkerSourceWitness} from "./lib/candidate-clr-worker-witness.mjs";
import {clrWorkerArchive} from "./lib/candidate-clr-worker-archive.mjs";
import {workerLane,repairedWorkerLane,clrRoutes,clrPasses,clrWorkerTap,checkClrWorkerControl,clrWorkerEvents} from "./lib/candidate-clr-worker-replay.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const candidate=repair?workshopPackageProduct:corpusCandidate,lane=repair?repairedWorkerLane:workerLane,kept=repair?["first"]:clrPasses;
const [checkout,file,...rest]=args;assert.ok(checkout&&file&&!rest.length,"Expected an immutable checkout and a new compact evidence filename");
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const inputs=clrWorkerSourceWitness(p=>git("show",candidate+":"+p),repair),keys=["control",...kept.flatMap(p=>clrRoutes.map(r=>p+"-"+r))];
const {uploads,pins,events,log}=namedCandidateUploads(lane,keys,key=>"Retain "+key.replace("-"," ")+" CLR worker evidence");
const {control,passes,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const control=await readTrialJson(join(root,"control.json")),passes={};
	assert.deepEqual(await nativeArtifactPaths(root),["control.json",...clrPasses.flatMap(p=>[p+"/run.tap",p+"/trial.json",...repair?clrRoutes.map(r=>p+"/"+r+".json"):[]])].sort());
	for(const p of clrPasses)
{
		passes[p]=await readTrialJson(join(root,p,"trial.json"));clrWorkerTap(await readFile(join(root,p,"run.tap")),passes[p]);
		if(repair)for(const r of clrRoutes)assert.deepEqual(await readTrialJson(join(root,p,r+".json")),passes[p].captures[r]);
}
	const comparison=checkClrWorkerControl(control,passes,inputs,repair);
	if(repair)checkRepairedClrWorkerBuilds(JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/clr-workers.json",import.meta.url))),passes);
	assert.deepEqual(events.filter(l=>/^(?:(?:first|second)(?:: building ordinary, peer and reviewed NuGet packages| verified original CLR workers )|Verified both original CLR worker builds )/u.test(l)),clrWorkerEvents(control.passes,comparison));
	return {control,passes,comparison};
});
for(const pass of kept)for(const route of clrRoutes)
{
	const key=pass+"-"+route;
	await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
		const p=await clrWorkerArchive(root,route,repair&&route!=="peer"?box=>{
			assert.deepEqual({delivery: clrDeliverySites(box.api),cursor: clrCursorPackage(box)},passes[pass].contracts[route]);
		}:undefined);assert.deepEqual(await nativeArtifactPaths(root),["binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256",p.archive.path].sort());
		assert.deepEqual(passes[pass].packs[route],p);console.log("Replayed "+key+" original CLR package "+p.archive.sha256);
	});
}
const raw=canonicalJson({schemaVersion: 1,scope: repair?"repaired-clr-worker-cold-builds":"installed-clr-worker-identity",candidate,verifier: lane.verifier,comparison,control,passes,hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins},log: sha256(log)});
await writeFile(file,raw,{flag: "wx"});console.log("Verified CLR worker receipt "+sha256(raw));
