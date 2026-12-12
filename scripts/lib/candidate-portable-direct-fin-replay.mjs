/** @file Verify all original portable Fin package members and the two independently installed copies per route. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {reviewedScalarHostIr} from "../../tests/helpers/reviewed-scalar-host-fixture.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkFinVendor,openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {checkDirectFinDeclarations,directFinContract,directFinRoutes} from "./candidate-direct-fin.mjs";
import {directPortable,portableFinReview,portableFinSources,repairedPortableFinSources,portableFinTrees,portableFinBoundCallers} from "./candidate-direct-fin-portable.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkPortableFinApi,portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";

const hash=v=>sha256(canonicalJson(v)),passes=["first","second"];
export const portableDirectVerifier="90aec3e90884fb3663f16593e68c13837d5d1989";
export const repairedPortableDirectVerifier="85ac70e1a61109479255dab44c0af7e5d727bf59";
export const portableDirectSpec={
	groups: directFinRoutes
	, verifier: portableDirectVerifier
	, workflow: "candidate-portable-direct-fin.yml"
	, tag: "ci/vo1224-portable-direct-fin/"
	, title: "Install both direct Fin wheels, gems and crates and relocate their public callers"
	, start: "clean portable build and installed Fin callers"
	, finish: "Verified portable Fin routes: "
	, steps: [
		"Check out the verifier","Check out the immutable candidate"
		, "Check the exact inputs and install pinned Lean and Rust"
		, "Select pinned downstream tools","Prepare the locked Python support wheel"
		, "Run both clean builds and all relocated portable callers"
		, ...directFinRoutes.map(r=>"Retain "+r+" portable packages and both original installations")
	]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["portable-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
export const repairedPortableDirectSpec={
	...portableDirectSpec
	, verifier: repairedPortableDirectVerifier
	, tag: "ci/vo1224-repaired-portable-direct-fin/"
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["portable-direct-fin-"+r+"-"+workshopPackageProduct+"-",360]]))
};

const paths={python: "lean_native_fin/__init__.pyi",ruby: "lib/lean_bridge/native_fin.rb",rust: "src/lib.rs"};
const review=reviewedScalarHostIr(),targets=Object.values(directPortable).map(o=>o.target).sort();
const cfg={schemaVersion: 1,modules: ["NativeFin"],targets: Object.fromEntries(targets.map(t=>[t,{name: "native-fin",version: "1.0.0"}]))};
/**
 * Read one route at a time; first and second releases must agree byte-for-byte.
 *
 * @param root - Bounded extracted first-attempt ZIP of the selected route.
 * @param route - Original source or independently reviewed source.
 * @param origin - Ordered hosted runs authenticated from the build log.
 * @param blob - Read immutable files by Git commit and path.
 * @param repair - Require the repaired release's separate physical handoff and source pins.
 */
export async function replayPortableDirectRoute(root,route,origin,blob,repair=false)
{
	assert.ok(directFinRoutes.includes(route));const reviewed=route==="reviewed-ir",handoff=join(root,"handoff");
	const product=repair?workshopPackageProduct:corpusCandidate,verifier=repair?repairedPortableDirectVerifier:portableDirectVerifier;
	const group=await readTrialJson(join(root,"group.json"));assert.deepEqual([group.candidate,group.verifier,group.route],[product,verifier,route]);
	assert.equal(hash(group.sources),repair?repairedPortableFinSources:portableFinSources);for(const [p,d] of Object.entries(group.sources))assert.equal(sha256(blob(product,p)),d);
	assert.deepEqual(group.bounds,portableFinBoundCallers);for(const [h,x] of Object.entries(directPortable))assert.equal(sha256(blob(verifier,"tests/fixtures/candidate-direct-fin/bounds."+x.ext)),group.bounds[h]);
	assert.match(group.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(group.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(group.tools.rustc,/^rustc 1\.90\.0 /u);
	const name="package-set-receipt.json",side=name+".sha256",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,name)});
	assert.equal(receipt.source.treeSha256,portableFinTrees[route]);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),targets);
	const named=receipt.packages.flatMap(p=>p.artifacts.map(a=>basename(a.path)));
	await assertTrialNames(handoff,[name,side,"archives"]);await assertTrialNames(join(handoff,"archives"),named);
	const modelBytes=await readFile(join(root,"first/model.json")),model=JSON.parse(modelBytes),binding=hashBindingIr(model.bindingIr);
	assert.equal(model.component.id,"native-fin@1.0.0");assert.equal(model.bindingIrSha256,binding);assert.equal(model.sourceIdentity.sourceTreeSha256,portableFinTrees[route]);
	checkDirectFinDeclarations(model.bindingIr);assert.equal(hash(review),portableFinReview);assert.equal(reviewedContractDifference(review,model.bindingIr),null);
	assert.equal(model.exports.length,7);assert.deepEqual(Object.fromEntries(model.exports.map(x=>[x.name,x.refinements])),directFinContract);
	const rev=model.sourceIdentity.reviewedBindingIr;assert.equal(Boolean(rev),reviewed);if(reviewed)assert.deepEqual([rev.path,rev.sourceSha256,rev.source],["api.binding-ir.json",portableFinReview,canonicalJson(review)]);
	const vendorDir=join(root,"vendor"),vendor=await readTrialJson(join(vendorDir,"dependencies.json"));await assertTrialNames(vendorDir,["dependencies.json","rust-dependencies.tar.gz"]);
	const release={sourceTree: portableFinTrees[route],binding,model: sha256(modelBytes),receipt: result.receiptSha256,archives: {},vendor};
	const packages={},rootFiles=["handoff","vendor","group.json",...passes],originals=[];
	if(repair)
	{
		const second=join(root,"second-handoff");rootFiles.push("second-handoff");
		await assertTrialNames(second,[name,side,"archives"]);await assertTrialNames(join(second,"archives"),named);
		// Re-hash every archive in the independently built second handoff, not just its JSON receipt.
		const checked=await readVerifiedPackageSetReceipt({receiptPath: join(second,name)});assert.deepEqual(checked,{receipt,result});
	}
	for(const [h,{target}] of Object.entries(directPortable))
	{
		const p=receipt.packages.find(p=>p.target===target),[a]=p.artifacts;release.archives[target]=a;
		const {members,embedded,inner,base,lock,distribution}=await openPortableRelease(handoff,p,"native-fin","lean_native_fin","lean-bridge-ordinary-python-package");
		assert.deepEqual(members.get(base+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(members.get(base+"component/binding-ir.json")),model.bindingIr);
		assert.deepEqual([embedded.sourceIdentity,embedded.bindingIrSha256,embedded.runtimeIdentity],[model.sourceIdentity,binding,p.runtimeIdentity]);
		assert.equal(sha256(members.get(base+"runtime.json")),p.runtimeIdentity);
		const text=members.get(paths[h]),api=checkPortableFinApi(h,text.toString()),libs=[...members.entries()].filter(([f])=>basename(f)==="libnative_fin.so");
		assert.equal(libs.length,1);const [[,elf]]=libs;assert.deepEqual(elf.subarray(0,6),Buffer.from([127,69,76,70,2,1]));
		const fact={archive: a.sha256,api,implementation: sha256(text),adapter: sha256(elf),inner,fileSet: hash(embedded.files),runtime: p.runtimeIdentity};packages[h]=fact;
		if(h==="python")
		{
			const defs=members.get("lean_native_fin/__init__.py");assert.equal(checkPortableFinApi(h,defs.toString()),api);fact.implementation=sha256(defs);fact.interface=sha256(text);
			const meta=members.get(distribution+".dist-info/METADATA").toString().split("\n\n",1)[0].split("\n");assert.ok(meta.includes("Requires-Python: >=3.11"));
			const requires=meta.filter(x=>x.startsWith("Requires-Dist: ")).map(x=>x.slice(15));fact.requires=requires;fact.dependency=null;
			if(requires.length)
			{
				assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);const version="4.16.0",archive="typing_extensions-"+version+"-py3-none-any.whl",b=await readFile(join(root,archive));
				assert.equal(sha256(b),pythonTypingWheels[version]);rootFiles.push(archive);fact.dependency={name: "typing_extensions",version,archive,bytes: b.length,sha256: sha256(b)};
			}
		}
		if(h==="rust")fact.vendor=await checkFinVendor(vendorDir,lock,vendor);
	}
	assert.equal(new Set(Object.values(packages).map(p=>p.adapter)).size,1);assert.equal(new Set(Object.values(packages).map(p=>p.runtime)).size,1);await assertTrialNames(root,rootFiles);
	for(const [i,pass] of passes.entries())
	{
		const d=join(root,pass);await assertTrialNames(d,[name,side,"model.json","lean-bridge.exports.json","trial.json",...reviewed?["api.binding-ir.json"]:[]]);
		for(const f of [name,side])assert.deepEqual(await readFile(join(d,f)),await readFile(join(handoff,f)));
		assert.deepEqual(await readFile(join(d,"model.json")),modelBytes);assert.deepEqual(await readTrialJson(join(d,"lean-bridge.exports.json")),cfg);
		if(reviewed)assert.deepEqual(await readTrialJson(join(d,"api.binding-ir.json")),review);
		const trial=await readTrialJson(join(d,"trial.json")),result=portableDirectFinTrial(trial,route,pass,release,packages);
		assert.deepEqual(result,group.trials[i]);assert.equal(result.semantic,origin.builds[route][i]);originals.push(trial);
	}
	assert.equal(group.trials.length,2);assert.equal(group.trials[0].semantic,group.trials[1].semantic);assert.notEqual(group.trials[0].original,group.trials[1].original);
	return {group,release,packages,originals};
}
