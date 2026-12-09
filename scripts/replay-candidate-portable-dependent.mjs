/** Replay all four independent original releases, not just the first delivery and a second receipt. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {pythonTypingWheels} from "../tests/helpers/python-wheel-install.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {checkLiveBindings,livePins,liveRefinements} from "./lib/candidate-managed-dependent.mjs";
import {portableLive,portableLiveBounds,portableLiveInputs,portableLiveSettings,portableLiveTrees} from "./lib/candidate-portable-dependent.mjs";
import {portableDependentArchive,portableDependentTrial} from "./lib/candidate-portable-dependent-replay.mjs";
import {readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const [cwd,out,...extra]=process.argv.slice(2);assert.ok(cwd&&out&&!extra.length);
const run=48273572278,job=148197383189,verifier="6af591d1fcf3517c1855f315ac974efe12db6637",tag="portable-dependent";
const hash=v=>sha256(canonicalJson(v)),{sources,review}=await portableLiveInputs(await realpath(cwd));assert.equal(hash(review),livePins.review);
for(const {ext} of Object.values(portableLive))assert.equal(sha256(execFileSync("git",["show",verifier+":tests/fixtures/candidate-portable-dependent/bounds."+ext])),sources["verifier:bounds."+ext]);
const {uploads,pins,events,log}=callbackUploads({run,job,verifier,tag,workflow:"candidate-portable-dependent.yml",title:"Installed value-dependent Fin in Python Ruby and Rust",
	setup:["Check out the verifier","Check out the immutable candidate","Check the exact inputs and install pinned Lean and Rust","Select pinned downstream tools","Prepare the locked Python support wheel"],execution:"Run both clean builds and all relocated portable callers"},
	k=>k==="control"?"Retain portable dependent caller reports and model comparisons":"Retain "+k.replace("-"," ")+" portable dependent package set");
const routes=["ordinary-source","reviewed-ir"],passes=["first","second"],name="package-set-receipt.json",groups={},staged={},records={};
await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const list=await nativeArtifactPaths(root),want=[];
	for(const route of routes){
		const read=f=>readFile(join(root,route,f)),json=f=>readTrialJson(join(root,route,f)),expect=f=>want.push(route+"/"+f);
		expect("group.json");const g=groups[route]=await json("group.json");
		assert.deepEqual([g.candidate,g.verifier,g.route,g.sources,g.bounds],[candidate,verifier,route,sources,portableLiveBounds]);
		assert.match(g.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(g.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(g.tools.rustc,/^rustc 1\.90\.0 /u);assert.equal(g.trials.length,2);
		const vendor=await json("vendor/dependencies.json");expect("vendor/dependencies.json");assert.equal(vendor.archive,"rust-dependencies.tar.gz");expect("vendor/"+vendor.archive);
		const registry=await read("vendor/"+vendor.archive);assert.equal(sha256(registry),vendor.sha256);
		const version="4.16.0",wheel="typing_extensions-"+version+"-py3-none-any.whl";let dependency=null;
		if(list.includes(route+"/"+wheel)){const b=await read(wheel);assert.equal(sha256(b),pythonTypingWheels[version]);expect(wheel);dependency={name:"typing_extensions",version,archive:wheel,bytes:b.length,sha256:sha256(b)};}
		const rev=route==="reviewed-ir",trials={};staged[route]={trials,registry,vendor,dependency};
		for(const pass of passes){
			const pre=pass+"/";for(const f of [name,name+".sha256","trial.json","model.json","lean-bridge.exports.json",...rev?["api.binding-ir.json"]:[]])expect(pre+f);
			const modelBytes=await read(pre+"model.json"),m=JSON.parse(modelBytes),receipt=await json(pre+name),t=await json(pre+"trial.json");
			assert.equal((await read(pre+name+".sha256")).toString(),hash(receipt)+"  "+name+"\n");
			const cfg={schemaVersion:1,modules:["DependentFin"],targets:portableLiveSettings};assert.deepEqual(await json(pre+"lean-bridge.exports.json"),cfg);
			if(rev)assert.deepEqual(await json(pre+"api.binding-ir.json"),review);
			const src=m.sourceIdentity;assert.equal(src.sourceTreeSha256,portableLiveTrees[route]);assert.equal(src.exportConfigurationSource,canonicalJson(cfg));assert.equal(Boolean(src.reviewedBindingIr),rev);
			assert.equal(src.modules.find(x=>x.module==="DependentFin").source.sha256,sources["tests/fixtures/onboarding/native-dependent-fin/DependentFin.lean"]);
			if(rev)assert.deepEqual([src.reviewedBindingIr.path,src.reviewedBindingIr.source,src.reviewedBindingIr.sourceSha256],["api.binding-ir.json",canonicalJson(review),livePins.review]);
			assert.equal(m.component.id,"dependentfin@1.0.0");checkLiveBindings(m.bindingIr);assert.equal(reviewedContractDifference(review,m.bindingIr),null);
			assert.equal(m.bindingIrSha256,hashBindingIr(m.bindingIr));assert.equal(m.exports.length,2);assert.deepEqual(Object.fromEntries(m.exports.map(e=>[e.name,e.refinements])),liveRefinements);
			assert.equal(receipt.source.treeSha256,portableLiveTrees[route]);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(portableLiveSettings).sort());
			const release={sourceTree:portableLiveTrees[route],model:sha256(modelBytes),binding:m.bindingIrSha256,receipt:hash(receipt),vendor,archives:Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.target,p.artifacts[0]];}))};
			assert.deepEqual(t,{route,pass,release,clients:t.clients});trials[pass]={t,modelBytes,receipt};
		}
		assert.deepEqual(trials.first.t.release,trials.second.t.release);
	}
	assert.deepEqual(list,want.sort());
});
const order=[];for(const route of routes){
	const {trials,registry,vendor,dependency}=staged[route],g=groups[route];records[route]={};
	for(const [i,pass] of passes.entries()){
		const {t,receipt,modelBytes}=trials[pass],key=pass+"-"+(route==="ordinary-source"?"ordinary":"reviewed");
		await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
			const conf=await readVerifiedPackageSetReceipt({receiptPath:join(root,name)});assert.deepEqual(conf.receipt,receipt);assert.equal(conf.result.receiptSha256,t.release.receipt);
			assert.deepEqual(await nativeArtifactPaths(root),[name,name+".sha256",...Object.values(t.release.archives).map(a=>a.path)].sort());
			const packages=await portableDependentArchive(root,receipt,modelBytes,vendor,registry,dependency),proof=portableDependentTrial(t,route,pass,t.release,packages,sources);assert.deepEqual(g.trials[i],proof);
			records[route][pass]={trial:t,packages};order.push(route+"/"+pass+": clean portable-dependent build and installed Fin callers",route+"/"+pass+" verified "+proof.semantic);
			console.log("Replayed "+key+" wheel, gem, crate and installed callers: "+t.release.receipt);
		});
	}
	assert.equal(g.trials[0].semantic,g.trials[1].semantic);assert.deepEqual(records[route].first.packages,records[route].second.packages);
}
const comparison=hash(Object.fromEntries(routes.map(r=>[r,hash(groups[r])])));order.push("Verified portable-dependent Fin routes: "+comparison);
assert.deepEqual(events.filter(s=>/^(?:(ordinary-source|reviewed-ir)\/(first|second)(?:: clean portable-dependent build| verified )|Verified portable-dependent Fin routes: )/u.test(s)),order);
const raw=canonicalJson({schemaVersion:1,candidate,verifier,scope:"installed-portable-dependent-signatures",groups,records,contract:liveRefinements,comparison,log:sha256(log),hosted:{run,job,attempt:1,uploads:pins}});
await writeFile(out,raw,{flag:"wx"});console.log("Verified portable dependent receipt "+sha256(raw));
