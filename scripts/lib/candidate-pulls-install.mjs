/** @file Install the iterator component by its package name in an empty downstream, without a registry or author at execution time. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {dirname,join} from "node:path";
import {promisify} from "node:util";
import {sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";

const run=promisify(execFile),component="php-wasm-ledger",rt="@lean-bridge/php-wasm-copied-runtime",engine="php-wasm";
const integrity=b=>"sha512-"+createHash("sha512").update(b).digest("base64");
const direct={[component]: "1.0.0"};

/**
 * Check all dependency edges before giving the registry data to npm.
 *
 * @param packages - Receipt-authenticated components and the pinned upstream interpreter.
 */
export function checkPullsManifests(packages)
{
	assert.deepEqual(packages.map(p=>p.name).sort(),[rt,engine,component].sort());
	const runtime=packages.find(p=>p.name===rt);assert.match(runtime.version,/^0\.0\.0-copied1\.[a-f0-9]{64}$/u);
	for(const {name,version,m} of packages)
	{
		assert.deepEqual([m.name,m.version],[name,version]);
		assert.deepEqual(m.dependencies??{},name===component?{[rt]: runtime.version}:{});
		assert.deepEqual(m.peerDependencies??{},name===component?{[engine]: "0.1.0"}:{});
		for(const k of ["optionalDependencies","bundledDependencies","bundleDependencies","workspaces","overrides","peerDependenciesMeta"])assert.equal(m[k],undefined);
		if(name!==engine)
		{assert.equal(m.scripts,undefined);assert.equal(m.bin,undefined);}
	}
	assert.equal(packages.find(p=>p.name===component).version,"1.0.0");
	assert.equal(packages.find(p=>p.name===engine).version,"0.1.0");
}

/**
 * Require the consumer's root dependency and distinguish the transitive runtime from the interpreter peer.
 *
 * @param lock - Lockfile produced by npm in the empty, offline consumer.
 * @param packages - Authenticated package manifests and archive identities.
 * @param registry - Exact closed registry used to seed the cache.
 */
export function pullsInstallGraph(lock,packages,registry)
{
	assert.deepEqual(packages.map(p=>p.name).sort(),[rt,engine,component].sort());
	assert.equal(lock.lockfileVersion,3);assert.deepEqual(lock.packages[""].dependencies,direct);
	assert.deepEqual(Object.keys(lock.packages).sort(),["",...packages.map(p=>"node_modules/"+p.name)].sort());
	const graph={};
	for(const {name,version,sha,integrity: sri} of packages)
	{
		const p=lock.packages["node_modules/"+name];
		assert.deepEqual([p.version,p.resolved,p.integrity],[version,registry+"/"+sha+".tgz",sri]);
		assert.equal(p.link,undefined);assert.equal(p.peer??false,name===engine);
		const runtime=packages.find(x=>x.name===rt);
		assert.match(runtime.version,/^0\.0\.0-copied1\.[a-f0-9]{64}$/u);
		assert.deepEqual(p.dependencies??{},name===component?{[rt]: runtime.version}:{});
		assert.deepEqual(p.peerDependencies??{},name===component?{[engine]: "0.1.0"}:{});
		if(name===engine)assert.deepEqual([version,sri],["0.1.0",copiedEngineIntegrity]);
		graph[name]={version,sha256: sha,integrity: sri,peer: p.peer??false};
	}
	return {direct,packages: graph};
}

/**
 * Serve only authenticated artifacts during cache population. Stop the loopback server before npm installs the app.
 *
 * @param app - Newly created empty downstream directory.
 * @param scratch - Private, empty installer directory (removed before returning).
 * @param archives - Original component and runtime archives.
 * @param tarball - Path to the upstream PHP interpreter tarball.
 */
export async function installPullsNpm(app,scratch,archives,tarball)
{
	assert.deepEqual(await readdir(app),[]);assert.deepEqual(await readdir(scratch),[]);
	const packages=archives.map(a=>{
		assert.equal(sha256(a.bytes),a.sha256);const files=readClosedPackageTarGz(a.bytes,{root: "package"});
		const m=JSON.parse(files.get("package.json"));assert.deepEqual([m.name,m.version],[a.name,a.version]);
		return {name: m.name,version: m.version,sha: a.sha256,integrity: integrity(a.bytes),m,bytes: a.bytes,files};
	});
	const up=await readFile(tarball);assert.equal(integrity(up),copiedEngineIntegrity);
	const m=JSON.parse((await run("tar",["-xOzf",tarball,"package/package.json"])).stdout);
	assert.deepEqual([m.name,m.version],[engine,"0.1.0"]);
	packages.push({name: engine,version: m.version,sha: sha256(up),integrity: copiedEngineIntegrity,m,bytes: up});
	const seed=join(scratch,"seed"),home=join(scratch,"home"),cache=join(scratch,"cache");
	await mkdir(seed);await mkdir(home);
	const requested=new Set(),unexpected=[];let registry;
	const server=createServer((req,res)=>{
		for(const p of packages)
		{
			const archive="/"+p.sha+".tgz",meta="/"+p.name.replace("/","%2f");
			if(req.method==="GET"&&req.url===archive)
			{requested.add(archive);res.end(p.bytes);return;}
			if(req.method==="GET"&&req.url.toLowerCase()===meta)
			{
				requested.add(meta);res.setHeader("content-type","application/json");
				res.end(JSON.stringify({name: p.name,"dist-tags": {latest: p.version},versions: {[p.version]: {...p.m,dist: {tarball: registry+archive,integrity: p.integrity}}}}));return;
			}
		}
		unexpected.push(req.url);res.writeHead(404);res.end();
	});
	try
	{
		checkPullsManifests(packages);
		await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
		registry="http://127.0.0.1:"+server.address().port;
		const cli=await realpath(join(dirname(process.execPath),"npm"));
		for(const [dir,offline] of [[seed,false],[app,true]])
		{
			await writeFile(join(dir,"package.json"),JSON.stringify({name: "iterator-client",private: true,dependencies: direct}),{flag: "wx"});
			await run(process.execPath,[cli,"install",...offline?["--offline"]:[],"--ignore-scripts","--no-audit","--no-fund","--no-update-notifier","--fetch-retries=0","--registry",registry,"--cache",cache,"--userconfig",join(home,"user.npmrc"),"--globalconfig",join(home,"global.npmrc")],{cwd: dir,env: {HOME: home,PATH: dirname(process.execPath)},timeout: 90000});
			if(!offline)
			{
				assert.deepEqual(unexpected,[]);assert.equal(requested.size,6);
				await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
			}
		}
		const graph=pullsInstallGraph(JSON.parse(await readFile(join(app,"package-lock.json"))),packages,registry);
		for(const p of packages)
		{
			const dir=join(app,"node_modules",p.name);assert.equal(await realpath(dir),dir);
			if(p.files)
			{
				const paths=[];
				const walk=async prefix=>{
					for(const e of await readdir(join(dir,prefix),{withFileTypes: true}))
					{
						const path=prefix+e.name;
						if(e.isDirectory())
						{await walk(path+"/");continue;}
						assert.ok(e.isFile()&&p.files.has(path),path);paths.push(path);
						assert.deepEqual(await readFile(join(dir,path)),p.files.get(path),path);
					}
				};
				await walk("");assert.deepEqual(paths.sort(),[...p.files.keys()].sort());
			}
		}
		return graph;
	}
	finally
	{
		if(server.listening)await new Promise(ok=>server.close(ok));
		await rm(scratch,{recursive: true,force: true});
	}
}
