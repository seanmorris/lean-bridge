/** @file Check the exact Watch releases before and after moving a fully linked consumer, using unchanged defaults. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,input,output,...extra]=process.argv.slice(2);
assert.ok(checkout && input && output && !extra.length);
const candidate=await realpath(checkout),handoffs=await realpath(input),report=resolve(output),run=promisify(execFile);
assert.equal((await run("git",["rev-parse","HEAD"],{cwd: candidate})).stdout.trim(),corpusCandidate);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"],{cwd: candidate})).stdout,"");
const helper=id=>import(pathToFileURL(join(candidate,"tests/helpers",id)));
const {readClosedPackageTarGz}=await helper("closed-package-tar.mjs");
const {witInstalledReceipt}=await helper("wit-async-installed-receipt.mjs");
const author=JSON.parse(await readFile(join(handoffs,"author.json"),"utf8"));
assert.equal(author.candidate,corpusCandidate);
const root=await mkdtemp(join(tmpdir(),"watch-downstream-"));
const clean={LANG: "C",PATH: "/no-author-tools",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
const wasm=process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",fixture=join(candidate,"tests/fixtures/wit-cursor-io");
const stem="watch-1.0.0-wit-wasi",rows={};
const paths=async bin=>{
	const {stdout}=await run("readelf",["-dW",bin]);
	return [...stdout.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]);
};
const invoke=async(exe,args,cwd,expected)=>{
	const {stdout,stderr}=await run(exe,args,{cwd,env: clean,timeout: 90000});
	assert.equal(stderr,"");assert.equal(stdout,expected+"\n");return expected;
};
const compile=async(base,name)=>{
	const sdk=join(base,"sdk"),env={PATH: "/usr/bin:/bin",LC_ALL: "C",PKG_CONFIG_LIBDIR: join(sdk,"lib/pkgconfig")};
	const {stdout}=await run("pkg-config",["--cflags","--libs","watch-wit"],{cwd: base,env});
	const flags=stdout.trim().match(/(?:\\.|[^\s\\])+/gu).map(s=>s.replace(/\\(.)/gu,"$1"));
	await run("cc",["-std=c11","-Wall","-Wextra","-Werror","consumer.c",...flags,"-o",name],{cwd: base,env});
};
try
{
	for(const [mode,profile] of [["pollable","native-wit-task-v1"],["canonical","native-wit-canonical-task-v1"]])
	{
		for(const route of ["ordinary","reviewed"])
		{
			const key=mode+"-"+route,hand=join(handoffs,key),area=join(root,key),row=author.rows[key];
			const verified=await readVerifiedPackageSetReceipt({receiptPath: join(hand,"package-set-receipt.json")});
			const {receipt,result}=verified,[pkg]=receipt.packages,[a]=pkg.artifacts;
			assert.deepEqual([pkg.name,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,receipt.packages.length,a.path],
				["watch",profile,"component","embedded",[],1,1,"archives/"+stem+".tar.gz"]);
			assert.deepEqual(row,{tree: receipt.source.treeSha256,profile,archive: a.sha256,receipt: result.receiptSha256});
			const archive=join(hand,a.path);
			const members=readClosedPackageTarGz(await readFile(archive),{root: stem,maxInput: 72*1024**2,maxBytes: 256*1024**2});
			await mkdir(area);
			const initial=join(area,"installed app"),moved=join(area,"moved app"),sdk=join(initial,"sdk");
			await mkdir(initial);await run("tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",initial]);
			await rename(join(initial,stem),sdk);
			const meta=JSON.parse(members.get("lean-bridge-package.json"));
			assert.deepEqual([...members.keys()].sort(),["lean-bridge-package.json",...Object.keys(meta.files)].sort());
			for(const [n,p] of Object.entries(meta.files))
			{
				const blob=members.get(n);assert.deepEqual({bytes: blob.length,sha256: sha256(blob)},p);
			}
			members.clear();
			const release=await witInstalledReceipt(sdk,verified);
			assert.deepEqual([release.route,release.reviewedSourceSha256,release.bindingIrSha256],[route,route==="reviewed"?author.reviews[mode].source:null,author.reviews[mode].api]);
			const ir=JSON.parse(await readFile(join(sdk,"share/lean-bridge/binding-ir.json")));
			const op=name=>ir.declarations.find(d=>d.source.declaration===name);
			const err=op("Watch.feed").failure.errors,business=op("Watch.business").failure.errors;
			assert.equal(op("Watch.feed").source.extensions["lean-bridge.dev/step-failure"],"IO.Error");
			assert.equal(op("Watch.business").source.extensions["lean-bridge.dev/step-failure"],undefined);
			assert.deepEqual([err,business],[["error:AsyncStep.Watch.feed"],["error:AsyncStep.Watch.business"]]);
			assert.equal(ir.errors.find(e=>e.id===err[0]).payload,null);
			assert.deepEqual(ir.errors.find(e=>e.id===business[0]).payload,{kind: "primitive",name: "string"});
			let checks;
			if(mode==="canonical")
			{
				assert.equal(meta.command,"bin/watch-run");
				const src=join(fixture,"application.wat"),world=join(sdk,meta.world);
				assert.match(await readFile(world,"utf8"),/stream<result<result<u32, string>, string>>/u);
				await run(wasm,["parse",src,"-o",join(initial,"app.wasm")]);
				await run(wasm,["component","targets",world,"--world","application",join(initial,"app.wasm")]);
				const guest=sha256(await readFile(join(initial,"app.wasm"))),bin=join(sdk,meta.command),runner=sha256(await readFile(bin));
				const runpath=await paths(bin),before=await invoke(bin,["app.wasm"],initial,"4");
				await rename(initial,moved);
				await assert.rejects(stat(initial),{code: "ENOENT"});
				const after=await invoke(join(moved,"sdk",meta.command),["app.wasm"],moved,"4");
				assert.equal(sha256(await readFile(join(moved,"sdk",meta.command))),runner);
				assert.equal(sha256(await readFile(join(moved,"app.wasm"))),guest);
				checks={client: sha256(await readFile(src)),guest,runner,runpath,before,after,relocated: true};
			}
			else
			{
				const src=join(fixture,"consumer.c");
				const world=join(sdk,"wit/watch.wit");
				assert.match(await readFile(world,"utf8"),/io-failed\(string\)/u);
				await run(wasm,["component","targets",world,join(sdk,"component/watch.wasm")]);
				await copyFile(src,join(initial,"consumer.c"));await compile(initial,"consumer");
				const expected="pollable cursor: item, end, IO error, typed error, four closes";
				const bin=join(initial,"consumer"),binary=sha256(await readFile(bin)),runpath=await paths(bin);
				const before=await invoke(bin,[],initial,expected);
				await rename(initial,moved);await assert.rejects(stat(initial),{code: "ENOENT"});
				const exe=join(moved,"consumer");
				assert.equal(sha256(await readFile(exe)),binary);
				let relocation;
				try
				{
					relocation={relocated: true,after: await invoke(exe,[],moved,expected)};
				}
				catch(e)
				{
					// Record only the exact missing-library signature. Any other failure aborts this observation.
					assert.equal(e.code,127);assert.equal(e.signal,null);assert.equal(e.stdout,"");
					assert.match(e.stderr,/error while loading shared libraries: libwatch_wasmtime\.so: cannot open shared object file: No such file or directory/u);
					assert.equal(runpath.length,1);assert.equal(await realpath(join(moved,"sdk/lib/libwatch_wasmtime.so")),join(moved,"sdk/lib/libwatch_wasmtime.so"));
					assert.equal(resolve(runpath[0]),join(initial,"sdk/lib"));
					await compile(moved,"relinked");
					relocation={relocated: false,exit: 127,unresolved: "libwatch_wasmtime.so",relinked: await invoke(join(moved,"relinked"),[],moved,expected)};
				}
				checks={client: sha256(await readFile(src)),before,runpath: runpath.map(v=>v.replace(initial,"<original-app>")),...relocation};
			}
			rows[key]={...row,reviewed: release.reviewedSourceSha256,api: release.bindingIrSha256,checks};
			console.log(key+": original passed; deployed move "+(checks.relocated?"passed":"failed (missing "+checks.unresolved+"); relink passed"));
			await rm(area,{recursive: true,force: true});
		}
	}
	await writeFile(report,canonicalJson({candidate: corpusCandidate,rows}),{flag: "wx"});
}
finally
{
	await rm(root,{recursive: true,force: true});
}
