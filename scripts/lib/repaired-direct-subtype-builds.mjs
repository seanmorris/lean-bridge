/** @file Reopen each real release and match its model, archive contents and installed client observations. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectTrial,openDirectPackages} from "./candidate-direct-subtype-replay.mjs";
import {configureSubtype,subtypePins,subtypeTargets} from "./candidate-direct-subtype.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {originalDirectSubtype,repairedDirectInputs,subtypeHistoryPin} from "./repaired-direct-subtype-inputs.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
const hash=x=>sha256(canonicalJson(x)),targets=Object.keys(subtypeTargets).sort(),routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
/**
 * Validate a direct Subtype build against its original author inputs.
 *
 * @param c - Recorded application or producer evidence.
 * @param old - Original package record for the same author routes.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param config - Original author and consumer configuration.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkDirectSubtypeCapture(c,old,route,pass,config,roots)
{
	const {model,binding,sourceTree: tree,receipt,archives}=old.release,review=route==="reviewed-ir"?subtypePins.review:null;
	const runtime=old.packages.nuget.runtime;assert.ok(Object.values(old.packages).every(p=>p.runtime===runtime));
	assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},tree,review,config,model,binding,runtime,receipt,archives,targets});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused build root");roots.add(id);}
}
/**
 * Inspect the repaired direct Subtype releases in an isolated checkout.
 *
 * @param checkout - Path to the immutable producer checkout.
 * @param root - Root directory for this isolated replay.
 * @param verifier - Revision of the independent verifier.
 */
export async function inspectRepairedDirectSubtype(checkout,root,verifier)
{
	assert.match(verifier,/^[a-f0-9]{40}$/u);
	const history=await originalDirectSubtype(),inputs=await repairedDirectInputs(checkout),rows=[],roots=new Set();
	const scratch=await mkdtemp(join(tmpdir(),"lb-direct-author-ref-"));
	try
	{for(const route of routes)
	{
		const dir=join(root,route),old=history.records[route],review=route==="reviewed-ir";
		const cfg=await configureSubtype(checkout,join(scratch,route),route,inputs.review,subtypeTargets);
		const group=await readTrialJson(join(dir,"group.json"));
		assert.deepEqual(group,{candidate: product,verifier,route,sources: inputs.sources,bounds: old.group.bounds,tools: old.group.tools,trials: group.trials});
		assert.deepEqual(group.bounds,Object.fromEntries(Object.entries(inputs.bounds).map(([host,b])=>[host,sha256(b)])));
		await assertTrialNames(dir,["handoff","vendor","group.json",...passes]);await assertTrialNames(join(dir,"vendor"),["dependencies.json","rust-dependencies.tar.gz"]);
		const modelBytes=await readFile(join(dir,"first/model.json"));
		const {receipt,packages,release}=await openDirectPackages(dir,modelBytes,inputs);
		assert.deepEqual(release,old.release,"changed released package, model, or vendor on "+route);
		assert.deepEqual(packages,old.packages,"changed archive members on "+route);const builds=[],trials=[];
		for(const [i,pass] of passes.entries())
		{
			const d=join(dir,pass),name="package-set-receipt.json";
			await assertTrialNames(d,[name,name+".sha256","model.json","lean-bridge.exports.json","trial.json",...review?["api.binding-ir.json"]:[]]);
			assert.deepEqual(await readFile(join(d,"model.json")),modelBytes);assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),cfg);
			if(review)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),inputs.review);
			for(const f of [name,name+".sha256"])assert.deepEqual(await readFile(join(d,f)),await readFile(join(dir,"handoff",f)));
			const t=await readTrialJson(join(d,"trial.json"));assert.deepEqual(t,{route,pass,release,capture: t.capture,clients: t.clients});
			checkDirectSubtypeCapture(t.capture,old,route,pass,hash(cfg),roots);
			const result=checkDirectTrial({route,pass,trial: t,receipt,modelBytes,inputs,callerTools: group.tools,packages});
			assert.equal(result.semantic,old.group.trials[i].semantic);trials.push(result);builds.push(t.capture);
		}
		assert.deepEqual(group.trials,trials);assert.notEqual(trials[0].original,trials[1].original);
		rows.push({route,group: hash(group),trials,builds});
	}}finally
	{await rm(scratch,{recursive: true});}
	assert.equal(roots.size,8);return {product,verifier,history: subtypeHistoryPin,rows};
}
