/** @file Authenticate and compare two canonical builds and four downstream clients against one Lean oracle. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,readdir,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { oracleLibraries,oracleProfiles,oracleRoutes,oracleTargets,replayOraclePackageSet } from "./lib/candidate-oracle-handoff.mjs";
import { corpusCaseSupported,corpusCatalog,corpusProfiles,validateCorpusDeclarations,validateCorpusObservation } from "../tests/helpers/type-corpus.mjs";
import { validateReviewedCorpusBuild } from "../tests/helpers/type-corpus-reviewed-native.mjs";
import { corpusCFamilySource,corpusCFamilySignatures,corpusCFamilyRuntimeCases } from "../tests/helpers/type-corpus-c-source.mjs";
import { corpusCases,corpusHostCase,corpusSignatures } from "../tests/fixtures/type-corpus/cases.mjs";

const [verifier,id,output,zip,...extra]=process.argv.slice(2); assert.ok(output && !extra.length);
const cwd=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 125<<20});
const original=file=>git("show",corpusCandidate+":"+file);
const inventoryBlob=git("rev-parse",corpusCandidate+":docs/type-surface.v1.json").toString().trim();
assert.equal(inventoryBlob,"9d53f1ca9575d4c2b518f2d8ed9e8762df976538");
const catalog=corpusCatalog(JSON.parse(git("cat-file","blob",inventoryBlob)));
assert.deepEqual(catalog.libraries.map(l=>l.id),oracleLibraries);
const fixture=p=>original("tests/fixtures/type-corpus/"+p), helper="tests/helpers/type-corpus-native.mjs";
const {root,extracted,hostedRun}=await openCorpusUpload("oracle-native",verifier,id,output,zip);
try
{
	const get=(...parts)=>readFile(join(extracted.root,...parts)), comparison=JSON.parse(await get("comparison.json"));
	assert.equal(comparison.schemaVersion,1); assert.deepEqual(comparison.failures,[]);
	assert.deepEqual([comparison.candidate,comparison.verifier,comparison.inventoryBlob,comparison.helper],[corpusCandidate,verifier,inventoryBlob,sha256(original(helper))]);
	assert.deepEqual(comparison.results.map(c=>[c.library,c.route]),oracleLibraries.flatMap(l=>oracleRoutes.map(r=>[l,r])));
	const blobs=new Set(), accepted=[], observed=new Map(), log=corpusApi("jobs/"+hostedRun.job.id+"/logs").toString();
	for(const row of comparison.results)
	{
		const {library,route}=row, l=catalog.libraries.find(x=>x.id===library), dir=join(library,route);
		const runBytes=await get(dir,"runs.json"), runs=JSON.parse(runBytes), cases=corpusCases(l);
		assert.equal(sha256(runBytes),row.runs); assert.deepEqual(runs.map(r=>r.profile),oracleProfiles);
		let first;
		for(const n of [0,1])
		{
			const pass=join(dir,"release-"+n), {receipt,result}=await replayOraclePackageSet(extracted.root,join(extracted.root,pass));
			const modelBytes=await get(pass,"model.json"), model=JSON.parse(modelBytes), source=model.sourceIdentity;
			const config=JSON.parse(await get(pass,"lean-bridge.exports.json"));
			assert.deepEqual(Object.keys(config.targets).sort(),oracleTargets); assert.deepEqual(config.modules,[l.module]);
			assert.equal(model.profile,"native-library-v1"); assert.equal(model.bindingIrSha256,hashBindingIr(model.bindingIr));
			assert.equal(model.bindingIrSha256,receipt.profiles[0].bindingIrSha256);
			assert.equal(source.sourceTreeSha256,receipt.source.treeSha256);
			assert.equal(Boolean(source.reviewedBindingIr),route==="reviewed-ir");
			if(route==="reviewed-ir")
			{
				assert.equal(source.reviewedBindingIr.path,"reviewed.binding-ir.json");
				assert.equal(sha256(await get(pass,"reviewed.binding-ir.json")),source.reviewedBindingIr.sourceSha256);
			}
			else assert.deepEqual(config.exports,l.operations.map(x=>l.module+"."+x));
			const archives=receipt.packages.map(p=>({target: p.target,archive: p.artifacts[0],runtime: p.runtimeIdentity})).sort((a,b)=>a.target.localeCompare(b.target));
			const copy={receipt: result.receiptSha256,model: sha256(modelBytes),bindingIr: model.bindingIrSha256,source: source.sourceTreeSha256,archives};
			assert.deepEqual(row.copies[n],copy); if(first) assert.deepEqual(copy,first); else first=copy;
			const declarations=validateCorpusDeclarations(l,model);
			for(const r of runs)
			{
				const p=receipt.packages.find(p=>p.target===corpusProfiles[r.profile].target), [a]=p.artifacts;
				assert.deepEqual(r.archive,{...a,target: p.target,name: p.name,version: p.version}); assert.equal(r.archiveSha256,a.sha256); blobs.add(a.sha256);
				assert.deepEqual([r.library,r.path,r.independentBuilds,r.sourceTreeSha256,r.lakeSnapshotSha256],[library,route,2,copy.source,source.lakeDependencies.snapshotSha256]);
				assert.deepEqual([r.runtimeIdentity,r.receiptSha256,r.bindingIrSha256,r.declarationEvidence.modelSha256],[p.runtimeIdentity,copy.receipt,copy.bindingIr,copy.model]);
				assert.deepEqual(r.declarationEvidence.signatures,declarations);
				for(const flag of ["sourcesRemovedBeforeInstall","compilerPathDisabled","offlineInstall"]) assert.equal(r.isolation[flag],true);
				assert.deepEqual(r.oracle,runs[0].oracle); assert.deepEqual(r.oracleEvidence,runs[0].oracleEvidence);
				assert.equal(r.oracleEvidence.leanCompilerSha256,source.leanCompilerSha256);
				assert.equal(r.oracleEvidence.sourceSha256,sha256(fixture(l.oracle))); assert.equal(r.oracleEvidence.resultSha256,sha256(canonicalJson(r.oracle)));
				for(const m of source.modules) assert.equal(m.source.sha256,r.oracleEvidence.modules.find(x=>x.module===m.module)?.sha256);
				for(const name of [l.module,l.pendingModule,"Corpus.Wire"])
					assert.equal(r.oracleEvidence.modules.find(m=>m.module===name)?.sha256,sha256(fixture(name.replaceAll(".","/")+".lean")));
				assert.equal(r.rejection.code,"native-elaboration-unsupported"); assert.equal(r.rejection.export,l.pendingExport+"Variant");
				assert.ok(r.rejection.message.includes(r.rejection.export+": unsupported-native-type"));
				assert.ok(log.includes(r.oracleEvidence.version)); if(r.reviewed) assert.deepEqual(r.reviewed.model,model);
				validateCorpusObservation(l,cases,r.oracle,r.observation);
			}
		}
		assert.equal(row.copies.length,2);
		const secondary=JSON.parse(await get(dir,"python312.json")), primary=runs.find(r=>r.profile==="python");
		const request={module: l.pythonModule,operations: Object.fromEntries(l.operations.map((x,i)=>[x,l.snakeOperations[i]])),cases: cases.map(c=>corpusHostCase(c,"python")),oracle: primary.oracle,errors: corpusProfiles.python.errors,signatures: Object.fromEntries(corpusSignatures(l).map(s=>[s.name.slice(l.module.length+1),s])),recordFields: l.recordFields};
		assert.equal(secondary.source,sha256(fixture("consumers/python.py"))); assert.equal(secondary.request,sha256(canonicalJson(request))); assert.equal(secondary.archive,primary.archiveSha256);
		assert.match(primary.observation.hostVersion,/^3\.11\./u); assert.match(secondary.observation.hostVersion,/^3\.12\./u);
		assert.equal(secondary.observation.profile,"python"); validateCorpusObservation(l,cases,primary.oracle,secondary.observation);
		assert.deepEqual(secondary.observation.results,primary.observation.results);
		for(const v of [primary.observation.hostVersion,secondary.observation.hostVersion]) assert.ok(log.includes("Python "+v));
		const ruby=runs.find(r=>r.profile==="ruby"); assert.match(ruby.observation.hostVersion,/^3\.3\./u); assert.ok(log.includes("ruby "+ruby.observation.hostVersion));
		for(const r of runs)
		{
			if(route==="reviewed-ir") validateReviewedCorpusBuild(r,l); else assert.equal(r.reviewed,undefined);
			if(["c","cpp"].includes(r.profile))
			{
				const c=r.cFamily;
				assert.equal(c.standard,r.profile==="c" ? "c11" : "c++20"); assert.equal(c.compilerVersion,r.observation.hostVersion);
				assert.equal(c.bindingIrSha256,r.bindingIrSha256); assert.equal(c.consumerSourceSha256,sha256(corpusCFamilySource(l,r.profile)));
				assert.equal(c.signaturesSha256,sha256(corpusCFamilySignatures(l,r.profile)));
				for(const flag of ["offline","runtimeOverridesDisabled","publicHeadersOnly","compilerFreeExecution","repeatExecution","installedSourcesRemoved","localLibraries"]) assert.equal(c[flag],true);
				assert.deepEqual(c.integrationExecutions,{"pkg-config": 2,cmake: 2});
				assert.deepEqual(r.observation.errors,corpusCFamilyRuntimeCases(r.profile).flatMap(id=>Array.from({length: 3},(_,iteration)=>({id,iteration,exception: "INVALID_ARGUMENT",recovery: r.oracle.dependency}))));
			}
			for(const entry of cases)
			{
				const expectation=corpusHostCase(entry,r.profile).expectation.kind;
				if(!corpusCaseSupported(l,entry,r.profile) || expectation==="compile-rejection") continue;
				const result=r.observation.results.find(x=>x.id===entry.id); assert.equal(result.status,expectation==="lean-oracle" ? "matched" : "rejected-as-expected");
				for(const claim of entry.coverage) for(const position of claim.positions)
				{
					const key=[r.profile,claim.shape,route,position].join("/");
					if(!observed.has(key)) observed.set(key,new Set()); observed.get(key).add(entry.id);
				}
			}
		}
		accepted.push({library,route,...first,runs: row.runs,oracle: primary.oracleEvidence.resultSha256,python: [primary.observation.hostVersion,secondary.observation.hostVersion],ruby: ruby.observation.hostVersion});
	}
	assert.deepEqual((await readdir(join(extracted.root,"blobs"))).sort(),[...blobs].sort());
	// Local observations only: neither the old inventory snapshot nor a green job qualifies a cell.
	const observations=[...observed].map(([key,ids])=>[key,[...ids].sort()]).sort(([a],[b])=>a.localeCompare(b));
	assert.ok(observations.length);
	const raw=canonicalJson({schemaVersion: 1,scope: "installed-native-oracle-observations",candidate: corpusCandidate,verifier,inventoryBlob,hosted: hostedRun,comparison: sha256(await get("comparison.json")),accepted,observations});
	await writeFile(join(root,"acceptance.json"),raw,{flag: "wx"}); console.log("Authenticated cross-host observations: "+sha256(raw));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }
