/** @file Link the public application once, run its cursor checks, then move that exact binary and SDK together. */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {access,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {witInstalledReceipt} from "../../tests/helpers/wit-async-installed-receipt.mjs";
import {dialsSites,checkDialsProtocols} from "./candidate-dials.mjs";
import {deploymentFileHash,verifyInstalledFiles} from "./candidate-systems-cmake-install.mjs";

const clean={PATH: "/no-author-tools",LANG: "C",LC_ALL: "C",RAYON_NUM_THREADS: "1",LEAN_NUM_THREADS: "1"};
const stem="dials-1.0.0-wit-wasi",member="archives/"+stem+".tar.gz";
const run=(command,args,cwd,env=clean,input=undefined)=>{
	const r=spawnSync(command,args,{cwd,env,input,encoding: "utf8",timeout: 90000,maxBuffer: 1<<20});assert.ifError(r.error);assert.equal(r.signal,null);
	return r;
};
const ok=r=>{assert.equal(r.status,0,r.stderr);return r.stdout;};
const absent=p=>assert.rejects(access(p),{code: "ENOENT"});

/**
 * Link once using only the package's public pkg-config flags; discard the compiler inputs afterward.
 *
 * @param sdk - Installed package prefix.
 * @param bin - Destination for the linked executable.
 * @param source - Unchanged C application bytes.
 * @param root - Private trial directory.
 */
async function linkClient(sdk,bin,source,root)
{
	const dir=await mkdtemp(join(root,"compile-"));
	try
	{
		const env={PATH: "/usr/bin:/bin",LANG: "C",LC_ALL: "C",PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")};
		await writeFile(join(dir,"caller.c"),source,{flag: "wx"});
		const flags=ok(run("/usr/bin/pkg-config",["--cflags","--libs","dials-wit"],dir,env));
		const args=JSON.parse(ok(run("/usr/bin/python3",["-c","import json,shlex,sys; print(json.dumps(shlex.split(sys.argv[1])))",flags],dir,env)));
		ok(run("/usr/bin/cc",["-std=c11","-Wall","-Wextra","-Werror","caller.c",...args,"-o",bin],dir,env));
	}
	finally
	{await rm(dir,{recursive: true,force: true});}
}

const trace="direct-wit:6 opens;8 pulls;6 closes";
/**
 * Exercise private and application-owned stores, exit and trap paths, with no loader environment.
 *
 * @param sdk - Current SDK prefix containing the installed executable.
 * @param cwd - Independent application working directory.
 * @param root - Private path replaced in the ELF observations.
 * @param trap - Intentionally faulting, world-compatible test component.
 * @param manifest - Expected identities of the actual loaded SDK files.
 */
async function observe(sdk,cwd,root,trap,manifest)
{
	const bin=join(sdk,"bin/caller"),state=join(cwd,"state");
	const elf=ok(run("/usr/bin/readelf",["--dynamic",bin],cwd));
	const search=[...elf.matchAll(/\((RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>({tag: m[1],paths: m[2].replaceAll(root,"<trial>").split(":")}));
	const scenarios={private: [[],trace,true],external: [[join(sdk,"component/dials.wasm")],trace,true],abandoned: [["exit"],"direct-wit:abandoned-at-exit",true],trap: [[trap,"trap"],"direct-wit:trapped;output-unchanged;peer-retired",false]};
	const outcomes={};let missing=null;
	for(const [name,[args,expected,closes]] of Object.entries(scenarios))
	{
		await absent(state);const r=run(bin,args,cwd);
		if(r.status===127)
		{
			assert.equal(r.stdout,"");const m=/error while loading shared libraries: ([^ :/]+): cannot open shared object file: No such file or directory/u.exec(r.stderr);
			assert.ok(m&&Object.hasOwn(manifest.files,"lib/"+m[1]),r.stderr);assert.ok(missing===null||missing===m[1]);missing=m[1];
			await absent(state);outcomes[name]={exit: 127,missing};continue;
		}
		assert.equal(ok(r),expected+"\n");assert.equal(r.stderr,"");
		if(closes)
		{assert.equal(await readFile(state,"utf8"),"closed");await unlink(state);}
		else await absent(state);
		outcomes[name]={exit: 0,observation: expected,finalizer: closes};
	}
	assert.ok(Object.values(outcomes).every(o=>o.exit===(missing?127:0)),"Inconsistent loader outcomes");
	const selected={};
	if(!missing)
	{
		for(const line of ok(run("/lib64/ld-linux-x86-64.so.2",["--list",bin],cwd)).split("\n"))
		{
			const m=/^\s*(\S+) => (.+?) \(0x[a-f0-9]+\)$/u.exec(line);if(!m)continue;
			const name="lib/"+m[1],entry=manifest.files[name];if(!entry)continue;
			assert.equal(await realpath(m[2]),join(sdk,name));assert.equal(await deploymentFileHash(m[2]),entry.sha256);selected[name]=entry.sha256;
		}
		for(const name of ["lib/libdials_wasmtime.so","lib/libwasmtime.so","lib/libleanshared.so"])assert.ok(selected[name],name);
	}
	return {search,outcomes,selected};
}

/**
 * Run after exact archive checks. Never reseal the original or count this derivative as a release.
 *
 * @param options - Private installation and expectations.
 * @param options.sdk - Private SDK copy after its original deployment was tested.
 * @param options.root - Private trial root.
 * @param options.cwd - Independent working directory.
 * @param options.trap - Test component for the retirement case.
 * @param options.manifest - Original package manifest.
 * @param options.caller - Exact same application source.
 * @param options.previous - Expected behavior and library identities from the original installation.
 */
async function repairExperiment({sdk,root,cwd,trap,manifest,caller,previous})
{
	const pc="lib/pkgconfig/dials-wit.pc",rsp="lib/lean-bridge-bin-layout.rsp";
	const original=await readFile(join(sdk,pc),"utf8"),old="-Wl,-rpath,${libdir}";
	assert.equal(sha256(original),manifest.files[pc].sha256);assert.equal(original.split(old).length,2);
	const body="-Wl,-rpath,$ORIGIN/../lib\n",updated=original.replace(old,()=>"@${libdir}/lean-bridge-bin-layout.rsp");
	await writeFile(join(sdk,pc),updated);await writeFile(join(sdk,rsp),body,{flag: "wx"});
	const edits=Object.fromEntries([[pc,updated],[rsp,body]].map(([f,b])=>[f,{bytes: Buffer.byteLength(b),sha256: sha256(b)}]));
	const withEdits={files: {...manifest.files,...edits}};await verifyInstalledFiles(sdk,withEdits);
	await rename(join(sdk,"bin/caller"),join(sdk,"bin/relinked"));await linkClient(sdk,join(sdk,"bin/caller"),caller,root);
	const binary=await deploymentFileHash(join(sdk,"bin/caller")),destination=join(root,"alternative sdk");
	await rename(sdk,destination);await absent(sdk);await verifyInstalledFiles(destination,withEdits);
	assert.equal(await deploymentFileHash(join(destination,"bin/caller")),binary);
	const moved=await observe(destination,cwd,root,trap,manifest);
	assert.deepEqual(moved.search,[{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]);
	assert.deepEqual([moved.outcomes,moved.selected],[previous.outcomes,previous.selected]);
	return {scope: "private-metadata-experiment",sameInstalledBinary: true,edits,moved};
}

/**
 * Consume a receipt-pinned archive; packages and caller inputs remain unchanged.
 *
 * @param options - Fresh installation and execution inputs.
 * @param options.handoff - Original producer receipt directory.
 * @param options.route - Ordinary project or independently reviewed IR.
 * @param options.ref - Expected receipt, tree, interface and archive from the producer record.
 * @param options.review - Independently selected review hash.
 * @param options.caller - Original public application source.
 * @param options.wasm - Downstream wasm-tools executable (only builds the trap control).
 * @param options.probeRepair - Also exercise a derivative metadata layout after finishing exact archive checks.
 * @param options.occupy - Also exercise the original, unchanged binary with a genuine SDK at the former location.
 */
export async function dialsDeploymentTrial({handoff,route,ref,review,caller,wasm,probeRepair=false,occupy=false})
{
	const input=join(handoff,"package-set-receipt.json");assert.equal(sha256(await readFile(input)),ref.receipt);
	const verified=await readVerifiedPackageSetReceipt({receiptPath: input}),{receipt}=verified,[pkg]=receipt.packages,[a]=pkg.artifacts;
	assert.deepEqual([receipt.packages.length,pkg.profile,pkg.name,pkg.artifacts.length,a.path,a.sha256,receipt.source.treeSha256],[1,"native-wit-io-v1","dials",1,member,ref.archive,ref.tree]);
	const archive=join(handoff,member),root=await mkdtemp(join(tmpdir(),"dials-install-"));
	try
	{
		const cwd=join(root,"unrelated"),sdk=join(root,"initial sdk"),moved=join(root,"moved sdk"),trap=join(root,"trap.wasm");
		await mkdir(cwd);const bytes=await readFile(archive);assert.equal(sha256(bytes),ref.archive);
		const members=readClosedPackageTarGz(bytes,{root: stem}),manifest=JSON.parse(members.get("lean-bridge-package.json"));
		assert.deepEqual([...members.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());members.clear();
		ok(run("/usr/bin/tar",["-xzf","-","--no-same-owner","--no-same-permissions","-C",root],cwd,{PATH: "/usr/bin:/bin",LC_ALL: "C"},bytes));
		await rename(join(root,stem),sdk);await verifyInstalledFiles(sdk,manifest);
		const installed=await witInstalledReceipt(sdk,verified);
		assert.deepEqual([installed.route,installed.bindingIrSha256,installed.reviewedSourceSha256],[route,ref.binding,route==="reviewed"?review:null]);
		checkDialsProtocols(dialsSites(JSON.parse(await readFile(join(sdk,"share/lean-bridge/binding-ir.json"))),"wit-wasi"));
		const wat=await readFile(join(sdk,"component/dials.wat"),"utf8"),factory=/\(alias export \$host "sequence" \(func \$host(\d+)\)\)/u.exec(wat);
		assert.ok(factory);const before="call $f"+factory[1]+"\n";assert.equal(wat.split(before).length,2);
		await writeFile(join(root,"trap.wat"),wat.replace(before,()=>before+"      unreachable\n"));
		ok(run(wasm,["parse",join(root,"trap.wat"),"-o",trap],cwd));ok(run(wasm,["component","targets",join(sdk,"wit/dials.wit"),trap],cwd));
		await mkdir(join(sdk,"bin"),{recursive: true});await linkClient(sdk,join(sdk,"bin/caller"),caller,root);
		const original=await deploymentFileHash(join(sdk,"bin/caller")),initial=await observe(sdk,cwd,root,trap,manifest);
		await rename(sdk,moved);await absent(sdk);await verifyInstalledFiles(moved,manifest);assert.equal(await deploymentFileHash(join(moved,"bin/caller")),original);
		const relocated=await observe(moved,cwd,root,trap,manifest);assert.deepEqual(initial.search,relocated.search);
		let occupied;
		if(occupy)
		{
			ok(run("/usr/bin/tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",root],cwd,{PATH: "/usr/bin:/bin",LC_ALL: "C"}));
			await rename(join(root,stem),sdk);await verifyInstalledFiles(sdk,manifest);
			assert.equal(await deploymentFileHash(join(moved,"bin/caller")),original);
			occupied=await observe(moved,cwd,root,trap,manifest);assert.equal(occupied.outcomes.private.exit,0);assert.deepEqual(occupied,relocated);
			await rm(sdk,{recursive: true});await absent(sdk);
		}
		// Rebuild *after* measuring the unchanged binary. The new binary is diagnostic and never qualifies a move.
		await rename(join(moved,"bin/caller"),join(moved,"bin/original"));await linkClient(moved,join(moved,"bin/caller"),caller,root);
		const relinked=await observe(moved,cwd,root,trap,manifest);
		await absent(sdk);assert.equal(await deploymentFileHash(join(moved,"bin/original")),original);
		assert.equal(await deploymentFileHash(archive),ref.archive);assert.ok((await lstat(trap)).isFile());
		const row={installed,manifest: sha256(await readFile(join(moved,"lean-bridge-package.json"))),component: manifest.componentSha256,trap: await deploymentFileHash(trap),caller: sha256(caller),sameInstalledBinary: true,initial,relocated,relinked};
		if(occupy)row.occupied=occupied;
		if(probeRepair)row.experiment=await repairExperiment({sdk: moved,root,cwd,trap,manifest,caller,previous: initial});
		assert.equal(await deploymentFileHash(archive),ref.archive);return row;
	} finally
	{await rm(root,{recursive: true,force: true});}
}
