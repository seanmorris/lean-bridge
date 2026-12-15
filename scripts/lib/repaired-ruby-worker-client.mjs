/** @file Install the worker gems by public name and exercise the same five Ruby applications before and after moving them. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rubyWorkerClientResult} from "./candidate-ruby-worker-client.mjs";
import {installNamedReleaseGem} from "./successor-scripting-null-install.mjs";
const exec=promisify(execFile),names=["workshop","workshop-peer"],scripts=["consumer.rb","private-tokens.rb","identity-positions.rb","error-policy.rb"];
const labels={
	"consumer.rb": "Ruby worker: class identity, typed/IO/callback failures, stale scopes, peer retirement, zero live identities"
	, "private-tokens.rb": "Ruby worker: native peer/generation isolation and abandoned-token cleanup passed"
	, "identity-positions.rb": "Ruby worker: export argument/result, callback argument/distinct result, peer mutation, invalid reply, zero host roots"
};
const modes=["forward","reverse"].flatMap(a=>["catch","propagate"].map(b=>[a,b]));
/**
 * Run the Ruby client against packages installed by name.
 *
 * @param ruby - Ruby executable for this trial.
 * @param files - Files supplied to the downstream application.
 * @param client - Downstream application under test.
 * @param read - Read retained evidence by name.
 */
export async function namedRubyWorkerClient(ruby,files,client,read)
{
	ruby=await realpath(ruby);const gem=join(dirname(ruby),"gem"),work=await mkdtemp(join(tmpdir(),"lb-named-ruby-workers-"));
	try
	{
		const app=join(work,"application"),install=join(work,"gems"),moved=join(work,"moved");
		await mkdir(app);await mkdir(install);
		const base={HOME: app,LANG: "C.UTF-8",PATH: dirname(ruby),GEM_HOME: install,GEM_PATH: install};
		const runGem=(args,cwd)=>exec(ruby,[gem,...args],{cwd,env: base,timeout: 120000});
		const {stdout: tool}=await exec(ruby,["--disable-gems","-e","print RUBY_ENGINE, ' ', RUBY_VERSION"],{env: base});assert.equal(tool,"ruby 3.3.12");
		const resolution=[],digests=[],sources={};let priorSpecs=[];
		assert.equal(files.length,2);
		for(const [i,{archive,path}] of files.entries())
		{
			const raw=await readFile(path);assert.deepEqual([raw.length,sha256(raw)],[archive.bytes,archive.sha256]);
			const info=await installNamedReleaseGem(names[i],{archive: path,archiveSha256: archive.sha256,gems: install,runGem,priorSpecs});
			const cached=join(install,"cache",basename(path));assert.equal(sha256(await readFile(cached)),archive.sha256);await unlink(cached);
			resolution.push(info);priorSpecs=info.specs;digests.push(archive.sha256);
		}
		for(const name of ["public.rb",...scripts])
		{
			const src=name==="public.rb"?client:await read("tests/fixtures/ruby-host-workers/"+name);
			sources[name]=sha256(src);await writeFile(join(app,name),src,{flag: "wx"});
		}
		const observe=async prefix=>{
			const env={...base,PATH: "/no-producer-tools",GEM_HOME: prefix,GEM_PATH: prefix,LEAN_NUM_THREADS: "1"},out={};
			for(const file of Object.keys(sources))
				for(const args of file==="error-policy.rb"?modes:[[]])
				{
					const {stdout,stderr}=await exec(ruby,[file,...args],{cwd: app,env,timeout: 90000});assert.equal(stderr,"");
					if(file==="public.rb")rubyWorkerClientResult(stdout);else assert.equal(stdout,(labels[file]??("Ruby worker: "+args.join(" ")+", sole owner 23->42 then collected, nested fatal, dispatch 1/1, live=0"))+"\n");
					out[[file,...args].join(" ")]=stdout;
				}
			return out;
		};
		const cold=await observe(install);await rename(install,moved);await assert.rejects(lstat(install),{code: "ENOENT"});
		const relocated=await observe(moved);assert.deepEqual(relocated,cold);
		return {tool,interpreter: sha256(await readFile(ruby)),resolution,digests,sources,cold,relocated,behavior: sha256(canonicalJson(cold))};
	}finally
	{await rm(work,{recursive: true,force: true});}
}
