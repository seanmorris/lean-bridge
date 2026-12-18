/** @file Verify ELF startup dependency selection for an installed x86-64 Linux Watch application. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {basename,join} from "node:path";
import {promisify} from "node:util";
import {sha256} from "../../src/capsule/node.mjs";

const run=promisify(execFile);

/**
 * Ask the glibc loader which files it resolves at startup. Ignore unrelated OS libraries;
 * a bundled library selected outside this SDK is not evidence of a relocatable package.
 *
 * @param bin - Already-linked consumer or shipped launcher.
 * @param sdk - Exact installed package directory.
 * @param files - Verified package manifest.
 * @param cwd - Empty directory outside the application.
 * @param mode - Watch ABI.
 */
export async function watchStartupLibraries(bin,sdk,files,cwd,mode)
{
	const env={LANG: "C",LC_ALL: "C",PATH: "/no-author-tools"};
	const {stdout,stderr}=await run("/lib64/ld-linux-x86-64.so.2",["--list",bin],{cwd,env,timeout: 30000});
	assert.equal(stderr,"");
	const loaded={};
	for(const line of stdout.split("\n"))
	{
		const hit=/^\s*(\S+) => (.+?) \(0x[0-9a-f]+\)$/u.exec(line);
		if(!hit)continue;
		const [,name,path]=hit,member="lib/"+name;
		if(!Object.hasOwn(files,member))continue;
		assert.equal(name,basename(name));assert.ok(!Object.hasOwn(loaded,member));
		assert.equal(await realpath(path),join(sdk,member),"Selected library outside the moved SDK: "+name);
		const digest=sha256(await readFile(path));assert.equal(digest,files[member].sha256);
		loaded[member]=digest;
	}
	const adapter=mode==="canonical"?"liblbc_watch.so":"libwatch_wasmtime.so";
	for(const name of [adapter,"libwasmtime.so","libleanshared.so","liblean_bridge_native.so"])
		assert.ok(Object.hasOwn(loaded,"lib/"+name),"Not loaded from Watch SDK: "+name);
	return loaded;
}
