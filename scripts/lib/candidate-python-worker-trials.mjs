/** @file Check the original wheel builder's terminal TAP and the per-ABI clean-build comparison. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {pythonWorkerBehavior} from "./candidate-python-worker-client.mjs";
import {expectedPythonWorkerSites,pythonWorkerRoutes} from "./candidate-python-worker-packages.mjs";

export const pythonWorkerVersions={"311": [3,11,18],"312": [3,12,16]};
const diag=[
	"owner thread, nominal identity, scoped shutdown, callbacks, cursor and typed errors passed"
	, "independent package identity, separate binding generations, shared retirement and zero live leases passed"
];
/**
 * Require both original installed applications on both author routes, not merely a zero process exit.
 *
 * @param tap - Original Node TAP from the candidate.
 * @param releases - Wheel manifests derived independently from the three verified handoffs.
 */
export function pythonWorkerTap(tap,releases)
{
	const lines=tap.toString().trimEnd().split(/\r?\n/u),once=line=>assert.equal(lines.filter(s=>s===line).length,1,line);
	assert.equal(lines[0],"TAP version 13");assert.ok(!lines.some(s=>/^not ok|^Bail out!/u.test(s)));
	once("ok 1 - Python workers carry captured nominal objects but cannot dispatch Python members");once("1..1");
	for(const s of ["tests 1","pass 1","fail 0","cancelled 0","skipped 0","todo 0"])once("# "+s);
	assert.match(lines.at(-1),/^# duration_ms [\d.]+$/u);
	for(const route of ["ordinary","reviewed"])for(const name of diag)once("# "+route+" "+releases[route].wheel.sha256+" Python worker: "+name);
	once("# Ordinary and reviewed Python nominal workers: "+releases.reviewed.publicIr);
}
/**
 * Expected import distribution and actual package manifests from pip's relocated environment.
 *
 * @param releases - Per-route verified releases from one ABI and one pass.
 * @param route - The primary wheel's author route.
 */
export function pythonWorkerInstalled(releases,route)
{
	assert.ok(["ordinary","reviewed"].includes(route));
	return {"lean-meter": "2.0.1","lean-meter-peer": "2.0.1","lean-bridge-host-runtime": releases[route].runtimeVersion,lean_meter: releases[route].manifest,lean_meter_peer: releases.peer.manifest};
}
/**
 * Require two clean identical wheel sets per ABI and two identical, independently executed consumer observations.
 *
 * @param floor - ABI tag shorthand.
 * @param pair - Original observations for the separate build roots.
 */
export function checkPythonWorkerTrials(floor,pair)
{
	assert.ok(Object.hasOwn(pythonWorkerVersions,floor));assert.equal(pair.length,2);assert.deepEqual(pair[0],pair[1]);
	const {releases,clients}=pair[0];assert.deepEqual(Object.keys(releases).sort(),[...pythonWorkerRoutes].sort());
	const values=Object.values(releases);assert.equal(new Set(values.map(r=>r.source)).size,3);
	assert.equal(new Set(values.map(r=>r.wheel.sha256)).size,3);assert.equal(new Set(values.map(r=>r.receipt)).size,3);
	for(const r of values)
	{
		assert.deepEqual([r.runtime,r.broker,r.tag,r.compiler],[releases.ordinary.runtime,releases.ordinary.broker,"cp"+floor+"-cp"+floor+"-linux_x86_64",releases.ordinary.compiler]);
	}
	assert.deepEqual(releases.ordinary.sites,expectedPythonWorkerSites());assert.deepEqual(releases.ordinary.sites,releases.reviewed.sites);assert.equal(releases.ordinary.binding,releases.reviewed.binding);
	assert.notEqual(releases.ordinary.binding,releases.peer.binding);assert.equal(releases.peer.sites,null);
	assert.deepEqual(Object.keys(clients).sort(),["ordinary","reviewed"]);
	for(const [route,c] of Object.entries(clients))
	{
		assert.deepEqual(c.report,{installed: pythonWorkerInstalled(releases,route),observed: pythonWorkerBehavior,python: pythonWorkerVersions[floor]});
		assert.equal(c.cold,sha256(canonicalizeJsonValue(c.report)+"\n"));assert.equal(c.cold,c.relocated);
	}
}
