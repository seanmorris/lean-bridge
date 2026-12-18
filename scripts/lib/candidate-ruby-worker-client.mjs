/** @file Exercise typed success, failure, cancellation and recovery with a compiler-free MRI client. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,statfs,unlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

export const publicRubyFixture="tests/fixtures/candidate-ruby-workers/public.rb";
const want={mapped: [0,4294967295],error: ["Workshop.mapped","host read failed"],peer: 17,scalar: [1,0],cancel: [true,false],callback_calls: 1};
/**
 * A negative or recovery assertion must not be replaced by an empty successful process.
 *
 * @param data - Original application stdout.
 */
export function rubyWorkerClientResult(data)
{
	assert.equal(data.toString(),JSON.stringify(want)+"\n");return JSON.parse(data);
}
/**
 * Each pair starts in an empty RubyGems prefix. Remove cached archives and move the prefix before invoking the application.
 *
 * @param ruby - Absolute path to the MRI interpreter.
 * @param files - Original primary and peer gem files and their checked identities.
 * @param client - Reviewed Ruby source bytes (not a caller-selected executable).
 */
export async function runRubyWorkerClient(ruby,files,client)
{
	ruby=await realpath(ruby);
	const tool=execFileSync(ruby,["--disable-gems","-e","print RUBY_ENGINE, ' ', RUBY_VERSION"]).toString();
	assert.equal(tool,"ruby 3.3.12");assert.equal(files.length,2);
	const disk=await statfs(tmpdir());
	assert.ok(disk.bavail*disk.bsize>450*2**20,"Need 450 MiB free for two relocated RubyGems and the installation cache");
	const work=await mkdtemp(join(tmpdir(),"ruby-workers-installed-"));
	try
	{
		const install=join(work,"gems"),moved=join(work,"relocated"),app=join(work,"application");
		await mkdir(install);await mkdir(app);
		const local={HOME: app,GEM_HOME: install,GEM_PATH: install,PATH: dirname(ruby),LANG: "C.UTF-8"};
		const interpreter=sha256(await readFile(ruby)),digests=[];
		for(const [i,{path,archive}] of files.entries())
		{
			const name=i===0?"workshop":"workshop-peer",expected=name+"-1.0.0-x86_64-linux.gem";
			assert.equal(basename(path),expected);assert.equal(archive.path,"archives/"+expected);
			const raw=await readFile(path);assert.equal(raw.length,archive.bytes);assert.equal(sha256(raw),archive.sha256);
			execFileSync(ruby,[join(dirname(ruby),"gem"),"install","--local","--ignore-dependencies","--no-document","--install-dir",install,path],{cwd: app,env: local,timeout: 120_000});
			await unlink(join(install,"cache",expected));digests.push(archive.sha256);
		}
		await rename(install,moved);await writeFile(join(app,"public.rb"),client,{flag: "wx"});
		const env={...local,PATH: "/no-producer-tools",GEM_HOME: moved,GEM_PATH: moved,LEAN_NUM_THREADS: "1"};
		const stdout=runCleanStockApplication(ruby,["public.rb"],{cwd: app,env,timeout: 90_000,maxBuffer: 1<<20});
		const result=rubyWorkerClientResult(stdout);
		return {client: sha256(client),interpreter,tool,archives: digests,stdout: sha256(stdout),result};
	}
	finally
	{await rm(work,{recursive: true});}
}
