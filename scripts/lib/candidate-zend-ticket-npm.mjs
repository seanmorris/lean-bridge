/** @file Install by the public component name; resolve the pinned runtime and interpreter from a closed registry. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {promisify} from "node:util";
import {copiedEngineIntegrity} from "./candidate-zend-npm-install.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";

const component="@example/tariff-quotes",runtime="@lean-bridge/php-wasm-copied-runtime",interpreter="php-wasm";
const hash=b=>createHash("sha256").update(b).digest("hex");
const integrity=b=>"sha512-"+createHash("sha512").update(b).digest("base64");
const run=promisify(execFile);
/**
 * Check the exact component, runtime and dependency constraints before serving them to npm.
 *
 * @param archives - The receipt-named npm component and runtime tarballs.
 */
export function ticketPackages(archives)
{
	assert.deepEqual(archives.map(a=>a.name).sort(),[component,runtime].sort());
	const pkgs=archives.map(({name,version,bytes,sha256})=>{
		assert.equal(hash(bytes),sha256);
		const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const manifest=JSON.parse(files.get("package.json"));
		assert.deepEqual([manifest.name,manifest.version],[name,version]);
		for(const k of ["scripts","bin","optionalDependencies","bundleDependencies","bundledDependencies","workspaces","overrides","peerDependenciesMeta"])
			assert.equal(manifest[k],undefined,name+" "+k);
		return {name,version,bytes,manifest,integrity: integrity(bytes),sha256,files: new Map([...files].map(([n,v])=>[n,hash(v)]))};
	});
	const app=pkgs.find(p=>p.name===component),rt=pkgs.find(p=>p.name===runtime);
	assert.match(rt.version,/^0\.0\.0-copied1\.[0-9a-f]{64}$/u);
	assert.deepEqual([rt.manifest.dependencies??{},rt.manifest.peerDependencies??{}],[{},{}]);
	assert.deepEqual([app.version,app.manifest.dependencies,app.manifest.peerDependencies],["1.0.0",{[runtime]: rt.version},{[interpreter]: "0.1.0"}]);
	return pkgs;
}

/**
 * Seed an isolated registry cache, then install the component by name with the registry offline.
 *
 * @param app - Empty downstream installation directory.
 * @param archives - The receipt-named npm component and runtime tarballs.
 * @param engine - Original interpreter tarball, manifest and file inventory.
 */
export async function installTicketNpm(app,archives,engine)
{
	const packages=ticketPackages(archives);
	assert.deepEqual(await readdir(app),[]);
	assert.equal(integrity(engine.bytes),copiedEngineIntegrity);
	const m=engine.manifest;
	assert.deepEqual([m.name,m.version,m.dependencies??{},m.optionalDependencies??{},m.peerDependencies??{}],[interpreter,"0.1.0",{},{},{}]);
	packages.push({
		name: m.name
		, version: m.version
		, manifest: m
		, integrity: copiedEngineIntegrity
		, bytes: engine.bytes
		, sha256: hash(engine.bytes)
		, files: new Map(Object.entries(engine.inventory).map(([n,f])=>[n,f.sha256]))});
	const scratch=await mkdtemp(join(tmpdir(),"ticket-registry-")),direct={[component]: "1.0.0"};
	const requested=new Set(),unexpected=[];
	const server=createServer((req,res)=>{
		for(const p of packages)
{
			const meta="/"+p.name.replace("/","%2f"),dist="/tarballs/"+p.sha256+".tgz";
			if(req.method!=="GET")continue;
			if(req.url===dist)
{requested.add(p.name+":archive");res.writeHead(200,{"content-type": "application/octet-stream"});res.end(p.bytes);return;}
			if(req.url.toLowerCase()===meta)
{
				const url="http://127.0.0.1:"+server.address().port+dist;
				requested.add(p.name+":manifest");res.writeHead(200,{"content-type": "application/json"});
				res.end(JSON.stringify({name: p.name,"dist-tags": {latest: p.version},versions: {[p.version]: {...p.manifest,dist: {tarball: url,integrity: p.integrity}}}}));return;
}
}
		unexpected.push(req.url);res.writeHead(404);res.end();
	});
	try
	{
		await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
		const registry="http://127.0.0.1:"+server.address().port;
		const npm=await realpath(join(dirname(process.execPath),"npm"));
		const config=[
			"--ignore-scripts"
			, "--no-audit"
			, "--no-fund"
			, "--no-update-notifier"
			, "--fetch-retries=0"
			, "--registry"
			, registry
			, "--userconfig"
			, join(scratch,"user.npmrc")
			, "--globalconfig"
			, join(scratch,"global.npmrc")
			, "--cache"
			, join(scratch,"cache")];
		const manifest={name: "ticket-client",version: "1.0.0",private: true,dependencies: direct};
		await mkdir(join(scratch,"seed"));await writeFile(join(scratch,"user.npmrc"),"");await writeFile(join(scratch,"global.npmrc"),"");
		for(const [cwd,online] of [[join(scratch,"seed"),true],[app,false]])
		{
			await writeFile(join(cwd,"package.json"),JSON.stringify(manifest),{flag: "wx"});
			await run(process.execPath,[npm,"install",...online?[]:["--offline"],...config],{cwd,timeout: 90000,env: {HOME: scratch,PATH: dirname(process.execPath)}});
			if(online)
			{
				assert.deepEqual(unexpected,[]);assert.deepEqual([...requested].sort(),packages.flatMap(p=>[p.name+":archive",p.name+":manifest"]).sort());
				await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
			}
		}
		const lock=JSON.parse(await readFile(join(app,"package-lock.json"))),observed={};
		assert.equal(lock.lockfileVersion,3);assert.deepEqual(lock.packages[""].dependencies,direct);
		assert.deepEqual(Object.keys(lock.packages).sort(),["",...packages.map(p=>"node_modules/"+p.name)].sort());
		for(const p of packages)
		{
			const record=lock.packages["node_modules/"+p.name];
			assert.deepEqual([record.version,record.resolved,record.integrity,record.dependencies??{},record.peerDependencies??{}],
				[p.version,registry+"/tarballs/"+p.sha256+".tgz",p.integrity,p.manifest.dependencies??{},p.manifest.peerDependencies??{}]);
			if(p.name===interpreter)assert.equal(record.peer,true);
			const installed=join(app,"node_modules",p.name);
			const actual=[];
			/**
			 * Check the contents of one installed package directory.
			 *
			 * @param prefix - Package-relative directory prefix.
			 */
			async function verify(prefix)
			{
				for(const e of await readdir(join(installed,prefix),{withFileTypes: true}))
				{
					const n=prefix+e.name;if(e.isDirectory())
					{await verify(n+"/");continue;}
					assert.ok(e.isFile(),n);assert.equal(hash(await readFile(join(installed,n))),p.files.get(n),n);actual.push(n);
				}
			}
			await verify("");assert.deepEqual(actual.sort(),[...p.files.keys()].sort());
			observed[p.name]={version: p.version,sha256: p.sha256,integrity: p.integrity,files: actual.length};
		}
		return {direct,packages: observed};
	}finally
	{
		if(server.listening)await new Promise(ok=>server.close(ok));
		await rm(scratch,{recursive: true,force: true});
	}
}
