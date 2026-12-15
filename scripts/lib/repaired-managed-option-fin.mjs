/** @file Compare the original callback replies at the correct type position: the application supplies an Option (Fin n). */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {managedReplyObserved,replyHosts,replyPins} from "./candidate-managed-option-fin.mjs";
const hash=v=>sha256(canonicalJson(v)),targets=["maven","nuget","php-native"];
const configs={"ordinary-source": "1a8bfabf559d25253d9fca9f5f2b1ca8c1a68222c951c14bac284a0d870c8dc4","reviewed-ir": "d83cd1cc28173b710553609b6ccc5daa0b4d41d3b05260405a804166e96884f4"};
export const optionRepairSources="b71a30539e76ac9b1a941df7104dd59b941b677335527bc76ea3ea2ee455188f";
/**
 * Load the original managed Option reply evidence.
 */
export async function originalOptionReplies()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/managed-option-fin.json",import.meta.url));
	assert.equal(sha256(raw),"03f00d3da66e4562d12e07af33f607effce1ec0554b93fcc7cb55bdc67669071");return JSON.parse(raw);
}
/**
 * Check the Option reply sources against the original inputs.
 *
 * @param old - Original package record for the same author routes.
 * @param sources - Source identities for the downstream application.
 */
export function checkReplyInputs(old,sources)
{
	const base=old.groups["ordinary-source"].sources,copy="tests/helpers/copied-fixture-install.mjs",args="tests/helpers/pkg-config-arguments.mjs";
	assert.deepEqual(base,old.groups["reviewed-ir"].sources);assert.equal(hash(base),replyPins.sources);
	assert.deepEqual(sources,{...base,[copy]: "d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707",[args]: "ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0"});assert.equal(hash(sources),optionRepairSources);
}
/**
 * Validate a single Option reply trial with its runtime.
 *
 * @param old - Original package record for the same author routes.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param t - Recorded trial or its toolchain metadata.
 * @param runtime - Runtime selected by the installed package.
 * @param seen - Previously encountered identities used to reject reuse.
 */
export function checkReplyTrial(old,route,pass,t,runtime,seen)
{
	const {capture: c,release,clients}=t,prior=old.records[route][pass].trial;assert.deepEqual([t.route,t.pass],[route,pass]);
	assert.deepEqual([release.sourceTree,release.binding,release.contract,release.archives,release.receipt],
		[replyPins.trees[route],prior.release.binding,old.contract,prior.release.archives,prior.release.receipt]);
	assert.deepEqual(c,{
		product: workshopPackageProduct
		, route
		, pass
		, tree: release.sourceTree
		, author: c.author
		, output: c.output
		, cache: {policy: "off",directory: null}
		, targets
		, config: configs[route]
		, binding: release.binding
		, model: release.model
		, review: route==="reviewed-ir"?replyPins.review:null
		, runtime
		, receipt: release.receipt
		, archives: release.archives});
	for(const k of [c.author,c.output])
	{assert.match(k,/^[a-f0-9]{64}$/u);assert.ok(!seen.has(k),"reused managed callback build root");seen.add(k);}
	assert.deepEqual(Object.keys(clients).sort(),Object.keys(replyHosts).sort());
	for(const [h,v] of Object.entries(clients))
	{
		const previous=prior.clients[h];assert.deepEqual(managedReplyObserved(h,v),managedReplyObserved(h,previous));
		assert.deepEqual(v.observations.map(o=>[o.id,o.source,o.closure.packageFileSetSha256]),previous.observations.map(o=>[o.id,o.source,o.closure.packageFileSetSha256]));
	}
}
/**
 * Verify the rebuilt Option reply packages for each route.
 *
 * @param root - Root directory for this isolated replay.
 * @param old - Original package record for the same author routes.
 */
export async function checkBuiltOptionReplies(root,old)
{
	const seen=new Set();for(const route of Object.keys(configs))
	{
		const group=JSON.parse(await readFile(join(root,route,"group.json")));checkReplyInputs(old,group.sources);
		for(const [i,pass] of ["first","second"].entries())
		{
			const dir=join(root,route,pass),trial=JSON.parse(await readFile(join(dir,"trial.json")));
			const handoff=join(root,route,pass==="first"?"handoff":"second-handoff");
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.equal(result.receiptSha256,trial.release.receipt);assert.deepEqual(Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts])),trial.release.archives);
			assert.equal(group.trials[i].original,hash(trial));assert.equal(sha256(await readFile(join(dir,"model.json"))),trial.release.model);
			checkReplyTrial(old,route,pass,trial,receipt.profiles[0].runtimeIdentity,seen);
		}
	}assert.equal(seen.size,8);
}
