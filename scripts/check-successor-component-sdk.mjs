/** @file Rebuild the unchanged public Wasmtime caller from stock flags and check which SDK supplies every library at three locations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash as hash} from "./lib/candidate-deployment-digest.mjs";
import {checkComponentDeployment,checkComponentOracle,componentProduct} from "./lib/successor-component-oracle.mjs";

const [lib,route,input,dest,producer,...more]=process.argv.slice(2);assert.ok(dest && !more.length);
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
if(producer)assert.match(producer,/^[a-f0-9]{40}$/u);
const q=await checkComponentOracle(resolve(input),lib,route,producer??verifier),m=q.witManifest;
const clean={PATH: "/no-author-tools",LANG: "C",LC_ALL: "C",RAYON_NUM_THREADS: "1"},build={...clean,PATH: "/usr/bin:/bin"};
const scratch=await realpath(await mkdtemp(join(tmpdir(),"stock-component-"))),prefix=join(scratch,"original"),moved=join(scratch,"moved application"),client=join(scratch,"client");
const run=(cmd,args,env=build)=>execFileSync(cmd,args,{cwd: client,env,encoding: "utf8",maxBuffer: 16<<20,timeout: 180000});
const install=async()=>{
	for(const [f,data] of q.witFiles)
	{
		await mkdir(dirname(join(prefix,f)),{recursive: true});await writeFile(join(prefix,f),data,{flag: "wx"});
	}
};
try
{
	await mkdir(client);await install();await mkdir(join(prefix,"bin"),{recursive: true});
	for(const [header,pin] of [["wit.h","656323de47d8e9e4a7dcb016f7356377d56ba656b7959366ac2787e574187a6e"],["c-family.h","27088f9c3fa70ccec3503d81378210cd3b852f06ec9271a9081a9888ac3d0469"]])
	{
		const data=await readFile(new URL("../tests/fixtures/type-corpus/consumers/"+header,import.meta.url));assert.equal(sha256(data),pin);
		await writeFile(join(client,header),data,{flag: "wx"});
	}
	await writeFile(join(client,"client.c"),q.source,{flag: "wx"});
	const flagText=run("/usr/bin/pkg-config",["--cflags","--libs",m.name+"-wit"],{...build,PKG_CONFIG_LIBDIR: join(prefix,"lib/pkgconfig")});
	const flags=JSON.parse(run("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",flagText]));
	run("/usr/bin/cc",["-std=c11","-Wall","-Wextra","-Werror","-UNDEBUG","client.c",...flags,"-o",join(prefix,"bin/consumer")]);
	for(const f of ["client.c","wit.h","c-family.h"])await rm(join(client,f));
	const binary=await hash(join(prefix,"bin/consumer")),stages=[],libraries=Object.keys(m.files).filter(k=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k));
	assert.equal(libraries.length,6);
	const observe=async(stage,sdk)=>{
		const exe=join(sdk,"bin/consumer");assert.equal(await hash(exe),binary);
		const dynamic=run("/usr/bin/readelf",["-dW",exe],clean);
		assert.deepEqual([...dynamic.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(x=>x[1]),["$ORIGIN/../lib"]);
		const v=JSON.parse(run(exe,[],clean)),reported=v.loadedLibraries;delete v.loadedLibraries;assert.deepEqual(v,q.expected);
		const links=[...run("/lib64/ld-linux-x86-64.so.2",["--list",exe],clean).matchAll(/^\s*(\S+) => (.+?) \(0x[\da-f]+\)\s*$/gmu)],selected={},providers={};
		for(const key of libraries)
		{
			const name=basename(key),byLoader=links.filter(x=>x[1]===name),byCaller=reported.filter(x=>basename(x)===name);
			assert.deepEqual([byLoader.length,byCaller.length],[1,1]);const path=join(sdk,key);
			const actual=await realpath(byLoader[0][2]);assert.equal(actual,path);assert.equal(await realpath(byCaller[0]),actual);
			providers[key]=relative(scratch,actual);
			selected[key]=await hash(path);assert.equal(selected[key],m.files[key].sha256);
		}
		stages.push({stage,selected,providers,observation: sha256(canonicalJson(v)),results: v.results.length,errors: v.errors.length});
	};
	await observe("installed",prefix);await rename(prefix,moved);await observe("relocated",moved);
	// Reinstall the separately authenticated, byte-identical second build. Digest alone cannot distinguish its location.
	await install();await observe("reoccupied",moved);
	const result={product: componentProduct,verifier,...(producer?{producer}:{}),lib,route,receipt: q.copy.receipt,archive: q.copy.archives[1].archive.sha256,caller: sha256(q.source),binary,oracle: q.oracle,refusals: q.refusals,stages};
	checkComponentDeployment(q,result,{verifier,lib,route});
	await writeFile(resolve(dest),canonicalJson(result),{flag: "wx"});console.log(lib+"/"+route+": "+q.expected.results.length+" public cases, "+q.expected.errors.length+" runtime errors; all six libraries selected from this SDK in all three states");
}
finally
{
	await rm(scratch,{recursive: true,force: true});
}
