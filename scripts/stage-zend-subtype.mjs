/** @file Authenticate and retain all complete original/repaired scalar Subtype compiler handoffs before fresh stock installation. */
import assert from "node:assert/strict";
import {copyFile,link,lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendSubtypeInputs} from "./lib/candidate-zend-subtype.mjs";
import {repairedZendSubtypeInputs} from "./lib/repaired-zend-subtype-build.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackProvenance} from "./lib/stock-zend-callback-origin.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {assertTrialNames} from "./lib/candidate-trial-handoff.mjs";
import {scalarSubtypeRoutes,scalarSubtypeHistory,scalarSubtypeControl,fetchScalarSubtypeOrigin,scalarSubtypeIndependent,scalarSubtypeIndependentSpec} from "./lib/stock-zend-subtype-origin.mjs";
import {openOriginalScalarSubtype,openRepairedScalarSubtype} from "./lib/stock-zend-subtype-packages.mjs";
const [mode,checkout,destination,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok((repair||mode==="--control")&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),hash=v=>sha256(canonicalJson(v)),save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"}),product=repair?workshopPackageProduct:corpusCandidate,history=scalarSubtypeHistory(),origin=fetchScalarSubtypeOrigin(repair),inputs=repair?await repairedZendSubtypeInputs(cwd):await zendSubtypeInputs(cwd),roots=new Set(),records={},groups={};let independent=null;if(!repair)
{
	const verified=fetchCandidateTrialOrigin(scalarSubtypeIndependentSpec,scalarSubtypeIndependent),a=verified.uploads.receipt;assert.deepEqual([a.id,a.size_in_bytes,a.digest],[16310248873,7360,"sha256:e39adfbaed0c0cbc700363963af71f6f47dc824e65355b347b05938804349f8c"]);await withBoundedCandidateArchive(a,null,2,async root=>{await assertTrialNames(root,["zend-subtype.json"]);assert.deepEqual(await readFile(join(root,"zend-subtype.json")),Buffer.from(canonicalJson(history)));});independent=callbackProvenance(verified);
}await mkdir(out);await mkdir(join(out,"pool"));for(const route of scalarSubtypeRoutes)
{
	const a=origin.uploads[route];if(!repair)assert.deepEqual({id: a.id,bytes: a.size_in_bytes,digest: a.digest},history.hosted.uploads[route]);records[route]=await withBoundedCandidateArchive(a,null,128,async root=>{
		const row=repair?await openRepairedScalarSubtype(root,route,origin,inputs,history.routes[route],roots):await openOriginalScalarSubtype(root,route,origin,inputs,history.routes[route]),folder=join(out,route);for(const pass of ["first","second"])
		{
			const source=repair?join(root,pass,"handoff"):join(root,pass==="first"?"handoff":"second-handoff"),handoff=join(folder,pass,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(source,"package-set-receipt.json")});await mkdir(join(handoff,"packages/php-wasm/archives"),{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copyFile(join(source,file),join(handoff,file));for(const pkg of receipt.packages)for(const artifact of pkg.artifacts)
			{
				const pool=join(out,"pool",artifact.sha256+"."+(pkg.role==="api"?"zip":"tgz"));try
				{await lstat(pool);}catch(error)
				{assert.equal(error.code,"ENOENT");await copyFile(join(source,artifact.path),pool);}const bytes=await readFile(pool);assert.equal(bytes.length,artifact.bytes);assert.equal(sha256(bytes),artifact.sha256);await link(pool,join(handoff,artifact.path));
			}await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		}await save(join(folder,"record.json"),row);return row;
	});groups[route]=hash(records[route].group);console.log("Authenticated scalar Subtype "+mode+" "+route+" "+hash(records[route]));
}assert.equal(hash(groups),origin.comparison[repair?"direct-subtype":"subtype"]);if(repair)assert.equal(roots.size,8);else assert.equal(origin.log,history.log);const result={schemaVersion: 1,scope: "authenticated-scalar-subtype-compiler-handoffs",product,reference: scalarSubtypeControl,provenance: callbackProvenance(origin),independent,records};await save(join(out,"origin.json"),result);console.log("Retained complete scalar Subtype compiler handoffs "+hash(result));
