/** @file Install one exact gem through RubyGems, take away the installation cache, then run both unmodified applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rubyCursorBoundary} from "./candidate-dials.mjs";
/**
 * Install the Dials gem and exercise its public Ruby API.
 *
 * @param ruby - Ruby executable for this trial.
 * @param artifact - Published package or hosted upload under review.
 * @param path - Location of the input file or application.
 * @param inputs - Pinned source files and tool inputs.
 * @param ir - Public binding IR for this author route.
 * @param evidence - Recorded producer observations.
 */
export async function installDials(ruby,artifact,path,inputs,ir,evidence)
{
	ruby=await realpath(ruby);const file=basename(path),bytes=await readFile(path);
	assert.deepEqual([file,artifact.bytes,artifact.sha256],["dials-1.0.0-x86_64-linux.gem",bytes.length,sha256(bytes)]);
	const root=await mkdtemp(join(tmpdir(),"dials-consumer-"));
	try
	{
		const install=join(root,"gems"),app=join(root,"app"),moved=join(app,"installed"),feed=join(root,"feed");
		for(const d of [install,app,feed])await mkdir(d);
		const local={HOME: app,GEM_HOME: install,GEM_PATH: install,GEMRC: "/dev/null",LANG: "C.UTF-8",PATH: dirname(ruby)};
		const run=(args,cwd,env)=>execFileSync(ruby,args,{cwd,env,timeout: 120000,maxBuffer: 2<<20});
		await copyFile(path,join(feed,file));
		run([join(dirname(ruby),"gem"),"install","--local","--no-document","--install-dir",install,file],feed,local);
		assert.equal(sha256(await readFile(join(install,"cache",file))),artifact.sha256);
		await unlink(join(install,"cache",file));await rm(feed,{recursive: true});await rename(install,moved);
		const env={...local,GEM_HOME: moved,GEM_PATH: moved,PATH: "/no-producer-tools",LEAN_NUM_THREADS: "1",TMPDIR: app};
		const prefix=join(moved,"gems",file.slice(0,-4));
		const spec=JSON.parse(run(["-rjson","-rrubygems","-e",'s=Gem::Specification.find_by_name("dials","= 1.0.0"); print JSON.generate([s.full_gem_path,s.extensions,s.runtime_dependencies.map(&:name),RUBY_ENGINE,RUBY_VERSION])'],app,env));
		assert.deepEqual(spec,[prefix,[],[],"ruby","3.3.12"]);assert.deepEqual(await readFile(join(prefix,"lean-bridge/binding-ir.json")),ir);
		assert.deepEqual(await readFile(join(prefix,"lean-bridge/elaboration.json")),evidence);
		const inner=await readFile(join(prefix,"lean-bridge/package-receipt.json")),m=JSON.parse(inner);
		assert.equal(inner.toString(),canonicalJson(m));
		assert.deepEqual([m.kind,m.profile,m.name,m.version,m.requirePath,m.platform],["lean-bridge-native-ruby-io","native-ruby-io-v1","dials","1.0.0","lean_bridge/dials","x86_64-linux"]);
		assert.equal(m.sourceTreeSha256,JSON.parse(evidence).sourceTreeSha256);
		for(const [p,meta] of Object.entries(m.files))
		{
			assert.ok(p.split("/").every(part=>part&&part!=="."&&part!==".."));const filePath=join(prefix,p);
			assert.equal(await realpath(filePath),filePath);const b=await readFile(filePath);assert.deepEqual({sha256: sha256(b),bytes: b.length},meta);
		}
		const publicApi=sha256(await readFile(join(prefix,"lib/lean_bridge/dials/sync_iterator.rb"))),runs={};
		for(const [id,code] of [["original",inputs.client],["boundary",inputs.boundary]])
		{
			const name=id+".rb";await writeFile(join(app,name),code,{flag: "wx"});await writeFile(join(app,"state"),"open");
			const stdout=run([name],app,env),state=await readFile(join(app,"state"),"utf8");assert.equal(state,"closed");
			const observed=id==="original"?stdout.toString():JSON.parse(stdout);assert.deepEqual(observed,id==="original"?"":rubyCursorBoundary);
			runs[id]={client: sha256(code),stdout: sha256(stdout),state,observed};
		}
		return {tool: spec.slice(-2),interpreter: sha256(await readFile(ruby)),gem: artifact.sha256,embeddedReceipt: sha256(inner),runtimeIdentity: m.runtimeIdentity,publicApi,runs};
	}finally
	{await rm(root,{recursive: true,force: true});}
}
