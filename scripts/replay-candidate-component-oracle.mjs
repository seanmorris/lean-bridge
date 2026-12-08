/** @file Authenticate one original Composer/WIT upload and reconcile its package bytes with actual installed results. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,readdir,writeFile } from "node:fs/promises";
import { basename,join } from "node:path";
import { fileURLToPath } from "node:url";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCases,corpusHostCase,corpusLibraries } from "../tests/fixtures/type-corpus/cases.mjs";
import { readClosedPackageZip } from "../tests/helpers/closed-package-zip.mjs";
import { readOwnedPerlCallbackVariantTar as readTar } from "../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { corpusCaseSupported,validateCorpusDeclarations,validateCorpusObservation } from "../tests/helpers/type-corpus.mjs";
import { validatePhpEvidence } from "../tests/helpers/type-corpus-php.mjs";
import { validateWitEvidence } from "../tests/helpers/type-corpus-wit-evidence.mjs";
import { validateReviewedCorpusBuild } from "../tests/helpers/type-corpus-reviewed-native.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { componentOracleAgreement,nativeOracleAnswers } from "./lib/candidate-component-oracle.mjs";
import { componentOracleVerifier,fetchComponentOracleUpload } from "./lib/candidate-component-oracle-upload.mjs";
import { componentOracleTargets as targets,oracleRoutes,replayOraclePackageSet } from "./lib/candidate-oracle-handoff.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [id,lib,route,out,saved,...extra]=process.argv.slice(2),l=corpusLibraries.find(x=>x.id===lib);
assert.ok(l && oracleRoutes.includes(route) && out && !extra.length);
const cwd=fileURLToPath(new URL("../",import.meta.url)),fixture=p=>execFileSync("git",["show",corpusCandidate+":"+p],{cwd});
const verifiedAnswers=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/oracle-answers.json",import.meta.url)));
assert.equal(verifiedAnswers.candidate,corpusCandidate); assert.equal(sha256(canonicalJson(verifiedAnswers.answers[lib])),nativeOracleAnswers[lib]);
const {run,job,a,log}=fetchComponentOracleUpload(id,lib,route);
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
const binaries=(hash,path)=>assert.equal(events.filter(s=>s===hash+"  "+path).length,1);
await withBoundedCandidateArchive(a,saved,300,async root=>{
	const read=(...p)=>readFile(join(root,...p)),raw=await read("comparison.json"),c=JSON.parse(raw);
	const label=lib+"/"+route+" checked: "; assert.deepEqual(events.filter(s=>s.startsWith(label)),[label+sha256(raw)]);
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inventoryBlob,c.id,c.route,c.helper,c.oracle],[
		1
		, corpusCandidate
		, componentOracleVerifier
		, "9d53f1ca9575d4c2b518f2d8ed9e8762df976538"
		, lib
		, route
		, sha256(fixture("tests/helpers/type-corpus-native.mjs"))
		, nativeOracleAnswers[lib]
	]);
	const runsRaw=await read("runs.json"),runs=JSON.parse(runsRaw),copies=[];
	assert.equal(c.runs,sha256(runsRaw)); const cases=corpusCases(l),observations=[],hostFacts={};
	for(const i of [0,1])
	{
		const pass=join(lib,route,"release-"+i),{receipt,result}=await replayOraclePackageSet(root,join(root,pass),targets);
		const modelBytes=await read(pass,"model.json"),model=JSON.parse(modelBytes),source=model.sourceIdentity;
		const config=JSON.parse(await read(pass,"lean-bridge.exports.json")); assert.deepEqual(Object.keys(config.targets).sort(),targets);
		assert.deepEqual(config.modules,[l.module]); assert.equal(Boolean(source.reviewedBindingIr),route==="reviewed-ir");
		if(source.reviewedBindingIr)
		{
			assert.equal(source.reviewedBindingIr.path,"reviewed.binding-ir.json");
			assert.equal(sha256(await read(pass,"reviewed.binding-ir.json")),source.reviewedBindingIr.sourceSha256);
		}
		else assert.deepEqual(config.exports,l.operations.map(x=>l.module+"."+x));
		assert.equal(model.bindingIrSha256,hashBindingIr(model.bindingIr)); assert.equal(receipt.profiles[0].bindingIrSha256,model.bindingIrSha256);
		assert.equal(receipt.source.treeSha256,source.sourceTreeSha256); assert.equal(model.profile,"native-library-v1");
		const archives=receipt.packages.map(p=>({target: p.target,archive: p.artifacts[0],runtime: p.runtimeIdentity})).sort((x,y)=>x.target.localeCompare(y.target));
		copies.push({receipt: result.receiptSha256,model: sha256(modelBytes),bindingIr: model.bindingIrSha256,source: source.sourceTreeSha256,archives});
		const declarations=validateCorpusDeclarations(l,model);
		for(const r of runs)
		{
			const pkg=receipt.packages.find(p=>p.target===r.profile),[artifact]=pkg.artifacts;
			assert.deepEqual(r.archive,{...artifact,target: pkg.target,name: pkg.name,version: pkg.version});
			assert.deepEqual(r.declarationEvidence.signatures,declarations); assert.deepEqual(r.oracle,verifiedAnswers.answers[lib]);
			assert.equal(source.lakeDependencies.snapshotSha256,r.lakeSnapshotSha256); assert.equal(source.leanCompilerSha256,r.oracleEvidence.leanCompilerSha256);
			assert.equal(r.oracleEvidence.sourceSha256,sha256(fixture("tests/fixtures/type-corpus/"+l.oracle)));
			for(const name of [l.module,l.pendingModule,"Corpus.Wire"])
				assert.equal(r.oracleEvidence.modules.find(m=>m.module===name)?.sha256,sha256(fixture("tests/fixtures/type-corpus/"+name.replaceAll(".","/")+".lean")));
			assert.ok(events.includes(r.oracleEvidence.version)); assert.equal(r.rejection.code,"native-elaboration-unsupported");
			assert.equal(r.rejection.export,l.pendingExport+"Variant"); if(r.reviewed) assert.deepEqual(r.reviewed.model,model);
			if(i) continue; // Both build receipts verified the same original blob; inspect its members once.
			const php=r.profile==="php-native",bytes=await read("blobs",artifact.sha256);
			const files=php ? readClosedPackageZip(bytes) : readTar(bytes,basename(artifact.path,".tar.gz"));
			const manifestPath=php ? "lean-bridge/package-receipt.json" : "lean-bridge-package.json",ns=php ? "lean-bridge/" : "share/lean-bridge/";
			const evidence=php ? r.php : r.wit,m=evidence.packageReceipt;
			assert.equal(files.get(manifestPath).toString(),canonicalJson(m));
			assert.deepEqual([...files.keys()].sort(),[manifestPath,...Object.keys(m.files)].sort());
			for(const [p,identity] of Object.entries(m.files))
			{ const member=files.get(p); assert.deepEqual({bytes: member.length,sha256: sha256(member)},identity); }
			assert.deepEqual(files.get(ns+"component/model.json"),modelBytes); assert.equal(sha256(files.get(ns+"runtime.json")),pkg.runtimeIdentity);
			assert.deepEqual(JSON.parse(files.get(ns+"component/binding-ir.json")),model.bindingIr);
			const validate=obs=>validateCorpusObservation(l,cases,r.oracle,obs); validate(r.observation);
			if(r.reviewed) validateReviewedCorpusBuild(r,l);
			if(php)
			{ validatePhpEvidence(r,l,validate); binaries(r.php.hostSha256,"/usr/bin/php"); binaries(r.php.composerSha256,"/usr/bin/composer"); }
			else
			{
				validateWitEvidence(r,l); binaries(r.wit.compilerSha256,"/usr/bin/cc");
				assert.equal(events.filter(s=>s.startsWith(r.wit.wasmToolsSha256+"  /") && s.endsWith("/.toolchains/wasm-tools/bin/wasm-tools")).length,1);
			}
			hostFacts[r.profile]={version: r.observation.hostVersion,inner: evidence.packageReceiptSha256,installed: sha256(canonicalJson(evidence)),results: sha256(canonicalJson(r.observation.results))};
			for(const x of cases)
			{
				const kind=corpusHostCase(x,r.profile).expectation.kind;
				if(!corpusCaseSupported(l,x,r.profile) || kind==="compile-rejection") continue;
				const o=r.observation.results.find(v=>v.id===x.id); assert.equal(o.status,kind==="lean-oracle" ? "matched" : "rejected-as-expected");
				observations.push([r.profile,x.id,o.status]);
			}
		}
	}
	assert.deepEqual(c.copies,copies); componentOracleAgreement(lib,route,copies,runs);
	assert.deepEqual((await readdir(join(root,"blobs"))).sort(),copies[0].archives.map(x=>x.archive.sha256).sort());
	const receipt=canonicalJson({
		candidate: corpusCandidate
		, verifier: componentOracleVerifier
		, scope: "installed-component-oracle"
		, lib
		, route
		, comparison: sha256(raw)
		, runs: c.runs
		, oracle: c.oracle
		, copy: copies[0]
		, hostFacts
		, observations
		, hosted: {run: run.id,attempt: run.run_attempt,job: job.id,conclusion: job.conclusion,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)}
	});
	await writeFile(out,receipt,{flag: "wx"}); console.log(lib+"/"+route+" archive: "+sha256(receipt));
});
