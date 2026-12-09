/** @file Install the selected wheels by package name, then call them before and after relocation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,realpath,rename,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

const script=new URL("../../tests/fixtures/candidate-python-workers/public.py",import.meta.url);
export const pythonWorkerBehavior={
	boundaries: [0,4294967295]
	, caught: ["uint32","uint32","invalid-reply","callback-exception","eio","typed-step","io-step","scope-cancelled"]
	, seen: [0]
};
/**
 * Supply only the two app package names to pip. Their Requires-Dist metadata selects the native runtime.
 *
 * @param python - Absolute interpreter for this wheel's ABI.
 * @param floor - CPython minor version (311 or 312).
 * @param roots - The two directories containing the verified primary and peer wheels.
 * @param expected - Expected versions and package manifest digests from the verified releases.
 */
export async function runPythonWorkerClient(python,floor,roots,expected)
{
	assert.ok(["311","312"].includes(floor));assert.equal(roots.length,2);
	const py=await realpath(python),links=await Promise.all(roots.map(r=>realpath(r)));
	const root=await mkdtemp(join(tmpdir(),"candidate-python-consumer-"));
	try
	{
		const app=join(root,"app"),home=join(root,"home"),tmp=join(root,"tmp");
		for(const d of [app,home,tmp])await mkdir(d);
		await copyFile(script,join(app,"public.py"));
		const env={PATH: "/no-producer-tools",HOME: home,TMPDIR: tmp,LANG: "C.UTF-8"};
		const run=(args,cwd)=>execFileSync(py,["-I","-B",...args],{cwd,env,timeout: 90_000,maxBuffer: 2<<20,stdio: ["ignore","pipe","pipe"]});
		const args=links.flatMap(d=>["--find-links",d]);
		const offline=["--disable-pip-version-check","--no-cache-dir","--no-index","--no-compile","--only-binary=:all:"];
		run(["-m","pip","--isolated","install",...offline,...args,"--target",join(app,"site"),"lean-meter==2.0.1","lean-meter-peer==2.0.1"],app);
		const exercise=dir=>{
			const result=run(["public.py",join(dir,"site")],dir),report=JSON.parse(result);
			assert.deepEqual(report.observed,pythonWorkerBehavior);
			assert.deepEqual(report.installed,expected);
			assert.deepEqual(report.python.slice(0,2),[3,Number(floor.slice(1))]);
			assert.equal(report.python.length,3);assert.ok(Number.isSafeInteger(report.python[2])&&report.python[2]>=0);
			return {report,stdout: sha256(result)};
		};
		const cold=exercise(app),relocated=join(root,"relocated");await rename(app,relocated);
		const warm=exercise(relocated);assert.deepEqual(warm,cold);
		return {report: cold.report,cold: cold.stdout,relocated: warm.stdout};
	}
	finally
	{await rm(root,{recursive: true,force: true});}
}
