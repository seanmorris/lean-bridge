/** @file Relate the original typed C# observations from TAP to the independently unpacked NuGet packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkClrWorkerRuns,clrWorkerPositions,clrWorkerReview,clrWorkerTapResults} from "./candidate-clr-worker-witness.mjs";
export const workerLane={
	run: 48280921856
	, job: 148222950994
	, verifier: "c432aaec8e3619b8d186c06d232fa49bd513741b"
	, tag: "clr-workers"
	, workflow: "candidate-clr-workers.yml"
	, title: "Installed CLR worker identity and callbacks"
	, setup: ["Check out the verifier","Check out the immutable candidate","Verify the isolated SDK before building either package","Install the pinned Lean and .NET toolchains","Check the frozen CLR worker witness"]
	, execution: "Build both NuGet sets and run the relocated original C# caller"};
export const clrRoutes=["ordinary","peer","reviewed"],clrPasses=["first","second"];
/**
 * Compute the digest of a canonical CLR worker record.
 *
 * @param x - Worker trial or package record.
 */
export const workerHash=x=>sha256(canonicalJson(x));
export const repairedWorkerLane={...workerLane
	, run: 49067292608
	, job: 150932494226
	, verifier: "e8cd8427f24d62f17e3789f400a0124ea209aa78"
	, tag: "repaired-clr-workers"
	, artifactStem: "clr-workers"
	, artifactProduct: workshopPackageProduct};
const hex=s=>assert.match(s,/^[0-9a-f]{64}$/u);
/**
 * Derive the required worker log sequence from the trial order.
 *
 * @param order - Expected order of the recorded executions.
 * @param comparison - Digest of the verified comparison.
 */
export function clrWorkerEvents(order,comparison)
{
	return clrPasses.flatMap(pass=>[pass+": building ordinary, peer and reviewed NuGet packages and restoring both load orders",pass+" verified original CLR workers "+order[pass]]).concat("Verified both original CLR worker builds "+comparison);
}
/**
 * Match the terminal worker test output to its trial.
 *
 * @param tap - Terminal TAP output from the original test run.
 * @param trial - Recorded application trial.
 */
export function clrWorkerTap(tap,trial)
{
	assert.equal(trial.tap,sha256(tap));assert.deepEqual(clrWorkerTapResults(tap),trial.results);
}
/**
 * Validate the CLR worker builds and their recorded calls.
 *
 * @param trial - Recorded application trial.
 */
export function checkClrWorkerTrial(trial)
{
	const {packs,results}=trial;hex(trial.tap);assert.deepEqual(Object.keys(packs).sort(),clrRoutes);assert.equal(results.length,2);
	for(const route of clrRoutes)
	{
		const p=packs[route],a=p.archive;assert.equal(p.route,route);assert.equal(a.path,"archives/Acme."+(route==="peer"?"Peer":"Workshop")+".1.0.0.nupkg");
		assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);hex(a.sha256);for(const k of ["receipt","tree","binding","publicIr","elaboration","manifest","runtime","component","dll"])hex(p[k]);
		assert.deepEqual(p.contract,{box: "host:meter.Box",callback: "bridge:Retained_host3_Box_to_host3_Box",positions: clrWorkerPositions});
		for(const k of ["domain","ledger"])
		{hex(p[k].id);hex(p[k].sha256);assert.match(p[k].library,/^lib[a-zA-Z0-9_]+\.so$/u);}
	}
	for(const [i,route] of ["ordinary","reviewed"].entries())
	{
		const p=packs[route],peer=packs.peer,r=results[i];assert.equal(p.publicIr,clrWorkerReview);
		assert.deepEqual(r.packages,[p,peer].map(v=>({route: v.route,receipt: v.receipt,archive: v.archive.sha256})));checkClrWorkerRuns(r.consumers);
		for(const k of ["domain","ledger","runtime"])assert.deepEqual(p[k],peer[k]);for(const k of ["archive","receipt","dll","component"])assert.notDeepEqual(p[k],peer[k]);
	}
	const {ordinary,reviewed}=packs;for(const k of ["binding","contract"])assert.deepEqual(ordinary[k],reviewed[k]);for(const k of ["tree","receipt","elaboration","archive"])assert.notDeepEqual(ordinary[k],reviewed[k]);
	return workerHash(trial);
}
/**
 * Compare the worker runs with the original delivery control.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param passes - Independent builds of the same project.
 * @param inputs - Pinned source files and tool inputs.
 * @param repair - Select the repaired product instead of the original control.
 */
export function checkClrWorkerControl(control,passes,inputs,repair=false)
{
	assert.deepEqual(Object.keys(passes).sort(),clrPasses);const orig={};
	for(const pass of clrPasses)orig[pass]=checkClrWorkerTrial(passes[pass]);
	assert.deepEqual(control,{schemaVersion: 1,candidate: repair?workshopPackageProduct:candidate,verifier: (repair?repairedWorkerLane:workerLane).verifier,inputs,review: clrWorkerReview,passes: orig});
	assert.deepEqual(passes.first.packs,passes.second.packs);assert.notEqual(passes.first.tap,passes.second.tap);return workerHash(control);
}
