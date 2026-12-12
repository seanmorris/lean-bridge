/** @file Independently authenticate a checked-callback job, reopen its exact archives and repeat its public-name calls. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {successorNpmProduct as product} from "./lib/candidate-npm-corpus.mjs";
import {inspectNpmChecked,npmCheckedSuites} from "./lib/candidate-npm-checked.mjs";
import {checkNamedCallbackClients,namedCallbackInputs} from "./lib/successor-npm-checked-clients.mjs";
import {openRetainedNpmSuite} from "./lib/retained-npm-suite.mjs";
import {checkedNpmLane,checkedRegistration} from "./lib/successor-npm-checked-origin.mjs";
import {namedCallbackPositions} from "./lib/successor-npm-checked-positions.mjs";

const args=process.argv.slice(2),early=args[0]==="--after-upload";
const [suite,runId,jobId,checkout,dest,saved,...extra]=early?args.slice(1):args;assert.ok(dest && !extra.length);
const run=Number(runId),id=Number(jobId),lane=checkedNpmLane(suite,run,id),cwd=await realpath(checkout);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await namedCallbackInputs(suite,blob),load=p=>import(pathToFileURL(join(cwd,p)).href),lock=JSON.parse(blob("package-lock.json"));
if(dest==="--preflight")
{console.log(suite+": fixed-product callback inputs verified");process.exit(0);}
const {a,finish}=openRetainedNpmSuite(lane,Object.keys(npmCheckedSuites).map(s=>checkedNpmLane(s,run,id)),early);
const json=async p=>{const raw=await readFile(p),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
const {base,named,stockHash}=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async folder=>{
	assert.deepEqual((await readdir(folder)).sort(),["comparison.json","first","named-callbacks.json","second"]);
	for(const pass of ["first","second"])assert.deepEqual((await readdir(join(folder,pass))).sort(),["acceptance.tap","records","runtime-after.json","runtime-before.json","verification.json"]);
	const base=await json(join(folder,"comparison.json")),hosted=await json(join(folder,"named-callbacks.json"));
	assert.deepEqual(base,{candidate: product,verifier: lane.verifier,suite,...await inspectNpmChecked(cwd,folder,suite,product)});
	const named=await checkNamedCallbackClients({folder,comparison: base,inputs,lock,load,hosted});
	return {base,named,stockHash: sha256(canonicalJson(hosted))};
});
const {events,job,log}=await finish(),once=s=>assert.equal(events.filter(v=>v===s).length,1,s);
once(checkedRegistration);assert.ok(events.indexOf(checkedRegistration)<events.indexOf(suite+" first started"));
for(const pass of ["first","second"])once(suite+" "+pass+" started");
once(suite+" checked: "+sha256(canonicalJson(base)));once(suite+" stock callback deployments "+stockHash);
const origin={run,job: id,attempt: 1,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const record={schemaVersion: 1,scope: "successor-stock-npm-callbacks",candidate: product,verifier: lane.verifier,suite,log: sha256(log),hosted: origin,base,named};
const keys=namedCallbackPositions(record),bytes=canonicalJson(record);
clean();await writeFile(resolve(dest),bytes,{flag: "wx"});console.log(suite+" verified "+keys.length+" installed positions: "+sha256(bytes));
