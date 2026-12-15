/** @file Reopen the donor archives and check the second job's resolved assembly set and public C# observations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {clrWorkerArchive} from "./lib/candidate-clr-worker-archive.mjs";
import {readClosedPackageZip} from "../tests/helpers/closed-package-zip.mjs";
import {clrDeliveryInputs,clrDeliverySites,clrDonor} from "./lib/candidate-clr-worker-delivery.mjs";
import {clrDeliveryLane as lane,checkClrDeliveryReport} from "./lib/candidate-clr-delivery-observations.mjs";
import {clrCursorPackage,clrCursorSources,deriveClrCursors} from "./lib/candidate-clr-worker-cursors.mjs";
const [checkout,target,option,...rest]=process.argv.slice(2);assert.ok(checkout&&target&&!rest.length&&(option===undefined||option==="--async-iterator"));const root=dirname(dirname(fileURLToPath(import.meta.url))),cwd=await realpath(checkout);
const git=(cwd,...args)=>execFileSync("git",args,{cwd});assert.equal(git(cwd,"rev-parse","HEAD").toString().trim(),candidate);
const raw=await readFile(join(root,"docs/evidence/candidate-226b7fe8/clr-workers.json"));assert.equal(sha256(raw),clrDonor);const donor=JSON.parse(raw);
const cursorSources=option&&clrCursorSources(f=>git(cwd,"show",candidate+":tests/fixtures/dotnet-host-workers/"+f)),cursorPackages={};
const {paths,sources}=await clrDeliveryInputs(cwd,root,donor);for(const [key,p] of Object.entries(paths))
{
	const app=key==="Delivery.cs",base=app?root:cwd;assert.equal(sha256(git(base,"show",(app?lane.verifier:candidate)+":"+p.slice(base.length+1))),sources[key]);
}
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.runner_group_name,"GitHub Actions");
const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const a=api("artifacts/"+list.artifacts[0].id),log=corpusApi("jobs/"+lane.job+"/logs");
const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
checkInstalledSuiteOrigin(lane,lane.only,run,job,a);checkUploadEvent(events,a);
const report=await withBoundedCandidateArchive(a,null,2,async dir=>{assert.deepEqual(await readdir(dir),["clr-delivery.json"]);return readTrialJson(join(dir,"clr-delivery.json"));});
const closure={};for(const pass of ["first","second"])for(const route of ["ordinary","peer","reviewed"])
{
	const pin=donor.hosted.uploads[pass+"-"+route],m=api("artifacts/"+pin.upload);
	assert.deepEqual([m.id,m.digest,m.size_in_bytes,m.workflow_run.id,m.expired],[pin.upload,pin.digest,pin.bytes,donor.hosted.run,false]);
	await withBoundedCandidateArchive(m,null,220,async dir=>{
		const inspect=option&&route!=="peer"?x=>{
			const p=clrCursorPackage(x);if(pass==="first")cursorPackages[route]=p;else assert.deepEqual(p,cursorPackages[route]);
		}:undefined;
		const p=await clrWorkerArchive(dir,route,inspect);assert.deepEqual(p,donor.passes[pass].packs[route]);
		if(route!=="peer")assert.deepEqual(clrDeliverySites(await readTrialJson(join(dir,"binding-ir.json"))),report.site[route]);
		const zip=readClosedPackageZip(await readFile(join(dir,p.archive.path))),files={};
		for(const [path,bytes] of zip)
{
			const deployed=path.startsWith("lib/net8.0/")&&path.endsWith(".dll")?basename(path):path.startsWith("runtimes/linux-x64/native/")?path:null;
			if(deployed)
{assert.ok(!Object.hasOwn(files,deployed));files[deployed]=sha256(bytes);}
}
		if(closure[route])assert.deepEqual(closure[route],files);closure[route]=files;
	});console.log("Verified original "+pass+" "+route+" CLR assembly and native dependencies");
}
const expected=checkClrDeliveryReport(report,donor,closure);
assert.deepEqual(events.filter(e=>/^(?:(?:first|second)\/(?:ordinary|reviewed)(?:: restore the exact| verified standalone CLR delivery )|Verified installed CLR delivery )/u.test(e)),expected);
const compact=canonicalJson({schemaVersion: 1,scope: "installed-clr-worker-delivery",candidate,verifier: lane.verifier,comparison: sha256(canonicalJson(report)),report,closure,log: sha256(log),hosted: {run: run.id,job: job.id,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}});
const result=option?canonicalJson(deriveClrCursors(JSON.parse(compact),donor,cursorPackages,cursorSources)):compact;
await writeFile(target,result,{flag: "wx"});console.log("Verified CLR "+(option?"async iterator":"delivery")+" receipt "+sha256(result));
