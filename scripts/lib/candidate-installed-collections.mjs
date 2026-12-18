/** @file Bind copied-field calls on four downstream platforms to two reproducible, installed packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { copiedRecordShapes } from "./candidate-native-collection.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const collectionHosts={
	dotnet: ["nuget","Lean.Collections","installed .NET arrays and records preserve values on both source paths","eff9e13ec16524c0b265cf405850876d00124aa1f68ee898a81d02411b462250"]
	, rust: ["cargo","collections-api","installed Rust arrays and records preserve values on both source paths","7b7469b40b5fdfde9b32d1abbaa71f37fa051de01b2fbfa2c396f7edfb68f763"]
	, python: ["pypi","collections-api","installed Python arrays and records preserve values and bounded annotations on both source paths","febdb93c4353fe94a8b049f7a56ed2f2f438058b681871456eb020ef4705ba0f"]
	, ruby: ["rubygems","collections-api","installed Ruby arrays and records preserve values on both source paths","c3bbe1c53bbaf9d9b9998d350ff65c34ee389a577062ad28c99e20e9ac89cf81"]
};
const routes=["ordinary-source","reviewed-ir"],hash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
const truth=(obj,names)=>{for(const k of names.split(" ")) assert.equal(obj[k],true,k);};
/**
 * Check source-free calls, error cases and host-specific installation controls.
 * Keep variable consumer build paths/timings in the original reports but out of the build equality key.
 *
 * @param v - Installed caller's original route report.
 * @param host - Tested profile.
 */
export function installedCollectionCalls(v,host)
{
	assert.equal(v.profile,host);assert.equal(v.sourceRemovedBeforeInstallation,true);const source=collectionHosts[host][3];
	if(host==="python")
	{
		assert.match(v.checkerVersion,/^mypy 2\.3\.1\b/u);
		assert.deepEqual(v.installations.map(o=>[o.name,o.dependency?.version??null]),[["3.11-minimum","4.6.0"],["3.11-current","4.16.0"],["3.12-standard",null]]);
	}
	const facts=[];
	for(const [i,o] of (host==="python" ? v.installations : [v]).entries())
	{
		truth(o,"offlineInstall repeatExecution installedFilesUnchanged");const p=host==="python" ? o.public : o;
		assert.ok(p.checks>100000 && p.calls>3000 && p.rejected>=12);
		if(host==="python" || host==="ruby")
		{
			truth(o,"compilerFreeExecution relocatedInstallation producerHandoffRemoved isolatedInMemoryFaultProbe");
			assert.equal(p.primitives.length,19);assert.equal(new Set(p.primitives.map(t=>t.name)).size,19);assert.equal(p.recordTypes.length,7);
			if(host==="python")
			{
				assert.ok(o.python.startsWith(i===2 ? "3.12." : "3.11."));assert.equal(o.sourceHashes["python.py"],source);
				assert.equal(o.strictTypecheck.executed,true);assert.equal(o.strictTypecheck.rejectedCalls,13);
				assert.equal(o.public.loadedLibraries.length,4);
			}
			else
			{assert.match(o.ruby,/^ruby 3\.3\.12 /u);assert.equal(o.consumerSha256,source);truth(o,"publicApiOnly gemCacheRemoved");}
		}
		else
		{
			assert.deepEqual([o.primitiveShapes,o.recordTypes,o.fixedArrayDepth],[19,7,24]);truth(o,"handoffRemovedBeforeExecution installedSourcesRemoved");
			assert.equal(o.publicTypes.executed,true);assert.equal(o.publicTypes.rejected.length,host==="rust" ? 15 : 16);
			if(host==="rust")
			{
				truth(o,"emptyCargoHome linkOnly compilerFreeExecution relocatedExecutable normalExitCleanup");assert.equal(o.publicTypes.consumerSha256,source);
				assert.match(o.rustcVersion,/^rustc 1\.90\.0 /u);assert.match(o.cargoVersion,/^cargo 1\.90\.0 /u);hash(o.executableSha256);assert.ok(o.nativeFaultChecks>0);
			}
			else
			{
				truth(o,"emptyNuGetCache onlyPreparedDependency relocatedExecution sdkFreeExecution");assert.equal(o.sourceFreeExecutions,2);
				assert.equal(o.publicTypes.sdk,"8.0.424");assert.equal(o.publicCallerSha256,source);assert.equal(o.deployment["LeanBridge.Collections.dll"].sha256,o.publicTypes.assemblySha256);
			}
		}
		hash(o.installedReceiptSha256);const version=host==="python" ? o.python : host==="ruby" ? o.ruby : host==="rust" ? o.rustcVersion : o.runtimeVersion;
		facts.push({checks: p.checks,calls: p.calls,rejected: p.rejected,source,installedReceipt: o.installedReceiptSha256,version});
	}
	return facts;
}

/**
 * Validate both author routes and the installed model for each original run.
 *
 * @param folder - Fresh build's observed handoffs and reports.
 * @param suite - One named host selection.
 * @param shared - Compare against verified identical first-pass archive bytes.
 */
export async function checkInstalledCollections(folder,suite,shared)
{
	const host=suite.split("-")[0];assert.ok(Object.hasOwn(collectionHosts,host));assert.equal(suite,host+"-collections");
	const [ecosystem,name,title]=collectionHosts[host];checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const {reports}=JSON.parse(await readFile(join(folder,"report.json")));assert.deepEqual(reports.map(v=>v.path),routes);
	const rows=[];for(const v of reports)
	{
		const path=v.path,dir=join(folder,path),raw=await readFile(join(dir,"model.json")),model=JSON.parse(raw),handoff=join(dir,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: shared ? join(shared,path,"handoff") : handoff});
		assert.deepEqual(receipt.packages,v.packages);assert.equal(receipt.packages.length,1);const [pkg]=v.packages;
		assert.deepEqual([pkg.ecosystem,pkg.target,pkg.name,pkg.version,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],[ecosystem,ecosystem,name,"1.0.0","component","native-library-v1","embedded",[]]);
		assert.equal(pkg.artifacts.length,1);const [archive]=pkg.artifacts;const modelHash=sha256(raw),binding=hashBindingIr(model.bindingIr);
		assert.deepEqual([v.modelSha256,v.bindingIrSha256,v.receiptSha256,v.sourceTreeSha256],[modelHash,binding,result.receiptSha256,receipt.source.treeSha256]);
		assert.equal(model.sourceIdentity.sourceTreeSha256,v.sourceTreeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),path==="reviewed-ir");
		const inner=host==="python" ? "lean_collections/lean_bridge/component/model.json" : "lean-bridge/component/model.json";
		for(const i of host==="python" ? v.installations : [v]) assert.equal(i.installedFiles[inner].sha256,modelHash);
		const calls=installedCollectionCalls(v,host);
		if(host==="rust")
		{
			assert.deepEqual(JSON.parse(await readFile(join(dir,"vendor.json"))),v.dependencies);assert.equal(v.dependencies.archive,"rust-dependencies.tar.gz");
			assert.equal(sha256(await readFile(join(dir,v.dependencies.archive))),v.dependencies.sha256);
		}
		rows.push({host,path,model: modelHash,binding,sourceTree: v.sourceTreeSha256,receipt: result.receiptSha256,runtime: pkg.runtimeIdentity,archive,fields: copiedRecordShapes(model.bindingIr),calls});
	}
	assert.notEqual(rows[0].receipt,rows[1].receipt);return rows;
}
