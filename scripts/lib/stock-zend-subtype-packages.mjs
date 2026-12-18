/** @file Open complete scalar Subtype releases and their actual models without compiling or inventing installed executions. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {replayZendSignatureRoute} from "./candidate-zend-signature-replay.mjs";
import {openZendPackages} from "./candidate-zend-direct-fin-replay.mjs";
import {readTrialJson as read,assertTrialNames} from "./candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {checkZendSubtypeExecutions,zendSubtypeSettings} from "./candidate-zend-subtype.mjs";
import {checkZendSubtypeBuild,zendSubtypeRuntime} from "./repaired-zend-subtype-build.mjs";
import {reopenStockCallbackHandoff as reopenZendHandoff} from "./stock-zend-callback-hosted.mjs";
import {scalarSubtypeOriginal,scalarSubtypeRepaired} from "./stock-zend-subtype-origin.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),passes=["first","second"];
/**
 * Preserve the actual historical observations as explicit expectations, never as a new execution trial.
 *
 * @param old - Independently accepted full original author record.
 * @param inputs - Frozen original programs and independently reviewed scalar API.
 */
export function scalarSubtypeExpectations(old,inputs)
{
	const rows=old.trials.first.clients["php-wasm"].rows.map(({id,source,executions})=>({id,source,executions}));assert.deepEqual(rows,old.trials.second.clients["php-wasm"].rows.map(({id,source,executions})=>({id,source,executions})));assert.deepEqual(rows.map(r=>[r.id,r.source]),[["original",sha256(inputs.client["php-wasm"])],["boundary",sha256(inputs.bounds["php-wasm"])]]);for(const row of rows)checkZendSubtypeExecutions(row.id,row.executions);return rows;
}
/**
 * Authenticate both original cold handoffs, full compiler models and actual old raw installed observations.
 *
 * @param root - Authenticated original producer upload.
 * @param route - Ordinary or reviewed author.
 * @param origin - Original terminal first-attempt producer logs and uploads.
 * @param inputs - Full unchanged original author contract.
 * @param old - Independently accepted original author record.
 */
export async function openOriginalScalarSubtype(root,route,origin,inputs,old)
{
	const v=await replayZendSignatureRoute(root,"subtype",route,scalarSubtypeOriginal.verifier,origin,inputs),row={group: v.group,packages: v.records.first.packages,trials: Object.fromEntries(passes.map(p=>[p,v.records[p].trial]))};assert.deepEqual(row,old);const models={};for(const pass of passes)models[pass]=await read(join(root,pass,"model.json"));assert.deepEqual(models.first,models.second);const result={...row,models,expectations: scalarSubtypeExpectations(old,inputs)};for(const pass of passes)await reopenZendHandoff(join(root,pass==="first"?"handoff":"second-handoff"),result,pass,false);return result;
}
/**
 * Reopen all generated PHP files, complete compiler/native metadata and both real repaired cold package sets.
 *
 * @param root - Authenticated repaired producer upload.
 * @param route - Ordinary or independently reviewed author.
 * @param origin - Terminal repaired job, ordered log and actual uploads.
 * @param inputs - Pinned full original sources and real source/dependency captures.
 * @param old - Independently accepted original author record.
 * @param roots - Global repaired private source/output identities.
 */
export async function openRepairedScalarSubtype(root,route,origin,inputs,old,roots)
{
	await assertTrialNames(root,["group.json","first","second"]);const builds=[],opened=[],{generateCopiedPhpZendAdapter}=await inputs.load("src/backends/php/copied-zend.mjs");for(const pass of passes)
	{
		const dir=join(root,pass),handoff=join(dir,"handoff");await assertTrialNames(dir,["data.json","capture.json","returned.json","handoff"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json")),returned=await read(join(dir,"returned.json"));assert.deepEqual([capture.route,capture.pass],[route,pass]);checkZendSubtypeBuild(capture,data,inputs,roots);assert.deepEqual(returned,{...data.manifest,output: returned.output,targets: ["php-wasm"]});assert.equal(sha256(returned.output),capture.output);const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.deepEqual(receipt,data.receipt);assert.equal(result.receiptSha256,capture.receipt);await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);const release={sourceTree: capture.tree,binding: data.model.bindingIrSha256,model: capture.model,receipt: capture.receipt,archives: capture.archives,contract: inputs.checkModel(data.model,route)};assert.deepEqual(release.contract,old.trials[pass].release.contract);const php=generateCopiedPhpZendAdapter(data.model.bindingIr,{integerBits: 32});
		/**
		 * Join the public API and every generated PHP adapter to the actual shipped model.
		 *
		 * @param api - Actual public PHP bytes from the Composer archive.
		 */
		function declarations(api) {assert.equal(api,php["src/Api.php"]);return data.model.bindingIr.declarations.map(d=>d.id);}
		const p=await openZendPackages({handoff,receipt,modelBytes: Buffer.from(canonicalJson(data.model)),release,group: {tools: {runtime: zendSubtypeRuntime}},packageSet: data.packageSet},{settings: zendSubtypeSettings["php-wasm"],sources: {},request: inputs.request,declarations}),names=Object.keys(php).filter(n=>n.startsWith("src/")&&n.endsWith(".php")).sort();for(const prefix of ["composer/","component/package/compiled/"])
		{
			assert.deepEqual(Object.keys(data.packageSet.files).filter(n=>n.startsWith(prefix+"src/")&&n.endsWith(".php")).map(n=>n.slice(prefix.length)).sort(),names);for(const path of names)assert.deepEqual(data.packageSet.files[prefix+path],{bytes: Buffer.byteLength(php[path]),sha256: sha256(php[path])});
		}assert.equal(data.packageSet.componentIdentity,hash(data.component));assert.equal(data.packageSet.runtimeIdentity,hash(data.runtime));builds.push({data,capture,returned});opened.push({packages: p.packages,release});
	}assert.deepEqual(builds[0].data,builds[1].data);assert.deepEqual(opened[0],opened[1]);const group=await read(join(root,"group.json"));assert.deepEqual(group,{product,verifier: scalarSubtypeRepaired.verifier,suite: "direct-subtype",route,sources: inputs.sources,trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});assert.deepEqual(group.trials.map(t=>t.data),origin.builds["direct-subtype"][route]);const result={group,builds,...opened[0],expectations: scalarSubtypeExpectations(old,inputs)};for(const pass of passes)await reopenZendHandoff(join(root,pass,"handoff"),result,pass,true);return result;
}
