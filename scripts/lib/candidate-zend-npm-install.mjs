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

/**
 * Verify the original receipt's bytes before exposing any package to npm.
 *
 * @param archives - Release archives indexed by name.
 * @param profile - Selected host and toolchain profile.
 */
export function zendNpmPackages(archives,profile="php-wasm-threaded-task-v1")
{
	assert.deepEqual(archives.map(a=>a.name).sort(),names);
	const packages=archives.map(({name,version,bytes,sha256})=>{
		assert.equal(digest(bytes),sha256,name);
		const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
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
	for(const p of packages.filter(p=>p!==rt))
	{
		assert.equal(p.version,"1.0.0");
		assert.deepEqual(p.manifest.dependencies,{[runtime]: rt.version});
	}
	return packages;
}

/**
 * Check installed file hashes at the deployment path.
 *
 * @param path - File or directory under the installed application.
 * @param files - Files supplied to the downstream application.
 */
async function checkFiles(path,files)
{
	const found=[];
	/**
	 * Verify each installed file against the expected package contents.
	 *
	 * @param dir - Directory to traverse.
	 * @param prefix - Package-relative path prefix for this directory.
	 */
	async function walk(dir,prefix)
	{
		for(const e of await readdir(dir,{withFileTypes: true}))
		{
			const rel=prefix+e.name;
			if(e.isDirectory())
			{await walk(join(dir,e.name),rel+"/");continue;}
			assert.ok(e.isFile(),rel);assert.ok(files.has(rel),rel);
			const expected=files.get(rel),bytes=await readFile(join(dir,e.name));
			if(Buffer.isBuffer(expected)) assert.ok(expected.equals(bytes),rel);
			else assert.equal(digest(bytes),expected,rel);
			found.push(rel);
		}
	}
	await walk(path,"");assert.deepEqual(found.sort(),[...files.keys()].sort());
	return digest(JSON.stringify(found.map(f=>[f,Buffer.isBuffer(files.get(f))?digest(files.get(f)):files.get(f)])));
}

/**
 * Bootstrap a private cache; shut down its only registry before npm installs into the downstream app.
 *
 * @param app - Downstream application directory.
 * @param archives - Release archives indexed by name.
 * @param profile - Selected host and toolchain profile.
 */
export async function installZendNpmByName(app,archives,profile="php-wasm-threaded-task-v1")
{
	const packages=zendNpmPackages(archives,profile);
	return installByName(app,packages,Object.fromEntries(apps.map(name=>[name,"1.0.0"])));
}

/**
 * A Zend application chooses its own PHP interpreter; its Lean runtime is a transitive dependency.
 *
 * @param app - Downstream application directory.
 * @param archives - Release archives indexed by name.
 * @param engine - PHP-Wasm interpreter package used by the application.
 */
export async function installZendApplicationNpm(app,archives,engine)
{
	const packages=zendNpmPackages(archives);
	assert.equal("sha512-"+createHash("sha512").update(engine.bytes).digest("base64"),copiedEngineIntegrity);
	assert.deepEqual([engine.name,engine.version,engine.sha256,engine.integrity],["php-wasm","0.1.0",digest(engine.bytes),copiedEngineIntegrity]);
	assert.equal(engine.manifest.name,engine.name);assert.equal(engine.manifest.version,engine.version);assert.ok(engine.files.has("package.json"));
	return installByName(app,[...packages,engine],Object.fromEntries([...apps.map(n=>[n,"1.0.0"]),["php-wasm","0.1.0"]]),true);
}

export const copiedEngineIntegrity="sha512-8mqAUqYugBMT6YR8RC/5K2juvm31zO+KPdWI1Aij6KqFroCoDYSq2tLWTuIpJKx6Nq8o6gnI2jq5yjo3tK62hw==";
const copiedApp="@lean-bridge-test/recursive-php-wasm",copiedRuntime="@lean-bridge/php-wasm-copied-runtime";
/**
 * Require the original copied-profile tarballs, exact transitive runtime and a real PHP interpreter peer.
 *
 * @param archives - Release archives indexed by name.
 */
export function copiedEnvelopePackages(archives)
{
	assert.deepEqual(archives.map(p=>p.name).sort(),[copiedApp,copiedRuntime].sort());
	const pkgs=archives.map(({name,version,sha256,bytes})=>{
		assert.equal(digest(bytes),sha256,name);
		const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const manifest=JSON.parse(files.get("package.json"));assert.deepEqual([manifest.name,manifest.version],[name,version]);
		for(const k of ["scripts","bin","optionalDependencies","bundleDependencies","bundledDependencies","workspaces","overrides","peerDependenciesMeta"])
			assert.equal(manifest[k],undefined,name+" "+k);
		return {name,version,sha256,bytes,files,manifest,integrity: "sha512-"+createHash("sha512").update(bytes).digest("base64")};
	});
	const app=pkgs.find(p=>p.name===copiedApp),rt=pkgs.find(p=>p.name===copiedRuntime);
	assert.match(rt.version,/^0\.0\.0-copied1\.[0-9a-f]{64}$/u);
	assert.deepEqual([rt.manifest.dependencies??{},rt.manifest.peerDependencies??{}],[{},{}]);
	assert.deepEqual([app.version,app.manifest.dependencies,app.manifest.peerDependencies],["1.0.0",{[copiedRuntime]: rt.version},{"php-wasm": "0.1.0"}]);
	return pkgs;
}

/**
 * Only the application is direct; npm must install both the pinned runtime and the upstream peer.
 *
 * @param app - Downstream application directory.
 * @param archives - Release archives indexed by name.
 * @param engine - PHP-Wasm interpreter package used by the application.
 */
export async function installEnvelopeNpmByName(app,archives,engine)
{
	const pkgs=copiedEnvelopePackages(archives);
	assert.equal("sha512-"+createHash("sha512").update(engine.bytes).digest("base64"),copiedEngineIntegrity);
	const m=engine.manifest;assert.deepEqual([m.name,m.version,m.dependencies??{},m.optionalDependencies??{},m.peerDependencies??{}],["php-wasm","0.1.0",{},{},{}]);
	const files=new Map(Object.entries(engine.inventory).map(([p,f])=>[p,f.sha256]));
	assert.equal(files.get("package.json"),digest(engine.manifestBytes));assert.deepEqual(m,JSON.parse(engine.manifestBytes));
	pkgs.push({name: m.name,version: m.version,sha256: digest(engine.bytes),integrity: copiedEngineIntegrity,bytes: engine.bytes,files,manifest: m});
	return installByName(app,pkgs,{[copiedApp]: "1.0.0"});
}

// The feed and installed-file checks also apply to non-PHP component packages.
export {installByName as installVerifiedNpmByName};
/**
 * Resolve only the requested top-level dependencies and check the resulting graph.
 *
 * @param app - Downstream application directory.
 * @param packages - Packages supplied to the installed application.
 * @param direct - Packages requested directly by the client.
 * @param zendApplication - Select the application installation with the PHP interpreter.
 */
async function installByName(app,packages,direct,zendApplication=false)
{
	const names=packages.map(p=>p.name).sort();
	if(zendApplication)
	{assert.deepEqual(direct,{[apps[0]]: "1.0.0",[apps[1]]: "1.0.0","php-wasm": "0.1.0"});assert.deepEqual(names,[...apps,runtime,"php-wasm"].sort());}
	assert.deepEqual(await readdir(app),[],"require an empty downstream project");
	const cli=await realpath(join(dirname(process.execPath),"npm"));
	const scratch=await mkdtemp(join(tmpdir(),"zend-npm-feed-"));
	const manifest={name: "zend-consumer",version: "1.0.0",private: true,dependencies: direct};
	const seed=join(scratch,"seed"),cache=join(scratch,"cache"),home=join(scratch,"home");
	const requests=new Set(),unexpected=[];
	let registry;
	const tarPath=p=>"/archives/"+p.sha256+".tgz";
	const server=createServer((req,res)=>{
		const send=(status,body,type)=>{res.writeHead(status,{"content-type": type,"cache-control": "public, max-age=3600"});res.end(body);};
		for(const p of packages)
{
			if(req.method==="GET" && req.url===tarPath(p))
{
				requests.add("archive:"+p.name);return send(200,p.bytes,"application/octet-stream");
}
			if(req.method==="GET" && req.url.toLowerCase()==="/"+p.name.replace("/","%2f"))
{
				const version={...p.manifest,dist: {tarball: registry+tarPath(p),integrity: p.integrity}};
				requests.add("manifest:"+p.name);
				return send(200,JSON.stringify({name: p.name,"dist-tags": {latest: p.version},versions: {[p.version]: version}}),"application/json");
}
}
		unexpected.push([req.method,req.url]);send(404,"not in this release","text/plain");
	});
	try
	{
		await Promise.all([mkdir(seed),mkdir(cache),mkdir(home),writeFile(join(scratch,"user.npmrc"),""),writeFile(join(scratch,"global.npmrc"),"")]);
		await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
		registry="http://127.0.0.1:"+server.address().port;
		/**
		 * Install the test manifest using the isolated npm cache.
		 *
		 * @param cwd - Empty consumer directory.
		 * @param offline - Require the seeded cache without contacting the registry.
		 */
		async function install(cwd,offline)
		{
			await writeFile(join(cwd,"package.json"),JSON.stringify(manifest),{flag: "wx"});
			await run(process.execPath,[
				cli
				, "install"
				, ...offline?["--offline"]:[]
				, "--ignore-scripts"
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
				, cache],
			{cwd,env: {HOME: home,PATH: dirname(process.execPath)},timeout: 60000});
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
		for(const p of packages)
		{
			const role=lock.packages["node_modules/"+p.name];
			assert.deepEqual([role.version,role.integrity,role.resolved,role.dependencies??{}],[p.version,p.integrity,registry+tarPath(p),p.manifest.dependencies??{}]);
			assert.deepEqual(role.peerDependencies??{},p.manifest.peerDependencies??{});
			if(p.name==="php-wasm")
			{
				if(zendApplication)
				{assert.equal(direct[p.name],"0.1.0");assert.equal(role.peer,undefined);}
				else assert.equal(role.peer,true,"the host must be resolved as a peer, not manually installed");
			}
			evidence[p.name]={
				version: p.version
				, archive: p.sha256
				, integrity: p.integrity
				, dependencies: role.dependencies??{}
				, files: await checkFiles(join(app,"node_modules",p.name),p.files)};
		}
		return {direct: manifest.dependencies,packages: evidence};
	}finally
	{
		if(server.listening) await new Promise(ok=>server.close(ok));
		await rm(scratch,{recursive: true,force: true});
	}
}
