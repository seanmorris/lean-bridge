/** @file Exercise the exact hosted proof wheels offline on two real CPython minor versions. */
import assert from "node:assert/strict";
import { copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,unlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename,join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { installFinContainerEdgePython,runFinContainerEdgePython } from "../../tests/helpers/fin-container-edge-python-closure.mjs";

const callerSha="a96a793038794bedc6fb9727f95081894b17177643fdea51a75c17aad65d30b9";
const pins={
	ordinary: ["arg0","d4ec1f3c7c69ce297b7ee7d9789a5a1d68e026546604f7ed472de260eaded1a5","f215dcf490f955a587413b5325d07b56309bcc9f48d17aab94069b690bff1551"]
	, reviewed: ["value","6d515df48ed795061f7c83932153155221014bdba898f77a21c5bec8c98a1c64","2496c2e5c393b4d08aaa6f7f5601ed269c764a4ef82b7ea91d9e67d450722896"]
};
const probe=`import inspect, json, pathlib, sys
import lean_directprooferasure as api
assert sys.implementation.name == "cpython"
assert pathlib.Path(api.__file__).resolve().is_relative_to(pathlib.Path(sys.prefix).resolve())
arg, = inspect.signature(api.keep).parameters.values()
assert arg.kind == arg.POSITIONAL_OR_KEYWORD and arg.default is arg.empty
values = [api.keep(n) for n in [0, 2147483647, 4294967295]]
try:
    api.keep(True, 0, True)
except TypeError as e:
    diagnostic = str(e)
else:
    raise AssertionError("an erased proof argument was accepted")
print(json.dumps(dict(version=sys.version.split()[0], argument=arg.name, values=values,
                      diagnostic=diagnostic, recovered=api.keep(42))))
`;
export const pythonProofProbeSha256=sha256(probe);

/**
 * Reject missing/duplicate floors and runs which did not relocate or reject.
 *
 * @param rows - One installation per interpreter.
 * @param route - Original author route.
 */
export function checkProofPythonFloors(rows,route)
{
	return checkPackagedProofPythonFloors(rows,route,pins[route][2]);
}
/**
 * Check that supported Python versions ran the same proof package.
 *
 * @param rows - Recorded observations by author route.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param inner - Embedded package metadata.
 */
export function checkPackagedProofPythonFloors(rows,route,inner)
{
	const [parameter]=pins[route];
	assert.match(inner,/^[a-f0-9]{64}$/u);
	assert.equal(rows.length,2);
	assert.notEqual(rows[0].interpreter,rows[1].interpreter);
	for(const [i,row] of rows.entries())
	{
		assert.match(row.version,i===0 ? /^3\.11\.\d+$/u : /^3\.12\.\d+$/u);
		for(const hash of [row.interpreter,row.baseline,row.environment,row.innerReceipt]) assert.match(hash,/^[0-9a-f]{64}$/u);
		assert.notEqual(row.baseline,row.environment); assert.equal(row.innerReceipt,inner);
		assert.deepEqual(row.runs.map(r=>r.relocated),[false,true]);
		for(const r of row.runs)
		{
			assert.equal(r.original,"direct-proof-python:1005\n");
			assert.equal(r.result.version,row.version); assert.equal(r.result.argument,parameter);
			assert.deepEqual(r.result.values,[0,2147483647,4294967295]); assert.equal(r.result.recovered,42);
			assert.match(r.result.diagnostic,/takes 1 positional argument but 3 were given/u);
		}
		assert.deepEqual(row.runs[0].result,row.runs[1].result);
	}
	assert.equal(rows[0].innerReceipt,rows[1].innerReceipt);
}

/**
 * Join both observed floors to this route's independently identified original wheel.
 *
 * @param p - Supplemental installed callers.
 * @param route - Ordinary or reviewed route.
 * @param build - Original reproducible package build.
 */
export function checkProofPythonRoute(p,route,build)
{
	assert.equal(p.caller,callerSha); assert.equal(p.probe,pythonProofProbeSha256);
	assert.equal(p.archive,"archives/directprooferasure-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
	assert.equal(p.archiveSha256,pins[route][1]); assert.deepEqual(build.archives,{[p.archive]: p.archiveSha256});
	checkProofPythonFloors(p.rows,route);
}

/**
 * The candidate checker has already verified both original builds and the hosted
 * caller. Start each extra installation from only the wheel and that caller.
 *
 * @param report - Authenticated original route report.
 * @param records - Authenticated route's artifact directory.
 * @param binaries - Explicit Python 3.11 and 3.12 interpreter paths.
 */
export async function pythonProofFloors(report,records,binaries)
{
	return installPackagedProofPythonFloors(report,records,binaries,pins[report.route][1],pins[report.route][2]);
}
/**
 * Reuse the original clients with a wheel and inner receipt authenticated for this exact release.
 *
 * @param report - Recorded installation results.
 * @param records - Build records for the independent runs.
 * @param binaries - Interpreter executables for the required Python versions.
 * @param archiveSha - Required digest of the selected wheel.
 * @param inner - Embedded package metadata.
 */
export async function installPackagedProofPythonFloors(report,records,binaries,archiveSha,inner)
{
	const [pkg]=report.receipt.packages,[file]=pkg.artifacts;
	assert.equal(report.receipt.packages.length,1); assert.equal(pkg.artifacts.length,1);
	assert.equal(pkg.target,"pypi"); assert.deepEqual(pkg.requires,[]); assert.equal(pkg.runtimeDelivery,"embedded");
	assert.equal(file.sha256,archiveSha);
	assert.equal(file.path,"archives/directprooferasure-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
	assert.deepEqual(report.builds[0].archives,{[file.path]: file.sha256}); assert.equal(binaries.length,2);
	const caller=await readFile(join(records,"python/consumer.py")); assert.equal(sha256(caller),callerSha);
	assert.equal(report.observation.consumerSha256,callerSha);
	const rows=[];
	for(const binary of binaries)
	{
		const work=await mkdtemp(join(tmpdir(),"candidate-python-proof-"));
		try
		{
			const original=join(work,"install"), moved=join(work,"relocated"), wheel=join(work,basename(file.path));
			await mkdir(original); await copyFile(join(records,"handoff",file.path),wheel);
			await writeFile(join(original,"consumer.py"),caller,{flag: "wx"});
			const {context}=await installFinContainerEdgePython({baseCommand: await realpath(binary),root: original,archive: wheel,archiveSha256: file.sha256,receiptPath: "lean_directprooferasure/lean_bridge/package-receipt.json"});
			await unlink(wheel); const runs=[];
			for(const relocated of [false,true])
			{
				if(relocated) await rename(original,moved);
				const cwd=relocated ? moved : original, current={...context,venv: join(cwd,"venv")};
				assert.equal(sha256(await readFile(join(cwd,"consumer.py"))),callerSha);
				const run=await runFinContainerEdgePython(current,["consumer.py"],cwd), extra=await runFinContainerEdgePython(current,["-c",probe],cwd);
				assert.equal(run.stderr,""); assert.equal(extra.stderr,"");
				runs.push({relocated,original: run.stdout,result: JSON.parse(extra.stdout)});
			}
			rows.push({version: context.python,interpreter: context.interpreter.sha256,baseline: context.baselineSha256,environment: context.expectedSha256,innerReceipt: context.receiptSha256,runs});
		}
		finally
		{ await rm(work,{recursive: true,force: true}); }
	}
	checkPackagedProofPythonFloors(rows,report.route,inner);
	return {archive: file.path,archiveSha256: file.sha256,caller: callerSha,probe: pythonProofProbeSha256,rows};
}
