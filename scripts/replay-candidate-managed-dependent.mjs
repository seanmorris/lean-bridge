/** @file Replay both exact Maven/NuGet package builds and their source-free live-bound consumers. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {dependentManagedInputs,dependentManagedHosts as hosts,dependentManagedSettings as settings,livePins,checkLiveBindings,liveRefinements,liveOutputs} from "./lib/candidate-managed-dependent.mjs";
import {inspectManagedHandoff,checkManagedPackageTrace} from "./lib/candidate-managed-specialization-replay.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length,"Expected frozen checkout and new compact receipt");
const run=48268816464,job=148181034597,verifier="4c81a48cf9ab62b75ed2d58ac0cb1daf09250204",tag="managed-dependent";
const hash=v=>sha256(canonicalJson(v)),{sources,review,client,bounds}=await dependentManagedInputs(await realpath(checkout));
assert.equal(hash(sources),livePins.sources);assert.equal(hash(review),livePins.review);
const {uploads,pins,events,log}=callbackUploads({
	run
	, job
	, verifier
	, tag
	, workflow: "candidate-managed-dependent.yml"
	, title: "Installed value-dependent Fin in Java, Kotlin and C#"
	, setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Install pinned Lean and downstream managed tools"]
	, execution: "Run both clean builds and all relocated managed callers"},
k=>k==="control"?"Retain managed dependent caller reports and model comparisons":"Retain "+k.replace("-"," ")+" managed dependent package set");
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],json=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const name="package-set-receipt.json",boundHashes=Object.fromEntries(Object.keys(hosts).map(h=>[h,sha256(bounds[h])]));
const {groups,trials,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const groups={},trials={},expected=[],order=[];for(const route of routes)
{
		const dir=join(root,route),g=groups[route]=await json(join(dir,"group.json"));expected.push(route+"/group.json");
		assert.deepEqual(g,{candidate,verifier,route,sources,bounds: boundHashes,tools: g.tools,trials: g.trials});
		assert.match(g.tools.java,/22\.0\.2/u);assert.match(g.tools.javac,/22\.0\.2/u);assert.equal(g.tools.dotnet,"8.0.424");assert.equal(g.trials.length,2);assert.deepEqual(g.trials[0].semantic,g.trials[1].semantic);
		trials[route]={};for(const [idx,pass] of passes.entries())
{
			const d=join(dir,pass),prefix=route+"/"+pass+"/",rev=route==="reviewed-ir";
			expected.push(...[name,name+".sha256","model.json","trial.json","lean-bridge.exports.json",...(rev?["api.binding-ir.json"]:[])].map(k=>prefix+k));
			const modelBytes=await readFile(join(d,"model.json")),m=JSON.parse(modelBytes),config=await json(join(d,"lean-bridge.exports.json")),t=await json(join(d,"trial.json")),receipt=await json(join(d,name));
			assert.equal(await readFile(join(d,name+".sha256"),"utf8"),hash(receipt)+"  "+name+"\n");
			assert.deepEqual(config,{schemaVersion: 1,modules: ["DependentFin"],targets: settings});
			if(rev)assert.deepEqual(await json(join(d,"api.binding-ir.json")),review);
			checkLiveBindings(m.bindingIr);assert.equal(m.exports.length,2);assert.deepEqual(Object.fromEntries(m.exports.map(x=>[x.name,x.refinements])),liveRefinements);
			assert.equal(reviewedContractDifference(review,m.bindingIr),null);assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));assert.equal(m.component.id,"dependentfin@1.0.0");
			const src=m.sourceIdentity;assert.equal(src.sourceTreeSha256,livePins.trees[route]);assert.equal(src.exportConfigurationSource,canonicalJson(config));
			assert.equal(src.modules.find(x=>x.module==="DependentFin").source.sha256,sources["tests/fixtures/onboarding/native-dependent-fin/DependentFin.lean"]);
			assert.equal(Boolean(src.reviewedBindingIr),rev);if(rev)assert.deepEqual([src.reviewedBindingIr.source,src.reviewedBindingIr.sourceSha256],[canonicalJson(review),livePins.review]);
			const release={sourceTree: livePins.trees[route],binding: m.bindingIrSha256,model: sha256(modelBytes),receipt: hash(receipt),archives: Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]))};
			assert.deepEqual(t,{pass,route,release,clients: t.clients});assert.deepEqual(Object.keys(t.clients).sort(),Object.keys(hosts).sort());
			const observations={};for(const h of Object.keys(hosts))
{
				const cl=t.clients[h],outputs=cl.observations.map(o=>[o.original,o.relocated]);assert.equal(cl.checks,liveOutputs(h,outputs));
				assert.deepEqual(cl.observations.map(o=>[o.id,o.source]),[["original",sha256(client[h])],["boundary",boundHashes[h]]]);observations[h]={archive: cl.archive,checks: cl.checks,outputs};
}
			const semantic=hash({release,observations});assert.deepEqual(g.trials[idx],{semantic,original: hash(t)});trials[route][pass]={t,modelBytes,receipt};
			order.push(route+"/"+pass+": clean managed-dependent build and installed Fin callers",route+"/"+pass+" verified "+semantic);
}
		assert.deepEqual(trials[route].first.t.release,trials[route].second.t.release);
}
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(groups[r])])));
	order.push("Verified managed-dependent Fin routes: "+comparison);assert.deepEqual(events.filter(l=>/^(?:ordinary-source|reviewed-ir)\/(?:first|second)(?:: clean managed-dependent build and installed Fin callers| verified )|^Verified managed-dependent Fin routes: /u.test(l)),order);
	return {groups,trials,comparison};
});
const records={};for(const route of routes)
{records[route]={};for(const pass of passes)
{
	const key=pass+"-"+(route==="reviewed-ir"?"reviewed":"ordinary"),{t,modelBytes,receipt}=trials[route][pass];
	await withBoundedCandidateArchive(uploads[key],null,220,async handoff=>{
		const actual=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});assert.deepEqual(actual.receipt,receipt);assert.equal(actual.result.receiptSha256,t.release.receipt);
		assert.deepEqual(await nativeArtifactPaths(handoff),[name,name+".sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
		const packages=await inspectManagedHandoff({handoff,receipt,identity: t.release,modelBytes,settings,artifact: "dependentfin",namespace: "org/leanbridge/dependentfin"});
		for(const [h,v] of Object.entries(hosts))checkManagedPackageTrace(h,t.clients[h],packages[v.target],"org/leanbridge/dependentfin/1.0.0/dependentfin-1.0.0.jar",[sha256(client[h]),boundHashes[h]]);
		records[route][pass]={trial: t,packages};console.log("Replayed "+key+" dependent Maven/NuGet packages and three clients: "+t.release.receipt);
	});
}assert.deepEqual(records[route].first.packages,records[route].second.packages);}
const raw=canonicalJson({schemaVersion: 1,candidate,verifier,scope: "installed-managed-dependent-signatures",groups,records,contract: liveRefinements,comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log)});
await writeFile(out,raw,{flag: "wx"});console.log("Verified managed dependent receipt "+sha256(raw));
