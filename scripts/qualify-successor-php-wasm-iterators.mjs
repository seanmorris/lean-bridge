/** @file Run independent PHP-Wasm producers, then test the exact named packages as a downstream app. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {priorPullsProduct,pullsProduct} from "./lib/candidate-zend-pulls-project.mjs";

const [product,output,tarball,mode,...extra]=process.argv.slice(2);
assert.ok(product && output && tarball && !extra.length && (mode===undefined||mode==="--unified"),"Expected product checkout, new output directory and original php-wasm npm tarball [--unified]");
const revision=mode?pullsProduct:priorPullsProduct,cwd=await realpath(product),out=resolve(output);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),revision);
const scripts=fileURLToPath(new URL(".",import.meta.url)),pins={revision,routes: {}};
await mkdir(out);
for(const route of ["ordinary-source","reviewed-ir"])
{
	const pair={};pins.routes[route]=pair;
	for(const pass of ["a","b"])
	{
		const dir=join(out,pass+"-"+route);await mkdir(dir);
		const log=execFileSync(process.execPath,[join(scripts,"build-candidate-zend-pulls.mjs"),cwd,dir,route,revision],
			{cwd,encoding: "utf8",stdio: ["ignore","pipe","inherit"]});
		await writeFile(join(dir,"producer.log"),log,{flag: "wx"});
		const ids=[...log.matchAll(/^([a-z-]+) verified package set: ([0-9a-f]{64})$/gmu)];
		assert.equal(ids.length,1);assert.equal(ids[0][1],route);pair[pass]=ids[0][2];
		console.log(pass,route,pair[pass]);
	}
}
const manifest=join(out,"builds.json"),bytes=canonicalJson(pins);
await writeFile(manifest,bytes,{flag: "wx"});
// Even on different package bytes, run the public callers so behavior and reproducibility get separate verdicts.
const report=join(out,"installed.json");
execFileSync(process.execPath,[join(scripts,"check-candidate-zend-pulls-install.mjs"),out,resolve(tarball),report,"--pins",manifest,sha256(bytes)],{stdio: "inherit"});
const r=JSON.parse(await readFile(report));
assert.deepEqual([r.revision,r.pins,r.verdict.status,r.verdict.changed,r.verdict.installedRuns],[revision,sha256(bytes),"passed-local-check",{},64]);
