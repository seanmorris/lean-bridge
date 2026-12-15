/** @file Join a separate public-client job to its original paired publisher, models and actual Maven artifacts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {readJvmWorkerHandoff} from "./lib/candidate-jvm-worker-evidence.mjs";
import {checkWorkerDeliveryTrial,programs,workerDeliverySources,workerDeliverySites,workerDonor,workerReview} from "./lib/candidate-jvm-worker-delivery.mjs";
import {deriveJvmCursors,jvmCursorPackage,jvmCursorSources} from "./lib/candidate-jvm-worker-cursors.mjs";
const [frozen,out,option,...rest]=process.argv.slice(2);assert.ok(frozen&&out&&!rest.length&&(option===undefined||option==="--async-iterator"));
const root=dirname(dirname(fileURLToPath(import.meta.url))),cwd=await realpath(frozen),git=(cwd,...args)=>execFileSync("git",args,{cwd});
assert.equal(git(cwd,"rev-parse","HEAD").toString().trim(),candidate);
const verifier="56a2c97488d812894ce8435fe71880eaddc0ae92",id=48272087269,jobId=148192240287,title="Installed Java and Kotlin worker delivery",tag="jvm-worker-delivery";
const hash=v=>sha256(canonicalJson(v)),read=p=>readFile(join(root,"docs/evidence/candidate-226b7fe8",p+".json")),api=p=>JSON.parse(corpusApi(p));
const donorBytes=await read("jvm-workers");assert.equal(sha256(donorBytes),workerDonor);const donor=JSON.parse(donorBytes);
const inputs=await workerDeliverySources(cwd,root,donor);
const cursorSources=option&&jvmCursorSources(file=>git(cwd,"show",candidate+":tests/fixtures/jvm-host-workers/"+file)),cursorPackages={};
for(const {file,source} of Object.values(programs))
{
	const b=source==="candidate"?git(cwd,"show",candidate+":tests/fixtures/jvm-host-workers/"+file):git(root,"show",verifier+":tests/fixtures/candidate-jvm-worker-delivery/"+file);
	assert.equal(sha256(b),inputs[file]);
}
const run=api("runs/"+id),job=singleAttemptJob(api,run);assert.equal(job.id,jobId);
const list=api("runs/"+id+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[1,1]);
const a=api("artifacts/"+list.artifacts[0].id),log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
checkInstalledSuiteOrigin({
	run: id
	, job: jobId
	, only: tag
	, tag
	, verifier
	, title
	, workflow: "candidate-jvm-worker-delivery.yml"
	, requireSuccess: true
	, maxMiB: 2
	, setup: ["Check out the verifier and authenticated package identities","Check out the immutable downstream clients","Prepare the pinned Kotlin compiler and empty component feed"]
	, execution: "Install the original Maven archives and execute the source-free applications"
	, uploadStep: "Retain the installed Maven worker observations"},tag,run,job,a);checkUploadEvent(events,a);
const report=await withBoundedCandidateArchive(a,null,2,async dir=>{
	assert.deepEqual(await readdir(dir),["worker-delivery.json"]);const b=await readFile(join(dir,"worker-delivery.json")),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;
});
assert.deepEqual([report.schemaVersion,report.candidate,report.verifier,report.donor,report.inputs],[1,candidate,verifier,workerDonor,inputs]);
assert.match(report.tools.java,/22\.0\.2/u);assert.equal(report.tools.javac,"javac 22.0.2");assert.deepEqual(report.tools.modules,["java.base@22.0.2","jdk.unsupported@22.0.2"]);assert.match(report.tools.compiler,/^[0-9a-f]{64}$/u);
const routes=["ordinary","reviewed"],lines=[],archives={};for(const map of [report.sites,report.groups])assert.deepEqual(Object.keys(map).sort(),routes);
for(const route of [...routes,"peer"])
{
	const p=donor.hosted.uploads[route],a=api("artifacts/"+p.id);assert.deepEqual([a.id,a.size_in_bytes,a.digest,a.workflow_run.id,a.expired],[p.id,p.bytes,p.digest,donor.hosted.run,false]);
	await withBoundedCandidateArchive(a,null,160,async dir=>{
		const inspect=option&&route!=="peer"?(x=>{cursorPackages[route]=jvmCursorPackage(x);}):undefined;
		const pack=await readJvmWorkerHandoff(dir,route,inspect);assert.deepEqual(pack,donor.packs[route]);archives[route]={receipt: pack.receipt,artifacts: pack.artifacts};
		if(route!=="peer")
{const ir=await readFile(join(dir,"binding-ir.json"));assert.equal(sha256(ir),workerReview);assert.deepEqual(workerDeliverySites(JSON.parse(ir)),report.sites[route]);}
	});
	if(route==="peer")continue;const pair=report.groups[route];assert.deepEqual(pair.map(v=>v.pass),["first","second"]);assert.deepEqual(pair[0].semantic,pair[1].semantic);
	for(const t of pair)lines.push(route+"/"+t.pass+" verified relocated JVM delivery "+checkWorkerDeliveryTrial(t,t.pass,donor.packs,route));
}
lines.push("Verified installed JVM worker delivery "+hash(report));assert.deepEqual(events.filter(l=>/^(?:(ordinary|reviewed)\/(first|second) verified relocated JVM delivery |Verified installed JVM worker delivery )/u.test(l)),lines);
const data={schemaVersion: 1,scope: "installed-jvm-worker-delivery",candidate,verifier,report,archives,comparison: hash(report),log: sha256(log),hosted: {run: id,job: jobId,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest}};
const result=option?deriveJvmCursors(data,donor,cursorPackages,cursorSources):data;
await writeFile(resolve(out),canonicalJson(result),{flag: "wx"});console.log("Verified JVM "+(option?"async iterator":"delivery")+" receipt "+hash(result));
