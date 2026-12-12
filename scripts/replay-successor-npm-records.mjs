/** @file Authenticate the original selected release, independently reinstall its applications, then derive positions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedCheckedRecordNpmRoutes} from "../tests/helpers/nested-checked-record-npm-fixture.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {successorNpmProduct as candidate} from "./lib/candidate-npm-corpus.mjs";
import {openRetainedNpmSuite} from "./lib/retained-npm-suite.mjs";
import {inspectNamedDirectProof,namedDirectProofInputs} from "./lib/successor-npm-direct-proof-clients.mjs";
import {inspectNamedNestedClients,namedNestedInputs} from "./lib/successor-npm-nested-clients.mjs";
import {recordLane,recordProducer as verifier,recordSuites} from "./lib/successor-npm-record-origin.mjs";
import {installedRecordRows} from "./lib/successor-npm-record-positions.mjs";

const args=process.argv.slice(2),early=args[0]==="--after-upload";
const [suite,runId,jobId,checkout,out,saved,...extra]=early?args.slice(1):args;assert.ok(out&&!extra.length);
const run=Number(runId),id=Number(jobId),lane=recordLane(suite,run,id),nested=suite==="nested-records",cwd=await realpath(checkout);
assert.deepEqual([run,id],[48952548856,150562959123]);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await (nested?namedNestedInputs:namedDirectProofInputs)(blob),lock=JSON.parse(blob("package-lock.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
if(out==="--preflight")
{console.log("Verified "+suite+" product and caller sources for "+verifier);process.exit(0);}
const {a,finish}=openRetainedNpmSuite(lane,recordSuites.map(s=>recordLane(s,run,id)),early);
const {checked,keys,publicHash}=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async folder=>{
	assert.deepEqual((await readdir(folder)).sort(),(nested?["by-name.json","records",...nestedCheckedRecordNpmRoutes]:["by-name.json","ordinary","reviewed"]).sort());
	const raw=await readFile(join(folder,"by-name.json")),hosted=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(hosted));
	const checked=await (nested?inspectNamedNestedClients:inspectNamedDirectProof)({cwd,folder,candidate,verifier,inputs,load,lock,hosted});
	return {checked,keys: installedRecordRows(suite,checked),publicHash: sha256(raw)};
});
const {log,events,job}=await finish(),once=s=>assert.equal(events.filter(e=>e===s).length,1,s);
once(suite+" named installations "+publicHash);once(suite+" validated "+keys.length+" public positions");clean();
const origin={run,job: id,attempt: 1,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const receipt=canonicalJson({scope: "successor-installed-npm-record-contract",suite,candidate,verifier,log: sha256(log),hosted: origin,checked});
await writeFile(resolve(out),receipt,{flag: "wx"});console.log(suite+" verified "+keys.length+" installed positions: "+sha256(receipt));
