/** @file Check nested records or direct proof erasure under the component's public package name. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectNamedNestedClients,namedNestedInputs} from "./lib/successor-npm-nested-clients.mjs";
import {inspectNamedDirectProof,namedDirectProofInputs} from "./lib/successor-npm-direct-proof-clients.mjs";
import {installedRecordRows} from "./lib/successor-npm-record-positions.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkRecordBuildInputs} from "./lib/repaired-npm-record-inputs.mjs";

const [checkout,suite,dest,mode="--successor",...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length&&["direct-proof","nested-records"].includes(suite)&&["--successor","--repair"].includes(mode));
const nested=suite==="nested-records",repair=mode==="--repair",product=repair?workshopPackageProduct:successorNpmProduct;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await (nested?namedNestedInputs:namedDirectProofInputs)(blob),lock=JSON.parse(blob("package-lock.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
if(repair)console.log(suite+" repaired record inputs "+checkRecordBuildInputs(suite,p=>git("rev-parse",product+":"+p).toString().trim()));
if(dest==="--preflight")
{console.log("Verified "+suite+" Lean and downstream caller sources");process.exit(0);}
const control=["--node-control","--browser-control"].includes(dest),candidate=control?corpusCandidate:product;assert.ok(!repair||!control);
const verifier=control?(nested?"0cfd303a8239a9b723e986052be21ccd69437be6":corpusCandidate):process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const inspect=async folder=>{
	const r=await (nested?inspectNamedNestedClients:inspectNamedDirectProof)({cwd,folder,candidate,verifier,inputs,load,lock,nodeOnly: dest==="--node-control"});clean();
	if(dest!=="--node-control")console.log(suite+" validated "+installedRecordRows(suite,r).length+" public positions");
	if(control)
	{console.log("Historical "+suite+" installations passed "+r.rows.length+" selections; zero successor evidence");return;}
	const bytes=canonicalJson(r);await writeFile(join(folder,"by-name.json"),bytes,{flag: "wx"});console.log(suite+" named installations "+sha256(bytes));
};
if(control)
{
	const [id,size_in_bytes,digest]=nested?[16159522581,7215204,"sha256:8b5a4ba18e4fff360e33634786090c8b3f613070286bf77856a7746e8d8c6946"]:[16147005890,3424056,"sha256:2d9db0263b6814c2c3941de30694470d7ed9201ae062852af5601a17ce4f74ff"];
	await withBoundedCandidateArchive({id,size_in_bytes,digest},null,96,inspect);
}
else await inspect(await realpath(dest));
