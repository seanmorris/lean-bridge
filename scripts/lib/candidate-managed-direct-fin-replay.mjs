/** @file Inspect the released managed APIs, all package members, and the original independent installation traces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {reviewedScalarHostIr} from "../../tests/helpers/reviewed-scalar-host-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkDirectFinDeclarations,directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {portableFinReview} from "./candidate-direct-fin-portable.mjs";
import {managedFinSettings,managedFinTrees,managedFinSources,managedFinHosts} from "./candidate-managed-direct-fin.mjs";
import {managedFinBounds,managedDirectFinTrial,checkManagedFinTools,managedFinJvmSurface,checkFinClr} from "./candidate-managed-direct-fin-trial.mjs";
import {inspectManagedHandoff} from "./candidate-managed-specialization-replay.mjs";
import {readPackageMetadata} from "./candidate-owned-nuget-surface.mjs";

const hash=v=>sha256(canonicalJson(v)),passes=["first","second"],review=reviewedScalarHostIr();
export const managedDirectVerifier="6b7c6fdef9a4a0c59fcd5a4c66c09a42d54ed9ff";
export const managedDirectSpec={
	groups: directFinRoutes,verifier: managedDirectVerifier,workflow: "candidate-managed-direct-fin.yml",tag: "ci/vo1224-managed-direct-fin/",
	title: "Install both direct Fin Maven and NuGet builds in three managed languages",start: "clean managed build and installed Fin callers",finish: "Verified managed Fin routes: ",
	steps: ["Check out the verifier and boundary clients","Check out the immutable candidate","Install pinned Lean and downstream managed tools","Run both clean builds and all relocated managed callers",
		...directFinRoutes.map(r=>"Retain "+r+" managed packages and both original installations")],
	uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["managed-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
/** Bind the exact two independently built packages of one author route to its original hosted run. */
export async function replayManagedDirectRoute(root,route,origin,blob)
{
	assert.ok(directFinRoutes.includes(route));const reviewed=route==="reviewed-ir",handoff=join(root,"handoff"),group=await readTrialJson(join(root,"group.json"));
	await assertTrialNames(root,["handoff","group.json",...passes]);
	assert.deepEqual([group.candidate,group.verifier,group.route,hash(group.sources),group.bounds],[corpusCandidate,managedDirectVerifier,route,managedFinSources,managedFinBounds]);
	for(const [p,d] of Object.entries(group.sources))assert.equal(sha256(blob(corpusCandidate,p)),d);
	for(const [h,v] of Object.entries(managedFinHosts))
	{
		assert.equal(sha256(blob(managedDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds."+v.ext)),group.bounds[h]);
		const source=blob(corpusCandidate,"tests/"+(h==="dotnet"?"dotnet":"jvm")+"-fin.test.mjs").toString();
		const parts=source.split("const "+h+"FinConsumer = () => "+String.fromCharCode(96));assert.equal(parts.length,2);
		const end=parts[1].indexOf("\n"+String.fromCharCode(96)+";");assert.ok(end>0);assert.equal(sha256(parts[1].slice(0,end+1)),v.source);
	}
	checkManagedFinTools(group.tools);
	const name="package-set-receipt.json",side=name+".sha256",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
	assert.equal(receipt.source.treeSha256,managedFinTrees[route]);const artifacts=Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]));
	await assertTrialNames(handoff,[name,side,"archives"]);await assertTrialNames(join(handoff,"archives"),Object.values(artifacts).flat().map(a=>basename(a.path)));
	const modelBytes=await readFile(join(root,"first/model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
	assert.deepEqual([model.component.id,model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256],["native-fin@1.0.0",binding,managedFinTrees[route]]);
	checkDirectFinDeclarations(model.bindingIr);assert.equal(hash(review),portableFinReview);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
	assert.equal(model.exports.length,7);assert.deepEqual(Object.fromEntries(model.exports.map(e=>[e.name,e.refinements])),directFinContract);
	const rev=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(rev),reviewed);if(reviewed)assert.deepEqual([rev.path,rev.sourceSha256,rev.source],["api.binding-ir.json",portableFinReview,canonicalJson(review)]);
	const release={sourceTree: managedFinTrees[route],binding,model: sha256(modelBytes),receipt: result.receiptSha256,archives: artifacts};
	const packages=await inspectManagedHandoff({root,receipt,identity: release,modelBytes,settings: managedFinSettings,artifact: "native-fin",namespace: "org/leanbridge/native_fin"});
	const jar=join(handoff,artifacts.maven.find(a=>a.path.endsWith(".jar")).path),jvm={};
	for(const path of Object.keys(packages.maven.api))
	{
		const facade=path.slice(0,-6).replaceAll("/",".");jvm[facade]=managedFinJvmSurface(facade,execFileSync("javap",["-J-XX:ActiveProcessorCount=1","-public","-s","-classpath",jar,facade],{encoding: "utf8",timeout: 30000}));
	}
	const reader=fileURLToPath(new URL("../fixtures/candidate-direct-fin-metadata/FinSurface.csproj",import.meta.url));
	const clr=checkFinClr(await readPackageMetadata(reader,"FinSurface",[join(handoff,artifacts.nuget[0].path)]),packages.nuget),originals=[];
	for(const [i,pass] of passes.entries())
	{
		const dir=join(root,pass);await assertTrialNames(dir,[name,side,"model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[]]);
		for(const f of [name,side])assert.deepEqual(await readFile(join(dir,f)),await readFile(join(handoff,f)));
		assert.deepEqual(await readFile(join(dir,"model.json")),modelBytes);
		assert.deepEqual(await readTrialJson(join(dir,"lean-bridge.exports.json")),{schemaVersion: 1,modules: ["NativeFin"],targets: managedFinSettings});if(reviewed)assert.deepEqual(await readTrialJson(join(dir,"api.binding-ir.json")),review);
		const t=await readTrialJson(join(dir,"trial.json")),row=managedDirectFinTrial(t,route,pass,release,packages);
		assert.deepEqual(row,group.trials[i]);assert.equal(row.semantic,origin.builds[route][i]);originals.push(t);
	}
	assert.equal(group.trials.length,2);assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {group,release,packages,surfaces: {jvm,clr},originals};
}
