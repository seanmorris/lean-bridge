/** @file Replay all four shipped package sets; no Lean, Maven or .NET build is performed here. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {inspectManagedHandoff} from "./lib/candidate-managed-specialization-replay.mjs";
import {checkDefaultSites,defaultTargets,defaultValues,managedDefaultInputs,managedDefaultPins} from "./lib/candidate-managed-defaults.mjs";
import {defaultsLane as lane,defaultWitness,factsHash as hash} from "./lib/candidate-managed-defaults-observations.mjs";

const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length,"Expected the frozen checkout and a new evidence file");
const {load,sources,review,invalid}=await managedDefaultInputs(await realpath(checkout));
const {optionalParameterExports,assertOptionalParameterIr,optionalParameterBinder}=await load("tests/helpers/optional-parameter-fixture.mjs");
const {checkOptionalParameterNativeComponentRecords}=await load("tests/helpers/optional-parameter-packages.mjs");
const {uploads,pins,log,events}=callbackUploads(lane,k=>k==="control"?"Retain managed defaults caller reports and model comparisons":"Retain "+k.replace("-"," ")+" managed defaults package set");
const routes=["ordinary","reviewed"],passes=["first","second"],name="package-set-receipt.json";
const json=async f=>{const b=await readFile(f),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const {groups,trials,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const groups={},trials={},inventory=[],messages=[];
	for(const route of routes)
{
		const dir=join(root,route),g=groups[route]=await json(join(dir,"group.json"));inventory.push(route+"/group.json");trials[route]={};
		assert.deepEqual(g,{route,candidate,verifier: lane.verifier,sources,tools: g.tools,trials: g.trials});assert.equal(g.tools.javac,"javac 22.0.2");assert.equal(g.tools.dotnet,"8.0.424");assert.match(g.tools.java,/22\.0\.2/u);
		assert.equal(g.trials.length,2);
		for(const [i,pass] of passes.entries())
{
			const d=join(dir,pass),rev=route==="reviewed",tree=managedDefaultPins.trees[route],prefix=route+"/"+pass+"/";
			inventory.push(...[name,name+".sha256","trial.json","model.json","lean-bridge.exports.json",...(rev?["api.binding-ir.json"]:[])].map(n=>prefix+n));
			const t=await json(join(d,"trial.json")),m=await json(join(d,"model.json")),modelBytes=Buffer.from(canonicalJson(m)),receipt=await json(join(d,name)),config=await json(join(d,"lean-bridge.exports.json"));
			assert.equal(await readFile(join(d,name+".sha256"),"utf8"),hash(receipt)+"  "+name+"\n");assert.equal(receipt.source.treeSha256,tree);
			assert.deepEqual(config,{schemaVersion: 1,modules: ["Defaults"],...rev?{}:{exports: optionalParameterExports},targets: defaultTargets});
			const src=m.sourceIdentity;assert.equal(src.sourceTreeSha256,tree);assert.equal(src.exportConfigurationSource,canonicalJson(config));
			const lean=src.modules.find(v=>v.module==="Defaults").source;assert.equal(lean.sha256,sources["tests/fixtures/onboarding/optional-parameters/Defaults.lean"]);
			assert.equal(Boolean(src.reviewedBindingIr),rev);
			if(rev)
{assert.deepEqual(await json(join(d,"api.binding-ir.json")),review);assert.deepEqual([src.reviewedBindingIr.source,src.reviewedBindingIr.sourceSha256],[canonicalJson(review),managedDefaultPins.review]);}
			const binder=optionalParameterBinder(route);assertOptionalParameterIr(m.bindingIr,[binder]);const sites=checkDefaultSites(m.bindingIr,binder);
			assert.equal(reviewedContractDifference(review,m.bindingIr),null);assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));
			const component=t.release.component;assert.deepEqual([component.declarations,component.authenticatedDefaults,component.modelSha256,component.bindingIrSha256],[7,7,sha256(modelBytes),m.bindingIrSha256]);
			const release={component,sites,tree,binding: m.bindingIrSha256,model: sha256(modelBytes),receipt: hash(receipt),archives: Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]))};
			assert.deepEqual(t,{pass,route,release,clients: t.clients});
			const semantic=hash({release,witness: defaultWitness(t,sources,invalid)});assert.deepEqual(g.trials[i],{semantic,original: hash(t)});
			messages.push(route+"/"+pass+": clean managed defaults build and installed callers",route+"/"+pass+" verified "+semantic);trials[route][pass]={t,modelBytes,receipt};
}
		assert.deepEqual(trials[route].first.t.release,trials[route].second.t.release);assert.equal(g.trials[0].semantic,g.trials[1].semantic);assert.notEqual(g.trials[0].original,g.trials[1].original);
}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(groups[r])])));
	messages.push("Verified managed defaults routes: "+comparison);assert.deepEqual(events.filter(l=>/^(?:ordinary|reviewed)\/(?:first|second)(?:: clean managed defaults build and installed callers| verified )|^Verified managed defaults routes: /u.test(l)),messages);
	return {groups,trials,comparison};
});
const records={};
for(const route of routes)
{
	records[route]={};
	for(const pass of passes)
	{
		const key=pass+"-"+route,{t,modelBytes,receipt}=trials[route][pass];
		records[route][pass]=await withBoundedCandidateArchive(uploads[key],null,220,async handoff=>{
			const verified=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});assert.deepEqual(verified.receipt,receipt);assert.equal(verified.result.receiptSha256,t.release.receipt);
			assert.deepEqual(await nativeArtifactPaths(handoff),[name,name+".sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
			const packages=await inspectManagedHandoff({
				handoff
				, receipt
				, identity: t.release
				, modelBytes
				, settings: defaultTargets
				, artifact: "optionalparameters"
				, namespace: "org/leanbridge/defaults"
				, checkComponent: async(read,prefix)=>assert.deepEqual(await checkOptionalParameterNativeComponentRecords(read,prefix),t.release.component)});
			defaultWitness(t,sources,invalid,packages);console.log("Verified "+key+" managed defaults packages, including both embedded compiler records: "+t.release.receipt);return {trial: t,packages};
		});
	}
	assert.deepEqual(records[route].first.packages,records[route].second.packages);
}
const raw=canonicalJson({schemaVersion: 1,candidate,verifier: lane.verifier,scope: "installed-managed-optional-parameters",groups,records,contract: defaultValues,comparison,hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: pins},log: sha256(log)});
await writeFile(out,raw,{flag: "wx"});console.log("Verified managed optional-parameter receipt "+sha256(raw));
