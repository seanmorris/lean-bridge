/** @file Retain six authentic standalone Gauge compiler handoffs before fresh source-free stock application installation. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendGaugeInputs,zendGaugeAuthors,zendGaugeReference} from "./lib/candidate-zend-gauge-inputs.mjs";
import {repairedZendGaugeInputs} from "./lib/repaired-zend-gauge-build.mjs";
import {fetchStockGaugeOrigin} from "./lib/stock-zend-gauge-origin.mjs";
import {openOriginalStockGauge,openRepairedStockGauge} from "./lib/stock-zend-gauge-packages.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
const [mode,checkout,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),product=repair?workshopPackageProduct:corpusCandidate,origin=fetchStockGaugeOrigin(repair),inputs=repair?await repairedZendGaugeInputs(cwd):await zendGaugeInputs(cwd),hash=v=>sha256(canonicalJson(v)),save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"}),records={},groups={},roots=new Set();await mkdir(out);await mkdir(join(out,"pool"));
/**
 * Keep exact receipt/sidecar bytes and all six actual archive sets while hard-linking repeated immutable payloads.
 *
 * @param root - Authenticated original whole upload or repaired author upload.
 * @param route - Full peer, ordinary or reviewed author.
 */
async function retain(root,route)
{
	const row=repair?await openRepairedStockGauge(root,route,inputs,origin,roots):await openOriginalStockGauge(root,route,inputs);for(const pass of ["first","second"])
	{
		const source=repair?join(root,pass,"handoff"):join(root,pass,route),handoff=join(out,route,pass,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(source,"package-set-receipt.json")});await mkdir(handoff,{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(source,file),join(handoff,file));for(const pkg of receipt.packages)for(const a of pkg.artifacts)
		{
			const pool=join(out,"pool",a.sha256+"."+(pkg.role==="api"?"zip":"tgz"));try
			{await lstat(pool);}catch(error)
			{assert.equal(error.code,"ENOENT");await copyFile(join(source,a.path),pool);}const raw=await readFile(pool);assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);await mkdir(dirname(join(handoff,a.path)),{recursive: true});await link(pool,join(handoff,a.path));
		}await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	}await save(join(out,route,"record.json"),row);records[route]=row;if(repair)groups[route]=hash(row.group);console.log("Authenticated standalone Gauge "+mode+" "+route+" "+hash(row));
}
if(repair)
{
	for(const route of zendGaugeAuthors)await withBoundedCandidateArchive(origin.uploads[route],null,128,root=>retain(root,route));assert.equal(roots.size,12);assert.equal(hash(groups),origin.comparison.gauge);
}else await withBoundedCandidateArchive(origin.uploads.receipt,null,32,async root=>{for(const route of zendGaugeAuthors)await retain(root,route);});const result={schemaVersion: 1,scope: "authenticated-complete-standalone-gauge-compiler-handoffs",product,reference: zendGaugeReference,provenance: callbackProvenance(origin),sources: inputs.sources,records};await save(join(out,"origin.json"),result);console.log("Retained complete standalone Gauge and peer compiler handoffs "+hash(result));
