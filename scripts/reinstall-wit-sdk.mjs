/** @file Standalone consumer: link against installed WIT SDK metadata with no author checkout or Lean toolchain. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,rename,rm} from "node:fs/promises";
import {basename,join} from "node:path";
import {deploymentFileHash as hash} from "./lib/candidate-deployment-digest.mjs";
const {suite,rows}=JSON.parse(await readFile("witness.json")),cwd=await realpath("."),off={PATH: "/unavailable",LC_ALL: "C",RAYON_NUM_THREADS: "1"};
const run=(cmd,args,env=off)=>execFileSync(cmd,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20});
const system={...off,PATH: "/usr/bin:/bin"},rowsOut=[];
assert.deepEqual(rows.map(v=>v.route),["ordinary-source","reviewed-ir"]);
const prefix=join(cwd,"installed SDK"),moved=join(cwd,"moved SDK");
for(const [i,v] of rows.entries())
{
	const tar=i+".tar.gz";assert.equal(await hash(tar),v.archive);assert.equal(await hash(i+".c"),v.caller);await mkdir(v.route);
	run("/usr/bin/tar",["-xzf",tar,"--no-same-owner","--strip-components=1","-C",v.route],system);
	const m=JSON.parse(await readFile(join(v.route,"lean-bridge-package.json")));assert.equal(m.name,v.name);assert.equal(m.runtimeIdentity,v.runtime);
	for(const [path,digest] of Object.entries(v.libraries))assert.equal(await hash(join(v.route,path)),digest);
}
for(const [i,v] of rows.entries())
{
	const other=rows[1-i];await rename(v.route,prefix);await mkdir(join(prefix,"bin"),{recursive: true});
	const flags=run("/usr/bin/pkg-config",["--cflags","--libs",v.name+"-wit"],{...system,PKG_CONFIG_LIBDIR: join(prefix,"lib/pkgconfig")});
	const args=JSON.parse(run("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",flags],system));
	run("/usr/bin/cc",["-std=c11","-Werror","-Wall","-Wextra","-UNDEBUG",i+".c",...args,"-o",join(prefix,"bin/consumer")],system);
	await rm(i+".c");const stages=[],binary=await hash(join(prefix,"bin/consumer"));
	for(const [stage,location] of [["installed",prefix],["relocated",moved],["reoccupied",moved]])
	{
		if(stage==="relocated")await rename(prefix,moved);
		if(stage==="reoccupied")await rename(other.route,prefix);
		const exe=join(location,"bin/consumer");assert.equal(await hash(exe),binary);
		const elf=run("/usr/bin/readelf",["-dW",exe]);assert.deepEqual([...elf.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]+\[([^\]]*)\]/gu)].map(x=>x[1]),["$ORIGIN/../lib"]);
		const trace=run("/lib64/ld-linux-x86-64.so.2",["--list",exe]),stdout=runCleanStockApplication(exe,[],{cwd,env: off,timeout: 180000,maxBuffer: 4<<20}),selected={};
		let observed;
		if(v.textOutput===true)observed={stdout};
		else if(suite==="wit-callables")
		{const m=/^callable-wit-ok:(\d+)\n$/u.exec(stdout);assert.ok(m);observed={checks: Number(m[1])};}
		else observed=JSON.parse(stdout);
		const reported=observed.libraries??observed.loadedLibraries;delete observed.libraries;delete observed.loadedLibraries;
		if(v.textOutput!==true)assert.deepEqual(observed,v.expected);
		for(const [p,d] of Object.entries(v.libraries))
		{
			const lib=basename(p),entries=[...trace.matchAll(/^\s*(\S+) => (.+?) \(0x[\da-f]+\)\s*$/gmu)].filter(m=>m[1]===lib);assert.equal(entries.length,1);
			const actual=await realpath(entries[0][2]);assert.equal(actual,join(location,p));selected[p]=await hash(actual);assert.equal(selected[p],d);
			if(reported)
			{const xs=reported.filter(s=>basename(s)===lib);assert.equal(xs.length,1);assert.equal(await realpath(xs[0]),actual);}
		}
		stages.push({stage,selected,observed});
	}
	await rename(prefix,other.route);await rename(moved,v.route);
	rowsOut.push({route: v.route,archive: v.archive,decoy: other.archive,caller: v.caller,binary,stages});
}
console.log(JSON.stringify({suite,host: {libc: run("/usr/bin/getconf",["GNU_LIBC_VERSION"]).trim(),cc: run("/usr/bin/cc",["--version"],system).split("\n")[0],pkgConfig: run("/usr/bin/pkg-config",["--version"]).trim()},rows: rowsOut}));
