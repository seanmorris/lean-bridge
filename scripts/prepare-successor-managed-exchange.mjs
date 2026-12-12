/** @file Select the fresh release from this job for additional compiler-free field clients. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {managedExchangeContract} from "./lib/candidate-exchange-placements.mjs";
import {exchangeRoutes,replayManagedExchangePackages} from "./lib/candidate-managed-exchange-archive.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";

const [checkout,exchange,...extra]=process.argv.slice(2);assert.ok(checkout&&exchange&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),successorNpmProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const base=join(exchange,"metadata"),raw=await readFile(join(base,"comparison.json"),"utf8"),c=JSON.parse(raw);
assert.equal(raw,canonicalJson(c));assert.match(process.env.GITHUB_SHA,/^[a-f0-9]{40}$/u);
assert.deepEqual([c.candidate,c.verifier],[successorNpmProduct,process.env.GITHUB_SHA]);
const ir=await readFile(join(base,"reviewed/api.binding-ir.json"),"utf8"),contract=managedExchangeContract(JSON.parse(ir)),packed={};
for(const route of exchangeRoutes)
{
	const pair=c.observed[route];assert.equal(pair.length,2);assert.deepEqual(pair[0],pair[1]);const [f]=pair;
	const author={route,tree: f.tree,source: f.src,reviewed: route==="reviewed"?ir:null,contract};
	packed[route]=await replayManagedExchangePackages(join(exchange,"packages",route),f,author,{nativeArtifactPaths,readVerifiedPackageSetReceipt});
}
const donor=canonicalJson({scope: "same-job-managed-exchange",candidate: c.candidate,verifier: c.verifier,comparison: sha256(raw),packed});
await writeFile(join(exchange,"field-input.json"),donor,{flag: "wx"});console.log("Same-job field packages "+sha256(donor));
