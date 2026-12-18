/** @file Exercise the unmodified candidate's single-floor callers on each supported CPython. */
import assert from "node:assert/strict";
import { copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,isAbsolute,join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { pythonCallerFacts,pythonFixtures } from "./candidate-python-corpus.mjs";

/**
 * Each installation starts from the wheel, in a fresh venv. Re-run the original
 * caller after moving that venv, with the installation input already removed.
 *
 * @param candidate - Checked out and verified candidate.
 * @param folder - One completed build pass, including both original routes.
 * @param fixture - Primitive callbacks or compounds.
 */
export async function runPythonCorpusRelocation(candidate,folder,fixture)
{
	assert.ok(fixture==="callables" || fixture==="compounds");
	const bins=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);
	assert.equal(bins.length,2); assert.ok(bins.every(isAbsolute));
	const [,name,module]=pythonFixtures[fixture], prefix=fixture==="callables" ? "callable" : "compound";
	const caller=await readFile(join(candidate,"tests/fixtures/"+prefix+"-consumers/python.py"));
	const helper=pathToFileURL(join(candidate,"tests/helpers/fin-container-edge-python-closure.mjs")).href;
	const {installFinContainerEdgePython,runFinContainerEdgePython}=await import(helper);
	const report=JSON.parse(await readFile(join(folder,"report.json")));
	for(const row of report.reports)
	{
		assert.equal(sha256(caller),row.consumerSha256);
		const dir=join(folder,row.path),[pkg]=row.packages,[file]=pkg.artifacts;
		assert.equal(file.path,"archives/"+name.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
		const extra={archive: file.sha256,caller: row.consumerSha256,floors: []};
		for(const binary of bins)
		{
			const work=await mkdtemp(join(tmpdir(),"python-corpus-relocate-"));
			try
			{
				const original=join(work,"install"),moved=join(work,"relocated"),wheel=join(work,basename(file.path));
				await mkdir(original); await copyFile(join(dir,"handoff",file.path),wheel);
				await writeFile(join(original,"consumer.py"),caller,{flag: "wx"});
				const {context}=await installFinContainerEdgePython({baseCommand: await realpath(binary),root: original,archive: wheel,archiveSha256: file.sha256,receiptPath: module+"/lean_bridge/package-receipt.json"});
				await unlink(wheel); const runs=[];
				for(const relocated of [false,true])
				{
					if(relocated) await rename(original,moved);
					const cwd=relocated ? moved : original;
					assert.equal(sha256(await readFile(join(cwd,"consumer.py"))),row.consumerSha256);
					const run=await runFinContainerEdgePython({...context,venv: join(cwd,"venv")},["consumer.py"],cwd);
					assert.equal(run.stderr,""); runs.push({relocated,stdout: run.stdout});
				}
				extra.floors.push({version: context.python,baseline: context.baselineSha256,environment: context.expectedSha256,interpreter: context.interpreter.sha256,inner: context.receiptSha256,runs});
			}
			finally
			{ await rm(work,{recursive: true,force: true}); }
		}
		pythonCallerFacts(fixture,row,extra,extra.floors[0].inner);
		await writeFile(join(dir,"two-floor-callers.json"),canonicalJson(extra),{flag: "wx"});
	}
}
