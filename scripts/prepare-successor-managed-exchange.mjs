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
import {replayPortableExchangePackages} from "./lib/candidate-portable-exchange.mjs";
import {checkFinVendor} from "./lib/candidate-language-fin-archives.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";

import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair",product=repair?workshopPackageProduct:successorNpmProduct;
const [checkout,exchange,mode,...extra]=repair?args.slice(1):args,portable=mode==="--portable";assert.ok(checkout&&exchange&&!extra.length&&(portable&&!repair||mode===undefined));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
if(exchange==="--preflight")
{console.log("Loaded the field handoff verifier and its package and vendor readers");process.exit(0);}
const base=join(exchange,"metadata"),raw=await readFile(join(base,"comparison.json"),"utf8"),c=JSON.parse(raw);
assert.equal(raw,canonicalJson(c));assert.match(process.env.GITHUB_SHA,/^[a-f0-9]{40}$/u);
assert.deepEqual([c.candidate,c.verifier],[product,process.env.GITHUB_SHA]);
const ir=await readFile(join(base,"reviewed/api.binding-ir.json"),"utf8"),contract=managedExchangeContract(JSON.parse(ir)),packed={},vendor={};
for(const route of exchangeRoutes)
{
	const pair=c.observed[route];assert.equal(pair.length,2);assert.deepEqual(pair[0],pair[1]);const [f]=pair;
	const author={route,tree: f.tree,source: f.src,reviewed: route==="reviewed"?ir:null,contract};
	const root=join(exchange,"packages",route),tools={nativeArtifactPaths,readVerifiedPackageSetReceipt};
	if(portable)
	{
		const result=await replayPortableExchangePackages(root,f,author,tools);packed[route]=result.packed;
		const dir=join(exchange,"vendor",route),description=JSON.parse(await readFile(join(dir,"dependencies.json")));
		vendor[route]=await checkFinVendor(dir,result.lock,description);
		assert.deepEqual(f.vendor,{lock: vendor[route].lock,archive: vendor[route].archive,metadata: sha256(canonicalJson(description))});
	}
	else packed[route]=await replayManagedExchangePackages(root,f,author,tools);
}
const donor=canonicalJson({scope: portable?"same-job-portable-exchange":"same-job-managed-exchange",candidate: c.candidate,verifier: c.verifier,comparison: sha256(raw),packed,...portable?{vendor}:{}});
await writeFile(join(exchange,"field-input.json"),donor,{flag: "wx"});console.log("Same-job field packages "+sha256(donor));
