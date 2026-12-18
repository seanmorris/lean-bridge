/** @file Verify two cold native effect builds and each source-free downstream deployment against its own suite contract. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";

const hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const coords=(spec,h)=>{
	const name=spec.pkgName(h),abi="lbc_"+name.replaceAll("-","_");
	return {name,stem: name+"-1.0.0-"+h,abi,libs: ["lib"+abi+".so","liblean_bridge_native.so","libleanshared.so"],cmake: "LeanBridge"+abi.split("_").map(w=>w[0].toUpperCase()+w.slice(1)).join("")};
};
/**
 * Authenticate the complete SDK, including the shipped API and its compiler witness.
 *
 * @param spec - Pinned effect suite.
 * @param dir - Pass/route/host evidence.
 * @param host - Expected host.
 * @param route - Author selection.
 * @param blobs - First pass's handoff on offline replay.
 */
export async function inspectDeliverySdk(spec,dir,host,route,blobs=join(dir,"handoff"))
{
	const tree=spec.trees[host][route],profile="native-"+host+"-"+spec.kind+"-v1",{name,stem,abi,libs,cmake}=coords(spec,host);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json"),artifactRoot: blobs});assert.equal(receipt.packages.length,1);
	const [pkg]=receipt.packages,[archive]=pkg.artifacts;
	assert.deepEqual([receipt.source.treeSha256,receipt.component.id,pkg.role,pkg.name,pkg.version,pkg.target,pkg.ecosystem,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,archive.path],[tree,spec.suite+"@1.0.0","component",name,"1.0.0",host,host,profile,"embedded",[],1,"archives/"+stem+".tar.gz"]);
	assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: spec.binding,runtimeIdentity: pkg.runtimeIdentity}]);
	const bytes=await readFile(join(blobs,archive.path)),files=readClosedPackageTarGz(bytes,{root: stem}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
	assert.deepEqual([m.kind,m.name,m.version,m.ecosystem,m.profile,m.glibcMinimumVersion,m.cmakePackage,m.cmakeTarget,m.pkgConfig,m.runtimeIdentity,m.bindingIrSha256],["lean-bridge-native-c-package",name,"1.0.0",host,profile,"2.38",cmake,"LeanBridge::"+abi,name,pkg.runtimeIdentity,spec.binding]);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	for(const [file,id] of Object.entries(m.files))
	{const b=files.get(file);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)},file);}
	const get=n=>files.get("share/lean-bridge/"+n),api=await readFile(join(dir,"binding-ir.json")),elab=await readFile(join(dir,"host-export-evidence.json"));
	assert.deepEqual(api,get("binding-ir.json"));assert.equal(api.toString(),canonicalJson(spec.review()));assert.deepEqual(elab,get("elaboration.json"));
	const e=JSON.parse(elab);assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256,e.interfaces.filter(i=>i.module===spec.module).map(i=>i.sourceSha256)],[tree,route==="reviewed"?spec.document:null,[spec.lean]]);
	spec.checkSelection?.(e,m);hex(e.compilerSha256);hex(e.extractorSha256);assert.equal(sha256(get("runtime.json")),pkg.runtimeIdentity);hex(m.componentIdentity);
	const selected=Object.fromEntries(libs.map(n=>[n,m.files["lib/"+n].sha256]));
	const row={profile: host,path: route==="ordinary"?"ordinary-source":"reviewed-ir",tree,receipt: result.receiptSha256,archive,binding: spec.binding,runtime: pkg.runtimeIdentity,manifest: sha256(raw),header: sha256(files.get("include/"+abi+"."+(host==="cpp"?"hpp":"h"))),component: m.componentIdentity,elaboration: sha256(elab),caller: spec.callers[host],cmake: spec.cmake[host],libraries: libs,selected,checks: 1,stdout: sha256(spec.output[host])};
	files.clear();return {row,bytes};
}
/**
 * Count only signatures exercised by the selected suite on both host and author routes.
 *
 * @param spec - Expected declarations, clients and their observed effects.
 * @param rows - Four inspected packages.
 * @param trials - Both independently built and moved pairs of downstream clients.
 */
export function deliveryPositions(spec,rows,trials)
{
	assert.equal(rows.length,4);assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);assert.equal(new Set(rows.map(r=>r.receipt)).size,4);assert.equal(new Set(rows.map(r=>r.runtime)).size,1);
	assert.deepEqual(Object.keys(trials).sort(),["first","second"]);for(const pass of Object.values(trials))assert.equal(pass.length,4);
	const ids=[];let i=0;
	for(const route of ["ordinary","reviewed"])for(const host of ["c","cpp"])
	{
		const {libs,stem}=coords(spec,host),r=rows[i],path=route==="ordinary"?"ordinary-source":"reviewed-ir";
		assert.deepEqual([r.profile,r.path,r.tree,r.binding,r.caller,r.cmake,r.stdout,r.checks,r.libraries,r.archive.path],[host,path,spec.trees[host][route],spec.binding,spec.callers[host],spec.cmake[host],sha256(spec.output[host]),1,libs,"archives/"+stem+".tar.gz"]);
		assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);assert.deepEqual(Object.keys(r.selected).sort(),libs);
		for(const id of [r.receipt,r.runtime,r.component,r.header,r.manifest,r.elaboration,r.archive.sha256,...Object.values(r.selected)])hex(id);
		for(const pass of Object.values(trials))
		{checkValueTrial(pass[i],r,spec.suite,r.selected);spec.checkTrial?.(pass[i]);}
		for(const shape of spec.sites)ids.push([host,shape,path,"signature"].join("/"));i++;
	}
	return ids.sort();
}
