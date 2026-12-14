/** @file Run Dials' unchanged original and boundary programs in a compiler-free, offline stock Ruby guest. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {openSync,closeSync} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installNamedReleaseGem} from "./lib/successor-scripting-null-install.mjs";
const [dir,ruby,gem,...extra]=process.argv.slice(2);assert.ok(gem&&!extra.length);const input=JSON.parse(await readFile(join(dir,"input.json"))),hash=async p=>sha256(await readFile(p));
const run=(args,cwd,env={})=>execFileSync(ruby,args,{cwd,env,encoding: "utf8",maxBuffer: 4<<20,timeout: 120000}),version=run(["--version"],"/tmp").trim();assert.match(version,/^ruby 3\.3\.12 /u);
assert.equal(await hash(join(dir,"component.gem")),input.archive);for(const name of ["consumer.rb","observations.rb"])assert.equal(await hash(join(dir,name)),input.callers[name]);
const scratch=await mkdtemp("/tmp/stock-ruby-dials-"),cold=join(scratch,"installed"),moved=join(scratch,"relocated"),home=join(scratch,"home"),feed=join(scratch,"feed");
try
{
	await mkdir(home);await mkdir(feed);const file="dials-1.0.0-x86_64-linux.gem",archive=join(feed,file);await copyFile(join(dir,"component.gem"),archive);
	const baseEnv={PATH: dirname(ruby),HOME: home,LANG: "C.UTF-8",GEM_HOME: cold,GEM_PATH: cold,GEMRC: "/dev/null"};
	const runGem=async(args,cwd)=>{
		const child=spawnSync(ruby,[gem,...args],{cwd,env: baseEnv,encoding: "utf8",maxBuffer: 4<<20,timeout: 120000});if(child.error)throw child.error;assert.equal(child.status,0,child.stderr);return {stdout: child.stdout,stderr: child.stderr};
	};
	const resolution=await installNamedReleaseGem("dials",{archive,archiveSha256: input.archive,gems: cold,runGem});
	assert.equal(await hash(join(cold,"cache",file)),input.archive);await rm(join(cold,"cache",file));await rm(feed,{recursive: true});
	for(const name of ["consumer.rb","observations.rb"])await copyFile(join(dir,name),join(cold,name));const observations={};
	for(const [phase,app] of [["installed",cold],["relocated",moved]])
	{
		if(phase==="relocated")
		{await rename(cold,moved);await assert.rejects(lstat(cold),{code: "ENOENT"});}
		const root=join(app,"gems/dials-1.0.0-x86_64-linux"),files={},env={PATH: "/unavailable",HOME: app,TMPDIR: app,LANG: "C.UTF-8",GEM_HOME: app,GEM_PATH: app,GEMRC: "/dev/null",LEAN_NUM_THREADS: "1"};
		const walk=async sub=>{
			for(const e of await readdir(join(root,sub),{withFileTypes: true}))
			{
				const p=sub?sub+"/"+e.name:e.name,s=await lstat(join(root,p));assert.equal(s.isSymbolicLink(),false);if(s.isDirectory())await walk(p);else
				{assert.ok(s.isFile());files[p]={bytes: s.size,sha256: await hash(join(root,p))};}
			}
		};await walk("");assert.deepEqual(files,input.files);
		const spec=JSON.parse(run(["-rjson","-rrubygems","-e",'s=Gem::Specification.find_by_name("dials","= 1.0.0"); print JSON.generate([s.full_gem_path,s.extensions,s.runtime_dependencies.map(&:name),RUBY_ENGINE,RUBY_VERSION])'],app,env));assert.deepEqual(spec,[root,[],[],"ruby","3.3.12"]);
		const programs={};
		for(const name of ["consumer.rb","observations.rb"])
		{
			assert.equal(await hash(join(app,name)),input.callers[name]);await writeFile(join(app,"state"),"open");const prefix=join(app,"library-trace"),stderr=join(app,"stderr"),fd=openSync(stderr,"w");let stdout;
			try
			{stdout=execFileSync(ruby,[name],{cwd: app,env: {...env,LD_DEBUG: "libs",LD_DEBUG_OUTPUT: prefix},encoding: "utf8",maxBuffer: 4<<20,timeout: 120000,stdio: ["ignore","pipe",fd]});}finally
			{closeSync(fd);}
			assert.equal(await readFile(stderr,"utf8"),"");await rm(stderr);const state=await readFile(join(app,"state"),"utf8");assert.equal(state,"closed");const libraries={};
			for(const file of await readdir(app))if(file.startsWith("library-trace."))
			{
				const path=join(app,file),trace=await readFile(path,"utf8");for(const m of trace.matchAll(/calling init: (.+?)\s*$/gmu))
				{
					const loaded=m[1],key=Object.keys(input.libraries).find(p=>loaded.endsWith("/"+p.split("/").at(-1)));if(!key)continue;assert.equal(await realpath(loaded),join(root,key));const s=await lstat(loaded);libraries[key]={bytes: s.size,sha256: await hash(loaded)};
				}await rm(path);
			}
			assert.deepEqual(libraries,input.libraries);programs[name]={caller: input.callers[name],stdout,state,libraries};
		}
		observations[phase]={specification: await hash(join(app,"specifications/dials-1.0.0-x86_64-linux.gemspec")),api: await hash(join(root,"lib/lean_bridge/dials.rb")),iterator: await hash(join(root,"lib/lean_bridge/dials/sync_iterator.rb")),receipt: await hash(join(root,"lean-bridge/package-receipt.json")),programs};
	}
	assert.deepEqual(observations.installed,observations.relocated);console.log(canonicalJson({archive: input.archive,version,ruby: await hash(ruby),gem: await hash(gem),resolution,observations}));
}finally
{await rm(scratch,{recursive: true});}
