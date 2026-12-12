/** @file Direct Fin signatures must compare against this call's earlier Nat, including after an SDK move. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {dependentFinRefinements,dependentFinReviewedIr,dependentFinTargets} from "../../tests/helpers/managed-dependent-fin.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";

export const liveProduct="c601940973e36c37c08b118f29538180f435b2ae",liveHarness="b5d8e263d1868e1c63e741ba3aaa010286c36f22",liveTest="4c40b2a87b6d42db47fc41b7157e0e1b049379777726099a6a713e44b776dbb5";
export const liveSdkTrees={ordinary: "2ac70ed957d7120e0616a198daf7b2eb330639acdaf9f68f92bf2b957dd6aae0",reviewed: "fbcf4f2bcfdbc35cd97d416d731569e609ed59407c6c439f80772eaff103595e"};
export const liveCallers={c: "0c724c694c1cde83e84578f3f258c1e984851dfe060dbe1a6492593f33eaeac9",cpp: "79241a4ae1b24b8f4c27c23578963f83d6f970bf990be86737e7c5ec850ba127","wit-wasi": "dff0c96a3f41cfc71eb0cf1dd0840977bd826205b62e17d1ce149b95dee2b3be"};
export const liveTitles={ordinary: "source-free installed host packages check a direct dependent Fin against the live earlier argument",reviewed: "independently reviewed host packages check a direct dependent Fin after source-free installation"};
export const liveConfig={schemaVersion: 1,modules: ["DependentFin"],targets: Object.fromEntries(Object.keys(liveCallers).map(h=>dependentFinTargets[h]))};
const testSource="2c178d2514e47200b63616e1a087c11cb17d1c19961b02eaa53ebf66a2e7d138",hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Both independently built clients must use their own package after moving, even with identical libraries at the old path.
 *
 * @param row - Deployment, public caller and authenticated archive member digests.
 */
export function checkLiveDeployment(row)
{
	const {profile,deployments,providers,checks}=row;assert.ok(Object.hasOwn(liveCallers,profile));assert.equal(row.caller,liveCallers[profile]);
	assert.equal(checks,2036);const stdout=sha256("dependent-fin-ok:"+checks+"\n"),stem="dependentfin-1.0.0-"+profile;
	const names=Object.keys(providers).sort(),components=names.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));assert.equal(components.length,1);
	assert.deepEqual(names,[...components,"libdependentfin.so","liblean_bridge_native.so","libleanshared.so",...(profile==="c"?["libdependentfin_gmp.so","libgmp.so.10"]:profile==="wit-wasi"?["libdependentfin_wasmtime.so","libwasmtime.so"]:[])].sort());
	Object.values(providers).forEach(hex);assert.equal(deployments.length,2);assert.deepEqual(deployments[0],deployments[1]);
	const stages=deployments[0],binary=stages.installed.binary;hex(binary);assert.deepEqual(Object.keys(stages).sort(),["installed","moved","reoccupied"]);
	for(const [stage,observed] of Object.entries(stages))
	{
		const root=profile+(stage==="installed"?"":"-relocated")+"/"+stem+"/lib/";
		assert.deepEqual(observed,{binary,stdout,providers: Object.fromEntries(names.map(n=>[n,{file: root+n,sha256: providers[n]}]))});
	}
}
/**
 * Inspect both compiler records and all actual retained SDK bytes, not just the producer's success flag.
 *
 * @param root - One author route's original records with sibling terminal TAP.
 * @param route - Ordinary or reviewed.
 */
export async function inspectLiveRoute(root,route)
{
	assert.ok(Object.hasOwn(liveSdkTrees,route));checkCorpusTap(await readFile(root+".tap","utf8"),liveTitles[route]);
	const read=p=>readFile(join(root,p)),tree=liveSdkTrees[route],review=route==="reviewed",hosts=Object.keys(liveCallers);
	const fields=["model.json","binding-ir.json","DependentFin.lean","lean-bridge.exports.json","package-set-receipt.json",...review?["api.binding-ir.json"]:[]];
	const inventory=["report.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"],documents={};
	const roots=[];
	for(const i of [0,1])
	{
		const f="build-"+i+"/roots.json";inventory.push(f);const r=JSON.parse(await read(f));
		assert.deepEqual(Object.keys(r).sort(),["author","consumer"]);Object.values(r).forEach(hex);roots.push(r);
	}
	assert.equal(new Set(roots.flatMap(Object.values)).size,4);
	for(const field of fields)
	{
		const first="build-0/"+field,second="build-1/"+field;inventory.push(first,second);documents[field]=await read(first);assert.deepEqual(await read(second),documents[field],field);
	}
	assert.equal(sha256(documents["DependentFin.lean"]),testSource);assert.equal(documents["lean-bridge.exports.json"].toString(),canonicalJson(liveConfig));
	if(review)assert.equal(documents["api.binding-ir.json"].toString(),canonicalJson(dependentFinReviewedIr()));
	const model=JSON.parse(documents["model.json"]),ir=JSON.parse(documents["binding-ir.json"]);
	assert.deepEqual(model.bindingIr,ir);assert.equal(model.bindingIrSha256,hashBindingIr(ir));
	assert.deepEqual(Object.fromEntries(model.exports.map(x=>[x.name,x.refinements])),dependentFinRefinements);
	assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.reviewedBindingIr?.source??null],[tree,review?canonicalJson(dependentFinReviewedIr()):null]);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
	assert.deepEqual(await read("handoff/package-set-receipt.json"),documents["package-set-receipt.json"]);assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),hosts);
	const raw=await read("report.json"),report=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(report));
	assert.deepEqual([report.schemaVersion,report.reproducible,report.reports.map(r=>r.profile)],[1,true,hosts]);
	assert.deepEqual(report.archives,Object.fromEntries(receipt.packages.flatMap(p=>p.artifacts.map(a=>[a.path,a.sha256]))));const rows=[];
	for(const o of report.reports)
	{
		const h=o.profile,pkg=receipt.packages.find(p=>p.target===h),[a]=pkg.artifacts,stem="dependentfin-1.0.0-"+h,wit=h==="wit-wasi";
		assert.deepEqual([pkg.artifacts.length,pkg.name,pkg.version,pkg.role,pkg.profile,pkg.ecosystem,pkg.runtimeDelivery,pkg.requires,a.path],[1,"dependentfin","1.0.0","component","native-library-v1",h,"embedded",[],"archives/"+stem+".tar.gz"]);
		assert.deepEqual(o.packages,[pkg]);assert.deepEqual(o.refinements,dependentFinRefinements);
		assert.deepEqual([o.sourceRemovedBeforeInstallation,o.handoffRelocatedBeforeInstallation,o.compilerFreePath,o.offlineInstall,o.path,o.sourceTreeSha256,o.modelSha256,o.bindingIrSha256,o.receiptSha256],[true,true,true,true,review?"reviewed-ir":"ordinary-source",tree,sha256(documents["model.json"]),model.bindingIrSha256,result.receiptSha256]);
		const p="handoff/"+a.path;inventory.push(p);const files=readClosedPackageTarGz(await read(p),{root: stem}),manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);
		assert.deepEqual([m.name,m.version,m.ecosystem,m.kind,m.bindingIrSha256,m.runtimeIdentity,m.glibcMinimumVersion],[pkg.name,pkg.version,h,wit?"lean-bridge-ordinary-wit-package":"lean-bridge-native-c-package",model.bindingIrSha256,pkg.runtimeIdentity,"2.38"]);
		assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
		for(const [n,id] of Object.entries(m.files))
		{const b=files.get(n);assert.deepEqual(id,{sha256: sha256(b),bytes: b.length},n);}
		assert.deepEqual(files.get("share/lean-bridge/component/model.json"),documents["model.json"]);
		assert.deepEqual(files.get("share/lean-bridge/component/binding-ir.json"),documents["binding-ir.json"]);assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);
		if(wit)
		{assert.equal(m.wasmtime,"42.0.1");assert.equal(sha256(files.get("component/dependentfin.wasm")),m.componentSha256);}
		const providers=Object.fromEntries(Object.keys(o.deployments[0].installed.providers).map(n=>[n,m.files["lib/"+n].sha256]));
		const row={profile: h,route,tree,roots,receipt: result.receiptSha256,binding: model.bindingIrSha256,model: o.modelSha256,archive: a,manifest: sha256(manifest),runtime: m.runtimeIdentity,caller: o.consumerSha256,checks: o.checks,deployments: o.deployments,providers,report: sha256(raw)};
		checkLiveDeployment(row);rows.push(row);files.clear();
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());return rows;
}
