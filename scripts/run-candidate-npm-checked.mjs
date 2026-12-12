/** @file Run original npm checks in fresh directories and retain both author routes for independent replay. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access,mkdir,realpath,rename,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate,successorNpmProduct } from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import { npmCheckedSuites,inspectNpmChecked } from "./lib/candidate-npm-checked.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,dest,suite,...rest]=successor?args.slice(1):args;assert.ok(Object.hasOwn(npmCheckedSuites,suite) && !rest.length);
const cwd=await realpath(checkout),out=resolve(dest),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...xs)=>execFileSync("git",xs,{cwd}).toString().trim(),clean=()=>{assert.equal(git("rev-parse","HEAD"),candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
await mkdir(out,{recursive: true});const src=join(cwd,"build",suite+"-browser-ci");
for(const pass of ["first","second"])
{
	await assert.rejects(access(src),{code: "ENOENT"});await assert.rejects(access(join(out,pass)),{code: "ENOENT"});
	const args=["scripts/run-"+suite+"-browser-ci.sh",join(cwd,"build/lean-link-spike/lazy")];
	console.log(suite+" "+pass+" started");
	try
	{execFileSync("bash",args,{cwd,stdio: "inherit"});}
	finally
	{await rename(src,join(out,pass)).catch(e=>{if(e.code!=="ENOENT") throw e;});}
	clean();
}
const receipt=canonicalJson({candidate,verifier,suite,...await inspectNpmChecked(cwd,out,suite,candidate)});clean();
await writeFile(join(out,"comparison.json"),receipt,{flag: "wx"});console.log(suite+" checked: "+sha256(receipt));
