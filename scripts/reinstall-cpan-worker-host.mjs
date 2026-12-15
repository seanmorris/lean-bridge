/** @file Run inside a network-isolated downstream image, against one Perl ABI and one exact archive set. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {traceCpanInstall} from "../src/release/cpan-install-trace.mjs";
import {checkedRecordPerlInstalledFiles,probeCheckedRecordPerl} from "../tests/helpers/checked-record-perl-install.mjs";
import {checkProofPerlTrace} from "./lib/candidate-perl-proof-install-check.mjs";
import {checkPerlWorkerOutput,workerPerlFiles} from "./lib/candidate-perl-worker-contract.mjs";
import {observeWorkerPerlTrace} from "./lib/candidate-perl-worker-seal.mjs";
import {checkWorkerResolution,makeWorkerMirror,requestedWorkers} from "./lib/repaired-cpan-worker-mirror.mjs";
import {captureStockCpanWorkerInventory} from "./lib/stock-cpan-worker-inventory.mjs";
const [handoff,deps,command,configuration,mode,route,sourcePin,...extra]=process.argv.slice(2);assert.ok(extra.length===0||(extra.length===1&&extra[0]==="--inventory"));
assert.ok(["ordinary","reviewed"].includes(route)&&["prebuilt-only","build-xs"].includes(mode));
const source=await readFile(join(handoff,"source.json"));assert.equal(sha256(source),sourcePin);
const {roles: all,clients}=JSON.parse(source),roles={[route]: all[route].packs.component,peer: all.peer.packs.component,runtime: all[route].packs.runtime};
const root=await mkdtemp("/tmp/stock-cpan-workers-"),app=join(root,"app"),prefix=join(app,"prefix"),setup=join(root,"installer");
const hash=o=>sha256(canonicalJson(o)),json=async p=>JSON.parse(await readFile(p));
try
{
	const tools=join(setup,"tools"),cache=join(setup,"cache"),home=join(setup,"home"),mirror=join(setup,"mirror");
	for(const d of [tools,cache,home,prefix])await mkdir(d,{recursive: true});
	const interpreter=await probeCheckedRecordPerl(configuration,command,app),{identity}=interpreter;
	const feed=await makeWorkerMirror(mirror,deps,handoff,roles),url=pathToFileURL(mirror).href;
	const programs=["make","tar","gzip","sh","cp","mv","rm","chmod","mkdir","touch","true","uname","ls"];
	if(mode==="build-xs")programs.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");
	for(const n of programs)await symlink("/usr/bin/"+n,join(tools,n));
	const env={
		PATH: tools
		, HOME: home
		, PERL_CPANM_HOME: cache
		, LC_ALL: "C"
		, MAKEFLAGS: "-j1"
		, LEAN_NUM_THREADS: "1"
		, LEAN_BRIDGE_PERL_INSTALL_MODE: mode
		, CC: mode==="build-xs"?"/usr/bin/cc":"/unavailable/cc"
		, LD: mode==="build-xs"?"/usr/bin/cc":"/unavailable/ld"};
	const base={encoding: "utf8",timeout: 180000,maxBuffer: 2<<20};
	const args=["-I/usr/share/perl5","/usr/bin/cpanm","--notest","--from",url,"--local-lib-contained",prefix,...requestedWorkers];
	let output;try
	{output=execFileSync(command,args,{...base,cwd: setup,env,stdio: ["ignore","pipe","pipe"]});}catch(e)
	{
		const log=await readFile(join(cache,"build.log"),"utf8").catch(()=>"");
		throw new Error(e.stdout+"\n"+e.stderr+"\n"+log.slice(-5000),{cause: e});
	}
	const resolution=checkWorkerResolution(output.replaceAll(url,"file://<offline-mirror>"),feed.archives,args.slice(args.indexOf(prefix)+1));
	await rm(setup,{recursive: true});await assert.rejects(lstat(mirror),{code: "ENOENT"});
	for(const f of workerPerlFiles)
	{const raw=await readFile(join(handoff,f));assert.equal(sha256(raw),clients[f]);await writeFile(join(app,f),raw,{flag: "wx"});}
	const files=await checkedRecordPerlInstalledFiles(prefix),inventory=extra.length?await captureStockCpanWorkerInventory(prefix,files):null,traces={},libBase="lib/perl5/"+identity.archname+"/",manifestRoot=join(root,"runtime-manifest");
	for(const [key,p] of Object.entries(roles))
	{
		const relative=p.module.replaceAll("::","/"),tar=(entry)=>execFileSync("tar",["-xzOf",join(handoff,key+".tar.gz"),p.name+"-"+p.version+"/"+entry]);
		const manifest=JSON.parse(tar("lean-bridge-package.json"));assert.equal(hash(manifest),p.manifest);
		const installation=await json(join(prefix,libBase,relative,"install-receipt.json"));let trace,workerLoader;
		if(key==="runtime")
		{
			await mkdir(manifestRoot);await writeFile(join(manifestRoot,"lean-bridge-package.json"),canonicalJson(manifest));
			trace=await traceCpanInstall({packageRoot: manifestRoot,installRoot: join(prefix,libBase)});
		}else
		{workerLoader=tar("lib/"+relative+".pm");trace=observeWorkerPerlTrace(manifest,installation,files,libBase,workerLoader);}
		checkProofPerlTrace({manifest,installation,trace,files,identity,mode,workerLoader});
		traces[p.module]={archive: p.archive,operation: trace.operation,receipt: hash(installation),trace: hash(trace),xs: installation.outputSha256};
	}
	const exercise=async dir=>{
		const lib=join(dir,"prefix/lib/perl5"),call=(...a)=>runCleanStockApplication(command,["-I"+lib,...a],{...base,cwd: dir
			, env: {PATH: "/unavailable",PERL5LIB: lib,EXPECT_PERL_LIB: lib,LC_ALL: "C",LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"}});
		const paths=JSON.parse(call("-MFuture","-MIO::Async::Loop::Poll","-MStruct::Dumb","-MLeanBridge::Workshop","-MLeanBridge::Peer","-MJSON::PP","-e",
			'print JSON::PP->new->encode({map {$_=>$INC{$_}} qw(Future.pm IO/Async/Loop.pm IO/Async/Loop/Poll.pm Struct/Dumb.pm LeanBridge/Runtime.pm LeanBridge/Workshop.pm LeanBridge/Peer.pm)})'));
		const modules={};for(const [name,p] of Object.entries(paths))
		{assert.ok(p.startsWith(lib+"/")&&p.endsWith("/"+name),name);modules[name]=sha256(await readFile(p));}
		const result={public: call("public.pl"),orders: []};
		for(const order of [["Workshop","Peer"],["Peer","Workshop"]])result.orders.push({order,pair: call("installed-pair.pl",...order),policy: JSON.parse(call("error-policy.pl",...order))});
		checkPerlWorkerOutput(result);return {modules,result};
	};
	const cold=await exercise(app),moved=join(root,"moved application");await rename(app,moved);await assert.rejects(lstat(app),{code: "ENOENT"});
	const relocated=await exercise(moved);assert.deepEqual(relocated,cold);assert.deepEqual(await checkedRecordPerlInstalledFiles(join(moved,"prefix")),files);
	const frontend={};for(const p of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])frontend[p]=sha256(await readFile(p));
	console.log(canonicalJson({configuration,mode,route,interpreter,sourcePin,frontend,resolution,feed: feed.archives,index: feed.index,traces,files: hash(files),cold,relocated,...inventory?{inventory}:{}}));
}finally
{await rm(root,{recursive: true});}
