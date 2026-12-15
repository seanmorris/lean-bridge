/** @file Authenticate each restored Composer dependency and the original installed-worker result. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPhpWorkerBuilds} from "./repaired-php-worker-builds.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkCorpusTap,corpusCandidate} from "./candidate-npm-corpus.mjs";
import {phpWorkerObservation,phpWorkerTitle} from "./candidate-php-worker-contract.mjs";

export const phpWorkerLane={
	tag: "php-workers"
	, verifierNamedUpload: true
	, run: 48312941568
	, job: 148334668406
	, verifier: "eaa3c9f67765edc75cd73551aedbed519a42d17d"
	, workflow: "candidate-php-workers.yml"
	, title: "Installed PHP workers in offline Composer applications"
	, setup: ["Check out the verifier","Check out the immutable candidate","Verify native PHP inputs and prepare the pinned compiler","Verify the two offline scheduler distributions"]
	, execution: "Run both independent builds and relocate both Composer callers"};
const passes=["first","second"],routes=["ordinary","reviewed"],hash=v=>sha256(canonicalJson(v));
/**
 * Check the installed PHP worker distribution and version.
 *
 * @param x - Observed downstream execution record.
 * @param pack - Published package and its verified metadata.
 * @param version - Expected package version.
 * @param distSha1 - Distribution checksum recorded by Composer.
 */
export function phpWorkerInstall(x,pack,version,distSha1)
{
	const observation=phpWorkerObservation(x.original);assert.equal(version,observation.php);
	assert.deepEqual(x.installed,observation);assert.deepEqual(x.relocated,observation);
	assert.match(distSha1,/^[a-f0-9]{40}$/u);assert.match(pack.archive.sha256,/^[a-f0-9]{64}$/u);
	assert.deepEqual(x.deps,[["amphp/amp","v3.1.3","981377c41bb4b8f678876f5c9f7aba1a56604a0e"]
		, ["brick/math","1.0.0","e20e8331979e666b341940339c75f2fb0e9244ea"]
		, ["lean-bridge/workshop","1.0.0",distSha1]
		, ["revolt/event-loop","v1.1.0","01b94470b2e463249178fadc949be29fa7af610e"]]);
}
/**
 * Identify the repaired PHP worker producer job.
 *
 * @param run - Hosted workflow run metadata.
 * @param job - Hosted job metadata.
 */
export function repairedPhpWorkerLane(run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0));return {...phpWorkerLane,run,job,verifier: "884c2aa8c11c5282cbce6c8fa73da34410132500",tag: "repaired-php-workers",artifactStem: "php-workers",artifactProduct: workshopPackageProduct};
}
/**
 * Compare both worker releases and their recorded executions with the hosted control.
 *
 * @param c - Recorded application or producer evidence.
 * @param pins - Required producer and archive identities.
 * @param originals - Original package records for the compared author routes.
 * @param taps - Terminal test streams from both worker applications.
 * @param events - Ordered events from the hosted job.
 * @param lane - Target-specific installation and verification settings.
 */
export function checkPhpWorkerControl(c,pins,originals,taps,events,lane=phpWorkerLane)
{
	const repair=lane.tag==="repaired-php-workers";
	assert.deepEqual(c,{schemaVersion: 1,candidate: repair?workshopPackageProduct:corpusCandidate,verifier: lane.verifier,trials: c.trials,pins,tools: c.tools,...repair?{captures: c.captures}:{}});
	if(repair)checkPhpWorkerBuilds(c.captures,c.trials);
	assert.match(c.tools.php,/^8\.3\.\d+$/u);assert.match(c.tools.composer,/^Composer version 2\./u);assert.match(c.tools.binary,/^[a-f0-9]{64}$/u);
	assert.deepEqual(c.trials.map(t=>t.pass),passes);const logs=[];
	for(const t of c.trials)
	{
		const tap=taps[t.pass];checkCorpusTap(tap.toString(),phpWorkerTitle);assert.equal(t.tap,sha256(tap));
		logs.push("Starting "+t.pass+" native PHP worker build and exact-archive installation");
		assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.runs).sort(),routes);
		for(const route of routes)
		{
			const p=t.packs[route],x=t.runs[route],o=originals[t.pass+"-"+route];
			phpWorkerInstall(x,p,c.tools.php,x.deps[2][2]);
			assert.deepEqual(o,{route,api: p.review,artifact: p.archive,receipt: p.receipt,results: [x.original]});
			assert.ok(tap.toString().includes("# "+route+" / PHP "+c.tools.php+": "+x.original.checks+" checks"),"missing original caller diagnostic");
			logs.push(t.pass+"/"+route+" installed and relocated PHP worker caller "+hash(x));
		}
		assert.notEqual(t.packs.ordinary.receipt,t.packs.reviewed.receipt);assert.notEqual(t.packs.ordinary.tree,t.packs.reviewed.tree);
		assert.equal(t.packs.ordinary.review,t.packs.reviewed.review);
		if(repair)logs.push("Native PHP worker "+t.pass+" build calls "+hash(c.captures.find(v=>v.pass===t.pass).builds));
	}
	assert.deepEqual(c.trials[0].packs,c.trials[1].packs);assert.deepEqual(c.trials[0].runs,c.trials[1].runs);
	const comparison=hash(c);logs.push("Verified native PHP worker releases "+comparison);
	assert.deepEqual(events.filter(l=>/^Starting (?:first|second) native PHP worker build|^(?:first|second)\/(?:ordinary|reviewed) installed and relocated PHP worker caller |^Verified native PHP worker releases |^Native PHP worker (?:first|second) build calls /u.test(l)),logs);
	return comparison;
}
