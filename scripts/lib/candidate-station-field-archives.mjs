/** @file Match a host package manifest to actual archive members, the author route, and installed bytes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {finContainerEdgeRubyArchive} from "../../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {stationFieldSites,stationHash,stationLanes} from "./candidate-station-fields.mjs";
const manifest="lean-bridge/package-receipt.json",fileId=b=>({bytes: b.length,sha256: sha256(b)});
/**
 * Open the Station deployment for the selected host and author route.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inputs - Pinned source files and tool inputs.
 * @param ruby - Ruby executable for this trial.
 */
export async function stationArchive(lane,dir,route,inputs,ruby)
{
	const s=stationLanes[lane],root=join(dir,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	const [p]=receipt.packages,[prof]=receipt.profiles,[a]=p.artifacts,tree=inputs.history.default[route].tree;
	assert.deepEqual([receipt.packages.length,receipt.profiles.length,p.artifacts.length,receipt.source.treeSha256],[1,1,1,tree]);
	assert.deepEqual([p.name,p.version,p.target,p.ecosystem,p.role,p.profile,p.requires,p.runtimeDelivery,prof.id,p.runtimeIdentity],
		[s.name,"1.0.0",s.target,s.family,"component",s.profile,[],"embedded",s.profile,prof.runtimeIdentity]);
	assert.equal(a.path,"archives/"+s.file);
	assert.deepEqual(await nativeArtifactPaths(root),[a.path,"package-set-receipt.json","package-set-receipt.json.sha256"].sort());
	const file=join(root,a.path),raw=await readFile(file);assert.deepEqual(fileId(raw),{bytes: a.bytes,sha256: a.sha256});
	let m,files,manifestId,gemSpec=null;
	if(lane==="php")
	{
		const zip=readClosedPackageZip(raw);files=Object.fromEntries([...zip].map(([k,v])=>[k,fileId(v)]));m=JSON.parse(zip.get(manifest));manifestId=files[manifest];
		const composer=JSON.parse(zip.get("composer.json"));assert.deepEqual([composer.name,composer.version,composer.autoload],[p.name,p.version,{files: [s.entry]}]);
		assert.deepEqual(composer.require,{php: ">=8.2 <9","ext-ffi": "*","brick/math": "1.0.0"});assert.ok(!composer.scripts);
		assert.equal(m.namespace,"LeanWorkshop");
	}else
	{
		const g=JSON.parse(execFileSync(ruby,["--disable-gems","-e",finContainerEdgeRubyArchive,file],{env: {PATH: "/no-tools",LANG: "C.UTF-8"},timeout: 120000,maxBuffer: 4<<20}));
		assert.deepEqual([g.name,g.version,g.fullName,g.fileName],[s.name,p.version,s.file.slice(0,-4),s.file]);
		m=JSON.parse(g.receipt);files=g.files;manifestId=fileId(Buffer.from(g.receipt));gemSpec=sha256(g.cachedSpec);
		assert.deepEqual([m.requirePath,m.platform,m.ruby],["lean_bridge/workshop","x86_64-linux","3.3"]);
	}
	assert.equal(m.kind,"lean-bridge-native-"+lane+"-host");
	assert.deepEqual(files,{...m.files,[manifest]: manifestId});
	for(const path of Object.keys(files))assert.ok(path.split("/").every(k=>k&&k!=="."&&k!==".."&&!k.includes("\\")));
	assert.deepEqual([m.name,m.version,m.profile,m.runtimeIdentity,m.sourceTreeSha256,m.bindingIrSha256,m.glibcMinimumVersion],[p.name,p.version,s.profile,p.runtimeIdentity,tree,prof.bindingIrSha256,"2.38"]);
	const binding=await readFile(join(dir,"binding-ir.json")),ir=JSON.parse(binding),elab=await readFile(join(dir,"host-export-evidence.json")),e=JSON.parse(elab);
	assert.deepEqual([fileId(binding),fileId(elab),hostPublicHash(ir)],[files["lean-bridge/binding-ir.json"],files["lean-bridge/elaboration.json"],prof.bindingIrSha256]);
	assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256],[tree,route==="reviewed"?inputs.reviewedInput:null]);
	if(route==="reviewed")
	{const reviewed=await readFile(join(dir,"public.binding-ir.json"));assert.equal(sha256(reviewed),inputs.reviewedInput);assert.deepEqual(JSON.parse(reviewed),ir);}
	const sites=stationFieldSites(lane,ir),libs=Object.fromEntries(Object.entries(files).filter(([k])=>k.includes("native/linux-x64/")&&k.endsWith(".so")));
	assert.ok(files[s.entry]);for(const n of ["libleanshared.so","liblean_bridge_native.so"])assert.equal(Object.keys(libs).filter(p=>p.endsWith("/"+n)).length,1);
	assert.ok(Object.keys(libs).length>=3);assert.equal(files["lean-bridge/runtime.json"].sha256,p.runtimeIdentity);
	return {files
		, facts: {
			archive: a
			, receipt: result.receiptSha256
			, tree
			, binding: prof.bindingIrSha256
			, runtime: p.runtimeIdentity
			, review: e.reviewedSourceSha256
			, ir: sha256(binding)
			, elaboration: sha256(elab)
			, sites
			, manifest: manifestId.sha256
			, files: stationHash(files)
			, api: files[s.entry].sha256
			, libs
			, gemSpec}};
}
/**
 * Verify the installed Station members against the extracted files.
 *
 * @param root - Root directory for this isolated replay.
 * @param files - Files supplied to the downstream application.
 */
export async function checkStationInstall(root,files)
{
	assert.equal(await realpath(root),root);assert.deepEqual(await nativeArtifactPaths(root),Object.keys(files).sort());
	for(const [path,id] of Object.entries(files))
	{
		const p=join(root,path);assert.equal(await realpath(p),p);assert.deepEqual(fileId(await readFile(p)),id,path);
	}
	return stationHash(files);
}
