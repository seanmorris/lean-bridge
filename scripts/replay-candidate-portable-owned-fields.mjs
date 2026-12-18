/** @file Authenticate both original installations, then audit each shipped file set without executing it. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {namedCandidateUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {inspectOwnedFieldArchive} from "./lib/candidate-portable-owned-field-archive.mjs";
import {fieldHosts,fieldRoutes,fieldTargets,checkPortableOwnedObservation,ownedFieldDigest as hash} from "./lib/candidate-portable-owned-fields.mjs";

const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length);
const cwd=await realpath(checkout),out=resolve(destination);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"});
assert.equal(git("rev-parse","HEAD").trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const load=p=>import(pathToFileURL(join(cwd,p)));
const {parseOwnedCheckedRecordTap}=await load("tests/helpers/owned-checked-record-hosted-output.mjs");
const {ownedCheckedRecordLanguageSelection: select}=await load("tests/helpers/owned-checked-record-language-fixture.mjs");
const inputs=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL("./run-candidate-portable-owned-fields.mjs",import.meta.url)),cwd,"--preflight"],{cwd}));
const lane={
	tag: "portable-owned-fields"
	, run: 48341166603
	, job: 148435700315
	, verifier: "c0ddd0d59afd8877a95768588cdcd1bba6131799"
	, workflow: "candidate-portable-owned-fields.yml"
	, title: "Verify owned record fields in the wheel, gem and crate"
	, setup: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check the exact inputs and install pinned Lean and Rust"
		, "Select pinned downstream tools"
		, "Prepare the locked Python support wheel"]
	, execution: "Exercise the candidate's installed field consumers twice"};
const keys=["control",...fieldRoutes],maxArchiveMiB=384;
const {uploads,pins,events,log}=namedCandidateUploads(lane,keys,k=>"Retain "+k+" owned-field evidence",{maxArchiveMiB});
const json=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v),p);return v;};
const versions=["3.11.18","3.12.16"],passes=["first","second"];
const {comparison,trials,rows}=await withBoundedCandidateArchive(uploads.control,null,16,async dir=>{
	const paths=["comparison.json"],c=await json(join(dir,paths[0]));
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.inputs],[1,corpusCandidate,lane.verifier,inputs]);
	assert.deepEqual(c.trials.map(t=>t.pass),passes);const rows={},expected=[];
	for(const [i,t] of c.trials.entries())
{
		const {pass,python}=t;assert.equal(python,versions[i]);expected.push(pass+": exercising four clean owned-field package sets");
		const tap=await readFile(join(dir,pass,"run.tap")),parsed=parseOwnedCheckedRecordTap(tap.toString());
		assert.equal(sha256(tap),t.tap);assert.deepEqual(parsed.tests,["owned checked-record language generators preserve the exact API modes"
			, "owned checked-record language consumers and recurring workflow stay registered"
			, ...fieldRoutes.map(r=>"installed "+r+" owned checked records execute through selected language archives")]);
		const report=await json(join(dir,pass,"report.json"));assert.equal(hash(report),t.report);paths.push(pass+"/report.json",pass+"/run.tap");
		assert.deepEqual([report.selectedProfiles,report.reports.map(r=>r.route)],[fieldHosts,fieldRoutes]);rows[pass]={};const cases={};
		for(const r of report.reports)
{
			const {route}=r,selected=select(route,fieldHosts),authority=inputs.routes[route],full=!selected.resultOnly,receipt=r.packageSetReceipt;
			assert.deepEqual([r.profiles,r.mode,r.authorRoute],[fieldHosts,selected.mode,selected.authorRoute]);
			for(const k of ["sourceUnchanged","sourceFreeInstallation","relocatedInstallation","handoffRemovedBeforeRelocatedExecution","deterministicReassembly","exactApiMode"])assert.equal(r[k],true,k);
			for(const k of ["constructorRejectionAndRecovery","earlyAndLateRejection","unchangedRejectedInputs","transferredInputCheckedBeforeHandoff","mixedOwnedAndCopiedTransport","hostCallbackRecovery","returnedClosureRecovery"])assert.equal(r[k],full,k);
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);assert.equal(receipt.source.treeSha256,authority.tree);
			const files=receipt.packages.flatMap(p=>p.artifacts);assert.deepEqual(r.retainedPackageSet,{receiptSha256: hash(receipt)
				, path: "evidence/combined-"+hash(fieldHosts).slice(0,12)+"/"+route+"/handoff"
				, archives: 3
				, archiveBytes: files.reduce((sum,f)=>sum+f.bytes,0)
				, files: [...files.map(f=>f.path),"package-set-receipt.json","package-set-receipt.json.sha256"].sort()});
			const hosts=Object.fromEntries(fieldHosts.map(h=>[h,checkPortableOwnedObservation(r,h,full,python)]));
			const diag=route+": "+fieldHosts.map(h=>h+"="+hosts[h].checks).join(", ");assert.equal(parsed.diagnostics.filter(line=>line===diag).length,1);
			cases[route]={receipt: hash(receipt),tree: authority.tree,binding: r.bindingIrSha256,hosts};rows[pass][route]=r;
}
		assert.deepEqual(cases,t.cases);expected.push(pass+" verified owned fields "+hash(cases));
}
	assert.deepEqual(c.trials[0].cases,c.trials[1].cases);
	const comparison=hash(c);expected.push("Verified installed portable owned fields "+comparison);
	assert.deepEqual(events.filter(s=>/^(first|second)(: exercising four clean owned-field package sets| verified owned fields )|^Verified installed portable owned fields /u.test(s)),expected);
	assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());return {comparison,trials: c.trials,rows};
});
const packages={};
for(const route of fieldRoutes)await withBoundedCandidateArchive(uploads[route],null,maxArchiveMiB,async dir=>{
	const selected=select(route,fieldHosts),paths=[];
	for(const pass of passes)
{
		const folder=join(dir,pass),r=rows[pass][route];
		const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,"package-set-receipt.json")});
		assert.deepEqual(receipt,r.packageSetReceipt);assert.equal(result.receiptSha256,r.retainedPackageSet.receiptSha256);
		const hosts={};for(const h of fieldHosts)
{
			const p=receipt.packages.find(p=>p.target===fieldTargets[h]);
			const reviewed=rows[pass]["reviewed-"+selected.mode].componentReceipts[h].sourceIdentity;
			hosts[h]=await inspectOwnedFieldArchive(folder,p,h,selected,inputs.routes[route],r,reviewed);
}
		if(pass==="first")packages[route]=hosts;else assert.deepEqual(hosts,packages[route]);
		paths.push(...r.retainedPackageSet.files.map(p=>pass+"/"+p));
}
	assert.deepEqual(await nativeArtifactPaths(dir),paths.sort());
	console.log("Verified both original installations and all three shipped adapters: "+route);
});
const compact=canonicalJson({
	schemaVersion: 1
	, scope: "installed-portable-owned-fields"
	, candidate: corpusCandidate
	, verifier: lane.verifier
	, inputs
	, comparison
	, trials
	, packages
	, hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins}
	, log: sha256(log)});
await writeFile(out,compact,{flag: "wx"});console.log("Verified original portable owned fields: "+sha256(compact));
