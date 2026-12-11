/** @file Run a copied C/C++ SDK client only when its default loader selects the current install, including after a move. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {runCopied} from "./copied-fixture-install.mjs";
import {ownedProviderPaths} from "./owned-native-relocation.mjs";

/**
 * The surrounding install gate authenticates all package bytes before invoking this check.
 *
 * @param location - Current application tree containing the consumer and its bin/lib layout.
 * @param installed - Physical package-owned directory inside this application tree.
 */
export async function runCopiedNativeClient(location,installed)
{
	const json=async f=>JSON.parse(await readFile(join(installed,f))),exe=join(location,"consumer");
	const binary=await realpath(exe);assert.equal(binary,join(location,"bin","consumer"));assert.equal(await realpath(join(location,"lib")),join(installed,"lib"));
	const manifest=await json("lean-bridge-package.json"),component=await json("share/lean-bridge/component/native-component.json"),adapter=await json("share/lean-bridge/native-c-adapter.json");
	assert.ok(["c","cpp"].includes(manifest.ecosystem));assert.equal(manifest.kind,"lean-bridge-native-c-package");
	const required=[component.library,adapter.library,"liblean_bridge_native.so","libleanshared.so"];
	if(manifest.exactIntegers==="gmp-6.3.0")required.push(adapter.gmp.library,"libgmp.so.10");
	const elf=await runCopied("/usr/bin/readelf",["-dW",exe],location);assert.equal(elf.stderr,"");
	assert.deepEqual([...elf.stdout.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]),["$ORIGIN/../lib"]);
	// Invoking ld.so directly treats its argument as the origin; normal exec follows the entry symlink first.
	const dependencies=await runCopied("/lib64/ld-linux-x86-64.so.2",["--list",binary],location);assert.equal(dependencies.stderr,"");
	await ownedProviderPaths(dependencies.stdout,installed,location,manifest.files,required);
	return runCopied(exe,[],location);
}
