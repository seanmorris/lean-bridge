/** @file Status is never install evidence. Reopen the exact ZIP, resolve only its Maven coordinate and move the compiled consumers. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./lib/evidence-comparison.mjs";
import {execFileSync} from "node:child_process";
import {lstat,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackJvmLibraries} from "./lib/candidate-callback-maven-mirror.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {replayJvmNested} from "./lib/candidate-jvm-nested-replay.mjs";
import {assertNativeFieldOrigin,jvmFieldOrigin,jvmFieldSteps} from "./lib/candidate-native-field-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {historicalNestedMaven,nestedMavenControl,nestedMavenRoutes} from "./lib/nested-maven-controls.mjs";
import {checkNestedMavenPair} from "./lib/repaired-nested-maven-builds.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {compileResolvedMavenClient} from "./lib/repaired-owned-maven-installs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nestedWordCaller,nestedWordField,nestedWordOutput} from "./lib/nested-maven-subtype-field.mjs";
const [flag,checkout,outPath,key,...options]=process.argv.slice(2),repair=flag==="--repair";
const inspect=options.at(-1)==="--inspect-only",word=options.at(-1)==="--word-field";if(inspect||word)options.pop();
if(word)assert.ok(repair&&["ordinary-full","reviewed-full"].includes(key),"Word requires a repaired input-bearing package");
assert.ok((repair||flag==="--control")&&nestedMavenRoutes.includes(key)&&(repair?options.length===2:options.length<=1),
	"Expected --control CHECKOUT OUTPUT_DIR ROUTE [ZIP] [--inspect-only] or --repair CHECKOUT OUTPUT_DIR ROUTE RUN JOB [--inspect-only]");
const out=await realpath(outPath),target=join(out,key+(word?"-word":"")+".json");if(!inspect)await assert.rejects(lstat(target),{code: "ENOENT"});
const cwd=await realpath(checkout);process.chdir(cwd);const git=(...a)=>execFileSync("git",a,{cwd});
const product=repair?workshopPackageProduct:corpusCandidate;assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const [route,...suffix]=key.split("-"),mode=suffix.join("-"),baseline=await nestedMavenControl(route,mode),ref=await historicalNestedMaven(route,mode),suite=ref.suite;
const api=p=>JSON.parse(corpusApi(p)),verifier=repair?"a1494b6fa536005f397466ef0665e14eb2a6930e":jvmFieldOrigin.verifier;
if(repair)assert.ok(options.every(x=>/^[1-9]\d*$/u.test(x)&&Number.isSafeInteger(Number(x))));
const rid=repair?Number(options[0]):jvmFieldOrigin.run,jid=repair?Number(options[1]):jvmFieldOrigin.job,run=api("runs/"+rid),job=singleAttemptJob(api,run);assert.equal(job.id,jid);
const listing=api("runs/"+rid+"/artifacts?per_page=100");assert.deepEqual([listing.total_count,listing.artifacts.length],Array(2).fill(repair?4:5));
const name="candidate-"+suite+"-"+product+"-"+verifier,matches=listing.artifacts.filter(a=>a.name===name);assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id),log=corpusApi("jobs/"+jid+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
if(!repair)
{
	assertNativeFieldOrigin(suite,run,job,a);assert.deepEqual([a.id,a.digest,a.size_in_bytes,sha256(log)],[ref.hosted.upload,ref.hosted.digest,ref.hosted.bytes,ref.log]);
}else
{
	const repo="seanmorris/lean-bridge";assert.deepEqual([run.path,run.repository.full_name,run.head_repository.full_name,run.event,run.head_branch,run.head_sha,run.conclusion,job.conclusion,job.head_sha],
		[".github/workflows/candidate-jvm-fields.yml",repo,repo,"create","ci/vo1224-repaired-jvm-nested/"+verifier,verifier,"success","success",verifier]);
	assert.ok(job.labels.includes("ubuntu-24.04"));assert.equal(job.name,"Installed Java and Kotlin scalar and checked record fields");
	for(const n of ["Check out the verifier","Check out the immutable candidate","Run actions/setup-java@v4","Install the pinned Lean, Java and Kotlin toolchains",jvmFieldSteps[suite],"Retain "+suite+" originals"])
		assert.deepEqual(job.steps.filter(s=>s.name===n).map(s=>s.conclusion),["success"]);
	assert.deepEqual([a.id,a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha],[matches[0].id,name,false,rid,verifier]);assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at)&&Date.parse(a.created_at)<=Date.parse(job.completed_at));
}
checkUploadEvent(events,a);
await withBoundedCandidateArchive(a,repair?null:options[0],256,async root=>{
	const checked=await replayJvmNested(root,suite,events,cwd,product);
	if(!repair)
{assert.deepEqual(checked,withoutEvidenceFields(ref,"schemaVersion","scope","candidate","suite","verifier","hosted","log"));}
	assert.deepEqual([checked.callers,checked.counts,checked.build,checked.runtime],[ref.callers,ref.counts,ref.build,ref.runtime]);
	let comparison=null,captures=[];if(repair)
{
		const b=await readFile(join(root,"repair-comparison.json")),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));comparison=sha256(b);
		assert.equal(events.filter(e=>e==="Verified repaired nested Maven "+route+" "+mode+" "+comparison).length,1);
		captures=await Promise.all(["first","second"].map(async p=>JSON.parse(await readFile(join(root,"captures",p+".json")))));
		assert.deepEqual([r.product,r.verifier,r.scope,r.baseline,r.captures,r.report,r.tap,r.verification],[product,verifier,"repaired-nested-maven-build-and-callers",baseline.reference,captures,checked.report,checked.tap,checked.verification]);
		checkNestedMavenPair(captures,r,baseline);
}
	if(inspect)
{console.log(key,"authenticated original archives, both builds, APIs, Java/Kotlin callers and all six runs; no stock install claimed");return;}
	const dir=join(root,"records",route,mode),handoff=join(dir,"handoff"),slug="nestedcheckedrecords",prefix="archives/"+slug+"-1.0.0.";
	const original={archiveSha256: checked.build.archives[prefix+"jar"],pomSha256: checked.build.archives[prefix+"pom"],resolvedDependencies: Object.entries(callbackJvmLibraries).map(([mavenPath,sha256])=>({mavenPath,sha256}))};
	let site=null;
	if(word)
{
		for(const [i,c] of captures.entries())
{
			const raw=await readFile(join(dir,"build-"+i+"/model.json"));assert.equal(sha256(raw),c.model);
			const current=nestedWordField(JSON.parse(raw).bindingIr);if(site)assert.deepEqual(current,site);site=current;
}
}
	const clients={};await withRepairedMavenInstaller(async install=>{
		for(const h of ["java","kotlin"])
{
			const code=await readFile(join(dir,"consumer."+(h==="java"?"java":"kt")));assert.equal(sha256(code),baseline.clients[h].source);
			const caller=word?await nestedWordCaller(h,route):code,expected=word?nestedWordOutput(route):baseline.clients[h].stdout;
			clients[h]=await install(slug,handoff,original,input=>compileResolvedMavenClient(input,h,caller,expected));console.log(key,h,"resolved by name, compiled, installed and relocated");
}
	});
	const bytes=canonicalJson({scope: word?"stock-installed-nested-maven-subtype-field":"stock-installed-nested-maven",product,verifier,route,mode,hosted: {run: rid,job: jid,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)},comparison,captures,baseline: baseline.reference,checked,clients,...word?{site}:{}});
	await writeFile(target,bytes,{flag: "wx"});console.log(key,sha256(bytes));
});
