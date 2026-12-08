/** @file Move and execute the original linked WIT caller with only its delivered Wasmtime installation. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile,cp,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { archiveDigest } from "./candidate-oracle-handoff.mjs";

/**
 * Require loader initialization of all packaged libraries from this deployment.
 * The installed scalar caller prints no library paths itself.
 *
 * @param trace - Original glibc loader diagnostics.
 * @param dir - Physically moved package.
 * @param files - Manifest of its verified files.
 */
export async function witLoadedFiles(trace,dir,files)
{
	const expected=Object.keys(files).filter(k=>/^lib\/lib\w+\.so$/u.test(k)),seen=new Map(); assert.equal(expected.length,6);
	const roots=await realpath(dir);
	for(const line of trace.split("\n"))
	{
		const p=line.match(/^\s*\d+:\s+calling init: (.+?)\s*$/u)?.[1]; if(!p) continue;
		const relative="lib/"+basename(p); if(!expected.includes(relative)) continue;
		assert.equal(await realpath(p),join(roots,relative),"Loaded outside this deployment: "+p);
		if(!seen.has(relative)) seen.set(relative,await archiveDigest(p));
	}
	assert.deepEqual([...seen.keys()].sort(),expected.sort());
	for(const [key,digest] of seen) assert.equal(digest,files[key].sha256);
	return Object.fromEntries(seen);
}

/**
 * Reuse the compiled executable with its existing relative runpath. Preserve the
 * test's original installation so its documentation and independent fault paths still run.
 *
 * @param options - Original installed-caller arguments.
 * @param observed - Completed unmodified candidate execution.
 * @param folder - Fresh evidence directory.
 */
export async function observeWitCaller(options,observed,folder)
{
	const {profile,consumer,handoff,packages}=options; assert.equal(profile,"wit-wasi");assert.equal(packages.length,1);
	const [pkg]=packages,name=pkg.name+"-"+pkg.version+"-wit-wasi",root=join(consumer,profile),installed=join(root,name);
	assert.equal(pkg.target,profile); assert.equal(observed.command,join(root,"consumer")); assert.ok(observed.compilerFreePath && observed.offlineInstall);
	const receipt=await readFile(join(handoff,"package-set-receipt.json")),dirs=[];
	for(const path of ["ordinary-source","reviewed-ir"])
	{
		const dir=join(folder,path),original=await readFile(join(dir,"handoff/package-set-receipt.json")).catch(e=>{if(e.code!=="ENOENT") throw e;});
		if(original?.equals(receipt)) dirs.push(dir);
	}
	assert.equal(dirs.length,1); const [dir]=dirs;
	const program=await readFile(join(root,"consumer.c"));assert.equal(sha256(program),observed.consumerSha256);
	await writeFile(join(dir,"consumer.c"),program,{flag: "wx"});
	const manifest=JSON.parse(await readFile(join(installed,"lean-bridge-package.json")));
	const scratch=await mkdtemp(join(tmpdir(),"lb-wit-installed-"));
	try
	{
		const initial=join(scratch,"initial"),moved=join(scratch,"relocated"),runs=[]; await mkdir(initial);
		await copyFile(observed.command,join(initial,"consumer"),constants.COPYFILE_EXCL);
		await cp(installed,join(initial,name),{recursive: true,force: false,errorOnExist: true});
		const binary=await archiveDigest(observed.command); assert.equal(await archiveDigest(join(initial,"consumer")),binary);
		for(const path of [initial,moved])
		{
			if(path===moved) await rename(initial,moved);
			const r=spawnSync(join(path,"consumer"),[],{cwd: path,env: {PATH: "/unavailable",HOME: path,LC_ALL: "C",LD_DEBUG: "libs"},encoding: "utf8",maxBuffer: 12<<20,timeout: 180000});
			if(r.error) throw r.error; assert.equal(r.status,0,"Relocated WIT consumer failed: "+r.stderr.slice(-3500));
			const libraries=await witLoadedFiles(r.stderr,join(path,name),manifest.files);
			let result;
			if(pkg.name==="structured")
			{
				const {libraries: paths,...rest}=JSON.parse(r.stdout),{libraries: prior,...original}=observed.result;
				assert.ok(Array.isArray(prior) && prior.length>=6); assert.deepEqual(rest,original);
				const selected=paths.filter(p=>Object.hasOwn(libraries,"lib/"+basename(p)));
				assert.equal(selected.length,6); for(const f of selected) assert.equal(await realpath(f),join(path,name,"lib",basename(f)));
				result=rest;
			}
			else
			{
				assert.equal(pkg.name,"callables"); assert.equal(r.stdout.trim(),"callable-wit-ok:"+observed.checks);
				result={checks: observed.checks};
			}
			runs.push({result,libraries});
		}
		assert.deepEqual(runs[0],runs[1]); assert.equal(await archiveDigest(join(moved,"consumer")),binary);
		const trace={source: sha256(program),archive: pkg.artifacts[0].sha256,binary,compiler: await archiveDigest("/usr/bin/cc"),runs};
		await writeFile(join(dir,"relocation.json"),canonicalJson(trace),{flag: "wx"});
	}
	finally
	{ await rm(scratch,{recursive: true,force: true}); }
}
