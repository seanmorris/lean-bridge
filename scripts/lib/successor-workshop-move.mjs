/** @file Move a real two-SDK application, with one ordinary bin/include/lib prefix and unchanged package trees. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,link,mkdir,mkdtemp,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {deploymentFileHash as digest} from "./candidate-deployment-digest.mjs";
import {compileSdkClient,observeSdkClient} from "./candidate-callback-sdk-move.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {workshopOutput} from "./successor-workshop-sdk.mjs";

/**
 * Combine the public development trees, like co-installing packages in /usr. Never overlay per-package receipts,
 * licenses or IR. Never overwrite a disagreeing shared file or synthesize loader paths.
 *
 * @param sdks - Authenticated manifest records.
 */
export function publicWorkshopFiles(sdks)
{
	const entries=new Map();
	for(const {manifest} of sdks)for(const [path,id] of Object.entries(manifest.files))
	{
		if(!/^(?:include|lib)\//u.test(path))continue;
		const old=entries.get(path);if(old)assert.deepEqual(old.id,id,"Incompatible shared SDK file: "+path);
		else entries.set(path,{pkg: manifest.name,id});
	}
	return entries;
}
const install=async(dir,sdks,files)=>{
	const packages=join(dir,"packages");await mkdir(packages,{recursive: true});
	for(const {manifest: m,archivePath,manifestSha256} of sdks)
	{
		const dest=join(packages,m.name);await mkdir(dest);
		execFileSync("/usr/bin/tar",["--no-same-owner","--no-same-permissions","--strip-components=1","-xzf",archivePath,"-C",dest]);
		assert.equal(await digest(join(dest,"lean-bridge-package.json")),manifestSha256);
		for(const [file,id] of Object.entries(m.files))assert.equal(await digest(join(dest,file)),id.sha256,file);
	}
	for(const [file,{pkg}] of files)
	{
		const dest=join(dir,file);await mkdir(dirname(dest),{recursive: true});
		await link(join(packages,pkg,file),dest);
	}
};
/**
 * Compile both linkers in the requested order before relocating or reoccupying the original prefix.
 *
 * @param workshop - Ordinary or independently reviewed SDK.
 * @param peer - Independent companion component.
 * @param caller - Original unmodified C or C++ caller.
 * @param order - Actual link order passed to both build systems.
 * @param worker - Optional original worker caller output and its separate C support source.
 */
export async function moveWorkshopPair(workshop,peer,caller,order,worker=null)
{
	assert.deepEqual(order.toSorted(),["peer","workshop"]);const sdks=[workshop,peer],[m,p]=sdks.map(s=>s.manifest),host=m.ecosystem;
	assert.deepEqual([m.name,p.name,p.ecosystem,m.hostDomain,m.runtimeIdentity],["workshop","peer",host,p.hostDomain,p.runtimeIdentity]);assert.notEqual(m.library,p.library);
	assert.equal(sha256(caller),workshop.caller);const files=publicWorkshopFiles(sdks);
	const output=worker?.output??workshopOutput[host];
	if(worker)
	{assert.match(m.workerLedger,/^liblb_task_resources_[a-f0-9]{64}\.so$/u);assert.equal(p.workerLedger,m.workerLedger);}
	const libraries=[m.library,p.library,m.hostDomain,"liblean_bridge_native.so","libleanshared.so",...worker?[m.workerLedger]:[]].sort();
	const selected=Object.fromEntries(libraries.map(lib=>[lib,files.get("lib/"+lib).id.sha256]));
	const row={profile: host,caller: workshop.caller,binding: workshop.record.binding,archive: workshop.record.archive,receipt: workshop.record.receipt,manifest: workshop.manifestSha256,checks: 1,stdout: sha256(output),libraries};
	const source=[
		"cmake_minimum_required(VERSION 3.16)"
		, "project(WorkshopConsumer LANGUAGES "+(host==="c"?"C":"CXX")+")"
		, "find_package(LeanBridgeWorkshop CONFIG REQUIRED)"
		, "find_package(LeanBridgePeer CONFIG REQUIRED)"
		, "add_executable(client consumer."+host+")"
		, ...host==="cpp"?["target_compile_definitions(client PRIVATE CHECK_COPIED_MEMBERS=1)"]:[]
		, "target_link_libraries(client PRIVATE "+order.map(n=>"LeanBridge::"+n).join(" ")+")"
	].join("\n")+"\n";
	const project={target: "client",source};
	const root=await mkdtemp(join(tmpdir(),"workshop-move-")),app=join(root,"app"),sdk=join(root,"installed sdk"),moved=join(root,"moved sdk");
	const options={traceInitializers: true,expectedNeeded: order.map(n=>n==="peer"?p.library:m.library),normalize: stdout=>{assert.equal(stdout,output);return stdout;}};
	const merged={files: Object.fromEntries([...files].map(([path,v])=>[path,v.id]))};
	const observe=(bin,dir)=>observeSdkClient(bin,dir,root,row,merged,options);
	const stage=async dir=>({pkg: await observe(join(dir,"bin/pkg"),dir),config: await observe(join(dir,"bin/config"),dir)});
	const hashes=async dir=>({pkg: await digest(join(dir,"bin/pkg")),config: await digest(join(dir,"bin/config"))});
	try
	{
		await install(sdk,sdks,files);await mkdir(app);await mkdir(join(root,"unrelated"));await writeFile(join(app,"consumer."+host),caller);
		if(worker&&host==="c")await writeFile(join(app,"sync-owners.c"),worker.support,{flag: "wx"});
		await compileSdkClient(app,sdk,m,host,false,project,order);const buildTree=await observe(join(app,"build/config"),sdk);
		await rm(app,{recursive: true});const binaries=await hashes(sdk),installed=await stage(sdk);
		await rename(sdk,moved);await assert.rejects(access(sdk),{code: "ENOENT"});assert.deepEqual(await hashes(moved),binaries);
		const relocated=await stage(moved);await install(sdk,sdks,files);const reoccupied=await stage(moved);assert.deepEqual(await hashes(moved),binaries);
		const trial={binding: row.binding,receipt: row.receipt,archive: row.archive.sha256,caller: row.caller,manifest: row.manifest,unchangedExecutables: true,binaries,buildTree,installed,relocated,reoccupied};
		checkValueTrial(trial,row,"workshop",selected);
		return {order,project: sha256(project.source),peer: peer.record.receipt,peerManifest: peer.manifestSha256,row,selected,trial,...worker?{support: worker.support?sha256(worker.support):null}:{}};
	}
	finally
	{await rm(root,{recursive: true});}
}
