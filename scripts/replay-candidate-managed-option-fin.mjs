/** @file Replay the four original package sets and independently check which direction each bounded callback crossed. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkSecondReceipt} from "./lib/successor-subtype-upload.mjs";
import {checkReplyInputs,checkReplyTrial,optionRepairSources,originalOptionReplies} from "./lib/repaired-managed-option-fin.mjs";
import {managedReplyInputs,configureManagedReplies,replyHosts as hosts,replyTargets as settings,replyPins,managedReplyObserved} from "./lib/candidate-managed-option-fin.mjs";
import {optionRepliesConfig,optionReplyContract} from "./lib/candidate-fin-option-replies.mjs";
import {composerDependency,inspectComposerPackageEntry,checkComposerInstallations} from "./lib/candidate-composer-package-replay.mjs";
import {strictFinPhp} from "./lib/candidate-php-direct-fin.mjs";
import {inspectManagedHandoff,checkManagedPackageTrace} from "./lib/candidate-managed-specialization-replay.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const args=process.argv.slice(2),stage=args.at(-2)==="--stage"?args.splice(-2)[1]:null;
const [checkout,out,...rest]=args,repair=rest[0]==="--repair";assert.ok(checkout&&out&&(repair?rest.length===3:!rest.length));
const run=repair?Number(rest[1]):48348670530,job=repair?Number(rest[2]):148462781233;assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));
const verifier=repair?"041cba8750110aabe962a796a8d433f6170bb814":"c8fa7493a2de07b7c8973818879258d6974c614a",tag=repair?"repaired-managed-option-fin":"managed-option-fin";
const candidate=repair?workshopPackageProduct:corpusCandidate,old=repair?await originalOptionReplies():null;
const hash=v=>sha256(canonicalJson(v)),{sources,review,client,bounds,load}=await managedReplyInputs(await realpath(checkout),candidate);
if(repair)checkReplyInputs(old,sources);assert.equal(hash(sources),repair?optionRepairSources:replyPins.sources);assert.equal(hash(review),replyPins.review);
const contract=optionReplyContract(review),dependency=await composerDependency(load);
const {uploads,pins,events,log}=callbackUploads({
	run
	, job
	, verifier
	, tag
	, artifactStem: "managed-option-fin"
	, artifactProduct: candidate
	, workflow: "candidate-managed-option-fin.yml"
	, title: "Verify callback replies in C#, Java, Kotlin and native PHP"
	, setup: ["Check out the verifier and boundary clients","Check out the immutable candidate","Install pinned Lean and downstream managed and PHP tools","Authenticate Maven prerequisites and resolve offline"]
	, execution: "Run both builds and the four relocated applications"},
k=>k==="control"?"Retain managed callback caller reports and model comparisons":"Retain "+k.replace("-"," ")+" managed callback package set");
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],json=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const scratch=await mkdtemp(join(tmpdir(),"lb-replay-managed-replies-"));
try
{
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	for(const route of routes)
	{
		const root=join(scratch,route);await configureManagedReplies(checkout,root,route,review,settings);
		assert.equal((await inspectLeanProject(root)).sourceTreeSha256,replyPins.trees[route]);
	}
}finally
{await rm(scratch,{recursive: true});}
const name="package-set-receipt.json",boundHashes=Object.fromEntries(Object.keys(hosts).map(h=>[h,sha256(bounds[h])]));
const {groups,trials,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const groups={},trials={},expected=[],order=[],seen=new Set();for(const route of routes)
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
			assert.deepEqual(config,{...optionRepliesConfig(rev?"reviewed":"ordinary"),targets: settings});
			if(rev)assert.deepEqual(await json(join(d,"api.binding-ir.json")),review);
			assert.deepEqual(optionReplyContract(m.bindingIr),contract);assert.deepEqual(m.exports.map(e=>e.name).sort(),Object.keys(contract.calls).map(k=>"FinReplies."+k).sort());
			assert.equal(reviewedContractDifference(review,m.bindingIr),null);assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));assert.equal(m.component.id,"finreplies@1.0.0");
			const src=m.sourceIdentity;assert.equal(src.sourceTreeSha256,replyPins.trees[route]);assert.equal(src.exportConfigurationSource,canonicalJson(config));
			assert.equal(src.modules.find(x=>x.module==="FinReplies").source.sha256,sources["tests/fixtures/onboarding/native-fin-replies/FinReplies.lean"]);
			assert.equal(Boolean(src.reviewedBindingIr),rev);if(rev)assert.deepEqual([src.reviewedBindingIr.source,src.reviewedBindingIr.sourceSha256],[canonicalJson(review),replyPins.review]);
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(settings).sort());
			const release={contract,sourceTree: replyPins.trees[route],binding: m.bindingIrSha256,model: sha256(modelBytes),receipt: hash(receipt),archives: Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts]))};
			assert.deepEqual(t,{pass,route,release,clients: t.clients,...repair?{capture: t.capture}:{}});assert.deepEqual(Object.keys(t.clients).sort(),Object.keys(hosts).sort());
			if(repair)checkReplyTrial(old,route,pass,t,receipt.profiles[0].runtimeIdentity,seen);
			const observations={};for(const h of Object.keys(hosts))
{
				const cl=t.clients[h];observations[h]=managedReplyObserved(h,cl);
				if(h==="php-native")assert.deepEqual(cl.observations.map(o=>o.strict),[client[h],bounds[h]].map(b=>sha256(strictFinPhp(b))));
				assert.deepEqual(cl.observations.map(o=>[o.id,o.source]),[["original",sha256(client[h])],["boundary",boundHashes[h]]]);
}
			const semantic=hash({release,observations});assert.deepEqual(g.trials[idx],{semantic,original: hash(t)});trials[route][pass]={t,modelBytes,receipt};
			order.push(route+"/"+pass+": clean managed-option-fin build and installed host-produced optional Fin callers",route+"/"+pass+" verified "+semantic);
}
		assert.deepEqual(trials[route].first.t.release,trials[route].second.t.release);assert.notEqual(g.trials[0].original,g.trials[1].original);
}
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(groups[r])])));
	order.push("Verified managed-option-fin host-produced optional Fin routes: "+comparison);assert.deepEqual(events.filter(l=>/^(?:ordinary-source|reviewed-ir)\/(?:first|second)(?:: clean managed-option-fin build and installed host-produced optional Fin callers| verified )|^Verified managed-option-fin host-produced optional Fin routes: /u.test(l)),order);
	if(repair)
{assert.equal(seen.size,8);assert.equal(events.filter(s=>s==="Repaired optional Fin SDKs match both historical routes and four original callers").length,1);}
	return {groups,trials,comparison};
});
if(stage)await mkdir(stage); // A usable stage must contain the completion receipt written after both routes pass.
const records={};/**
 * Inspect the original release handoff and its recorded producer inputs.
 *
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param handoff - Release handoff for the downstream application.
 */
async function inspect(route,pass,handoff)
{
	const key=pass+"-"+(route==="reviewed-ir"?"reviewed":"ordinary"),{t,modelBytes,receipt}=trials[route][pass];
	const actual=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});assert.deepEqual(actual.receipt,receipt);assert.equal(actual.result.receiptSha256,t.release.receipt);
	assert.deepEqual(await nativeArtifactPaths(handoff),[name,name+".sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort());
	// The enclosing three-target receipt was verified above. Inspect each target with its own package format.
	const {maven,nuget}=settings,sub={...receipt,packages: receipt.packages.filter(p=>p.target==="maven"||p.target==="nuget")};
	const packages=await inspectManagedHandoff({handoff,receipt: sub,identity: t.release,modelBytes,settings: {maven,nuget},artifact: "finreplies",namespace: "org/leanbridge/finreplies"});
	const php="php-native",p=receipt.packages.find(p=>p.target===php);
	packages[php]=await inspectComposerPackageEntry(handoff,p,t.release.receipt,settings[php],modelBytes,load,dependency,"LeanFinreplies");
	assert.equal(packages[php].runtime,packages.maven.runtime);checkComposerInstallations(t.clients[php],packages[php],groups[route].tools);
	for(const [h,v] of Object.entries(hosts))if(h!==php)checkManagedPackageTrace(h,t.clients[h],packages[v.target],"org/leanbridge/finreplies/1.0.0/finreplies-1.0.0.jar",[sha256(client[h]),boundHashes[h]]);
	records[route][pass]={trial: t,packages};console.log("Replayed "+key+" original Maven, NuGet and Composer packages and four clients: "+t.release.receipt);
	if(stage&&pass==="first")await cp(handoff,join(stage,route),{recursive: true,errorOnExist: true,force: false});
}
for(const route of routes)
{records[route]={};const suffix=route.split("-")[0];
	if(repair)await withBoundedCandidateArchive(uploads["first-"+suffix],null,220,async first=>{
		await inspect(route,"first",first);
		await withBoundedCandidateArchive(uploads["second-"+suffix],null,1,second=>checkSecondReceipt(first,second,trials[route].second.t.release.receipt));
		await inspect(route,"second",first);
	});else for(const pass of passes)await withBoundedCandidateArchive(uploads[pass+"-"+suffix],null,220,root=>inspect(route,pass,root));
	assert.deepEqual(records[route].first.packages,records[route].second.packages);
}
const raw=canonicalJson({schemaVersion: 1,candidate,verifier,scope: repair?"repaired-installed-managed-option-fin":"installed-managed-option-fin",groups,records,contract,comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log)});
if(!repair)assert.equal(sha256(raw),"03f00d3da66e4562d12e07af33f607effce1ec0554b93fcc7cb55bdc67669071");
if(stage)await writeFile(join(stage,"producer.json"),raw,{flag: "wx"});
await writeFile(out,raw,{flag: "wx"});console.log("Verified managed callback receipt "+sha256(raw));
