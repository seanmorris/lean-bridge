/** @file Exercise default npm dependency selection using only the two Zend application names. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {createServer} from "node:http";
import {dirname,join} from "node:path";
import {tmpdir} from "node:os";
import {promisify} from "node:util";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";

const apps=["@example/php-sidekick","@example/php-workshop"],runtime="@lean-bridge/runtime";
const names=[...apps,runtime],run=promisify(execFile);
const digest=b=>createHash("sha256").update(b).digest("hex");

/** Verify the original receipt's bytes before exposing any package to npm. */
export function zendNpmPackages(archives,profile="php-wasm-threaded-task-v1"){
	assert.deepEqual(archives.map(a=>a.name).sort(),names);
	const packages=archives.map(({name,version,bytes,sha256})=>{
		assert.equal(digest(bytes),sha256,name);
		const files=readClosedPackageTarGz(bytes,{root:"package",maxInput:24<<20,maxBytes:72<<20});
		const manifest=JSON.parse(files.get("package.json"));
		assert.deepEqual([manifest.name,manifest.version],[name,version]);
		// The private feed is closed: do not allow other dependency sources or install hooks.
		for(const k of ["scripts","bin","peerDependencies","optionalDependencies","bundledDependencies","bundleDependencies","workspaces","overrides"])
			assert.equal(manifest[k],undefined,name+" "+k);
		const integrity="sha512-"+createHash("sha512").update(bytes).digest("base64");
		return {name,version,sha256,files,bytes,manifest,integrity};
	});
	const rt=packages.find(p=>p.name===runtime);
	assert.ok(["php-wasm-threaded-task-v1","php-wasm-zend-host-io-v1"].includes(profile));
	assert.match(rt.version,profile==="php-wasm-threaded-task-v1"?/^0\.0\.0-task1\.r[0-9a-f]{64}$/u:/^0\.0\.0-abi2\.[0-9a-f]{64}$/u);
	assert.deepEqual(rt.manifest.dependencies??{},{});
	for(const p of packages.filter(p=>p!==rt)){
		assert.equal(p.version,"1.0.0");
		assert.deepEqual(p.manifest.dependencies,{[runtime]:rt.version});
	}
	return packages;
}

async function checkFiles(path,files){
	const found=[];
	async function walk(dir,prefix){
		for(const e of await readdir(dir,{withFileTypes:true})){
			const rel=prefix+e.name;
			if(e.isDirectory()){await walk(join(dir,e.name),rel+"/");continue;}
			assert.ok(e.isFile(),rel);assert.ok(files.has(rel),rel);
			assert.ok(files.get(rel).equals(await readFile(join(dir,e.name))),rel);
			found.push(rel);
		}
	}
	await walk(path,"");assert.deepEqual(found.sort(),[...files.keys()].sort());
	return digest(JSON.stringify(found.map(f=>[f,digest(files.get(f))])));
}

/** Bootstrap a private cache; shut down its only registry before npm installs into the downstream app. */
export async function installZendNpmByName(app,archives,profile="php-wasm-threaded-task-v1"){
	const packages=zendNpmPackages(archives,profile);
	assert.deepEqual(await readdir(app),[],"require an empty downstream project");
	const cli=await realpath(join(dirname(process.execPath),"npm"));
	const scratch=await mkdtemp(join(tmpdir(),"zend-npm-feed-"));
	const manifest={name:"zend-consumer",version:"1.0.0",private:true,dependencies:Object.fromEntries(apps.map(name=>[name,"1.0.0"]))};
	const seed=join(scratch,"seed"),cache=join(scratch,"cache"),home=join(scratch,"home");
	const requests=new Set(),unexpected=[];
	let registry;
	const tarPath=p=>"/archives/"+p.sha256+".tgz";
	const server=createServer((req,res)=>{
		const send=(status,body,type)=>{res.writeHead(status,{"content-type":type,"cache-control":"public, max-age=3600"});res.end(body);};
		for(const p of packages){
			if(req.method==="GET" && req.url===tarPath(p)){
				requests.add("archive:"+p.name);return send(200,p.bytes,"application/octet-stream");
			}
			if(req.method==="GET" && req.url.toLowerCase()==="/"+p.name.replace("/","%2f")){
				const version={...p.manifest,dist:{tarball:registry+tarPath(p),integrity:p.integrity}};
				requests.add("manifest:"+p.name);
				return send(200,JSON.stringify({name:p.name,"dist-tags":{latest:p.version},versions:{[p.version]:version}}),"application/json");
			}
		}
		unexpected.push([req.method,req.url]);send(404,"not in this release","text/plain");
	});
	try{
		await Promise.all([mkdir(seed),mkdir(cache),mkdir(home),writeFile(join(scratch,"user.npmrc"),""),writeFile(join(scratch,"global.npmrc"),"")]);
		await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
		registry="http://127.0.0.1:"+server.address().port;
		async function install(cwd,offline){
			await writeFile(join(cwd,"package.json"),JSON.stringify(manifest),{flag:"wx"});
			await run(process.execPath,[cli,"install",...offline?["--offline"]:[],"--ignore-scripts","--no-audit","--no-fund","--no-update-notifier",
				"--fetch-retries=0","--registry",registry,"--userconfig",join(scratch,"user.npmrc"),"--globalconfig",join(scratch,"global.npmrc"),"--cache",cache],
				{cwd,env:{HOME:home,PATH:dirname(process.execPath)},timeout:60000});
		}
		await install(seed,false);
		assert.deepEqual(unexpected,[]);
		assert.deepEqual([...requests].sort(),names.flatMap(n=>["archive:"+n,"manifest:"+n]).sort());
		await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
		await install(app,true);
		const lock=JSON.parse(await readFile(join(app,"package-lock.json")));
		assert.deepEqual(JSON.parse(await readFile(join(app,"package.json"))),manifest);
		assert.equal(lock.lockfileVersion,3);assert.deepEqual(lock.packages[""].dependencies,manifest.dependencies);
		assert.deepEqual(Object.keys(lock.packages).sort(),["",...names.map(n=>"node_modules/"+n)]);
		const evidence={};
		for(const p of packages){
			const role=lock.packages["node_modules/"+p.name];
			assert.deepEqual([role.version,role.integrity,role.resolved,role.dependencies??{}],[p.version,p.integrity,registry+tarPath(p),p.manifest.dependencies??{}]);
			evidence[p.name]={version:p.version,archive:p.sha256,integrity:p.integrity,dependencies:role.dependencies??{},
				files:await checkFiles(join(app,"node_modules",p.name),p.files)};
		}
		return {direct:manifest.dependencies,packages:evidence};
	}finally{
		if(server.listening) await new Promise(ok=>server.close(ok));
		await rm(scratch,{recursive:true,force:true});
	}
}
