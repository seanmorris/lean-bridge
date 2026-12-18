/** @file Build both C-family Fin routes twice and install each handoff after removing its producer. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {captureCFamilyDeployment} from "./lib/candidate-c-family-relocation.mjs";
import {observeDirectFinC} from "./lib/candidate-direct-fin-dispatch.mjs";
import {
	checkDirectFinDeclarations,configureDirectFin,directFinCallers,directFinChecks,directFinContract,
	directFinInputs,directFinReview,directFinRoutes,directFinTrees
} from "./lib/candidate-direct-fin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout && dest && !rest.length);
const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));
const {load,sources,review,nativeFinConsumer}=await directFinInputs(cwd);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const configure=async(project,route)=>{
	const cfg=await configureDirectFin(cwd,project,route,review);
	const {sourceTreeSha256}=await inspectLeanProject(project);assert.equal(sourceTreeSha256,directFinTrees[route]);
	return cfg;
};
const json=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),copy=(a,b)=>copyFile(a,b,constants.COPYFILE_EXCL);
if(dest==="--preflight")
{
	const root=await mkdtemp(join(tmpdir(),"lb-direct-fin-inputs-"));
	try
	{for(const route of directFinRoutes)await configure(join(root,route),route);}
	finally
	{await rm(root,{recursive: true});}
	console.log("Verified both author trees, independent Fin bounds, and original C/C++ caller sources.");process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
const {nativeFixtureEnvironment,installCopiedConsumer}=await load("tests/helpers/copied-fixture-install.mjs");
const {observeCppFinDispatch}=await load("tests/helpers/cpp-fin-dispatch.mjs");
const profiles=Object.keys(directFinCallers),environment=nativeFixtureEnvironment(profiles);
const output=resolve(dest),store=join(output,"archives"),archived=new Set(),groups={};
await mkdir(output);await mkdir(store);
for(const route of directFinRoutes)
{
	const routeDir=join(output,route),reviewed=route==="reviewed-ir",trials=[];await mkdir(routeDir);
	for(const pass of ["first","second"])
	{
		console.log(route+"/"+pass+": clean build and installed Fin callers");
		const scratch=await mkdtemp(join(tmpdir(),"lb-direct-fin-")),dir=join(routeDir,pass);await mkdir(dir);
		try
		{
			const author=join(scratch,"author"),projectRoot=join(author,"project"),outputRoot=join(author,"release");
			const consumer=join(scratch,"consumer"),handoff=join(scratch,"handoff");await mkdir(author);await mkdir(consumer);
			const cfg=await configure(projectRoot,route);
			const built=await buildCanonicalProject({projectRoot,outputRoot,targets: profiles,environment,cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			const modelBytes=await readFile(join(outputRoot,"native/component/model.json")),model=JSON.parse(modelBytes);
			assert.equal(model.sourceIdentity.sourceTreeSha256,directFinTrees[route]);assert.equal(Boolean(model.sourceIdentity.reviewedBindingIr),reviewed);
			if(reviewed)
			{
				assert.equal(model.sourceIdentity.reviewedBindingIr.source,canonicalJson(review));assert.equal(model.sourceIdentity.reviewedBindingIr.sourceSha256,directFinReview);
			}
			assert.equal(model.bindingIrSha256,built.bindingIrSha256);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
			assert.equal(model.exports.length,Object.keys(directFinContract).length);
			assert.deepEqual(Object.fromEntries(model.exports.map(e=>[e.name,e.refinements])),directFinContract);checkDirectFinDeclarations(model.bindingIr);
			await copyPackageSetHandoff(outputRoot,handoff);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),profiles);assert.equal(receipt.source.treeSha256,directFinTrees[route]);
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256"])await copy(join(handoff,f),join(dir,f));
			const archives={};
			for(const pkg of receipt.packages)
			{
				assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.artifacts.length],["native-fin","1.0.0","component",1]);
				const [a]=pkg.artifacts;archives[pkg.target]=a;
				if(!archived.has(a.sha256))
				{await copy(join(handoff,a.path),join(store,a.sha256+".tar.gz"));archived.add(a.sha256);}
			}
			await writeFile(join(dir,"model.json"),modelBytes,{flag: "wx"});await json(join(dir,"lean-bridge.exports.json"),cfg);
			if(reviewed)await json(join(dir,"api.binding-ir.json"),review);
			await rm(author,{recursive: true});await assert.rejects(lstat(author),{code: "ENOENT"});
			const clients={};
			for(const profile of profiles)
			{
				const packages=receipt.packages.filter(p=>p.target===profile),[pkg]=packages;
				const opts={profile,consumer,handoff,packages,environment,fixture: {source: nativeFinConsumer,success: "fin-ok",expectedChecks: directFinChecks[profile]}};
				const obs=await installCopiedConsumer(opts);assert.equal(obs.consumerSha256,directFinCallers[profile]);assert.ok(obs.offlineInstall && obs.compilerFreePath);
				const relocation=await captureCFamilyDeployment(opts,obs,modelBytes,"native_fin");
				await copy(join(consumer,profile,"consumer."+profile),join(dir,"caller."+profile));
				if(profile==="cpp")await rename(join(consumer,profile),join(consumer,"cpp-relocated"));
				const dispatch=profile==="c"?await observeDirectFinC({load,consumer,pkg,leanPrefix: environment.LEAN_BRIDGE_LEAN_PREFIX}):await observeCppFinDispatch({consumer,packages,model});
				const {command,...original}=obs;assert.equal(command,join(consumer,profile,"consumer"));
				clients[profile]={original,relocation,dispatch};
			}
			const release={sourceTree: directFinTrees[route],binding: built.bindingIrSha256,model: sha256(modelBytes),receipt: result.receiptSha256,archives};
			const semantic={release,clients: Object.fromEntries(profiles.map(p=>{const c=clients[p];return [p,{original: c.original,runs: c.relocation.runs,dispatch: c.dispatch.observed}];}))};
			const trial={pass,route,release,clients},digest=sha256(canonicalJson(semantic));await json(join(dir,"trial.json"),trial);
			trials.push({semantic: digest,original: sha256(canonicalJson(trial))});console.log(route+"/"+pass+" verified "+digest);
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.equal(trials[0].semantic,trials[1].semantic);groups[route]=trials;
}
assert.notEqual(groups[directFinRoutes[0]][0].semantic,groups[directFinRoutes[1]][0].semantic);
const comparison={candidate: corpusCandidate,verifier,sources,groups};await json(join(output,"comparison.json"),comparison);
console.log("Verified both direct Fin releases: "+sha256(canonicalJson(comparison)));
