/** @file Authenticate both producer passes, then independently install the exact npm/Composer releases. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusPhpEngine} from "./lib/successor-php-wasm-install.mjs";
import {zendSignatureInputs,zendSignaturePins} from "./lib/candidate-zend-signatures.mjs";
import {zendProducerFor,fetchZendSignatureOrigin} from "./lib/candidate-zend-signature-origin.mjs";
import {replayZendSignatureRoute} from "./lib/candidate-zend-signature-replay.mjs";
import {zendSignatureKeys} from "./lib/candidate-zend-signature-cells.mjs";
import {installStockZendSignatures} from "./lib/stock-zend-signature-clients.mjs";
import {stockZendSignatureKeys,zendSignatureControls} from "./lib/stock-zend-signature-keys.mjs";

const [mode,checkout,id,enginePath,out,...extra]=process.argv.slice(2),repair=mode==="--repair";
assert.ok((repair||mode==="--control")&&Object.hasOwn(zendSignaturePins,id)&&out&&!extra.length);
const product=repair?workshopPackageProduct:corpusCandidate,cwd=await realpath(checkout),prod=repair?{
	run: 49199824812
	, job: 151354519367
	, verifier: "e1a2050c3a60c27c5e6c9caa0eb32c2caae1e380"
	, tag: "ci/vo1224-repaired-zend-signatures/"
}:zendProducerFor(id);
const hash=v=>sha256(canonicalJson(v)),controlBytes=await readFile(new URL("../docs/evidence/candidate-226b7fe8/zend-"+id+".json",import.meta.url));
const controls=zendSignatureControls;
assert.equal(sha256(controlBytes),controls[id]);const control=JSON.parse(controlBytes);zendSignatureKeys(control,id);
const origin=fetchZendSignatureOrigin(id,prod),inputs=await zendSignatureInputs(cwd,id,product),engine=await corpusPhpEngine(enginePath);
const groups={},routes={},uploads={},roots=repair?new Set():null,blob=p=>execFileSync("git",["show",product+":"+p],{cwd});
for(const route of Object.keys(zendSignaturePins[id].trees))
{
	const a=origin.uploads[route];
	await withBoundedCandidateArchive(a,null,128,async root=>{
		const {group,records}=await replayZendSignatureRoute(root,id,route,prod.verifier,origin,inputs,roots);
		groups[route]=hash(group);uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
		const row={group,packages: records.first.packages,trials: {first: records.first.trial,second: records.second.trial}};
		const prior=control.routes[route];
		if(!repair)
{assert.deepEqual(row,prior);assert.deepEqual(uploads[route],control.hosted.uploads[route]);}
		for(const pass of ["first","second"])
{
			const t=row.trials[pass],old=prior.trials[pass];
			if(id==="defaults")assert.equal(t.release.contract.fields,old.release.contract.fields); // each compiler document was verified against its own package
			else assert.deepEqual(t.release.contract,old.release.contract);
			assert.deepEqual(t.clients["php-wasm"].rows.map(x=>[x.id,x.source,x.executions]),old.clients["php-wasm"].rows.map(x=>[x.id,x.source,x.executions]));
}
		const stock=await installStockZendSignatures({id,handoff: root+"/handoff",inputs,records,engine,blob,environment: {CHROMIUM_PATH: process.env.CHROMIUM_PATH}});
		routes[route]={...row,stock};
	});
}
assert.equal(hash(groups),origin.comparison[id]);if(repair)assert.equal(roots.size,8);else assert.equal(origin.comparison[id],control.comparison);
const result={schemaVersion: 1,scope: "independent-php-wasm-named-signature-installations",suite: id,product,verifier: prod.verifier,control: controls[id],routes,uploads,hosted: origin.hosted,comparison: origin.comparison[id],log: origin.log};
if(repair)stockZendSignatureKeys(control,result,new Set());
const raw=canonicalJson(result);
await writeFile(out,raw,{flag: "wx"});console.log("Verified independent "+id+" PHP-Wasm receipt "+sha256(raw));
