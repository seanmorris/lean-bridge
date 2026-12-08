/** @file Retain the reproducible native specialization packages and exercise their original C and C++ callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {observeCFamilyConsumer} from "./lib/candidate-c-family-relocation.mjs";
import {nativeSpecializationProbes} from "./lib/candidate-native-specialization-probes.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const cwd=await realpath(checkout),verifier=process.env.GITHUB_SHA;assert.equal(await realpath(process.cwd()),cwd);assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {reviewedNativeSpecializationIr}=await load("tests/helpers/reviewed-native-specialization-fixture.mjs");
const {installSpecializationConsumer,nativeSpecializationEnvironment,nativeSpecializationTargets,nativeSpecializationSignatures,nativeSpecializations}=await load("tests/helpers/native-specialization-install.mjs");
const hosts=["c","cpp"],counts={c: 2016,cpp: 2011},targets=Object.fromEntries(hosts.map(p=>nativeSpecializationTargets[p]));
const fixture="tests/fixtures/onboarding/native-specializations",expected=reviewedNativeSpecializationIr();
const sources={},files=git("ls-tree","-r","--name-only",corpusCandidate,"--",fixture).toString().trim().split("\n");
assert.ok(files.includes(fixture+"/Specialized.lean"));
for(const p of [...files,...hosts.map(h=>"tests/fixtures/specialization-consumers/"+h+"."+h)])
{
	const b=git("show",corpusCandidate+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);
}
const save=(dir,file,item)=>writeFile(join(dir,file),canonicalJson(item),{flag: "wx"});
const configure=async(project,reviewed)=>{
	await mkdir(project);for(const p of files) await cp(join(cwd,p),join(project,p.slice(fixture.length+1)));
	const cfg={schemaVersion: 1,modules: ["Specialized"],...reviewed?{}:{exports: Object.keys(nativeSpecializationSignatures),specializations: nativeSpecializations},targets};
	await save(project,"lean-bridge.exports.json",cfg);if(reviewed) await save(project,"api.binding-ir.json",expected);
	return cfg;
};
const routes=["ordinary-source","reviewed-ir"],environment=nativeSpecializationEnvironment(hosts);
if(dest==="--preflight")
{
	const t=await mkdtemp(join(tmpdir(),"lb-native-specialization-preflight-"));
	try
	{
		const trees=[];
		for(const route of routes)
		{const p=join(t,route);await configure(p,route==="reviewed-ir");trees.push((await inspectLeanProject(p)).sourceTreeSha256);}
		assert.notEqual(trees[0],trees[1]);console.log("Verified native specialization inputs, route separation and executable caller sources");
	}
	finally
	{await rm(t,{recursive: true});}
	process.exit(0);
}
const output=resolve(dest);await mkdir(output);const all=[];
for(const route of routes)
{
	const dir=join(output,route);await mkdir(dir);const reviewed=route==="reviewed-ir",handoff=join(dir,"handoff"),builds=[];
	for(const pass of ["first","second"])
	{
		const author=await mkdtemp(join(tmpdir(),"lb-specialized-native-")),project=join(author,"project"),release=join(author,"release");
		try
		{
			console.log(route,pass,"building native packages");const cfg=await configure(project,reviewed);
			const {sourceTreeSha256}=await inspectLeanProject(project);
			const built=await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: Object.keys(targets),environment,cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const bytes=await readFile(join(release,"native/component/model.json")),model=JSON.parse(bytes);
			assert.equal(model.sourceIdentity.sourceTreeSha256,sourceTreeSha256);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
			assert.equal(reviewedContractDifference(expected,model.bindingIr),null);assert.equal(model.bindingIrSha256,built.bindingIrSha256);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),hosts);assert.ok(receipt.packages.every(p=>p.role==="component" && p.artifacts.length===1));
			assert.equal(receipt.source.treeSha256,sourceTreeSha256);
			const identity={receipt: result.receiptSha256,sourceTree: sourceTreeSha256,binding: built.bindingIrSha256,model: sha256(bytes),archives: receipt.packages.map(p=>p.artifacts[0])};
			if(!builds.length)
			{
				const retained=await retainPackageSetEvidence(release,handoff);assert.equal(retained.receiptSha256,identity.receipt);
				await writeFile(join(dir,"model.json"),bytes,{flag: "wx"});await save(dir,"lean-bridge.exports.json",cfg);if(reviewed) await save(dir,"api.binding-ir.json",expected);
			} else assert.deepEqual(identity,builds[0],"Independent native builds must match before one archive copy can stand for both");
			builds.push(identity);console.log(route,pass,"verified native handoff",identity.receipt);
		}
		finally
		{await rm(author,{recursive: true});}
		await assert.rejects(stat(author),{code: "ENOENT"});
	}
	const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")}),runs={};
	for(const profile of hosts)
	{
		const consumer=await mkdtemp(join(tmpdir(),"lb-specialized-installed-"));
		try
		{
			const opts={profile,consumer,handoff,packages: receipt.packages.filter(p=>p.target===profile),environment};
			const obs=await installSpecializationConsumer(opts);assert.equal(obs.checks,counts[profile]);
			assert.equal(obs.consumerSha256,sources["tests/fixtures/specialization-consumers/"+profile+"."+profile]);
			await observeCFamilyConsumer({...opts,fixture: {success: "specialization-ok"}},obs,output);
			const probes=await nativeSpecializationProbes(profile,join(consumer,profile,"specialized-1.0.0-"+profile,"include"));
			const {command,...portable}=obs;assert.equal(command,join(consumer,profile,"consumer"));runs[profile]={...portable,probes};
			console.log(route,profile,"source-free and relocated checks",obs.checks);
		}
		finally
		{await rm(consumer,{recursive: true});}
	}
	const comparison={candidate: corpusCandidate,verifier,route,sources,builds,runs};
	await save(dir,"comparison.json",comparison);console.log(route,"candidate native specialization receipt",sha256(canonicalJson(comparison)));all.push(builds[0]);
}
assert.notEqual(all[0].sourceTree,all[1].sourceTree);assert.notEqual(all[0].receipt,all[1].receipt);clean();
