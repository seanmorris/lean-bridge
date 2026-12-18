/** @file Reconstruct every original wheel handoff and exercise a separate offline Python application. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertTrialNames as names,readTrialJson as json,restoreTrialHandoff} from "./candidate-trial-handoff.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {pythonWorkerInputs,pythonWorkerRoutes,readPythonWorkerPackage} from "./candidate-python-worker-packages.mjs";
import {checkPythonWorkerTrials,pythonWorkerInstalled,pythonWorkerTap,pythonWorkerVersions} from "./candidate-python-worker-trials.mjs";
import {runPythonWorkerClient,checkNamedPythonWorkers} from "./candidate-python-worker-client.mjs";
import {checkPythonWorkerBuilds} from "./repaired-python-worker-builds.mjs";

export const pythonWorkerVerifier="4b35c13dbaaf5896f4cc4f3096d195db639347bf";
const fixture="d1b27b96ba5fcfbac76969f999a9373320308603d9095c445c9ca4aa3dcd2adb";
export const pythonWorkerSpec={
	groups: ["CPython 311","CPython 312"]
	, verifier: pythonWorkerVerifier
	, workflow: "candidate-python-workers.yml"
	, tag: "ci/vo1224-python-workers/"
	, title: "Rebuild and install worker wheels twice per Python ABI"
	, start: "clean build and installed candidate callers"
	, finish: "Verified both independent CPython worker builds on each ABI: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable Python producer"
		, "Verify immutable sources and prepare the producer"
		, "Exercise both independent builds on CPython 3.11 and 3.12"
		, "Retain wheels, both receipts per ABI and public consumer observations"
	]
	, uploads: {wheels: ["python-worker-wheels-"+corpusCandidate+"-",144]}
};
const hash=v=>sha256(canonicalJson(v));
/**
 * Materialize only the two wheel names listed in the candidate package set.
 *
 * @param contents - Content-addressed wheel archive directory.
 * @param base - Hosted trial directory.
 * @param route - Ordinary, reviewed or independent peer.
 * @param work - New private directory for this handoff.
 * @param inventory - All wheel names and sizes referenced across the four trials.
 */
export async function restorePythonWorkerHandoff(contents,base,route,work,inventory)
{
	await restoreTrialHandoff("whl",contents,base,route,work,inventory);
}
/**
 * Reproduce the two observed builds for each CPython ABI, then independently install the wheels.
 *
 * @param root - Safely extracted, authenticated Actions ZIP.
 * @param origin - Checked job log and artifact identities.
 * @param read - Candidate and verifier source reader taking revision and path.
 * @param interpreters - Absolute paths to the local 3.11 and 3.12 interpreters.
 * @param options - Pin the new product and verifier or rehearse the fuller downstream checks using the historical archives.
 */
export async function replayPythonWorkerArchive(root,origin,read,interpreters,options={})
{
	const {product=corpusCandidate,verifier=pythonWorkerVerifier,rehearse=false}=options,repair=product!==corpusCandidate,full=repair||rehearse;
	await names(root,["311","312","comparison.json","wheels"]);const c=await json(join(root,"comparison.json"));
	const inputs=await pythonWorkerInputs(p=>read(product,p));
	assert.deepEqual([c.scope,c.schemaVersion,c.verifier,c.candidate,c.inputs,c.clientSha256,hash(c)],
		[repair?"repaired-installed-python-worker-wheels":"installed-python-worker-wheels",1,verifier,product,inputs,fixture,origin.comparison]);
	const programs=full?Object.fromEntries(await Promise.all(["consumer.py","peers.py"].map(async name=>[name,await read(product,"tests/fixtures/python-host-tasks/"+name)]))):null;
	const code=await read(verifier,"tests/fixtures/candidate-python-workers/public.py");
	assert.equal(sha256(code),fixture);assert.deepEqual(await readFile(new URL("../../tests/fixtures/candidate-python-workers/public.py",import.meta.url)),code);
	for(const o of [c.floors,c.interpreters,interpreters])assert.deepEqual(Object.keys(o).sort(),["311","312"]);
	const work=await mkdtemp(join(tmpdir(),"python-worker-handoffs-")),inventory={},evidence={},builds=[];
	try
	{
		for(const floor of ["311","312"])
		{
			const v=c.interpreters[floor];assert.equal(v.version,pythonWorkerVersions[floor].join("."));assert.match(v.binary,/^[0-9a-f]{64}$/u);
			const py=await realpath(interpreters[floor]),floorDir=join(root,floor);await names(floorDir,["first","second"]);
			assert.deepEqual(c.floors[floor],origin.builds["CPython "+floor]);const pair=[],passes=[],independent={};
			for(const [i,pass] of ["first","second"].entries())
			{
				const dir=join(floorDir,pass),trial=await json(join(dir,"trial.json")),releases={},handoffs={};
				await names(dir,["run.tap","trial.json",...pythonWorkerRoutes.flatMap(r=>[r+"-receipt.json",r+"-receipt.sha256"])]);
				assert.equal(hash(trial),c.floors[floor][i]);
				for(const route of pythonWorkerRoutes)
				{
					const dest=join(work,[floor,pass,route].join("-"));handoffs[route]=join(dest,"archives");
					await restorePythonWorkerHandoff(join(root,"wheels"),dir,route,dest,inventory);
					releases[route]=await readPythonWorkerPackage(dest,floor,route,inputs);
				}
				assert.deepEqual(releases,trial.releases);const tap=await readFile(join(dir,"run.tap"));pythonWorkerTap(tap,releases);
				if(repair)
				{
					const cbuild=c.captures[builds.length];assert.deepEqual([cbuild.floor,cbuild.pass],[floor,pass]);
					assert.equal(hash(cbuild.builds),origin.captures[floor][pass]);builds.push({...cbuild,releases});
					for(const r of ["ordinary","reviewed"])checkNamedPythonWorkers(trial.clients[r].applications);
				}
				passes.push({trial: hash(trial),tap: sha256(tap)});pair.push(trial);
				if(pass==="second")for(const route of ["ordinary","reviewed"])
				{
					const installed=pythonWorkerInstalled(releases,route),client=await runPythonWorkerClient(py,floor,[handoffs[route],handoffs.peer],installed,programs);
					assert.deepEqual(client.report.observed,trial.clients[route].report.observed);
					if(repair)assert.deepEqual(client.applications,trial.clients[route].applications);
					independent[route]=client;
				}
			}
			checkPythonWorkerTrials(floor,pair);
			evidence[floor]={trial: pair[0],passes,independent,interpreter: sha256(await readFile(py))};
		}
		assert.deepEqual(inventory,c.wheels);await names(join(root,"wheels"),Object.keys(inventory));
		if(repair)
		{assert.equal(c.captures.length,4);checkPythonWorkerBuilds(builds);}
		return {scope: repair?"reinstalled-repaired-python-workers":rehearse?"historical-python-worker-installer-control":"replayed-installed-python-workers",schemaVersion: 1,candidate: product,verifier,client: fixture,inputs,comparison: origin.comparison,interpreters: c.interpreters,evidence,...repair?{captures: c.captures}:{}};
	}
	finally
	{await rm(work,{recursive: true,force: true});}
}
