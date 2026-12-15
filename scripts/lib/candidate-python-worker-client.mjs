/** @file Install the selected wheels by package name, then call them before and after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";

const script=new URL("../../tests/fixtures/candidate-python-workers/public.py",import.meta.url);
export const pythonWorkerBehavior={
	boundaries: [0,4294967295]
	, caught: ["uint32","uint32","invalid-reply","callback-exception","eio","typed-step","io-step","scope-cancelled"]
	, seen: [0]
};
const originals={
	"consumer.py": ["243d7c897bfbd121efef84c701bd7b9d7f5084f11f7398567dea2103f603de95","owner thread, nominal identity, scoped shutdown, callbacks, cursor and typed errors passed"]
	, "peers.py": ["374eb2b793f6957b54bb7cf23c2b139547851e566c5bef045b0821ab565fd69f","independent package identity, separate binding generations, shared retirement and zero live leases passed"]
};
/**
 * Check both public clients before and after relocation, including broker retirement.
 *
 * @param applications - Observations keyed by the original caller filename.
 */
export function checkNamedPythonWorkers(applications)
{
	assert.deepEqual(Object.keys(applications).sort(),Object.keys(originals));
	for(const [name,[source,summary]] of Object.entries(originals))
		assert.deepEqual(applications[name],{source,cold: "Python worker: "+summary+"\n",relocated: "Python worker: "+summary+"\n"});
}
/**
 * Supply only the two app package names to pip. Their Requires-Dist metadata selects the native runtime.
 *
 * @param python - Absolute interpreter for this wheel's ABI.
 * @param floor - CPython minor version (311 or 312).
 * @param roots - The two directories containing the verified primary and peer wheels.
 * @param expected - Expected versions and package manifest digests from the verified releases.
 * @param programs - Optional original ownership and peer clients, loaded from the immutable production sources.
 */
export async function runPythonWorkerClient(python,floor,roots,expected,programs=null)
{
	assert.ok(["311","312"].includes(floor));assert.equal(roots.length,2);
	const py=await realpath(python),links=await Promise.all(roots.map(r=>realpath(r)));
	const root=await mkdtemp(join(tmpdir(),"candidate-python-consumer-"));
	try
	{
		const app=join(root,"app"),home=join(root,"home"),tmp=join(root,"tmp");
		for(const d of [app,home,tmp])await mkdir(d);
		await copyFile(script,join(app,"public.py"));
		if(programs)
		{
			assert.deepEqual(Object.keys(programs).sort(),Object.keys(originals));
			for(const [name,b] of Object.entries(programs))
			{
				assert.equal(sha256(b),originals[name][0]);
				await writeFile(join(app,name),b,{flag: "wx"});
			}
		}
		const env={PATH: "/no-producer-tools",HOME: home,TMPDIR: tmp,LANG: "C.UTF-8"};
		const options={env,timeout: 90_000,maxBuffer: 2<<20,stdio: ["ignore","pipe","pipe"]};
		const run=(args,cwd)=>runCleanStockApplication(py,["-I","-B",...args],{...options,cwd});
		const args=links.flatMap(d=>["--find-links",d]);
		const offline=["--disable-pip-version-check","--no-cache-dir","--no-index","--no-compile","--only-binary=:all:"];
		execFileSync(py,["-I","-B","-m","pip","--isolated","install",...offline,...args,"--target",join(app,"site"),"lean-meter==2.0.1","lean-meter-peer==2.0.1"],{...options,cwd: app});
		const exercise=dir=>{
			const result=run(["public.py",join(dir,"site")],dir),report=JSON.parse(result);
			assert.deepEqual(report.observed,pythonWorkerBehavior);
			assert.deepEqual(report.installed,expected);
			assert.deepEqual(report.python.slice(0,2),[3,Number(floor.slice(1))]);
			assert.equal(report.python.length,3);assert.ok(Number.isSafeInteger(report.python[2])&&report.python[2]>=0);
			return {report,stdout: sha256(result)};
		};
		const calls=dir=>Object.fromEntries(Object.keys(originals).map(name=>[name,run(["-c","import sys,runpy;sys.path.insert(0,sys.argv[1]);runpy.run_path(sys.argv[2],run_name='__main__')",join(dir,"site"),name],dir)]));
		const cold=exercise(app),before=programs?calls(app):null,relocated=join(root,"relocated");await rename(app,relocated);
		const warm=exercise(relocated);assert.deepEqual(warm,cold);
		const result={report: cold.report,cold: cold.stdout,relocated: warm.stdout};
		if(programs)
		{
			const after=calls(relocated);
			result.applications=Object.fromEntries(Object.entries(programs).map(([name,b])=>[name,{source: sha256(b),cold: before[name],relocated: after[name]}]));
			checkNamedPythonWorkers(result.applications);
		}
		return result;
	}
	finally
	{await rm(root,{recursive: true,force: true});}
}
