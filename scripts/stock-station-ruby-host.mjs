/** @file Isolated RubyGems consumer: only an exact gem, its original caller and dedicated stock Ruby enter the VM. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {openSync,closeSync} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,readdir,realpath,rename,rm} from "node:fs/promises";
import {dirname,join} from "node:path";
const [dir,ruby,gem,...extra]=process.argv.slice(2);assert.ok(gem&&!extra.length);
const sha=b=>createHash("sha256").update(b).digest("hex"),hash=async p=>sha(await readFile(p)),input=JSON.parse(await readFile(join(dir,"input.json")));
const run=(args,cwd,env={})=>execFileSync(ruby,args,{cwd,env,encoding: "utf8",maxBuffer: 4<<20,timeout: 120000});
const version=run(["--version"],"/tmp").trim();assert.match(version,/^ruby 3\.3\.12 /u);
assert.equal(await hash(join(dir,"component.gem")),input.archive);assert.equal(await hash(join(dir,"consumer.rb")),input.caller);
const scratch=await mkdtemp("/tmp/stock-station-ruby-"),cold=join(scratch,"installed"),moved=join(scratch,"relocated"),home=join(scratch,"home");await mkdir(home);
try
{
	await copyFile(join(dir,"component.gem"),join(scratch,"component.gem"));
	const baseEnv={PATH: dirname(ruby),HOME: home,LANG: "C.UTF-8",GEM_HOME: cold,GEM_PATH: cold};
	run([gem,"install","--local","--no-document","--ignore-dependencies","--install-dir",cold,join(scratch,"component.gem")],scratch,baseEnv);
	assert.equal(await hash(join(cold,"cache/workshop-1.0.0-x86_64-linux.gem")),input.archive);
	await rm(join(cold,"cache/workshop-1.0.0-x86_64-linux.gem"));await rm(join(scratch,"component.gem"));
	await copyFile(join(dir,"consumer.rb"),join(cold,"consumer.rb"));const observations={};
	for(const [phase,app] of [["installed",cold],["relocated",moved]])
	{
		if(phase==="relocated")
		{await rename(cold,moved);await assert.rejects(lstat(cold),{code: "ENOENT"});}
		const root=join(app,"gems/workshop-1.0.0-x86_64-linux"),files={};
		const walk=async sub=>{for(const entry of await readdir(join(root,sub),{withFileTypes: true}))
		{
			const p=sub?sub+"/"+entry.name:entry.name,s=await lstat(join(root,p));assert.equal(s.isSymbolicLink(),false);
			if(s.isDirectory())await walk(p);else
			{assert.ok(s.isFile());files[p]={bytes: s.size,sha256: await hash(join(root,p))};}}
		};await walk("");assert.deepEqual(files,input.files);
		assert.equal(await hash(join(app,"specifications/workshop-1.0.0-x86_64-linux.gemspec")),input.gemSpec);assert.equal(await hash(join(app,"consumer.rb")),input.caller);
		const prefix=join(app,"library-trace"),stderr=join(app,"stderr");
		const fd=openSync(stderr,"w");let stdout;
		try
		{stdout=execFileSync(ruby,["consumer.rb"],{cwd: app,env: {PATH: "/unavailable",HOME: app,TMPDIR: app,LANG: "C.UTF-8",GEM_HOME: app,GEM_PATH: app,LEAN_NUM_THREADS: "1",LD_DEBUG: "libs",LD_DEBUG_OUTPUT: prefix},encoding: "utf8",maxBuffer: 4<<20,timeout: 120000,stdio: ["ignore","pipe",fd]});}
		finally
		{closeSync(fd);}
		assert.equal(await readFile(stderr,"utf8"),"");await rm(stderr);const selected={};
		for(const file of await readdir(app))if(file.startsWith("library-trace."))
		{
			const path=join(app,file),trace=await readFile(path,"utf8");for(const m of trace.matchAll(/calling init: (.+?)\s*$/gmu))
			{
				const loaded=m[1],key=Object.keys(input.libraries).find(p=>loaded.endsWith("/"+p.split("/").at(-1)));if(!key)continue;
				assert.equal(await realpath(loaded),join(root,key));const s=await lstat(loaded);selected[key]={bytes: s.size,sha256: await hash(loaded)};
			}await rm(path);
		}
		assert.deepEqual(selected,input.libraries);observations[phase]={stdout,libraries: selected,api: await hash(join(root,"lib/lean_bridge/workshop.rb")),receipt: await hash(join(root,"lean-bridge/package-receipt.json")),caller: input.caller};
	}
	console.log(JSON.stringify({archive: input.archive,gemSpec: input.gemSpec,version,ruby: await hash(ruby),gem: await hash(gem),observations}));
}finally
{await rm(scratch,{recursive: true});}
