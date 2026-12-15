/** @file Authenticate complete original/repaired recursive compiler handoffs without compiling Lean or granting installed matrix credit. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendEnvelopeInputs,zendEnvelopeHistory} from "./lib/candidate-zend-envelope-inputs.mjs";
import {repairedZendEnvelopeInputs} from "./lib/repaired-zend-envelope-build.mjs";
import {stockEnvelopeRoutes,stockEnvelopeReference,fetchStockEnvelopeOrigin} from "./lib/stock-zend-envelope-origin.mjs";
import {openOriginalEnvelope,openRepairedEnvelope} from "./lib/stock-zend-envelope-packages.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";

const [mode,checkout,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),product=repair?workshopPackageProduct:corpusCandidate,history=zendEnvelopeHistory(),origin=fetchStockEnvelopeOrigin(repair),inputs=repair?await repairedZendEnvelopeInputs(cwd):await zendEnvelopeInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"}),records={},groups={},roots=new Set();await mkdir(out);await mkdir(join(out,"pool"));

/**
 * Retain every independently reopened cold archive; pool only byte-identical immutable copies.
 *
 * @param root - Authenticated original whole upload or repaired route upload.
 * @param route - Ordinary or independently reviewed author.
 */
async function retain(root,route)
{
	const row=repair?await openRepairedEnvelope(root,route,inputs,origin,roots):await openOriginalEnvelope(root,route,inputs,history),folder=join(out,route);for(const pass of ["first","second"])
	{
		const source=repair?join(root,pass,"handoff"):join(root,pass+"-"+route,"release"),handoff=join(folder,pass,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(source,"package-set-receipt.json")});await mkdir(join(handoff,"packages/php-wasm/archives"),{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(source,file),join(handoff,file));for(const pkg of receipt.packages)for(const artifact of pkg.artifacts)
		{
			const pool=join(out,"pool",artifact.sha256+"."+(pkg.role==="api"?"zip":"tgz"));try
			{await lstat(pool);}catch(error)
			{assert.equal(error.code,"ENOENT");await copyFile(join(source,artifact.path),pool);}const raw=await readFile(pool);assert.deepEqual([raw.length,sha256(raw)],[artifact.bytes,artifact.sha256]);await link(pool,join(handoff,artifact.path));
		}await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	}await save(join(folder,"record.json"),row);records[route]=row;if(repair)groups[route]=hash(row.group);console.log("Authenticated complete Envelope "+mode+" "+route+" "+hash(row));
}
if(repair)
{
	for(const route of stockEnvelopeRoutes)await withBoundedCandidateArchive(origin.uploads[route],null,128,root=>retain(root,route));assert.equal(roots.size,8);assert.equal(hash(groups),origin.comparison.envelope);
}else await withBoundedCandidateArchive(origin.uploads.receipt,null,48,async root=>{
	const summaryRaw=await readFile(join(root,"verified.json")),summary=JSON.parse(summaryRaw);assert.equal(summaryRaw.toString(),canonicalJson(summary));assert.equal(sha256(summaryRaw),history.summary);const expected=["verified.json","toolchain.json"];for(const route of stockEnvelopeRoutes)
	{
		assert.deepEqual(summary.routes[route].archives,history.routes[route].archives);await retain(root,route);for(const [i,pass]of ["first","second"].entries())
		{
			const prefix=pass+"-"+route+"/",observation=records[route].original.observations[i];expected.push("named-"+pass+"-"+route+".json",prefix+"build.json",...Object.keys(observation.project).map(p=>prefix+"project/"+p),prefix+"release/package-set-receipt.json",prefix+"release/package-set-receipt.json.sha256",...Object.values(records[route].release.archives).map(a=>prefix+"release/"+a.path));
		}
	}assert.deepEqual((await nativeArtifactPaths(root)).sort(),expected.sort());await copyFile(join(root,"verified.json"),join(out,"historical-summary.json"));await copyFile(join(root,"toolchain.json"),join(out,"historical-tools.json"));
});const result={schemaVersion: 1,scope: "authenticated-complete-envelope-compiler-handoffs",product,reference: stockEnvelopeReference,provenance: callbackProvenance(origin),records};await save(join(out,"origin.json"),result);console.log("Retained full recursive Envelope compiler handoffs "+hash(result));
