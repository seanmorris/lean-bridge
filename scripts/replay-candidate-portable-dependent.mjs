/** @file Replay all four independent original releases, not just the first delivery and a second receipt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {pythonTypingWheels} from "../tests/helpers/python-wheel-install.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPortableSignatureInputs,checkPortableSignatureBuild,portableSignatureHistory} from "./lib/repaired-portable-signature-builds.mjs";
import {checkPortableResolver} from "./lib/successor-portable-checked-resolution.mjs";
import {checkLiveBindings,livePins,liveRefinements} from "./lib/candidate-managed-dependent.mjs";
import {portableLive,portableLiveBounds,portableLiveInputs,portableLiveSettings,portableLiveTrees} from "./lib/candidate-portable-dependent.mjs";
import {portableDependentArchive,portableDependentTrial} from "./lib/candidate-portable-dependent-replay.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkDefaultSites,defaultValues,managedDefaultPins} from "./lib/candidate-managed-defaults.mjs";
import {portableDefaultHosts,portableDefaultInputs,portableDefaultTrees} from "./lib/candidate-portable-defaults.mjs";
import {portableDefaultsArchive,portableDefaultsTrial} from "./lib/candidate-portable-defaults-replay.mjs";
const [cwd,out,...extra]=process.argv.slice(2),defaults=extra[0]==="--defaults";assert.ok(cwd&&out);if(defaults)extra.shift();
const repair=extra[0]==="--repair";let runId,jobId;if(repair)
{extra.shift();[runId,jobId]=extra.splice(0,2).map(Number);assert.ok([runId,jobId].every(n=>Number.isSafeInteger(n)&&n>0));}
let stage;if(extra[0]==="--stage")
{extra.shift();assert.ok(extra[0]);stage=resolve(extra.shift());}assert.deepEqual(extra,[]);
const suite=defaults?"defaults":"dependent",candidate=repair?workshopPackageProduct:corpusCandidate,history=await portableSignatureHistory(suite),roots=new Set();
const lane=defaults?{run: 48277193990,job: 148209944371,verifier: "52c7c08a849bcfb8a0f83e68983cf1bfdbda4ede",tag: "portable-defaults",label: "portable defaults",kind: "defaults",title: "Installed optional parameters in Python Ruby and Rust",module: "Defaults",fixture: "optional-parameters",review: managedDefaultPins.review,hosts: portableDefaultHosts,trees: portableDefaultTrees,inputs: portableDefaultInputs,scope: "installed-portable-optional-parameters"}
	:{run: 48273572278,job: 148197383189,verifier: "6af591d1fcf3517c1855f315ac974efe12db6637",tag: "portable-dependent",label: "portable dependent",kind: "Fin",title: "Installed value-dependent Fin in Python Ruby and Rust",module: "DependentFin",fixture: "native-dependent-fin",review: livePins.review,hosts: portableLive,trees: portableLiveTrees,inputs: portableLiveInputs,scope: "installed-portable-dependent-signatures"};
const {tag}=lane,run=repair?runId:lane.run,job=repair?jobId:lane.job,verifier=repair?"c9cf8e4de556d62292cf09d52193fafbcff717a7":lane.verifier,hash=v=>sha256(canonicalJson(v)),inputs=await lane.inputs(await realpath(cwd),candidate),{sources,review}=inputs;assert.equal(hash(review),lane.review);
if(repair)checkPortableSignatureInputs(suite,history,sources);
const bounds=defaults?Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)])):portableLiveBounds,settings=defaults?inputs.targets:portableLiveSettings;
const exports=defaults?(await inputs.load("tests/helpers/optional-parameter-fixture.mjs")).optionalParameterExports:null;
for(const {ext} of Object.values(lane.hosts))assert.equal(sha256(execFileSync("git",["show",verifier+":tests/fixtures/candidate-"+tag+"/bounds."+ext])),sources["verifier:bounds."+ext]);
const {uploads,pins,events,log}=callbackUploads({
	run
	, job
	, verifier
	, tag: repair?"repaired-"+tag:tag
	, artifactStem: tag
	, artifactProduct: candidate
	, workflow: "candidate-"+tag+".yml"
	, title: lane.title
	, setup: ["Check out the verifier","Check out the immutable candidate","Check the exact inputs and install pinned Lean and Rust","Select pinned downstream tools","Prepare the locked Python support wheel"]
	, execution: "Run both clean builds and all relocated portable callers"},
k=>k==="control"?"Retain "+lane.label+" caller reports and model comparisons":"Retain "+k.replace("-"," ")+" "+lane.label+" package set");
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="package-set-receipt.json",groups={},staged={},records={};
if(stage)await mkdir(stage);
await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const list=await nativeArtifactPaths(root),want=[];
	for(const route of routes)
{
		const read=f=>readFile(join(root,route,f)),json=f=>readTrialJson(join(root,route,f)),expect=f=>want.push(route+"/"+f);
		expect("group.json");const g=groups[route]=await json("group.json");
		assert.deepEqual([g.candidate,g.verifier,g.route,g.sources,g.bounds],[candidate,verifier,route,sources,bounds]);
		assert.match(g.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(g.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(g.tools.rustc,/^rustc 1\.90\.0 /u);assert.equal(g.trials.length,2);
		const vendor=await json("vendor/dependencies.json");expect("vendor/dependencies.json");assert.equal(vendor.archive,"rust-dependencies.tar.gz");expect("vendor/"+vendor.archive);
		const registry=await read("vendor/"+vendor.archive);assert.equal(sha256(registry),vendor.sha256);
		const version="4.16.0",wheel="typing_extensions-"+version+"-py3-none-any.whl";let dependency=null;
		if(list.includes(route+"/"+wheel))
{const b=await read(wheel);assert.equal(sha256(b),pythonTypingWheels[version]);expect(wheel);dependency={name: "typing_extensions",version,archive: wheel,bytes: b.length,sha256: sha256(b)};}
		const rev=route==="reviewed-ir",trials={};staged[route]={trials,registry,vendor,dependency};
		if(stage)
{
			const dst=join(stage,route);await mkdir(dst);await cp(join(root,route,"vendor"),join(dst,"vendor"),{recursive: true,errorOnExist: true,force: false});
			if(dependency)await cp(join(root,route,wheel),join(dst,wheel),{errorOnExist: true,force: false});
}
		if(repair)
{assert.deepEqual(g.tools,history.groups[route].tools);assert.equal(g.compilations.length,2);}
		for(const pass of passes)
{
			const pre=pass+"/";for(const f of [name,name+".sha256","trial.json","model.json","lean-bridge.exports.json",...rev?["api.binding-ir.json"]:[]])expect(pre+f);
			const modelBytes=await read(pre+"model.json"),m=JSON.parse(modelBytes),receipt=await json(pre+name),t=await json(pre+"trial.json");
			assert.equal((await read(pre+name+".sha256")).toString(),hash(receipt)+"  "+name+"\n");
			const cfg={schemaVersion: 1,modules: [lane.module],...defaults&&!rev?{exports}:{},targets: settings};assert.deepEqual(await json(pre+"lean-bridge.exports.json"),cfg);
			if(rev)assert.deepEqual(await json(pre+"api.binding-ir.json"),review);
			const src=m.sourceIdentity;assert.equal(src.sourceTreeSha256,lane.trees[route]);assert.equal(src.exportConfigurationSource,canonicalJson(cfg));assert.equal(Boolean(src.reviewedBindingIr),rev);
			assert.equal(src.modules.find(x=>x.module===lane.module).source.sha256,sources["tests/fixtures/onboarding/"+lane.fixture+"/"+lane.module+".lean"]);
			if(rev)assert.deepEqual([src.reviewedBindingIr.path,src.reviewedBindingIr.source,src.reviewedBindingIr.sourceSha256],["api.binding-ir.json",canonicalJson(review),lane.review]);
			assert.equal(m.component.id,lane.module.toLowerCase()+"@1.0.0");assert.equal(reviewedContractDifference(review,m.bindingIr),null);assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));
			if(defaults)
{checkDefaultSites(m.bindingIr,rev?"value0":"arg0");assert.deepEqual([t.release.component.declarations,t.release.component.authenticatedDefaults,t.release.component.modelSha256,t.release.component.bindingIrSha256],[7,7,sha256(modelBytes),m.bindingIrSha256]);}
			else
{checkLiveBindings(m.bindingIr);assert.equal(m.exports.length,2);assert.deepEqual(Object.fromEntries(m.exports.map(e=>[e.name,e.refinements])),liveRefinements);}
			assert.equal(receipt.source.treeSha256,lane.trees[route]);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(settings).sort());
			const release={sourceTree: lane.trees[route],model: sha256(modelBytes),binding: m.bindingIrSha256,receipt: hash(receipt),vendor,...defaults?{component: t.release.component}:{},archives: Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.target,p.artifacts[0]];}))};
			assert.deepEqual(t,{route,pass,release,clients: t.clients});trials[pass]={t,modelBytes,receipt};
			if(repair)
{
				const original=history.records[route][pass].trial;assert.deepEqual(release,original.release);
				checkPortableSignatureBuild(g.compilations[passes.indexOf(pass)],original,hash(cfg),rev?lane.review:null,roots);
				for(const [h,{target}] of Object.entries(lane.hosts))for(const [i,trace] of t.clients[h].entries())
{
					const old=original.clients[h][i];checkPortableResolver(defaults?"optionalparameters":"dependentfin",{
						profile: h,trace
						, pkg: receipt.packages.find(p=>p.target===target)
						, client: old.source
						, bounds: old.bounds
						, vendor
						, version: old.version
						, requires: old.requires});
}
}
}
		assert.deepEqual(trials.first.t.release,trials.second.t.release);
}
	assert.deepEqual(list,want.sort());
});
const order=[];for(const route of routes)
{
	const {trials,registry,vendor,dependency}=staged[route],g=groups[route];records[route]={};
	for(const [i,pass] of passes.entries())
	{
		const {t,receipt,modelBytes}=trials[pass],key=pass+"-"+(route==="ordinary-source"?"ordinary":"reviewed");
		await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
			const conf=await readVerifiedPackageSetReceipt({receiptPath: join(root,name)});assert.deepEqual(conf.receipt,receipt);assert.equal(conf.result.receiptSha256,t.release.receipt);
			assert.deepEqual(await nativeArtifactPaths(root),[name,name+".sha256",...Object.values(t.release.archives).map(a=>a.path)].sort());
			const packages=await (defaults?portableDefaultsArchive:portableDependentArchive)(root,receipt,modelBytes,vendor,registry,dependency,...defaults?[route,t.release.component]:[]);
			const proof=(defaults?portableDefaultsTrial:portableDependentTrial)(t,route,pass,t.release,packages,sources,inputs.invalid);assert.deepEqual(g.trials[i],proof);
			if(repair)
{
				assert.deepEqual(packages,history.records[route][pass].packages);assert.equal(proof.semantic,history.groups[route].trials[i].semantic);
				if(defaults)assert.deepEqual(t.clients.rust[0].probes.lines,history.records[route][pass].trial.clients.rust[0].probes.lines);
}
			if(stage&&i===0)await cp(root,join(stage,route,"handoff"),{recursive: true,errorOnExist: true,force: false});
			records[route][pass]={trial: t,packages};order.push(route+"/"+pass+": clean "+tag+" build and installed "+lane.kind+" callers",route+"/"+pass+" verified "+proof.semantic);
			console.log("Replayed "+key+" wheel, gem, crate and installed callers: "+t.release.receipt);
		});
	}
	assert.equal(g.trials[0].semantic,g.trials[1].semantic);assert.deepEqual(records[route].first.packages,records[route].second.packages);
}
const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(groups[r])])));order.push("Verified "+tag+" "+lane.kind+" routes: "+comparison);
assert.deepEqual(events.filter(s=>/^(?:(ordinary-source|reviewed-ir)\/(first|second)(?:: clean portable-(?:defaults|dependent) build| verified )|Verified portable-(?:defaults|dependent) (?:defaults|Fin) routes: )/u.test(s)),order);
const result={schemaVersion: 1,candidate,verifier,scope: (repair?"repaired-":"")+lane.scope,groups,records,contract: defaults?defaultValues:liveRefinements,comparison,log: sha256(log),hosted: {run,job,attempt: 1,uploads: pins}};
if(repair)assert.equal(roots.size,8);else assert.deepEqual(result,history);
const raw=canonicalJson(result);
if(stage)for(const route of routes)await writeFile(join(stage,route,"origin.json"),canonicalJson({
	product: candidate,suite,route,release: records[route].first.trial.release
	, producer: sha256(raw)
	, run
	, job
	, attempt: 1
	, log: result.log
	, control: pins.control
	, upload: pins["first-"+(route==="ordinary-source"?"ordinary":"reviewed")]}),{flag: "wx"});
await writeFile(out,raw,{flag: "wx"});console.log("Verified "+lane.label+" receipt "+sha256(raw));
