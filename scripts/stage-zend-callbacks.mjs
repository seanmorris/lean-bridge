/** @file Authenticate and retain both full callback compiler generations before running stock package-manager consumers. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendCallbackInputs} from "./lib/candidate-zend-refined-callbacks.mjs";
import {checkFreshCallbackRecord} from "./lib/candidate-zend-callback-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {callbackSuites,callbackRoutes,originalCallbackReferences,fetchStockCallbackOrigin,callbackIndependentSpec,callbackProvenance,repairedCallbackProducer} from "./lib/stock-zend-callback-origin.mjs";
import {openOriginalCallbackRoute,openRepairedCallbackRoute} from "./lib/stock-zend-callback-packages.mjs";

const [mode,checkout,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&checkout&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),hash=v=>sha256(canonicalJson(v)),save=(file,v)=>writeFile(file,canonicalJson(v),{flag: "wx"}),product=repair?workshopPackageProduct:corpusCandidate,reference=originalCallbackReferences(),origin=fetchStockCallbackOrigin(repair),roots=new Set(),records={};await mkdir(out);await mkdir(join(out,"pool"));let independent=null;
if(!repair)
{
	const verification=reference.verification,verified=fetchCandidateTrialOrigin(callbackIndependentSpec,{run: verification.run,job: verification.job});assert.deepEqual(verified.comparison,verification.receipts);assert.equal(verified.log,verification.log);const a=verified.uploads.receipt;assert.deepEqual([a.id,a.size_in_bytes,a.digest],[verification.artifact,verification.bytes,verification.digest]);await withBoundedCandidateArchive(a,null,128,async root=>{
		const wanted=[];for(const suite of callbackSuites)
		{
			const inputs=await zendCallbackInputs(cwd,suite,product),r=reference.suites[suite],file=suite+".json";wanted.push(file);assert.deepEqual(await readFile(join(root,file)),Buffer.from(canonicalJson(r)));for(const route of callbackRoutes)for(const pass of ["first","second"])for(const row of r.routes[route].trials[pass].clients["php-wasm"].rows)wanted.push(checkFreshCallbackRecord(await readFile(join(root,[suite,route,pass,row.id].join("-")+".json")),r,suite,route,pass,row,inputs));
		}await assertTrialNames(root,wanted);
	});independent=callbackProvenance(verified);
}
for(const suite of callbackSuites)
{
	const inputs=await zendCallbackInputs(cwd,suite,product),groups={};records[suite]={};for(const route of callbackRoutes)
	{
		const a=origin.uploads[suite+"/"+route],prior=reference.suites[suite].routes[route];if(!repair)assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},reference.suites[suite].hosted.uploads[route]);records[suite][route]=await withBoundedCandidateArchive(a,null,repair?128:192,async root=>{
			const row=repair?await openRepairedCallbackRoute(root,suite,route,origin,inputs,prior,roots):await openOriginalCallbackRoute(root,suite,route,origin,inputs,prior),folder=join(out,suite,route);for(const [pass,source]of [["first",repair?join(root,"first/handoff"):join(root,"handoff")],["second",repair?join(root,"second/handoff"):join(root,"second-handoff")]])
			{
				const handoff=join(folder,pass,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(source,"package-set-receipt.json")});await mkdir(join(handoff,"packages/php-wasm/archives"),{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(source,file),join(handoff,file));for(const pkg of receipt.packages)for(const artifact of pkg.artifacts)
				{
					const pool=join(out,"pool",artifact.sha256+"."+(pkg.role==="api"?"zip":"tgz"));try
					{await lstat(pool);}catch(error)
					{assert.equal(error.code,"ENOENT");await copyFile(join(source,artifact.path),pool);}const bytes=await readFile(pool);assert.equal(bytes.length,artifact.bytes);assert.equal(sha256(bytes),artifact.sha256);await link(pool,join(handoff,artifact.path));
				}await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			}await save(join(folder,"record.json"),row);return row;
		});groups[route]=hash(records[suite][route].group);console.log("Authenticated "+mode+" "+suite+" "+route+" "+hash(records[suite][route]));
	}assert.equal(hash(groups),origin.comparison[suite]);if(!repair)assert.equal(origin.log,reference.suites[suite].log);
}if(repair)assert.equal(roots.size,16);const result={schemaVersion: 1,scope: "authenticated-callback-compiler-handoffs",product,verifier: repair?repairedCallbackProducer.verifier:reference.suites.fin.verifier,reference: reference.verification.receipts,provenance: callbackProvenance(origin),independent,records};await save(join(out,"origin.json"),result);console.log("Retained complete callback compiler handoffs "+hash(result));
