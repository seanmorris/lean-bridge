/** @file Authenticate the separate field-only recovery and compare all seven installed hosts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portableExchangeHosts,portableRustSource} from "./lib/candidate-portable-exchange.mjs";
import {portableFieldFiles} from "./lib/candidate-portable-fields.mjs";
import {checkExchangeParity,pinnedExchangeObservation,portableBaseObservation} from "./lib/successor-exchange-observations.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {portableExchangeProducer,portableFieldRepair,restoredPortableFields} from "./lib/successor-portable-exchange.mjs";
import {portableResumeInput} from "./lib/successor-portable-resume.mjs";

const [runId,jobId,dest,...rest]=process.argv.slice(2),run=Number(runId),job=Number(jobId);
assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0)&&dest&&!rest.length);
const json=async path=>{const b=await readFile(path),o=JSON.parse(b);assert.equal(b.toString(),canonicalJson(o));return o;};
const nested=file=>new URL("../docs/evidence/successor-c601940/"+file,import.meta.url);
const parent=await json(nested("portable-exchange-base-hosted.json")),base=portableBaseObservation(parent);
const managed=pinnedExchangeObservation("managed",await json(nested("managed-exchange-hosted.json")));
const input=portableResumeInput(parent,portableFieldRepair),digest=sha256(canonicalJson(input));
const blob=(rev,p)=>execFileSync("git",["show",rev+":"+p],{cwd: new URL("../",import.meta.url),encoding: "utf8"});
const programs={},exchange={};
for(const [host,[,ext]] of Object.entries(portableExchangeHosts))
{
	programs[host]=blob(portableFieldRepair,"scripts/fixtures/candidate-portable-fields/"+portableFieldFiles[host]);
	const get=name=>{
		const p="tests/fixtures/structured-types/tariff-"+name+"."+ext,b=blob(parent.candidate,p);assert.equal(sha256(b),parent.inputs[p]);return b;
	};
	const tickets=host==="rust"?blob(portableExchangeProducer,"scripts/fixtures/candidate-ticket-exchange.rs"):get("ticket-application");
	if(host==="rust")assert.equal(sha256(tickets),portableRustSource);
	exchange[host]={application: get("application-function"),observer: get("incoming-observer"),tickets};
}
if(dest==="--preflight")
{console.log("Matched the original exchange callers, managed results and pinned recovery programs");process.exit(0);}
const lane={artifactProduct: parent.candidate,verifier: portableFieldRepair,workflow: "successor-portable-fields.yml",tag: "unified-portable-fields",only: "portable-fields",artifactPrefix: "",run,job,requireSuccess: true,maxMiB: 4,title: "Relocate the retained wheel gem and crate without rebuilding Lean",setup: ["Check out verifier and exact exchange receipt","Check out original downstream helpers","Prepare only the original downstream runtimes","Restore the original authenticated handoffs and Cargo dependency set"],execution: "Install and move all three field applications",uploadStep: "Retain the three relocated caller reports"};
const {a,log,events}=singleSuccessorUpload(lane),hash=o=>sha256(canonicalJson(o)),once=s=>assert.equal(events.filter(l=>l===s).length,1,s);
for(const key of ["ordinary","reviewed","vendor"])
{const p=parent.pins[key];once("Restored original "+key+" "+p.upload+" "+p.digest);}
once("Restored field packages "+digest);
const verified=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await json(join(root,"field-input.json")),input);const reports={};
	for(const host of Object.keys(portableExchangeHosts))
	{
		const r=await json(join(root,host,"report.json"));reports[host]=r;once(host+" fields report "+hash(r));
		for(const route of ["ordinary","reviewed"])
		{
			once(route+"/"+host+" original receipt "+parent.packed[route].receipt);once(route+"/"+host+" relocated fields "+hash(r.rows[route]));
		}
	}
	assert.deepEqual(await nativeArtifactPaths(root),["field-input.json","python/report.json","ruby/report.json","rust/report.json"]);
	const checked=restoredPortableFields(parent,reports,programs,exchange);
	checkExchangeParity(managed,{family: "portable",source: parent.packed.ordinary.source,contract: parent.packed.ordinary.contract,output: checked.commonOutput});
	const old=new Set(base);assert.ok(base.every(id=>checked.positions.includes(id)));
	const added=checked.positions.filter(id=>!old.has(id));assert.equal(added.length,18);
	return {reports,...checked,added};
});
const result={schemaVersion: 1,scope: "restored-successor-portable-fields",product: parent.candidate,verifier: portableFieldRepair,parent: input.parent,input: digest,hosted: {run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},...verified};
await writeFile(dest,canonicalJson(result),{flag: "wx"});console.log("Verified independent portable field calls against four managed hosts "+hash(result));
