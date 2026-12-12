/** @file Reinstall the exact uploaded JS and TS packages and verify all three browser profiles against the original run. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fieldPackages,successorNpmProduct as product} from "./lib/candidate-npm-corpus.mjs";
import {npmExchangeOriginal} from "./lib/successor-npm-exchange-origin.mjs";
import {npmFieldLane} from "./lib/successor-npm-field-origin.mjs";
import {namedFieldPositions} from "./lib/successor-npm-field-positions.mjs";
import {inspectNpmFieldSuite,npmFieldInputs} from "./lib/successor-npm-fields.mjs";

const [pkg,runId,jobId,checkout,out,saved,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length,"Expected SUITE RUN JOB CLEAN_PRODUCT_CHECKOUT NEW_RECEIPT [ORIGINAL_ZIP]");
const run=Number(runId),id=Number(jobId),lane=npmFieldLane(pkg,run,id),cwd=await realpath(checkout);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await npmFieldInputs(pkg,blob),lock=JSON.parse(blob("package-lock.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
if(out==="--preflight")
{console.log("Verified "+pkg+" field inputs for "+lane.verifier);process.exit(0);}
const siblings=Object.keys(fieldPackages).map(p=>npmFieldLane(p,run,id));
const {a,log,events,job}=npmExchangeOriginal(lane,siblings),dest=resolve(out);
const once=s=>assert.equal(events.filter(v=>v===s).length,1,s);
for(const pass of ["first","second"])once(pkg+" "+pass+" started");
await withBoundedCandidateArchive(a,saved,lane.maxMiB,async folder=>{
	const raw=await readFile(join(folder,"by-name.json")),hosted=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(hosted));once(pkg+" named fields "+sha256(raw));
	const checked=await inspectNpmFieldSuite({folder,pkg,load,lock,inputs,verifier: lane.verifier},hosted);
	clean();const origin={run,job: id,attempt: 1,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const record={scope: "replayed-successor-installed-npm-fields",suite: pkg,product,verifier: lane.verifier,hosted: origin,log: sha256(log),checked};
	namedFieldPositions(record);const receipt=canonicalJson(record);
	await writeFile(dest,receipt,{flag: "wx"});console.log(pkg+" verified successor field positions: "+checked.positions.length+"; receipt "+sha256(receipt));
});
