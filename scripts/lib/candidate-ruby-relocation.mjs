/** @file Relocate the primitive callable gem and re-execute its original public caller. */
import assert from "node:assert/strict";
import { copyFile,mkdir,mkdtemp,readFile,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";

/**
 * Supplement only the suite which lacks its own after-relocation run. Use
 * the candidate's closure checker, not a mutable Ruby load path.
 *
 * @param candidate - Checked-out release candidate.
 * @param folder - Private output of this clean build pass.
 */
export async function runRubyCallableRelocation(candidate,folder)
{
	const helper=pathToFileURL(join(candidate,"tests/helpers/fin-container-edge-ruby-closure.mjs")).href;
	const {installFinContainerEdgeRuby,runFinContainerEdgeRuby,verifyFinContainerEdgeRubyEnvironment}=await import(helper);
	const caller=await readFile(join(candidate,"tests/fixtures/callable-consumers/ruby.rb"));
	const report=JSON.parse(await readFile(join(folder,"report.json")));
	for(const row of report.reports)
	{
		assert.equal(sha256(caller),row.consumerSha256);
		const dir=join(folder,row.path),handoff=join(dir,"handoff"),[pkg]=row.packages,[file]=pkg.artifacts;
		assert.equal(file.path,"archives/callables-api-1.0.0-x86_64-linux.gem");
		const work=await mkdtemp(join(tmpdir(),"callable-ruby-relocate-"));
		try
		{
			const original=join(work,"install"),moved=join(work,"relocated"),archive=join(work,basename(file.path));
			await mkdir(original); await copyFile(join(handoff,file.path),archive);
			await writeFile(join(original,"consumer.rb"),caller,{flag: "wx"});
			const {context}=await installFinContainerEdgeRuby({root: original,command: process.env.LEAN_BRIDGE_RUBY,gemCommand: process.env.LEAN_BRIDGE_GEM,archive,archiveSha256: file.sha256});
			await unlink(archive); const runs=[];
			for(const relocated of [false,true])
			{
				if(relocated) await rename(original,moved);
				const cwd=relocated ? moved : original, current={...context,gems: join(cwd,"gems")};
				assert.equal(sha256(await readFile(join(cwd,"consumer.rb"))),row.consumerSha256);
				const run=await runFinContainerEdgeRuby(current,["consumer.rb"],cwd);
				assert.equal(run.stderr,""); assert.equal(run.stdout,"callable-ruby-ok:"+row.checks+"\n");
				runs.push({relocated,stdout: run.stdout});
			}
			const closure=await verifyFinContainerEdgeRubyEnvironment({...context,gems: join(moved,"gems")});
			await writeFile(join(dir,"relocated-caller.json"),canonicalJson({archive: file.sha256,caller: row.consumerSha256,runs,...closure}),{flag: "wx"});
		}
		finally
		{ await rm(work,{recursive: true,force: true}); }
	}
}
