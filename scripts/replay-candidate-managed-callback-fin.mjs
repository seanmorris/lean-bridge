/** @file Authenticate the original four-host run and open its four package sets serially. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {managedCallbackFinInputs,finHosts,finRoutes,checkManagedCallbackFinRoute} from "./lib/candidate-managed-callback-fin.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
const [checkout,runId,jobId,out,kind="fin",...rest]=process.argv.slice(2);assert.ok(checkout&&/^\d+$/u.test(runId)&&/^\d+$/u.test(jobId)&&out&&!rest.length,"Expected <frozen checkout> <run> <job> <new receipt> [fin|subtype]");
const source=await managedCallbackFinInputs(await realpath(checkout),kind),{authors,contract,callers,inputs}=source,hash=v=>sha256(canonicalJson(v)),sub=kind==="subtype",{label,title}=source.spec;
assert.equal(hash(inputs),sub?"bea84d1bfeb6177fbf71c07bb198c68ed3bc615daef883a559bb1b91d52919bd":"8fc5cecfc92a19dcaf0beef20f298bc68902629965a098a8ec2a6cfbe6783b5b");
assert.deepEqual(finRoutes.map(r=>authors[r].tree),sub?["79e9c2b3d50bcadb7aa2fcada7abfec41f131b71bae493273ca1aa1a396b6533","9c86a132516adc88b3eb428aaebae2d801384e299ea207d51f61df7617ebd410"]:["dd204ecf11c6fc68cac745b5df027e4466e4e56a581face16902e39baa19840f","d47d7532b775d4645201ec04e3656c76dd493aa4a723c06f5195d0d9727c1762"]);
const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs"),checker=await source.load("tests/helpers/callback-"+kind+"-remaining-ci.mjs");
const original=sub?[48253492183,148129395101,"81b4cc2542ad357e48e152665609d45698fdbc65"]:[48254946272,148134235791,"65793169e005bb61ee671e032877633131965f0a"];
assert.deepEqual([Number(runId),Number(jobId)],original.slice(0,2),"Wrong original hosted callback run/job");
const verifier=original[2],passes=["first","second"],keys=["control",...passes.flatMap(p=>finRoutes.map(r=>p+"-"+r))],lane={run:Number(runId),job:Number(jobId),verifier,tag:"managed-callback-"+kind,artifactPrefix:"",
	workflow:"candidate-managed-callback-fin.yml",title:"Installed checked callbacks in C#, Java, Kotlin and native PHP",setup:["Check out the verifier","Check out the immutable candidate","Install pinned tools and verify the original acceptance source",...sub?[]:["Fetch pinned third-party Maven prerequisites once"]],
	execution:"Run both independent builds and the four installed consumers",requireSuccess:true};
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+runId);assert.equal(run.head_sha,verifier,"Wrong callback-"+label+" verifier");assert.equal(run.path,".github/workflows/"+lane.workflow,"Wrong callback-"+label+" workflow");
const job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);assert.equal(job.runner_group_name,"GitHub Actions");
const list=api("runs/"+runId+"/artifacts?per_page=100");assert.deepEqual([list.total_count,list.artifacts.length],[keys.length,keys.length]);
const log=corpusApi("jobs/"+jobId+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2)),uploads={},pins={};
for(const key of keys){
	const only=lane.tag+"-"+key,[short]=list.artifacts.filter(a=>a.name===only+"-"+candidate+"-"+verifier);
	assert.ok(short,key);const a=api("artifacts/"+short.id);assert.equal(a.id,short.id);
	const uploadStep=key==="control"?"Retain the comparison, test output and Maven resolution evidence":"Retain "+key.replace("-"," ")+" installed package set";
	checkInstalledSuiteOrigin({...lane,only,uploadStep,maxMiB:key==="control"?16:220},only,run,job,a);checkUploadEvent(events,a);
	uploads[key]=a;pins[key]={upload:a.id,bytes:a.size_in_bytes,digest:a.digest};
}
const {comparison,c,trials}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const read=f=>readFile(join(root,f)),raw=await read("comparison.json"),c=JSON.parse(raw),trials={};assert.equal(raw.toString(),canonicalJson(c));
	assert.deepEqual(c,{schemaVersion:1,candidate,verifier,authors,inputs,callers,contract,trials:c.trials});assert.deepEqual(c.trials.map(t=>t.pass),passes);
	const expected=["comparison.json"],order=[];
	for(const t of c.trials){
		const pre=t.pass+"/",report=JSON.parse(await read(pre+"report.json")),tap=await read(pre+"run.tap"),retained=JSON.parse(await read(pre+"retained-packages.json"));
		assert.deepEqual(report.reports.map(r=>[r.route,r.profile]),finRoutes.flatMap(route=>finHosts.map(h=>[route,h])));
		if(sub)checker.callbackSubtypeRemainingVerification(candidate,finHosts,tap.toString(),report);else checker.checkCallbackFinRemainingReport(report,finHosts);
		checkCorpusTap(tap.toString(),title);assert.deepEqual([t.report,t.tap,t.retained],[hash(report),sha256(tap),hash(retained)]);
		assert.deepEqual(retained.routes.map(r=>r.route),finRoutes);assert.equal(retained.schemaVersion,1);
		order.push("Managed callback "+label+" "+t.pass+" started");expected.push(...["report.json","run.tap","retained-packages.json"].map(f=>pre+f));
		for(const route of finRoutes){
			const f=pre+route+"-maven.json",d=JSON.parse(await read(f));assert.equal(hash(d),t.closures[route]);assert.equal(d.archive,"maven-plugin-closure.tar.gz");expected.push(f);
			assert.ok(!Object.keys(d.files).some(p=>p.startsWith("org/leanbridge/")));
			const jvm=report.reports.filter(r=>r.route===route&&["java","kotlin"].includes(r.profile));assert.deepEqual(jvm.map(r=>r.dependencyClosureSha256),[d.sha256,d.sha256]);
			for(const [p,h] of Object.entries({"org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar":"65d12d85a3b865c160db9147851712a64b10dadd68b22eea22a95bf8a8670dca","org/jetbrains/annotations/13.0/annotations-13.0.jar":"ace2a10dc8e2d5fd34925ecac03e4988b2c0f851650c94b8cef49ba1bd111478"}))assert.equal(d.files[p].sha256,h);
			order.push(t.pass+" "+route+" checked installed "+label+" packages "+hash(t.packs[route]));
		}
		trials[t.pass]={report,retained};
	}
	assert.equal(new Set(c.trials.flatMap(t=>Object.values(t.closures))).size,1,"Third-party installations differ across author routes or builds");
	const comparison=sha256(raw);order.push("Managed callback "+label+" verified "+comparison);
	assert.deepEqual(events.filter(e=>/^Managed callback (?:Fin|Subtype) (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) checked installed (?:Fin|Subtype) packages /u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {comparison,c,trials};
});
for(const [i,pass] of passes.entries())for(const route of finRoutes){
	const key=pass+"-"+route,{report,retained}=trials[pass];await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
		const packed=await checkManagedCallbackFinRoute(root,route,report,source);assert.deepEqual(packed,c.trials[i].packs[route]);assert.deepEqual(packed,c.trials[0].packs[route]);
		const ars=Object.values(packed.packs).flatMap(p=>p.artifacts),files=["package-set-receipt.json","package-set-receipt.json.sha256",...ars.map(a=>a.path)].sort();
		assert.deepEqual(retained.routes.find(r=>r.route===route),{route,path:"evidence/"+route+"/handoff",receiptSha256:packed.receipt,archiveBytes:ars.reduce((n,a)=>n+a.bytes,0),archives:ars.length,files});
		assert.deepEqual(await nativeArtifactPaths(root),files);console.log("Checked original package set "+key+" "+packed.receipt);
	});
}
source.clean();const bytes=canonicalJson({...c,scope:sub?"installed-four-host-subtype-callbacks":"installed-four-host-bounded-callbacks",comparison,log:sha256(log),reports:Object.fromEntries(passes.map(p=>[p,trials[p].report])),hosted:{run:run.id,job:job.id,attempt:1,uploads:pins}});
await writeFile(out,bytes,{flag:"wx"});console.log("Verified both installed "+label+" callback directions: "+sha256(bytes));
