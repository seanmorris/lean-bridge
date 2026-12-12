/** @file Check all six wasm32 caller families before paying for an SDK or shared runtime build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../src/capsule/node.mjs";
import {embeddedPhpInputs,phpWasmInputDigest,phpWasmInputPins} from "./lib/repaired-php-wasm-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [product,...extra]=process.argv.slice(2);assert.ok(product&&!extra.length);const cwd=await realpath(product);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",workshopPackageProduct+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers",n+".mjs")));
for(const slug of Object.keys(phpWasmInputPins))
{
	const inputs={};for(const route of ["ordinary-source","reviewed-ir"])
	{
		const sources=await embeddedPhpInputs(slug,route,blob,helper);
		inputs[route]=Object.fromEntries(Object.entries(sources).map(([f,b])=>[f,sha256(b)]));
	}
	const test=sha256(blob("tests/php-wasm-"+slug+".test.mjs"));console.log("php-wasm-"+slug+" repaired inputs "+phpWasmInputDigest(slug,test,inputs));
}
