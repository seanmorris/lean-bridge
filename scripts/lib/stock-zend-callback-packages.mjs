/** @file Reopen complete original and repaired callback packages without compiling or claiming a new execution. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {callbackProducer} from "./candidate-zend-callback-receipt.mjs";
import {callbackReplayPins,checkZendCallbackPhp,callbackClientSummary} from "./candidate-zend-callback-replay.mjs";
import {checkZendRecords,openZendPackages} from "./candidate-zend-direct-fin-replay.mjs";
import {replaySignatureRoute} from "./candidate-serial-signature-replay.mjs";
import {zendFinArchives} from "./candidate-zend-direct-fin.mjs";
import {checkZendTileFieldModel,checkZendTileExecutions} from "./candidate-zend-tile-field.mjs";
import {checkZendCallbackDeclarations} from "./candidate-zend-refined-callbacks.mjs";
import {checkZendCallbackRows} from "./candidate-zend-callback-clients.mjs";
import {assertTrialNames,readTrialJson as read} from "./candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./candidate-direct-fin-host-replay.mjs";
import {checkZendCallbackBuild,zendCallbackRuntime,zendCallbackSourceRecipes,zendCallbackCodeTree,zendCallbackInputsHash,zendCallbackInputPins} from "./repaired-zend-callback-build.mjs";
import {repairedCallbackProducer} from "./stock-zend-callback-origin.mjs";
const hash=v=>sha256(canonicalJson(v)),host="php-wasm",passes=["first","second"];
/**
 * Extract explicit expectations from the independently authenticated original caller observations.
 *
 * @param suite - Fin or Subtype callback corpus.
 * @param prior - Complete accepted original author route.
 * @param inputs - Independently frozen original programs and boundary probes.
 */
export function callbackExpectations(suite,prior,inputs)
{
	const rows=prior.trials.first.clients[host].rows.map(({id,source,executions})=>({id,source,executions}));assert.deepEqual(rows.map(r=>[r.id,r.source]),[["original",sha256(inputs.client[host])],["boundary",sha256(inputs.bounds[host])]]);assert.deepEqual(rows,prior.trials.second.clients[host].rows.map(({id,source,executions})=>({id,source,executions})));for(const r of rows)checkZendCallbackRows(suite,r.id,r.executions);if(suite==="fin")checkZendTileExecutions(rows[1].executions);return rows;
}
/**
 * Check all actual compiler documents against the corresponding files inside the released npm archives.
 *
 * @param handoff - Verified package-set handoff.
 * @param data - Complete actual repaired compiler documents.
 */
async function checkCompiledPayload(handoff,data)
{
	for(const [role,documents]of [["component",{"compiled/model.json": data.model,"compiled/php-wasm-component.json": data.component,"compiled/metadata.json": data.metadata,"compiled/artifacts.json": data.inventory}],["runtime",{"compiled/runtime.json": data.runtime}]])
	{
		const [pkg]=data.receipt.packages.filter(p=>p.role===role),[a]=pkg.artifacts,files=readClosedPackageTarGz(await readFile(join(handoff,a.path)),{root: "package",maxInput: 24<<20,maxBytes: 72<<20});for(const [file,v]of Object.entries(documents))assert.deepEqual(files.get(file),Buffer.from(canonicalJson(v)),file);
	}assert.equal(data.packageSet.componentIdentity,hash(data.component));assert.equal(data.packageSet.runtimeIdentity,hash(data.runtime));
}
/**
 * Validate one real repaired cold pair and both complete handoffs before retaining a stock specimen.
 *
 * @param root - Authenticated producer upload, never a hand-built staging directory.
 * @param suite - Fin or Subtype callback suite.
 * @param route - Ordinary source or independently reviewed author.
 * @param origin - Authenticated producer logs and original upload metadata.
 * @param inputs - Original full source and independently reviewed model contract.
 * @param prior - Previously accepted original author route.
 * @param roots - Global set of all real compiler source/output identities.
 */
export async function openRepairedCallbackRoute(root,suite,route,origin,inputs,prior,roots)
{
	await assertTrialNames(root,["first","second","group.json"]);const builds=[],opened=[];const {generateCallablePhpGraphZendAdapter}=await inputs.load("src/backends/php/callable-graph-zend.mjs");for(const pass of passes)
	{
		const dir=join(root,pass),handoff=join(dir,"handoff");await assertTrialNames(dir,["capture.json","data.json","returned.json","handoff"]);const data=await read(join(dir,"data.json")),capture=await read(join(dir,"capture.json")),returned=await read(join(dir,"returned.json"));assert.deepEqual([capture.suite,capture.route,capture.pass],[suite,route,pass]);checkZendCallbackBuild(capture,data,inputs,roots);assert.deepEqual(returned,{...data.manifest,output: returned.output,targets: [host]});assert.equal(sha256(returned.output),capture.output);const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});assert.deepEqual(receipt,data.receipt);assert.equal(result.receiptSha256,capture.receipt);await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);await checkCompiledPayload(handoff,data);const release={sourceTree: capture.tree,binding: data.model.bindingIrSha256,model: capture.model,receipt: capture.receipt,archives: capture.archives,contract: inputs.checkModel(data.model,route)};assert.deepEqual(release.contract,prior.trials[pass].release.contract);const zend=generateCallablePhpGraphZendAdapter(data.model.bindingIr,{finDirections: true}),context={tools: {runtime: zendCallbackRuntime}};
		/**
		 * Compare the actual shipped public API to the complete independent generator output.
		 *
		 * @param api - Public PHP source reopened from the Composer ZIP.
		 */
		function declarations(api) {assert.equal(api,zend["src/Api.php"]);return release.contract;}
		const v=await openZendPackages({handoff,receipt,modelBytes: Buffer.from(canonicalJson(data.model)),release,group: context,packageSet: data.packageSet},{settings: inputs.settings[host],sources: {},request: inputs.request,declarations});checkZendCallbackPhp(zend,v.replayContext.set);builds.push({data,capture,returned});opened.push({packages: v.packages,release});
	}assert.deepEqual(builds[0].data,builds[1].data);assert.deepEqual(opened[0],opened[1]);const group=await read(join(root,"group.json")),sources={product,codeTree: zendCallbackCodeTree,inputs: zendCallbackInputsHash,suite,files: inputs.sources,review: zendCallbackInputPins()[suite].review};assert.equal(hash(sources),zendCallbackSourceRecipes[suite]);assert.deepEqual(group,{product,verifier: repairedCallbackProducer.verifier,suite,route,sources,trials: builds.map(t=>({data: hash(t.data),capture: hash(t.capture)}))});assert.deepEqual(group.trials.map(t=>t.data),origin.builds[suite][route]);return {group,builds,...opened[0],expectations: callbackExpectations(suite,prior,inputs)};
}
/**
 * Requalify both original cold builds and their raw original installed reports without running their old installer.
 *
 * @param root - Authenticated original upload.
 * @param suite - Original callback corpus.
 * @param route - Independently pinned author.
 * @param origin - Original producer log and measured tool identities.
 * @param inputs - Original source, configuration and independent review.
 * @param prior - Independently accepted original author record.
 */
export async function openOriginalCallbackRoute(root,suite,route,origin,inputs,prior)
{
	const {generateCallablePhpGraphZendAdapter}=await inputs.load("src/backends/php/callable-graph-zend.mjs"),models={};
	/**
	 * Match every original tool identity to the authenticated producer log.
	 *
	 * @param t - Original build group's actual tool measurements.
	 */
	function tools(t) {assert.match(t.node,/^v22\./u);for(const k of ["lock","nodeSha","chromium","runtime"])assert.equal(t[k],origin.tools[suite][k]);}
	/**
	 * Open every original package and qualify the corresponding raw producer reports.
	 *
	 * @param context - Actual compiler files and handoff paths from the original upload.
	 */
	async function packages(context)
	{
		const {dir,handoff,receipt,model,bytes,release,group}=context;if(suite==="fin")checkZendTileFieldModel(model);const zend=generateCallablePhpGraphZendAdapter(model.bindingIr,{finDirections: true}),sources=Object.fromEntries([["original",inputs.client[host]],["boundary",inputs.bounds[host]]].map(([k,b])=>[k,Object.fromEntries(["weak","strict"].map(m=>[m,inputs.adapt(b,m)]))]));
		/**
		 * Reconcile the public API with the independent compiler generator.
		 *
		 * @param api - Actual Composer public API bytes decoded as UTF-8.
		 */
		function declarations(api) {assert.equal(api,zend["src/Api.php"]);return release.contract;}
		const p=await openZendPackages({dir,handoff,receipt,modelBytes: bytes,release,group},{settings: inputs.settings[host],sources,request: inputs.request,declarations});checkZendCallbackPhp(zend,p.replayContext.set);models[dir.split("/").at(-1)]=model;return {packages: p.packages,check: async trial=>{const summary=callbackClientSummary(suite,inputs,trial.clients[host],p.packages.zend.archives);await checkZendRecords(trial,p.packages,dir,p.replayContext);return summary;}};
	}const lane={host,pins: callbackReplayPins(suite),settings: inputs.settings,config: inputs.config,declarations: ir=>checkZendCallbackDeclarations(suite,ir),contractFromModel: inputs.checkModel,archives: ps=>zendFinArchives(ps,inputs.settings[host]),tools,packages};const v=await replaySignatureRoute(root,suite,route,callbackProducer.verifier,origin,inputs,lane),row={group: v.group,packages: v.records.first.packages,trials: Object.fromEntries(passes.map(p=>[p,v.records[p].trial]))};assert.deepEqual(row,prior);assert.deepEqual(models.first,models.second);assert.equal(row.group.candidate,corpusCandidate);return {...row,models,expectations: callbackExpectations(suite,prior,inputs)};
}
