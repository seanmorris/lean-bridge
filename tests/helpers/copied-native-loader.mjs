/** @file Run a copied C/C++ SDK client only when its default loader selects the current install, including after a move. */
import assert from "node:assert/strict";
import {access,link,mkdir,readFile,realpath,rename,symlink} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {runCopied} from "./copied-fixture-install.mjs";
import {ownedProviderPaths} from "./owned-native-relocation.mjs";

/**
 * The surrounding install gate authenticates all package bytes before invoking this check.
 *
 * @param location - Current application tree containing the consumer and its bin/lib layout.
 * @param installed - Physical package-owned directory inside this application tree.
 */
async function inspectCopiedLoader(location,installed)
{
	const json=async f=>JSON.parse(await readFile(join(installed,f))),exe=join(location,"consumer");
	const binary=await realpath(exe);assert.equal(binary,join(location,"bin","consumer"));assert.equal(await realpath(join(location,"lib")),join(installed,"lib"));
	const manifest=await json("lean-bridge-package.json"),component=await json("share/lean-bridge/component/native-component.json"),adapter=await json("share/lean-bridge/native-c-adapter.json");
	const wit=manifest.ecosystem==="wit-wasi";assert.ok(["c","cpp","wit-wasi"].includes(manifest.ecosystem));
	assert.equal(manifest.kind,wit?"lean-bridge-ordinary-wit-package":"lean-bridge-native-c-package");
	const required=[component.library,adapter.library,"liblean_bridge_native.so","libleanshared.so"];
	if(wit)required.push((await json("native-wit-adapter.json")).library,"libwasmtime.so");
	if(manifest.exactIntegers==="gmp-6.3.0")required.push(adapter.gmp.library,"libgmp.so.10");
	const elf=await runCopied("/usr/bin/readelf",["-dW",exe],location);assert.equal(elf.stderr,"");
	assert.deepEqual([...elf.stdout.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
	// Invoking ld.so directly treats its argument as the origin; normal exec follows the entry symlink first.
	const dependencies=await runCopied("/lib64/ld-linux-x86-64.so.2",["--list",binary],location);assert.equal(dependencies.stderr,"");
	return ownedProviderPaths(dependencies.stdout,installed,dirname(location),manifest.files,required);
}
/**
 * Verify actual default loaders and run the public application.
 *
 * @param location - Root of the installed application.
 * @param installed - Physical SDK prefix.
 */
export async function runCopiedNativeClient(location,installed)
{
	await inspectCopiedLoader(location,installed);return runCopied(join(location,"consumer"),[],location);
}
/**
 * Keep the executable unchanged after the move, even if the old prefix is populated again.
 *
 * @param root - Private original application directory.
 * @param moved - New location, adjacent to the original.
 * @param name - Package directory inside the application.
 * @param stdout - Expected complete caller output.
 */
export async function moveCopiedClient(root,moved,name,stdout)
{
	assert.equal(dirname(root),dirname(moved));assert.equal(basename(name),name);assert.notEqual(root,moved);
	const stages={},observe=async (folder,key)=>{
		const sdk=join(folder,name),exe=join(folder,"consumer"),providers=await inspectCopiedLoader(folder,sdk);
		const run=await runCopied(exe,[],folder);assert.equal(run.stderr,"");assert.equal(run.stdout,stdout);
		stages[key]={providers,binary: sha256(await readFile(exe)),stdout: sha256(run.stdout)};
	};
	await observe(root,"installed");await rename(root,moved);await assert.rejects(access(root),{code: "ENOENT"});await observe(moved,"moved");
	const sdk=join(moved,name),old=join(root,name),manifest=JSON.parse(await readFile(join(sdk,"lean-bridge-package.json")));
	await mkdir(join(old,"lib"),{recursive: true});
	for(const key of Object.keys(manifest.files).filter(f=>/^lib\/[^/]+\.so(?:\.[0-9.]+)?$/u.test(f)))await link(join(sdk,key),join(old,key));
	await symlink(join(name,"lib"),join(root,"lib"));await observe(moved,"reoccupied");
	assert.deepEqual(stages.moved,stages.reoccupied);assert.equal(stages.installed.binary,stages.moved.binary);
	assert.deepEqual(Object.keys(stages.installed.providers).sort(),Object.keys(stages.moved.providers).sort());return stages;
}
