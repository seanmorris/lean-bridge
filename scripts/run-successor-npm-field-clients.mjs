/** @file Execute the named JS and TS field callers from a clean product and a separately authenticated verifier. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {frozenFieldVerifier,inspectNpmFieldSuite,npmFieldInputs} from "./lib/successor-npm-fields.mjs";
import {installedFieldRows} from "./lib/successor-npm-field-positions.mjs";

const [checkout,pkg,dest,mode="--successor",...extra]=process.argv.slice(2);
assert.ok(checkout&&pkg&&dest&&["--successor","--repair"].includes(mode)&&!extra.length);
const repair=mode==="--repair",product=repair?workshopPackageProduct:successorNpmProduct;if(repair)assert.notEqual(dest,"--frozen-control");
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const blob=p=>git("show",product+":"+p),inputs=await npmFieldInputs(pkg,blob);
const load=p=>import(pathToFileURL(join(cwd,p)).href),lock=JSON.parse(blob("package-lock.json"));
if(dest==="--preflight")
{console.log(pkg+" verified author, JS and typed public field sources");process.exit(0);}
if(dest==="--frozen-control")
{
	const archive={id: 16144842395,size_in_bytes: 34185673,digest: "sha256:42e14ac89314abb07629def14f010f1fc440a5444eb7eac26daa4f7089364c50"};
	await withBoundedCandidateArchive(archive,null,96,async folder=>{
		const r=await inspectNpmFieldSuite({folder,pkg,load,lock,inputs,verifier: frozenFieldVerifier,frozen: true});clean();
		console.log(pkg+" frozen control: "+installedFieldRows(pkg,r).length+" positions, zero successor evidence");
	});
}
else
{
	const folder=await realpath(dest),verifier=process.env.GITHUB_SHA;
	const r=await inspectNpmFieldSuite({folder,pkg,load,lock,inputs,verifier,repair});clean();
	const bytes=canonicalJson(r);await writeFile(join(folder,"by-name.json"),bytes,{flag: "wx"});
	console.log(pkg+" named fields "+sha256(bytes));
}
