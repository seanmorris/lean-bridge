/** @file Compare both installed Ruby builds to the complete original gem payload. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const rubyFixtures={
	callables: ["CALLABLE","callables-api","installed Ruby callbacks and returned closures preserve all nineteen primitives on both source paths"]
	, "structured-callables": ["STRUCTURED_CALLABLE","structured-api","installed Ruby structured callbacks preserve nested values, exception cleanup and source-free closures"]
	, compounds: ["COMPOUND","compounds-api","installed Ruby compounds preserve copied values on both source paths"]
};
const innerPath="lean-bridge/package-receipt.json";
const digest=x=>assert.match(x,/^[0-9a-f]{64}$/u);

/**
 * Do not infer relocated execution from a test title. The primitive suite needs
 * a separate install of its pinned caller; the other two retain that evidence.
 *
 * @param fixture - Original Ruby suite.
 * @param row - Original route report.
 * @param extra - Supplemental primitive caller, when required.
 * @param inner - Digest of the original embedded receipt.
 */
export function rubyCallerFacts(fixture,row,extra,inner)
{
	assert.equal(row.profile,"ruby"); assert.equal(row.sourceRemovedBeforeInstallation,true);
	if(fixture==="callables")
	{
		assert.ok(row.checks>10000); assert.equal(row.offlineInstall,true); assert.equal(row.compilerFreePath,true);
		assert.equal(extra.caller,row.consumerSha256); assert.equal(extra.receiptSha256,inner);
		assert.deepEqual(extra.runs,[false,true].map(relocated=>({relocated,stdout: "callable-ruby-ok:"+row.checks+"\n"})));
		for(const k of ["interpreterSha256","environmentSha256","gemspecSha256","packageFileSetSha256"]) digest(extra[k]);
		return {caller: row.consumerSha256,checks: row.checks,relocation: extra};
	}
	const structured=fixture==="structured-callables", obs=structured ? row.installation : row;
	for(const key of ["offlineInstall","compilerFreeExecution","relocatedInstallation","producerHandoffRemoved","repeatExecution","installedFilesUnchanged","isolatedInMemoryFaultProbe"]) assert.equal(obs[key],true,key);
	assert.match(obs.ruby,/^ruby 3\.3\.12 /u); digest(obs.rubySha256); assert.equal(obs.installedReceiptSha256,inner);
	if(structured)
	{
		assert.equal(row.relocatedBeforeInstallation,true); assert.equal(obs.gemCacheRemoved,true); assert.equal(obs.documentation.executed,true);
		assert.deepEqual(obs.public.shapes,["array","list","option","result","tuple","record","variant","alias"]);
		assert.ok(obs.public.checks>10000 && obs.public.calls>=1500 && obs.public.rejected>=300 && obs.faults.faults>0);
		return {caller: obs.sourceHashes["ruby.rb"],checks: obs.public.checks,public: obs.public,documentation: obs.documentation,sourceHashes: obs.sourceHashes,faults: obs.faults,interpreter: obs.rubySha256};
	}
	assert.equal(fixture,"compounds"); assert.equal(row.publicApiOnly,true); assert.ok(row.checks>20000);
	assert.equal(row.faults.partial_inputs,16); assert.equal(row.faults.flags,9); assert.ok(row.faults.checks>100);
	return {caller: row.consumerSha256,checks: row.checks,probe: row.probeSha256,faults: row.faults,interpreter: row.rubySha256};
}

/**
 * Open both original handoffs. Second-pass archives are shared only after an
 * independent build checks the same bytes at the same package path.
 *
 * @param folder - Evidence folder for one build pass.
 * @param fixture - Which installed suite ran.
 * @param shared - First-pass directory for a deduplicated second-pass replay.
 */
export async function checkRubyBuild(folder,fixture,shared)
{
	const {checkNominalPrimitiveSubtypeRubyArchive: inspect}=await import("../../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs");
	const [,name,title]=rubyFixtures[fixture];
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json")));
	assert.deepEqual(report.reports.map(x=>x.path),["ordinary-source","reviewed-ir"]); const out=[];
	for(const row of report.reports)
	{
		const path=row.path,dir=join(folder,path),handoff=join(dir,"handoff"),artifactRoot=shared ? join(shared,path,"handoff") : handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot});
		assert.deepEqual(row.packages,receipt.packages); assert.equal(receipt.packages.length,1); assert.equal(result.archives,1);
		const [pkg]=row.packages,[archive]=pkg.artifacts; assert.deepEqual([pkg.role,pkg.target,pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires],["component","rubygems",name,"1.0.0","embedded",[]]);
		assert.equal(archive.path,"archives/"+name+"-1.0.0-x86_64-linux.gem");
		const gem=join(artifactRoot,archive.path);
		const compressed=execFileSync("tar",["-xOf",gem,"data.tar.gz"],{maxBuffer: 96<<20});
		const inner=execFileSync("tar",["-xzOf","-",innerPath],{input: compressed,maxBuffer: 2<<20}), embedded=JSON.parse(inner), innerHash=sha256(inner);
		assert.equal(canonicalJson(embedded),inner.toString()); const files={...embedded.files,[innerPath]: {bytes: inner.length,sha256: innerHash}};
		const payload=inspect({archive: await readFile(gem),artifact: archive,files,receiptBytes: inner});
		const modelBytes=await readFile(join(dir,"model.json")),model=JSON.parse(modelBytes);
		assert.deepEqual(payload.get("lean-bridge/component/model.json"),modelBytes);
		assert.equal(row.modelSha256,sha256(modelBytes)); assert.equal(row.bindingIrSha256,hashBindingIr(model.bindingIr)); assert.equal(embedded.bindingIrSha256,row.bindingIrSha256);
		assert.equal(pkg.runtimeIdentity,embedded.runtimeIdentity); assert.equal(row.receiptSha256,result.receiptSha256);
		assert.equal(row.sourceTreeSha256,receipt.source.treeSha256); assert.equal(row.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))),review=model.sourceIdentity.reviewedBindingIr;
		assert.deepEqual(cfg.targets.rubygems,{name,version: "1.0.0"}); assert.equal(Boolean(review),path==="reviewed-ir");
		if(review)
		{
			assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u); assert.equal(review.sourceSha256,sha256(await readFile(join(dir,review.path))));
		}
		else assert.ok(cfg.exports.length);
		const extra=fixture==="callables" ? JSON.parse(await readFile(join(dir,"relocated-caller.json"))) : null;
		if(extra) assert.equal(extra.archive,archive.sha256);
		const facts=rubyCallerFacts(fixture,row,extra,innerHash); digest(facts.caller);
		if(!extra) assert.deepEqual((row.installation??row).installedFiles,embedded.files);
		out.push({path,archive,runtime: pkg.runtimeIdentity,receipt: row.receiptSha256,model: row.modelSha256,bindingIr: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,inner: innerHash,facts});
	}
	return out;
}
