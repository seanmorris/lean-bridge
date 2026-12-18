/** @file Replay individual portable packet archives against the model and both installed runs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {compileCopiedPythonGraphPackageModel} from "../../src/backends/python/copied-graph-package.mjs";
import {compileCopiedRubyGraphPackageModel} from "../../src/backends/ruby/copied-graph-package.mjs";
import {compileCopiedRustGraphPackageModel} from "../../src/backends/rust/copied-graph-package.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portableDependentArchive} from "./candidate-portable-dependent-replay.mjs";
import {portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
import {portablePacketHosts as hosts,portablePacketRoutes as routes,portablePacketPins,packetMemberSites,packetRejections} from "./candidate-portable-packet-inputs.mjs";
import {packetApi} from "./candidate-portable-packet-api.mjs";
import {readTrialJson} from "./candidate-trial-handoff.mjs";
const hash=v=>sha256(canonicalJson(v)),receiptName="package-set-receipt.json";
export const packetBuilds=["first","second"],portableSuites=["aliases","variants"];
/**
 * Select the verified producer and Packet suites for this replay.
 *
 * @param verifier - Revision of the independent verifier.
 * @param recursive - Select the recursive Packet suite instead of flat fields.
 */
export function packetProducerSpec(verifier,recursive=false)
{
	const selected=recursive?["recursive"]:portableSuites;
	return {
		verifier
		, workflow: "candidate-portable-packets.yml"
		, tag: recursive?"ci/vo1224-portable-recursive-field/":"ci/vo1224-portable-packets/"
		, groups: routes
		, title: "Installed packet members in Python Ruby and Rust"
		, steps: ["Check out the verifier","Check out the immutable candidate","Check the exact inputs and install pinned Lean and Rust","Select pinned downstream tools","Prepare the locked Python support wheel",...selected.flatMap(s=>["Run both clean "+s+" builds and all portable packet callers","Retain "+s+" packet control evidence",...packetBuilds.flatMap(p=>routes.map(r=>"Retain "+s+" "+p+" "+r+" packet archives"))])]
		, batches: Object.fromEntries(selected.map(s=>[s,{start: "clean portable-packet-"+s+" build and installed packet callers",finish: "Verified portable-packet-"+s+" packet routes: "}]))
		, uploads: Object.fromEntries(selected.flatMap(s=>["control",...packetBuilds.flatMap(p=>routes.map(r=>p+"-"+r))].map(k=>[s+"-"+k,["portable-packet-"+s+"-"+k+"-",k==="control"?24:220]])))};
}

/**
 * Read the original Packet control and its input identities.
 *
 * @param root - Root directory for this isolated replay.
 * @param suite - Selected application or signature suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param verifier - Revision of the independent verifier.
 * @param product - Immutable product revision under test.
 */
export async function packetControl(root,suite,inputs,verifier,product=candidate)
{
	assert.ok(product===candidate||product===workshopPackageProduct&&Object.hasOwn(portablePacketPins,suite));
	const lane=portablePacketPins[suite],groups={},staged={},want=[];
	const list=await nativeArtifactPaths(root),bounds=Object.fromEntries(Object.entries(inputs.bounds).map(([h,b])=>[h,sha256(b)]));
	for(const route of routes)
	{
		const reviewed=route==="reviewed-ir",json=f=>readTrialJson(join(root,route,f)),read=f=>readFile(join(root,route,f)),expect=f=>want.push(route+"/"+f);
		const cfg={schemaVersion: 1,modules: inputs.modules,targets: inputs.targets,...reviewed?{}:{exports: inputs.exports}};
		const g=groups[route]=await json("group.json");expect("group.json");
		assert.deepEqual([g.route,g.candidate,g.verifier,g.sources,g.bounds],[route,product,verifier,inputs.sources,bounds]);
		assert.match(g.tools.ruby,/^ruby 3\.3\.12 /u);assert.match(g.tools.cargo,/^cargo 1\.90\.0 /u);assert.match(g.tools.rustc,/^rustc 1\.90\.0 /u);assert.equal(g.trials.length,2);
		const vendor=await json("vendor/dependencies.json");expect("vendor/dependencies.json");assert.equal(vendor.archive,"rust-dependencies.tar.gz");expect("vendor/"+vendor.archive);
		const registry=await read("vendor/"+vendor.archive);assert.equal(sha256(registry),vendor.sha256);
		const version="4.16.0",wheel="typing_extensions-"+version+"-py3-none-any.whl";let dependency=null;
		if(list.includes(route+"/"+wheel))
		{const b=await read(wheel);assert.equal(sha256(b),pythonTypingWheels[version]);expect(wheel);dependency={name: "typing_extensions",version,archive: wheel,sha256: sha256(b),bytes: b.length};}
		const trials={};staged[route]={vendor,registry,dependency,trials};
		for(const pass of packetBuilds)
		{
			const pre=pass+"/";for(const f of [receiptName,receiptName+".sha256","lean-bridge.exports.json","trial.json","model.json",...(reviewed?["reviewed.binding-ir.json"]:[])])expect(pre+f);
			const receipt=await json(pre+receiptName),t=await json(pre+"trial.json"),modelBytes=await read(pre+"model.json"),m=JSON.parse(modelBytes);
			assert.equal(modelBytes.toString(),canonicalJson(m));assert.equal((await read(pre+receiptName+".sha256")).toString(),hash(receipt)+"  "+receiptName+"\n");
			assert.deepEqual(await json(pre+"lean-bridge.exports.json"),cfg);assert.equal(m.sourceIdentity.exportConfigurationSource,canonicalJson(cfg));
			if(reviewed)
			{assert.deepEqual(await json(pre+"reviewed.binding-ir.json"),inputs.review);
				const r=m.sourceIdentity.reviewedBindingIr;assert.deepEqual([r.path,r.source,r.sourceSha256],["reviewed.binding-ir.json",canonicalJson(inputs.review),lane.review]);}
			else assert.ok(!m.sourceIdentity.reviewedBindingIr);
			assert.equal(m.sourceIdentity.sourceTreeSha256,lane.trees[route]);assert.equal(receipt.source.treeSha256,lane.trees[route]);assert.equal(m.component.id,suite+"@1.0.0");
			assert.equal(reviewedContractDifference(inputs.review,m.bindingIr),null);assert.deepEqual(packetMemberSites(suite,m.bindingIr),inputs.sites);assert.equal(hashBindingIr(m.bindingIr),m.bindingIrSha256);
			assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(inputs.targets).sort());
			const release={
				sourceTree: lane.trees[route]
				, binding: m.bindingIrSha256
				, model: sha256(modelBytes)
				, receipt: hash(receipt)
				, vendor
				, archives: Object.fromEntries(receipt.packages.map(p=>{assert.equal(p.artifacts.length,1);return [p.target,p.artifacts[0]];}))};
			assert.deepEqual(t,{pass,route,release,clients: t.clients});trials[pass]={t,receipt,modelBytes};
		}
		assert.deepEqual(trials.first.t.release,trials.second.t.release);
	}
	assert.deepEqual(list,want.sort());assert.notEqual(staged[routes[0]].trials.first.t.release.receipt,staged[routes[1]].trials.first.t.release.receipt);
	return {groups,staged,bounds};
}

/**
 * Compare the review semantically, but derive binary layout from the compiler's actual declaration order.
 *
 * @param review - Reviewed binding input.
 * @param shipped - Interface shipped in the package.
 */
export function installedRecursiveAdapter(review,shipped)
{
	assert.equal(reviewedContractDifference(review,shipped),null);
	assert.deepEqual(packetMemberSites("recursive",shipped),packetMemberSites("recursive",review));
	const layouts=[compileCopiedPythonGraphPackageModel,compileCopiedRubyGraphPackageModel,compileCopiedRustGraphPackageModel].map(generate=>generate(shipped).layoutSha256);
	assert.equal(new Set(layouts).size,1);
	return {schemaVersion: 1,layoutSha256: layouts[0]};
}
/**
 * Open one Packet handoff and verify its build records.
 *
 * @param root - Root directory for this isolated replay.
 * @param suite - Selected application or signature suite.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param state - Recorded producer state for this build.
 * @param inputs - Pinned source files and tool inputs.
 */
export async function packetArtifacts(root,suite,route,pass,state,inputs)
{
	const {trials,vendor,registry,dependency}=state.staged[route],{receipt,t,modelBytes}=trials[pass];
	const conf=await readVerifiedPackageSetReceipt({receiptPath: join(root,receiptName)});assert.deepEqual(conf.receipt,receipt);assert.equal(conf.result.receiptSha256,t.release.receipt);
	assert.deepEqual(await nativeArtifactPaths(root),[receiptName,receiptName+".sha256",...Object.values(t.release.archives).map(a=>a.path)].sort());
	const publication={hosts,name: suite+"-api",module: "lean_"+suite,library: "lib"+suite+".so",paths: {python: "lean_"+suite+"/__init__.pyi",ruby: "lib/lean_bridge/"+suite+".rb",rust: "src/lib.rs"},checkApi: (h,text)=>packetApi(suite,h,text)};
	if(suite==="recursive")
	{
		const expected=installedRecursiveAdapter(inputs.review,JSON.parse(modelBytes).bindingIr);
		publication.checkPackage=(get,base)=>{
			const adapter=JSON.parse(get(base+"native-c-adapter.json"));
			assert.deepEqual(adapter.copiedGraph,expected);
			assert.equal(adapter.library,publication.library);
		};
	}
	const packages=await portableDependentArchive(root,receipt,modelBytes,vendor,registry,dependency,publication);
	const row=t.clients.rust[0].probes;assert.deepEqual([row.exit,row.source,row.sites],[101,sha256(inputs.invalid),packetRejections(suite,inputs.invalid,row.errors)]);
	const hostsAndSources=Object.fromEntries(Object.entries(hosts).map(([h,s])=>[h,{...s,source: sha256(inputs.client[h])}]));
	const api=Object.fromEntries(Object.entries(packages).map(([h,p])=>[h,p.api]));
	const proof=portableDirectFinTrial(t,route,pass,t.release,packages,{hosts: hostsAndSources,trees: portablePacketPins[suite].trees,bounds: state.bounds,api,output: portablePacketPins[suite].output,success: ()=>suite+"-packet"});
	assert.deepEqual(state.groups[route].trials[packetBuilds.indexOf(pass)],proof);return {trial: t,packages,proof};
}
