/** @file Reconcile both independent native package sets and the exact relocated client of each host. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";
import {nativeContainerField,nativeContainerFieldSuites} from "./candidate-native-container-fields.mjs";

export const nativeCorpusSuites={
	"c-callables": ["c","callables","CALLABLE","installed C callbacks and returned closures preserve all nineteen primitives on both source paths"]
	, "cpp-callables": ["cpp","callables","CALLABLE","installed C++ callbacks and returned closures preserve all nineteen primitives on both source paths"]
	, "c-structured-callables": ["c","structured-callables","STRUCTURED_CALLABLE","installed C structured callbacks preserve mixed values, borrowed lifetimes and owned closures on both source paths"]
	, "cpp-structured-callables": ["cpp","structured-callables","STRUCTURED_CALLABLE","installed C++ structured callbacks preserve nested values, exception cleanup and source-free closures"]
	, "native-compounds": ["native","compounds","COMPOUND","ordinary and reviewed compound packages preserve C/C++ values after offline installation"]
};
export const cRoutes=["ordinary-source","reviewed-ir"];
const hash=x=>assert.match(x,/^[0-9a-f]{64}$/u);

/**
 * Compare only stable identities across passes. Temporary compiler and install paths can differ.
 *
 * @param folder - One original build pass with report, TAP and observed packages.
 * @param suite - Named candidate test file without extension.
 * @param shared - Already authenticated, deduplicated first-pass archives.
 */
export async function checkCFamilyBuild(folder,suite,shared)
{
	const member=Object.hasOwn(nativeContainerFieldSuites,suite);
	const [target,fixture,,title]=(member?nativeContainerFieldSuites:nativeCorpusSuites)[suite],hosts=target==="native" ? ["c","cpp"] : [target];
	const prefix=fixture==="structured-callables" ? "structured" : fixture;
	const name=suite==="cpp-callables" ? "callables-api" : prefix;
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const {reports}=JSON.parse(await readFile(join(folder,"report.json")));
	assert.deepEqual(reports.map(r=>[r.path,r.profile]),cRoutes.flatMap(route=>hosts.map(h=>[route,h])));
	const result=[];
	for(const route of cRoutes)
	{
		const dir=join(folder,route),handoff=join(dir,"handoff");
		const {receipt,result: checked}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot: shared ? join(shared,route,"handoff") : handoff});
		assert.deepEqual(receipt.packages.map(p=>p.target).sort(),[...hosts].sort());
		const modelBytes=await readFile(join(dir,"model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
		assert.equal(model.bindingIrSha256,binding); assert.equal(model.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		const reviewed=model.sourceIdentity.reviewedBindingIr,cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json")));
		assert.equal(Boolean(reviewed),route==="reviewed-ir"); assert.deepEqual(Object.keys(cfg.targets).sort(),[...hosts].sort());
		if(reviewed)
		{
			assert.match(reviewed.path,/^[a-z-]+\.binding-ir\.json$/u); assert.equal(sha256(await readFile(join(dir,reviewed.path))),reviewed.sourceSha256);
		}
		else assert.ok(cfg.exports.length);
		for(const host of hosts)
		{
			const pkg=receipt.packages.find(p=>p.target===host),row=reports.find(r=>r.profile===host && r.path===route);
			assert.deepEqual(row.packages,[pkg]); assert.deepEqual([pkg.ecosystem,pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery],[host,name,"1.0.0","component","embedded"]);
			assert.deepEqual(cfg.targets[host],{name,version: "1.0.0"}); assert.equal(pkg.artifacts.length,1);
			const [archive]=pkg.artifacts; assert.equal(archive.path,"archives/"+name+"-1.0.0-"+host+".tar.gz");
			assert.deepEqual([row.receiptSha256,row.modelSha256,row.sourceTreeSha256,row.bindingIrSha256],[checked.receiptSha256,sha256(modelBytes),receipt.source.treeSha256,binding]);
			assert.ok(row.offlineInstall && row.compilerFreePath && row.sourceRemovedBeforeInstallation); assert.ok(Number.isSafeInteger(row.checks) && row.checks>=100);
			const client=await readFile(join(dir,host+"-caller."+host)),trace=JSON.parse(await readFile(join(dir,host+"-relocation.json")));
			assert.deepEqual([trace.profile,trace.archive,trace.source,trace.source],[host,archive.sha256,row.consumerSha256,sha256(client)]);
			assert.equal(trace.runtime,pkg.runtimeIdentity); assert.equal(trace.binding,binding);
			assert.equal(trace.runpath,"$ORIGIN/lib");
			assert.deepEqual(trace.runs.map(r=>r.relocated),[false,true]);
			for(const r of trace.runs)
			{
				assert.equal(r.stdout,trace.runs[0].stdout); assert.deepEqual(r.libraries,trace.runs[0].libraries);
				assert.ok(r.libraries.includes("libleanshared.so")); assert.ok(r.libraries.some(n=>n==="lib"+prefix+".so" || n==="lib"+prefix+"_gmp.so"));
				if(host==="cpp" && fixture==="structured-callables") assert.deepEqual(JSON.parse(r.stdout),row.result);
				else
				{
					const prefix=member?(fixture==="aliases"?"alias-ok":"list-ok"):fixture==="compounds" ? "compound-ok" : fixture==="callables" ? "callable-"+host+"-ok" : "structured-c";
					assert.equal(r.stdout,prefix+":"+row.checks+"\n");
				}
			}
			for(const h of [trace.executable,trace.compiler.sha256,trace.manifest,trace.fileSet,trace.header]) hash(h);
			assert.ok(trace.compiler.version); assert.equal(trace.compilerFreeExecution,true);
			result.push({
				profile: host,path: route,binding,model: sha256(modelBytes)
				, receipt: checked.receiptSha256,sourceTree: receipt.source.treeSha256
				, archive,runtime: trace.runtime,manifest: trace.manifest
				, files: trace.fileSet,header: trace.header,caller: trace.source
				, checks: row.checks,stdout: sha256(trace.runs[0].stdout)
				, libraries: trace.runs[0].libraries,compiler: trace.compiler
				, ...(member?{member: nativeContainerField(model.bindingIr,fixture,host,client)}:{})
			});
		}
	}
	assert.equal(new Set(result.map(r=>r.archive.sha256)).size,result.length);
	return result;
}
