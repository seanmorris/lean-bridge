/** @file Verify exact NuGet packages, offline compiler diagnostics and repeated SDK-free public execution. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";
export const nugetPacketFixtures={
	aliases: ["ALIAS","Aliases",12,"installed .NET aliases preserve named contracts and transparent relocated values"]
	, variants: ["VARIANT","Variants",8,"installed .NET variants preserve named constructors and runtime-only deployment"]
};

export const nugetFixtures = {
	callables: ["CALLABLE","Callables",7,"installed .NET callables preserve all nineteen primitives on both source paths"]
	, "structured-callables": ["STRUCTURED_CALLABLE","Structured",14,"installed Dotnet structured callbacks preserve nested values, exception cleanup and source-free closures"]
	, compounds: ["COMPOUND","Compounds",12,"installed .NET compounds preserve copied values on both source paths"]
};

/**
 * Bind accepted diagnostics and runtime-only invocations to shipped assembly and receipt bytes.
 *
 * @param fixture - Candidate test name.
 * @param row - Original report for one route.
 * @param inner - Digest of the component receipt inside the original package.
 * @param assembly - Digest of the shipped C# assembly.
 */
export function nugetCallerFacts(fixture,row,inner,assembly)
{
	const [,slug,negativeCount]=nugetFixtures[fixture]??nugetPacketFixtures[fixture], structured=fixture==="structured-callables";
	assert.equal(row.profile,"dotnet"); assert.equal(row.sourceRemovedBeforeInstallation,true);
	const installation=structured ? row.installation : row.installed, types=structured ? installation.publicTypes : installation;
	assert.equal(installation.onlyPreparedDependency,true);
	assert.equal(installation.sourceFreeExecutions,2); assert.equal(types.sdk,"8.0.424");
	for(const version of [installation.runtimeVersion,installation.fxrVersion]) assert.match(version,/^8\.0\.\d+$/u);
	assert.equal(installation.deployment["LeanBridge."+slug+".dll"].sha256,assembly);
	assert.equal(types.assemblySha256,assembly); assert.match(types.compilerSha256,/^[0-9a-f]{64}$/u);
	const negatives=types.rejected;
	assert.equal(negatives.length,negativeCount); assert.equal(new Set(negatives.map(n=>n.name)).size,negativeCount);
	for(const n of negatives)
	{
		assert.match(n.sourceSha256,/^[0-9a-f]{64}$/u);
		assert.ok(n.codes.length && n.codes.every(c=>/^CS[0-9]{4}$/u.test(c)));
	}
	const checks=structured ? installation.public.checks : row.checks;
	assert.ok(Number.isSafeInteger(checks) && checks>(fixture==="aliases"?3000:10000));
	if(structured)
	{
		assert.equal(installation.installedReceiptSha256,inner); assert.equal(row.relocatedBeforeInstallation,true);
		for(const f of ["sdkFreeExecution","installedSourcesRemoved","handoffRemovedBeforeExecution","emptyNuGetCache","offlineInstall","repeatExecution","relocatedExecution","installedFilesUnchanged"]) assert.equal(installation[f],true);
		assert.deepEqual(installation.public.shapes,["array","list","option","result","tuple","record","variant","alias"]);
		assert.ok(installation.public.rejected>100 && installation.public.calls>1000);
		assert.equal(installation.documentation.stdout,"copied\nTrue\n2\n");
		assert.equal(installation.documentation.sourceFreeExecution,true); assert.equal(installation.documentation.sdkFreeExecution,true);
	}
	else
	{
		assert.equal(installation.packageReceiptSha256,inner); assert.equal(installation.sourceFree,true); assert.equal(installation.sourceFreeChecks,checks);
		assert.equal(row.offlineInstall,true); assert.equal(row.compilerFreePath,true);
	}
	const caller=structured ? installation.publicCallerSha256 : row.consumerSha256;
	assert.match(caller,/^[0-9a-f]{64}$/u);
	return {checks,caller,assembly,inner,negatives,sdk: types.sdk,compiler: types.compilerSha256,runtime: installation.runtimeVersion,fxr: installation.fxrVersion,...structured ? {values: installation.valuesSourceSha256,example: installation.documentation.sourceSha256,public: installation.public} : {}};
}

/**
 * Validate each separate receipt. During archive replay the second build may use the
 * authenticated first copy of the identical nupkg under its own canonical filename.
 *
 * @param folder - One test's retained pass.
 * @param fixture - Reviewed test name.
 * @param shared - First build directory, only after byte-for-byte deduplication.
 */
export async function checkNugetBuild(folder,fixture,shared)
{
	const [,slug,,title]=nugetFixtures[fixture]??nugetPacketFixtures[fixture];
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json"))); assert.equal(report.schemaVersion,1);
	assert.deepEqual(report.reports.map(r=>r.path),["ordinary-source","reviewed-ir"]); const rows=[];
	for(const row of report.reports)
	{
		const path=row.path, dir=join(folder,path), handoff=join(dir,"handoff"), artifactRoot=shared ? join(shared,path,"handoff") : handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot});
		assert.equal(receipt.packages.length,1); assert.equal(result.archives,1); assert.equal(receipt.profiles.length,1);
		const [pkg]=receipt.packages; assert.deepEqual(row.packages,[pkg]);
		assert.deepEqual([pkg.name,pkg.version,pkg.target,pkg.ecosystem,pkg.role],["Lean."+slug,"1.0.0","nuget","nuget","component"]);
		const [archive]=pkg.artifacts; assert.equal(archive.path,"archives/Lean."+slug+".1.0.0.nupkg");
		const member=p=>execFileSync("unzip",["-p",join(artifactRoot,archive.path),p],{maxBuffer: 12<<20});
		const modelBytes=await readFile(join(dir,"model.json")), model=JSON.parse(modelBytes);
		assert.deepEqual(member("lean-bridge/component/model.json"),modelBytes);
		assert.equal(row.receiptSha256,result.receiptSha256); assert.equal(sha256(modelBytes),row.modelSha256);
		assert.equal(row.bindingIrSha256,hashBindingIr(model.bindingIr)); assert.equal(row.bindingIrSha256,model.bindingIrSha256);
		assert.equal(row.bindingIrSha256,receipt.profiles[0].bindingIrSha256);
		assert.equal(row.sourceTreeSha256,receipt.source.treeSha256); assert.equal(row.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))), reviewed=model.sourceIdentity.reviewedBindingIr;
		assert.equal(Boolean(reviewed),path==="reviewed-ir"); assert.deepEqual(cfg.targets.nuget,{name: pkg.name,version: pkg.version});
		if(reviewed)
		{
			assert.match(reviewed.path,/^[a-z-]+\.binding-ir\.json$/u); assert.equal(reviewed.sourceSha256,sha256(await readFile(join(dir,reviewed.path))));
		}
		else assert.ok(cfg.exports.length);
		const inner=sha256(member("lean-bridge/package-receipt.json")), assembly=sha256(member("lib/net8.0/LeanBridge."+slug+".dll"));
		const facts=nugetCallerFacts(fixture,row,inner,assembly);
		if(Object.hasOwn(nugetPacketFixtures,fixture))
		{
			const {nugetPacketFacts}=await import("./candidate-nuget-packet-fields.mjs");
			facts.packet=await nugetPacketFacts(fixture,folder,join(artifactRoot,archive.path),model,row,cfg,reviewed);
		}
		rows.push({path,archive,runtime: pkg.runtimeIdentity,receipt: result.receiptSha256,model: row.modelSha256,bindingIr: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,facts});
	}
	return rows;
}
