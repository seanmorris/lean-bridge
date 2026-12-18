/** @file Install and move the frozen WIT archives, then call their published commands with no author tools. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {witCoreInterface} from "../src/backends/wit/application-operations.mjs";
import {workshopProduct} from "./lib/wit-object-product.mjs";

const [checkout,input,output,mode,...extra]=process.argv.slice(2),product=workshopProduct(mode);
assert.ok(checkout && input && output && !extra.length);
const candidate=await realpath(checkout),handoffs=await realpath(input),report=resolve(output),run=promisify(execFile);
const json=async f=>JSON.parse(await readFile(f,"utf8"));
const fixture=n=>join(candidate,"tests/fixtures/static-host-workers",n);
const author=await json(join(handoffs,"author.json"));
assert.equal((await run("git",["rev-parse","HEAD"],{cwd: candidate})).stdout.trim(),product);
assert.equal((await run("git",["status","--porcelain","--untracked-files=no"],{cwd: candidate})).stdout,"");
assert.equal(author.candidate,product);
assert.equal(author.profile,"native-wit-object-io-v1");
const template=await readFile(new URL("../tests/fixtures/candidate-wit-meters/application.wat.in",import.meta.url),"utf8");
const root=await mkdtemp(join(tmpdir(),"wit-meter-consumer-"));
const runGuest=async(bin,args,cwd)=>{
	const {stdout,stderr}=await run(bin,args,{cwd,env: {PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"},timeout: 60000});
	assert.equal(stderr,"");
	assert.equal(stdout.trim(),"42");
	return 42;
};
try
{
	const stage=join(root,"staging"),moved=join(root,"moved prefixes"),app=join(root,"app");
	for(const d of [stage,moved,app])await mkdir(d);
	const dirs={},packages={},models={};
	for(const route of ["peer","ordinary","reviewed"])
	{
		const area=join(handoffs,route),name=route==="peer"?"gauge":"workshop";
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(area,"package-set-receipt.json")});
		const [pkg]=receipt.packages,[a]=pkg.artifacts;
		assert.deepEqual([receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.profile,a.path],[1,1,name,"native-wit-object-io-v1","archives/"+name+"-1.0.0-wit-wasi.tar.gz"]);
		assert.deepEqual([result.receiptSha256,a.sha256,receipt.source.treeSha256],[author.rows[route].receipt,author.rows[route].archive,author.rows[route].tree]);
		const archive=join(area,a.path),prefix=basename(archive,".tar.gz")+"/";
		const {stdout}=await run("tar",["-tvzf",archive],{env: {PATH: process.env.PATH,LC_ALL: "C"}});
		const names=new Set();
		for(const line of stdout.trimEnd().split("\n"))
		{
			const path=line.split(/\s+/u).at(-1);
			assert.ok(line.startsWith("-") && path.startsWith(prefix) && path.split("/").every(n=>/^[A-Za-z0-9_+.-]+$/u.test(n) && ![".",".."].includes(n)));
			assert.ok(!names.has(path));names.add(path);
		}
		const archived=join(stage,prefix),dir=join(moved,route+" "+name);
		await run("tar",["-xzf",archive,"--no-same-owner","-C",stage]);
		await rename(archived,dir);
		const meta=await json(join(dir,"lean-bridge-package.json"));
		assert.equal(meta.profile,pkg.profile);assert.equal(meta.command,"bin/"+name+"-run");
		assert.equal(meta.runtimeIdentity,pkg.runtimeIdentity);
		assert.deepEqual([...names].sort(),["lean-bridge-package.json",...Object.keys(meta.files)].map(n=>prefix+n).sort());
		for(const [n,expected] of Object.entries(meta.files))
		{
			const bytes=await readFile(join(dir,n));
			assert.deepEqual({bytes: bytes.length,sha256: sha256(bytes)},expected);
		}
		for(const binary of [meta.command,"bin/lean-bridge-wit-run"])
		{
			const {stdout: dynamic}=await run("readelf",["-dW",join(dir,binary)]);
			const paths=[...dynamic.matchAll(/\((?:RUNPATH|RPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]);
			assert.deepEqual(paths,["$ORIGIN/../lib"]);
		}
		dirs[route]=dir;models[route]=await json(join(dir,"share/lean-bridge/binding-ir.json"));
		packages[route]={archive: a.sha256,receipt: result.receiptSha256,command: meta.command,hostDomain: meta.hostDomain,runpath: "$ORIGIN/../lib"};
	}
	const expected=structuredClone(models.ordinary);
	const pair=expected.types.find(t=>t.id==="lean:Meters.Pair");
	assert.deepEqual(pair.fields.map(f=>f.name),["lead","sample","sequence","spare"]);
	for(const index of [0,3])assert.deepEqual(pair.fields[index].type,{kind: "named",id: "host:meter.Box"});
	pair.fields[0].documentation.summary="The guest's first meter.";
	assert.deepEqual(models.reviewed,expected);
	assert.equal(sha256(await readFile(join(dirs.reviewed,"share/lean-bridge/reviewed.binding-ir.json"))),author.historicalReview.sha256);
	assert.equal(packages.ordinary.hostDomain,packages.peer.hostDomain);
	assert.equal(packages.reviewed.hostDomain,packages.peer.hostDomain);
	const wit=join(dirs.ordinary,"wit"),objects=join(wit,"deps/objects.wit"),world=join(app,"wit");
	const namespace=/^package ([^;]+)@1\.0\.0;/u.exec(await readFile(objects,"utf8"))[1];
	const iface=witCoreInterface(namespace+"/objects@1.0.0");
	const wasm=(...args)=>run(process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",args,{cwd: app});
	for(const name of ["workshop","gauge"])await mkdir(join(world,"deps",name),{recursive: true});
	await copyFile(objects,join(world,"deps/objects.wit"));
	for(const name of ["api.wit","application.wit"])await copyFile(join(wit,name),join(world,"deps/workshop",name));
	await copyFile(join(dirs.peer,"wit/api.wit"),join(world,"deps/gauge/api.wit"));
	await copyFile(fixture("peer-world.wit"),join(world,"world.wit"));
	const owner=await readFile(fixture("guest-box.wat.in"),"utf8");
	const guests={};
	const compile=async(name,source,witPath,worldName)=>{
		await writeFile(join(app,name+".wat"),source);
		await wasm("component","embed",witPath,"--world",worldName,name+".wat","-o",name+".core");
		await wasm("component","new",name+".core","-o",name+".wasm");
		await wasm("component","targets",witPath,"--world",worldName,name+".wasm");
		guests[name]=sha256(await readFile(join(app,name+".wasm")));
	};
	await compile("objects",owner.replaceAll("@IFACE@",iface),objects,"owner");
	for(const mode of ["solo","peers"])
	{
		const peer=mode==="peers";
		const source=template.replaceAll("@OBJECTS@",iface)
			.replace(";; @PEER-IMPORT@",peer?'(import "cm32p2|lean-bridge:gauge/api@1" "increase" (func $increase (param i32 i32 i32)))':"")
			.replace(";; @READ-RETAINED-FIELD@",peer?"(call $increase (local.get $kept) (i32.const 19) (i32.const 0)) (call $eq (call $ok) (i32.const 42))":"(call $read (local.get $kept) (i32.const 0)) (call $eq (call $ok) (i32.const 23))");
		await compile(mode,source,peer?world:wit,peer?"meters":"application");
	}
	assert.deepEqual(guests,{
		objects: "49fe780511feffabd9df54099354ea9e14053e61af5c93620c36f91f090f47a8"
		, peers: "5117ae15eca1104ee3a7935cf2ce1609e0518825f8a9c7d01790c84db6d20942"
		, solo: "cd65d6c5258b651328b5c9c7b52a05dfb1c685c61cca79ce7b7fc48bf74b89e2"
	});
	const cases={};
	for(const route of ["ordinary","reviewed"])
	{
		const dir=dirs[route];
		cases[route]={standalone: await runGuest(join(dir,packages[route].command),["objects.wasm","solo.wasm"],app)};
		for(const [key,paths] of [["workshopFirst",[dir,dirs.peer]],["peerFirst",[dirs.peer,dir]]])
			cases[route][key]=await runGuest(join(paths[0],"bin/lean-bridge-wit-run"),[...paths,"--","objects.wasm","peers.wasm"],app);
	}
	assert.equal((await run("git",["status","--porcelain","--untracked-files=no"],{cwd: candidate})).stdout,"");
	await writeFile(report,canonicalJson({candidate: product,profile: author.profile,packages,guests,client: sha256(template),cases}),{flag: "wx"});
	console.log("Two standalone and four composed executions from relocated packages returned 42.");
}
finally
{
	await rm(root,{recursive: true,force: true});
}
