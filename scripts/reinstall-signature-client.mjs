/** @file Offline stock toolchain worker. Its inputs are one exact SDK and the public client, never an author checkout. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync,spawnSync} from "node:child_process";
import {access,link,mkdir,readFile,rename,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {callbackBytes as hash,compileSdkClient,observeSdkClient} from "./lib/candidate-callback-sdk-move.mjs";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
const root="/tmp",app=join(root,"app"),sdk=join(root,"installed"),moved=join(root,"moved");
const {family,row}=JSON.parse(await readFile("/tmp/inputs/request.json")),caller=await readFile("/tmp/inputs/caller");
const fin=family==="dependent-fin",wit=row.profile==="wit-wasi",cpp=row.profile==="cpp",source=cpp?"consumer.cpp":"consumer.c",compiler=cpp?"/usr/bin/c++":"/usr/bin/cc",std=cpp?"-std=c++20":"-std=c11";
const archive="/tmp/inputs/sdk.tar.gz";assert.equal(await deploymentFileHash(archive),row.archive.sha256);assert.equal(hash(caller),row.caller);
const build={PATH: "/usr/bin:/bin",LANG: "C",LC_ALL: "C",MAKEFLAGS: "-j1"},off={...build,PATH: "/no-author-tools",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
const cmd=(bin,args,cwd,env=build)=>execFileSync(bin,args,{cwd,env,encoding: "utf8",timeout: 180000});
cmd("/usr/bin/tar",["--no-same-owner","--no-same-permissions","-xzf",archive],root);await rename(join(root,fin?"dependentfin-1.0.0-"+row.profile:row.stem),sdk);
const raw=await readFile(join(sdk,"lean-bridge-package.json"));assert.equal(hash(raw),row.manifest);const m=JSON.parse(raw);
assert.deepEqual([m.ecosystem,m.bindingIrSha256,m.runtimeIdentity],[row.profile,row.binding,row.runtime]);
for(const [p,id] of Object.entries(m.files))assert.equal(await deploymentFileHash(join(sdk,p)),id.sha256,p);
await mkdir(app);await mkdir(join(root,"unrelated"));await writeFile(join(app,source),caller);
const flags=dir=>{const f=cmd("/usr/bin/pkg-config",["--cflags","--libs",wit?m.name+"-wit":m.pkgConfig],root,{...build,PKG_CONFIG_LIBDIR: join(dir,"lib/pkgconfig")});return JSON.parse(cmd("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",f],root));};
const clients=wit?["pkg"]:["pkg","config"];
if(wit)
{await mkdir(join(sdk,"bin"));cmd(compiler,[std,"-UNDEBUG",source,...flags(sdk),"-o",join(sdk,"bin/pkg")],app);}
else await compileSdkClient(app,sdk,m,row.profile,false);
const checks=fin?2036:family==="direct-proof-erasure"?1005:row.profile==="c"?22:21;
const expected=(fin?"dependent-fin-ok":(family==="direct-proof-erasure"?"direct-proof":"optional-parameter")+"-"+row.profile)+":"+checks+"\n";
const r={libraries: Object.keys(row.providers),stdout: hash(expected),checks};assert.equal(r.stdout,(fin?row.deployments[0]:row.deployment).installed.stdout);
const observe=async(dir,client)=>{
	const exe=join(dir,"bin",client),s=await observeSdkClient(exe,dir,root,r,m,{});
	assert.equal(s.status,"passed");assert.deepEqual(s.selected,row.providers);assert.deepEqual(s.search,[{tag: "RUNPATH",paths: ["$ORIGIN/../lib"]}]);
	return {binary: await deploymentFileHash(exe),...s};
};
const stages={};await rm(app,{recursive: true});
for(const phase of ["installed","moved","reoccupied"])
{
	if(phase==="moved")
	{await rename(sdk,moved);await assert.rejects(access(sdk),{code: "ENOENT"});}
	if(phase==="reoccupied")
	{await mkdir(join(sdk,"lib"),{recursive: true});for(const n of Object.keys(row.providers))await link(join(moved,"lib",n),join(sdk,"lib",n));}
	const dir=phase==="installed"?sdk:moved;stages[phase]={};
	for(const client of clients)
	{const s=await observe(dir,client);if(phase!=="installed")assert.equal(s.binary,stages.installed[client].binary);stages[phase][client]=s;}
}
let rejection=null;
if(family==="direct-proof-erasure"||(family==="optional-parameter"&&cpp))
{
	const b=await readFile("/tmp/inputs/negative"),file=join(root,cpp?"negative.cpp":"negative.c");await writeFile(file,b);
	if(wit)
	{
		const exe=join(moved,"bin/negative");cmd(compiler,[std,file,...flags(moved),"-o",exe],root);const out=runCleanStockApplication(exe,[],{cwd: root,env: off,timeout: 180000}).trimEnd();
		assert.equal(out,"direct-proof-wit-rejected:"+row.rejection.diagnostic);rejection={source: hash(b),kind: "wasmtime",out};
	}else
	{
		const o=spawnSync(compiler,[std,"-Werror","-fsyntax-only","-I"+join(moved,"include"),file],{cwd: root,env: build,encoding: "utf8"});
		assert.ifError(o.error);assert.deepEqual([o.status,o.signal],[1,null]);const needle=family==="optional-parameter"?/(no matching function|cannot convert|could not convert|invalid initialization)/iu:/(too many arguments|no matching function|requires 1 argument|candidate)/iu;
		assert.match(o.stderr,needle);rejection={source: hash(b),kind: "compiler",diagnostic: o.stderr,exit: o.status};
	}
}
console.log(JSON.stringify({archive: row.archive,caller: row.caller,receipt: row.receipt,profile: row.profile,route: row.route,stages,rejection}));
