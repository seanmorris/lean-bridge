/** @file Authenticate both direct-Fin compiler routes, then install their exact npm and Composer archives independently. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
import {zendDirectSpec,replayZendDirectRoute} from "./lib/candidate-zend-direct-fin-replay.mjs";
import {zendDirectFinInputs} from "./lib/candidate-zend-direct-fin.mjs";
import {installStockZendSignatures} from "./lib/stock-zend-signature-clients.mjs";
import {stockZendFinKeys} from "./lib/stock-zend-direct-fin-keys.mjs";
const [mode,checkout,enginePath,out,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--control")&&out&&!extra.length);
const product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?"2c193084a7da67c7c640ababb33fbee0992e04a1":zendDirectSpec.verifier;
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/zend-direct-fin.json",import.meta.url));
assert.equal(sha256(raw),"f541cca88cb7878864124e6b9580a9c3e047b980bd21c13ec1d38ad7cafd2db9");const old=JSON.parse(raw);
const routes=Object.keys(zendDirectSpec.uploads),spec=repair?{...zendDirectSpec,verifier,tag: "ci/vo1224-repaired-zend-direct-fin/",uploads: Object.fromEntries(routes.map(r=>[r,["zend-direct-fin-"+r+"-"+product+"-",128]]))}:zendDirectSpec;
const origin=fetchCandidateTrialOrigin(spec,repair?{run: 49204722654,job: 151370202382}:{run: old.hosted.run,job: old.hosted.job});
const cwd=await realpath(checkout),inputs=await zendDirectFinInputs(cwd,product),engine=await corpusPhpEngine(enginePath),roots=new Set();
const hash=v=>sha256(canonicalJson(v)),groups={},records={},uploads={},blob=(rev,path)=>execFileSync("git",["show",rev+":"+path],{cwd});
for(const route of routes)
{
	const a=origin.uploads[route];uploads[route]={id: a.id,bytes: a.size_in_bytes,zip: a.digest};
	await withBoundedCandidateArchive(a,null,128,async root=>{
		const v=await replayZendDirectRoute(root,route,origin,blob,repair?{verifier,roots}:null);
		if(!repair)
{assert.deepEqual(v,old.routes[route]);assert.deepEqual(uploads[route],old.hosted.uploads[route]);}
		groups[route]=hash(v.group);
		const builds=Object.fromEntries(v.originals.map(t=>[t.pass,{trial: t,packages: v.packages}]));
		const stock=await installStockZendSignatures({id: "direct-fin",handoff: root+"/handoff",inputs,records: builds,engine,blob: path=>blob(product,path),environment: {CHROMIUM_PATH: process.env.CHROMIUM_PATH}});
		records[route]={...v,stock};
	});
}
assert.equal(hash(groups),origin.comparison);if(repair)assert.equal(roots.size,8);else assert.equal(origin.comparison,old.comparison);
const record={product,verifier,scope: "independent-php-wasm-direct-fin-installations",parent: sha256(raw),records,uploads,hosted: origin.hosted,comparison: origin.comparison,log: origin.log},bytes=canonicalJson(record);
if(repair)stockZendFinKeys(old,record,new Set());
await writeFile(out,bytes,{flag: "wx"});console.log("Verified independent PHP-Wasm direct Fin receipt "+sha256(bytes));
