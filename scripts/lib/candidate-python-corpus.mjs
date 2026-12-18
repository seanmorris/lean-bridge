/** @file Verify complete installed wheels and both CPython floors before matching caller positions. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const pythonFixtures={
	callables: ["CALLABLE","callables-api","lean_callables","installed Python callbacks and returned closures preserve all nineteen primitives on both source paths"]
	, "structured-callables": ["STRUCTURED_CALLABLE","structured-api","lean_structured","installed Python structured callbacks preserve nested values, exception cleanup and source-free closures"]
	, compounds: ["COMPOUND","compounds-api","lean_compounds","installed Python compounds preserve copied values on both source paths"]
};
const versions=["3.11.18","3.12.16"], digest=s=>assert.match(s,/^[0-9a-f]{64}$/u);

/**
 * Join archive namespace, embedded package receipt and standard wheel RECORD,
 * including hashes of the model, native libraries and shipped declarations.
 *
 * @param bytes - Verified package-set archive.
 * @param name - Distribution name.
 * @param module - Generated public module.
 * @param kind - Independently selected ordinary-value or owned-value wheel format.
 */
export async function inspectCorpusWheel(bytes,name,module,kind="lean-bridge-ordinary-python-package")
{
	const {readClosedPackageZip}=await import("../../tests/helpers/closed-package-zip.mjs");
	const members=readClosedPackageZip(bytes),dist=name.replaceAll("-","_")+"-1.0.0.dist-info";
	const innerPath=module+"/lean_bridge/package-receipt.json",recordPath=dist+"/RECORD";
	const inner=members.get(innerPath),embedded=JSON.parse(inner); assert.equal(inner.toString(),canonicalJson(embedded));
	assert.ok(["lean-bridge-ordinary-python-package","lean-bridge-owned-python-package"].includes(kind));
	assert.deepEqual([embedded.name,embedded.version,embedded.kind],[name,"1.0.0",kind]);
	assert.deepEqual([...members.keys()].sort(),[...Object.keys(embedded.files),innerPath,recordPath].sort());
	const recorded=new Set(members.get(recordPath).toString().trimEnd().split("\n")); assert.equal(recorded.size,members.size);
	for(const [path,content] of members)
	{
		assert.doesNotMatch(path,/[",\r\n]/u);
		if(path===recordPath)
		{ assert.ok(recorded.has(recordPath+",,")); continue; }
		const hash=sha256(content); assert.ok(recorded.has(path+",sha256="+Buffer.from(hash,"hex").toString("base64url")+","+content.length),path);
		if(path!==innerPath) assert.deepEqual(embedded.files[path],{bytes: content.length,sha256: hash});
	}
	return {embedded,inner: sha256(inner),members};
}

/**
 * Preserve distinct interpreter runs. Only stable semantic/tool identities
 * participate in build comparison: venv baselines embed temporary paths.
 *
 * @param fixture - Corpus suite.
 * @param row - Original route report.
 * @param supplemental - Raw two-floor traces for the two single-floor suites.
 * @param inner - Digest of the original wheel's component receipt.
 */
export function pythonCallerFacts(fixture,row,supplemental,inner)
{
	assert.equal(row.profile,"python"); assert.equal(row.sourceRemovedBeforeInstallation,true);
	if(fixture!=="structured-callables")
	{
		assert.ok(fixture==="callables" || fixture==="compounds"); assert.ok(row.checks>=100);
		assert.equal(row.offlineInstall,true); assert.equal(row.compilerFreePath,true);
		assert.equal(supplemental.caller,row.consumerSha256); assert.deepEqual(supplemental.floors.map(f=>f.version),versions);
		const floors=supplemental.floors.map(f=>{
			for(const h of [f.baseline,f.environment,f.interpreter]) digest(h);
			assert.notEqual(f.baseline,f.environment); assert.equal(f.inner,inner);
			const prefix=fixture==="callables" ? "callable" : "compound";
			// The unchanged 3.12 caller checks the fork warning's category and text.
			// The original single-floor report was collected with 3.11.
			const checks=row.checks+(fixture==="callables" && f.version===versions[1] ? 2 : 0);
			assert.deepEqual(f.runs,[false,true].map(relocated=>({relocated,stdout: prefix+"-python-ok:"+checks+"\n"})));
			return {version: f.version,interpreter: f.interpreter,inner: f.inner,runs: f.runs};
		});
		assert.notEqual(floors[0].interpreter,floors[1].interpreter); return {caller: row.consumerSha256,checks: row.checks,floors};
	}
	assert.equal(row.relocatedBeforeInstallation,true); assert.match(row.checkerVersion,/^mypy 2\.3\.1\b/u);
	assert.deepEqual(row.installations.map(x=>x.python),versions);
	const floors=row.installations.map((x,i)=>{
		assert.equal(x.name,versions[i].slice(0,4));
		for(const k of ["resolvedOffline","offlineInstall","compilerFreeExecution","relocatedInstallation","producerHandoffRemoved","repeatExecution","installedFilesUnchanged","isolatedInMemoryFaultProbe"]) assert.equal(x[k],true,k);
		assert.equal(x.installedReceiptSha256,inner); assert.equal(x.documentation.executed,true); assert.equal(x.documentation.checked,true);
		assert.ok(x.public.checks>10000 && x.public.calls>=1500 && x.public.rejected>100 && x.faults.faults>0);
		assert.deepEqual(x.public.shapes,["array","list","option","result","tuple","record","variant","alias"]);
		assert.equal(x.strictTypecheck.checked,true); assert.equal(x.strictTypecheck.executed,true);
		assert.equal(new Set(x.strictTypecheck.rejected.map(n=>n.name)).size,13); assert.equal(x.strictTypecheck.rejected.length,13);
		for(const neg of x.strictTypecheck.rejected)
		{ assert.ok(neg.errors>0); digest(neg.sourceSha256); }
		return {version: x.python,dependency: x.dependency,requires: x.requires,public: x.public,faults: x.faults,sources: x.sourceHashes,documentation: x.documentation,negatives: x.strictTypecheck.rejected};
	});
	assert.deepEqual(floors[0].public,floors[1].public); assert.deepEqual(floors[0].sources,floors[1].sources);
	return {caller: floors[0].sources["python.py"],checks: floors[0].public.checks,checker: row.checkerVersion,floors};
}

/**
 * Verify handoff contents from a build; deduplicated second-pass inputs may
 * use only the already verified first pass at the original archive path.
 *
 * @param folder - Original test directory.
 * @param fixture - Suite name.
 * @param shared - First-pass archive root for a second-pass replay.
 */
export async function checkPythonBuild(folder,fixture,shared)
{
	const [,name,module,title]=pythonFixtures[fixture];
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json"))); assert.deepEqual(report.reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	const rows=[];
	for(const row of report.reports)
	{
		const path=row.path,dir=join(folder,path),handoff=join(dir,"handoff"),artifactRoot=shared ? join(shared,path,"handoff") : handoff;
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot});
		assert.deepEqual(row.packages,receipt.packages); assert.equal(receipt.packages.length,1); assert.equal(result.archives,1);
		const [p]=row.packages,[archive]=p.artifacts; assert.deepEqual([p.role,p.target,p.name,p.version,p.runtimeDelivery],["component","pypi",name,"1.0.0","embedded"]);
		assert.equal(archive.path,"archives/"+name.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
		const {members,embedded,inner}=await inspectCorpusWheel(await readFile(join(artifactRoot,archive.path)),name,module);
		const metadata=members.get(name.replaceAll("-","_")+"-1.0.0.dist-info/METADATA").toString().split("\n\n",1)[0];
		const requires=[...metadata.matchAll(/^Requires-Dist: (.+)$/gmu)].map(m=>m[1]);
		assert.match(metadata,/^Requires-Python: >=3\.11$/mu); assert.deepEqual(p.requires,[]);
		// These three particular wheels are self-contained, including on 3.11.
		assert.deepEqual(requires,[]);
		for(const floor of row.installations??[])
		{ assert.deepEqual(floor.requires,requires); assert.equal(floor.dependency,null); }
		const modelBytes=await readFile(join(dir,"model.json")),model=JSON.parse(modelBytes);
		assert.deepEqual(members.get(module+"/lean_bridge/component/model.json"),modelBytes); assert.equal(row.modelSha256,sha256(modelBytes));
		assert.equal(row.bindingIrSha256,hashBindingIr(model.bindingIr)); assert.equal(row.bindingIrSha256,embedded.bindingIrSha256);
		assert.equal(p.runtimeIdentity,embedded.runtimeIdentity); assert.equal(row.receiptSha256,result.receiptSha256);
		assert.equal(row.sourceTreeSha256,receipt.source.treeSha256); assert.equal(row.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);
		const config=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))), review=model.sourceIdentity.reviewedBindingIr;
		assert.deepEqual(config.targets.pypi,{name,version: "1.0.0"}); assert.equal(Boolean(review),path==="reviewed-ir");
		if(review)
		{
			assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u); assert.equal(review.sourceSha256,sha256(await readFile(join(dir,review.path))));
		}
		else assert.ok(config.exports.length);
		const extra=fixture==="structured-callables" ? null : JSON.parse(await readFile(join(dir,"two-floor-callers.json")));
		if(extra) assert.equal(extra.archive,archive.sha256);
		else for(const floor of row.installations) assert.deepEqual(floor.installedFiles,embedded.files);
		const facts=pythonCallerFacts(fixture,row,extra,inner); digest(facts.caller);
		rows.push({path,archive,runtime: p.runtimeIdentity,receipt: row.receiptSha256,model: row.modelSha256,bindingIr: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,inner,facts});
	}
	return rows;
}
