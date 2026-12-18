/** @file Authenticate installed-only field client uploads from a different job than their release producer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkUploadEvent,singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkInstalledSuiteOrigin} from "./lib/candidate-installed-origin.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {checkManagedFieldReport,fieldConsumers as managedConsumers,fieldFiles as managedFiles,fieldOrigin as managedOrigin,managedDonorDigest,managedFieldSites} from "./lib/candidate-managed-fields.mjs";
import {checkPortableFieldReport,portableDonorDigest,portableFieldFiles,portableFieldOrigin,portableFieldSites} from "./lib/candidate-portable-fields.mjs";

const [dest,mode,...extra]=process.argv.slice(2);assert.ok(dest && !extra.length && (mode===undefined || mode==="--portable"));
const portable=mode==="--portable",kind=portable?"portable":"managed",tag=kind+"-fields",read=name=>readFile(new URL("../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
const donorBytes=await read(kind+"-exchange"),donor=JSON.parse(donorBytes),donorDigest=portable?portableDonorDigest:managedDonorDigest,reference=portable?JSON.parse(await read("managed-fields")):null;
const fieldOrigin=portable?portableFieldOrigin:managedOrigin,fieldFiles=portable?portableFieldFiles:managedFiles,fieldConsumers=portable?fieldFiles:managedConsumers,sites=portable?portableFieldSites:managedFieldSites;
assert.equal(sha256(donorBytes),donorDigest);const programs={},positions={},hash=o=>sha256(canonicalJson(o));
for(const [host,name] of Object.entries(fieldFiles))
{
	const text=execFileSync("git",["show",fieldOrigin.verifier+":scripts/fixtures/candidate-"+tag+"/"+name],{encoding: "utf8"});
	programs[host]=sha256(text);positions[host]=sites(host,text);
}
if(dest==="--preflight")
{console.log("Checked "+Object.keys(programs).length+" public caller sources against the pinned "+kind+" release");process.exit(0);}
const api=s=>JSON.parse(corpusApi(s)),run=api("runs/"+fieldOrigin.run),job=singleAttemptJob(api,run),list=api("runs/"+run.id+"/artifacts?per_page=100");
const log=corpusApi("jobs/"+fieldOrigin.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const once=msg=>assert.equal(events.filter(s=>s===msg).length,1,msg);
const setup=["Check out the verifier","Check out immutable installers and contracts",...(portable?["Prepare downstream wheels gems and Cargo tools","Receive original portable releases and offline Cargo inputs"]:["Prepare offline downstream package managers","Receive the two previously verified release archives"])];
const groups={},pins={},unavailable=[];for(const group of Object.keys(fieldConsumers))
{
	const suite=tag+"-"+group,name="candidate-"+suite+"-"+candidate+"-"+fieldOrigin.verifier;
	const step="Run installed "+group+(group==="jvm"?" field clients":" field client"),uploadStep="Retain "+group+" field results";
	const upload=job.steps.filter(s=>s.name===uploadStep);assert.equal(upload.length,1);
	if(upload[0].conclusion==="skipped")
	{assert.equal(job.conclusion,"failure");assert.ok(!list.artifacts.some(a=>a.name===name));unavailable.push(group);continue;}
	const matches=list.artifacts.filter(a=>a.name===name);assert.equal(matches.length,1);const a=api("artifacts/"+matches[0].id);
	const lane={...fieldOrigin,host: kind,tag,only: suite,workflow: "candidate-"+tag+".yml",title: portable?"Source-free callable fields in Python Ruby and Rust":"Source-free callable fields in Java Kotlin C# and PHP",setup: [...setup,step],execution: portable?"Require all portable installed field clients":"Require all four installed field clients",uploadStep,maxMiB: 2};
	checkInstalledSuiteOrigin(lane,suite,run,job,a);checkUploadEvent(events,a);
	assert.ok(lane.setup.every(n=>job.steps.find(s=>s.name===n).number<upload[0].number));
	const report=await withBoundedCandidateArchive(a,null,2,async root=>{
		assert.deepEqual(await readdir(root),["report.json"]);const raw=await readFile(join(root,"report.json")),report=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(report));
		if(portable) checkPortableFieldReport(report,group,donor,programs,reference);else checkManagedFieldReport(report,group,donor,programs);
		for(const [route,row] of Object.entries(report.rows))
		{
			once(route+"/"+group+" original receipt "+donor.packed[route].receipt);once(route+"/"+group+" relocated fields "+hash(row));
			if(portable) for(const [i,f] of row.floors.entries()) once(route+"/"+group+"/"+i+" install "+f.version);
		}
		once(group+" fields report "+sha256(raw));return report;
	});
	groups[group]=report;pins[group]={upload: a.id,bytes: a.size_in_bytes,digest: a.digest,report: hash(report)};
}
assert.ok(Object.keys(groups).length,"No completed installed field clients");if(!unavailable.length) assert.equal(job.conclusion,"success");
const raw=canonicalJson({schemaVersion: 1,scope: "installed-"+tag,...fieldOrigin,candidate,attempt: 1,conclusion: job.conclusion,donor: donorDigest,log: sha256(log),programs,positions,pins,groups,unavailable});
await writeFile(resolve(dest),raw,{flag: "wx"});console.log("Verified installed fields: "+Object.keys(groups).join(",")+" "+sha256(raw));
