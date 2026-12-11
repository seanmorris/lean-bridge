/** @file Bind the original WIT ownership calls to the actual SDK bytes and packaged Lean definitions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {ownedCheckedRecordManagedSelection} from "../../tests/helpers/owned-checked-record-managed-fixture.mjs";
import {installedOwnedCaller,installedWitCallerSource,witClaimApi} from "./candidate-owned-installed-shapes.mjs";
import {ownedClaimContract,ownedModuleSource,ownedRecordSites} from "./candidate-owned-record-model.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";

export const ownedProduct="c601940973e36c37c08b118f29538180f435b2ae",ownedTest="tests/owned-checked-record-managed-packaging.test.mjs";
export const ownedTestSha="d184aa64fe255c318078e6f25f81c63e17051b250230bff11a6bf3ea0882ab09";
export const ownedRoutes=["ordinary-full","ordinary-result-only","reviewed-full","reviewed-result-only"];
/**
 * Name of the original observed test (not its generator or source-only preflight).
 *
 * @param route - Selected author configuration.
 */
export const ownedTitle=route=>"installed "+route+" owned checked records execute through wit packages";
/** Read pinned caller and type expectations without accepting old deployment evidence. */
export async function witOwnedReference()
{
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/owned-wit-sites.json",import.meta.url));
	assert.equal(sha256(b),"57f1210eac0243cd90f3db6936977dd21becda63299b1fe61e5dd443fd64daf2");
	const r=JSON.parse(b);assert.deepEqual(r.rows.map(v=>v.route),ownedRoutes);return r.rows;
}
/**
 * Verify one original handoff, including the caller, receipts and content of every SDK file.
 *
 * @param folder - Report and receipt directory.
 * @param prior - Frozen source and semantic expectations, never successor execution evidence.
 * @param read - Immutable product source reader.
 * @param blobs - Directory containing the physical handoff when deduplicated.
 */
export async function inspectOwnedWit(folder,prior,read,blobs=folder)
{
	const {route}=prior,full=route.endsWith("-full"),profile="wit-wasi",selected=ownedCheckedRecordManagedSelection(route,"wit");
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),ownedTitle(route));
	const rawReport=await readFile(join(folder,"report.json")),report=JSON.parse(rawReport);
	assert.equal(rawReport.toString(),canonicalJson(report));assert.deepEqual([report.schemaVersion,report.profile,report.group,report.reports.length],[1,"installed-owned-checked-record-managed","wit",1]);
	const [r]=report.reports;
	assert.deepEqual([r.group,r.route,r.authorRoute,r.mode,r.profiles],["wit",route,selected.authorRoute,selected.mode,[profile]]);
	for(const k of ["sourceUnchanged","sourceFreeInstallation","handoffRemovedBeforeRelocatedExecution","relocatedInstallation","immutableInstalledInputs","deterministicReassembly"])assert.equal(r[k],true,k);
	const ids=installedOwnedCaller("wit",full,read),caller=installedWitCallerSource(read("tests/fixtures/structured-types/owned-checked-record-"+(full?"installed":"result-only")+".c"),full);
	assert.deepEqual(ids,prior.caller);assert.equal(sha256(caller),ids.installed);
	const lean=read("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean");assert.equal(sha256(lean),ownedModuleSource);
	const checks=full?928:14,output="owned-checked-record-"+(full?"":"result-only-")+profile+":"+checks+"\n";
	assert.deepEqual(r.observations,{[profile]: {checks,consumerSha256: ids.installed}});assert.deepEqual(r.repeated,{[profile]: {checks,stdout: output}});
	const hand=join(folder,"handoff"),artifactRoot=join(blobs,"handoff");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(hand,"package-set-receipt.json"),artifactRoot});
	const name=selected.configuration.targets[profile].name,stem=name+"-1.0.0-"+profile;
	assert.deepEqual([result.receiptSha256,result.archives,receipt.source.treeSha256,receipt.packages.length],[r.packageSetReceiptSha256,1,prior.tree,1]);
	const [pkg]=receipt.packages,[a]=pkg.artifacts;
	assert.deepEqual([pkg.target,pkg.ecosystem,pkg.profile,pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,a.path],[profile,profile,"native-library-v1",name,"1.0.0","component","embedded",[],1,"archives/"+stem+".tar.gz"]);
	assert.deepEqual(r.retainedPackageSet,{path: "evidence/wit/"+route+"/handoff",receiptSha256: result.receiptSha256,archives: 1,archiveBytes: a.bytes,files: [a.path,"package-set-receipt.json","package-set-receipt.json.sha256"]});
	assert.deepEqual(r.reassembled.packages,[{archive: basename(a.path),sha256: a.sha256}]);
	const archive=await readFile(join(artifactRoot,a.path)),files=readClosedPackageTarGz(archive,{root: stem}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	for(const [p,id] of Object.entries(m.files))
	{const b=files.get(p);assert.deepEqual({bytes: b.length,sha256: sha256(b)},id,p);}
	const share="share/lean-bridge/",modelBytes=files.get(share+"component/model.json"),model=JSON.parse(modelBytes),ir=model.bindingIr;
	assert.deepEqual(JSON.parse(files.get(share+"component/binding-ir.json")),ir);
	assert.deepEqual([m.schemaVersion,m.kind,m.ecosystem,m.name,m.version,m.pkgConfig,m.bindingIrSha256,m.runtimeIdentity,m.sourceIdentity],
		[2,"lean-bridge-owned-wit-package",profile,name,"1.0.0",name+"-wit",exchangeBindingHash(ir),pkg.runtimeIdentity,model.sourceIdentity]);
	assert.deepEqual([model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.source??null],
		[m.bindingIrSha256,prior.tree,selected.authorRoute==="reviewed"?canonicalJson(selected.reviewedIr):null]);
	assert.deepEqual(model.sourceIdentity.modules.filter(v=>v.module==="OwnedCheckedRecords").map(v=>v.source.sha256),[ownedModuleSource]);
	assert.equal(sha256(files.get(share+"runtime.json")),pkg.runtimeIdentity);assert.equal(m.componentSha256,sha256(files.get("component/"+name+".wasm")));
	const component=sha256(canonicalJson(JSON.parse(files.get(share+"component/native-component.json"))));
	assert.equal(component,r.reassembled.componentReceiptSha256);assert.equal(JSON.parse(files.get("native-wit-adapter.json")).componentReceiptSha256,component);
	const api=witClaimApi(files.get("include/owned_checked_records_wasmtime.h"),files.get("wit/"+name+".wit"),full);
	const sites=ownedRecordSites(model,full),contract=ownedClaimContract(model,lean,full,"native");assert.deepEqual([sites,contract,api],[prior.sites,prior.contract,prior.api]);
	const libraries=Object.keys(m.files).filter(p=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)).map(p=>basename(p)).sort();
	assert.deepEqual(libraries.filter(n=>!/^libcomponent_[a-f0-9]{20}\.so$/u.test(n)),["libgmp.so.10","liblean_bridge_native.so","libleanshared.so","libowned_checked_records_wasmtime.so","libwasmtime.so"]);assert.equal(libraries.length,6);
	const providers=Object.fromEntries(libraries.map(n=>[n,m.files["lib/"+n].sha256]));
	const row={profile,path: route,checks,stdout: sha256(output),libraries,archive: a,receipt: result.receiptSha256,manifest: sha256(raw),caller: ids.installed,binding: m.bindingIrSha256,model: sha256(modelBytes),source: prior.tree,runtime: pkg.runtimeIdentity,glibc: m.glibcMinimumVersion,sites,contract,api};
	files.clear();return {row,archive,caller,providers};
}

/**
 * Identify only the public sites actually exercised by all four validated SDKs.
 * The result-only surface does not have a callback. A resource inside a callback
 * record is not itself a resource-typed callback parameter.
 *
 * @param rows - Both full and result-only packages from both authors.
 */
export async function ownedWitDeploymentPositions(rows)
{
	const prior=await witOwnedReference();assert.deepEqual(rows.map(r=>r.path),ownedRoutes);
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);assert.equal(new Set(rows.map(r=>r.receipt)).size,4);
	const ids=new Set();
	for(const [i,r] of rows.entries())
	{
		const p=prior[i],full=p.route.endsWith("-full"),author=p.route.startsWith("reviewed-")?"reviewed-ir":"ordinary-source";
		assert.deepEqual([r.profile,r.source,r.caller,r.checks,r.sites,r.contract,r.api],["wit-wasi",p.tree,p.caller.installed,p.checks,p.sites,p.contract,p.api]);
		for(const slot of ["parameter","result"])ids.add(["wit-wasi","resource",author,slot].join("/"));
		if(!full)continue;
		for(const [shape,slots] of Object.entries({
			"checked-record": ["parameter","result","field","callback-parameter","callback-result"]
			, resource: ["field"]
			, subtype: ["field"]
			, proof: ["field","callback-parameter","callback-result"]
		}))for(const slot of slots)ids.add(["wit-wasi",shape,author,slot].join("/"));
	}
	assert.equal(ids.size,24);return [...ids].sort();
}
