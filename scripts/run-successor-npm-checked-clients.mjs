/** @file Run the public-name callback clients; historical controls never write a successor receipt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {npmCheckedVerifier} from "./lib/candidate-npm-contract-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {namedCallbackInputs,checkNamedCallbackClients} from "./lib/successor-npm-checked-clients.mjs";

import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,suite,dest,mode,...rest]=process.argv.slice(2);assert.ok(dest&&!rest.length&&[undefined,"--successor","--repair"].includes(mode));
const product=mode==="--repair"?workshopPackageProduct:successorNpmProduct;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",product+":"+p);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const inputs=await namedCallbackInputs(suite,blob),lock=JSON.parse(blob("package-lock.json")),load=p=>import(pathToFileURL(join(cwd,p)).href);
if(dest==="--preflight")
{console.log(suite+" original Lean, JS and independent strict TS sources verified");process.exit(0);}
const control=["--node-control","--browser-control"].includes(dest);
const inspect=async folder=>{
	const raw=await readFile(join(folder,"comparison.json")),comparison=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(comparison));
	assert.deepEqual([comparison.candidate,comparison.suite,comparison.verifier],[control?corpusCandidate:product,suite,control?npmCheckedVerifier:process.env.GITHUB_SHA]);
	const r=await checkNamedCallbackClients({folder,inputs,lock,load,comparison,nodeOnly: dest==="--node-control"});clean();
	if(control)
	{
		if(dest==="--browser-control")
		{
			const {installedCallbackRows}=await import("./lib/successor-npm-checked-positions.mjs");
			console.log("Validated "+installedCallbackRows(comparison,r).length+" historical control positions");
		}
		console.log(suite+" historical stock install exercised on both routes; zero successor evidence");return;
	}
	const bytes=canonicalJson(r);await writeFile(join(folder,"named-callbacks.json"),bytes,{flag: "wx"});
	console.log(suite+" stock callback deployments "+sha256(bytes));
};
if(control)
{
	const [id,size_in_bytes,digest]=suite==="callback-subtype"?[16187233696,6824716,"sha256:45b1e492528c35ea07ac0f0162bb0e0b95b3838be41d58fa682d7af2f322aea6"]:[16187269108,6841112,"sha256:cfd5ca42f35b148387addbea7fa8c4a53e93181a619f0dd62372d7ec74731f59"];
	await withBoundedCandidateArchive({id,size_in_bytes,digest},null,100,inspect);
}
else await inspect(await realpath(dest));
