/** @file Authenticate the original selected release, independently reinstall its applications, then derive positions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedCheckedRecordNpmRoutes} from "../tests/helpers/nested-checked-record-npm-fixture.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {openRetainedNpmSuite} from "./lib/retained-npm-suite.mjs";
import {inspectNamedDirectProof,namedDirectProofInputs} from "./lib/successor-npm-direct-proof-clients.mjs";
import {inspectNamedNestedClients,namedNestedInputs} from "./lib/successor-npm-nested-clients.mjs";
import {recordLane,recordSuites} from "./lib/successor-npm-record-origin.mjs";
import {checkRecordBuildInputs} from "./lib/repaired-npm-record-inputs.mjs";
import {installedRecordRows} from "./lib/successor-npm-record-positions.mjs";

const args=process.argv.slice(2),early=args[0]==="--after-upload";if(early)args.shift();
const repair=args[0]==="--repair",control=args[0]==="--repair-controls";if(repair||control)args.shift();
const [suite,runId,jobId,checkout,out,saved,...extra]=args;assert.ok(out&&!extra.length);
const run=Number(runId),id=Number(jobId),lane=recordLane(suite,run,id,repair),{artifactProduct: candidate,verifier}=lane,nested=suite==="nested-records",cwd=await realpath(checkout);
if(!repair)assert.deepEqual([run,id],[48952548856,150562959123]);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",candidate+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),control?workshopPackageProduct:candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await (nested?namedNestedInputs:namedDirectProofInputs)(blob),lock=JSON.parse(blob("package-lock.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
const fingerprint=repair||control?checkRecordBuildInputs(suite,p=>git("rev-parse",candidate+":"+p).toString().trim()):null,independent=repair||control?{}:undefined;
if(control)assert.equal(checkRecordBuildInputs(suite,p=>git("rev-parse",workshopPackageProduct+":"+p).toString().trim()),fingerprint);
if(independent)
{
	const dir="tests/fixtures/type-corpus/consumers/browser/",apps=["plain.mjs","react.mjs","worker-main.mjs","worker.mjs"];
	assert.deepEqual((await readdir(join(cwd,dir))).sort(),apps);
	for(const name of ["tests/helpers/type-corpus-browser-build.mjs",...apps.map(n=>dir+n)])
		assert.deepEqual(await readFile(join(cwd,name)),blob(name),name);
}
if(out==="--preflight")
{console.log("Verified "+suite+" product and caller sources for "+verifier);process.exit(0);}
if(independent)
{
	const require=createRequire(new URL("../tests/helpers/type-corpus-browser.mjs",import.meta.url));
	for(const name of ["playwright","playwright-core"])assert.equal(require(name+"/package.json").version,lock.packages["node_modules/"+name].version);
}
const {a,finish}=openRetainedNpmSuite(lane,recordSuites.map(s=>recordLane(s,run,id,repair)),early);
const {checked,keys,publicHash}=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async folder=>{
	assert.deepEqual((await readdir(folder)).sort(),(nested?["by-name.json","records",...nestedCheckedRecordNpmRoutes]:["by-name.json","ordinary","reviewed"]).sort());
	const raw=await readFile(join(folder,"by-name.json")),hosted=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(hosted));
	const checked=await (nested?inspectNamedNestedClients:inspectNamedDirectProof)({cwd,folder,candidate,verifier,inputs,load,lock,hosted,independent});
	return {checked,keys: installedRecordRows(suite,checked),publicHash: sha256(raw)};
});
const {log,events,job}=await finish(),once=s=>assert.equal(events.filter(e=>e===s).length,1,s);
once(suite+" named installations "+publicHash);once(suite+" validated "+keys.length+" public positions");clean();
if(repair)assert.deepEqual(events.filter(e=>e===suite+" repaired record inputs "+fingerprint).length,2);
const origin={run,job: id,attempt: 1,conclusion: job.conclusion,suiteConclusion: "success",upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const receipt=canonicalJson({scope: control?"historical-npm-record-installs":repair?"repaired-installed-npm-record-contract":"successor-installed-npm-record-contract",suite,candidate,verifier,log: sha256(log),hosted: origin,...control?{original: publicHash}:{checked},...independent?{independent,fingerprint}:{}});
await writeFile(resolve(out),receipt,{flag: "wx"});console.log(suite+" verified "+keys.length+" installed positions: "+sha256(receipt));
