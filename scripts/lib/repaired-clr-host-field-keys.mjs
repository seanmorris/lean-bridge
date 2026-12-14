/** @file Count only independently installed CLR host-object fields from the exact repaired release. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrHostFieldKeys} from "./candidate-clr-host-field-cells.mjs";
import {clrPacketRuntimeImage} from "./stock-clr-packet-installs.mjs";
import {checkManagedHostFieldBuilds} from "./repaired-managed-host-field-build.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

/**
 * Match the original identity and ownership checks to two repaired cold builds and a separately restored caller.
 *
 * @param old - Historical producer control; cannot establish a repaired install.
 * @param r - Authenticated builds and independent receiver-side checks.
 * @param occupied - Positions previously qualified.
 */
export function repairedClrHostFieldKeys(old,r,occupied)
{
	const ids=clrHostFieldKeys(old),{schemaVersion,candidate,verifier,inputs,controls,tools,trials}=r;
	const hash=x=>sha256(canonicalJson(x));
	assert.deepEqual([schemaVersion,candidate,verifier,r.scope],[
		1,workshopPackageProduct,"1576ced722ae9a6d257f8dae20c9c93c2295fb39"
		, old.scope
	]);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[49194271131,151336439222,1]);
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,inputs,controls,tools,trials}));
	assert.equal(hash({inputs,controls}),"0dcb4fbc6f689ff62c2b63a4e9f4a8c3792b20d0139289ca7a76cfd8bfbe5b42");
	assert.deepEqual(inputs,old.inputs);checkManagedHostFieldBuilds(trials);
	assert.deepEqual(trials[0].packs,trials[1].packs);assert.deepEqual(Object.keys(r.stock).sort(),["ordinary","reviewed"]);
	assert.deepEqual(Object.fromEntries(Object.entries(r.hosted.uploads).map(([k,v])=>[k,v.upload])),{
		control: 16709447412,"first-ordinary": 16709781380
		, "first-reviewed": 16710060690,"second-ordinary": 16708963759
		, "second-reviewed": 16709412570
	});
	for(const route of ["ordinary","reviewed"])
	{
		const s=r.stock[route],p=trials[0].packs[route],prior=old.trials[0].packs[route];
		assert.deepEqual([p.tree,p.binding,p.observed,p.archiveContents.sites],[prior.tree,prior.binding,prior.observed,prior.archiveContents.sites]);
		assert.deepEqual([p.restored,p.closedFeed,p.sdkFree,p.secondMove],[p.archive,true,true,true]);
		assert.deepEqual([s.archive,s.inner,s.runtime,s.caller,s.wrong,s.negative],[
			p.archive,p.archiveContents.manifest,p.runtime,inputs.clients.dotnet.sha256
			, controls["tests/fixtures/dotnet-host-record/WrongMeter.cs"],"CS1503"
		]);
		const lib="lib/net8.0/LeanBridge.Workshop.dll";
		assert.deepEqual(s.resolved,{
			requested: {"Workshop.Host": "[1.0.0, 1.0.0]"}
			, resolved: "Workshop.Host/1.0.0",archiveSha512: s.resolved.archiveSha512
			, compile: lib,runtime: lib,feed: "prepared-only"
		});
		assert.match(s.resolved.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
		assert.deepEqual([s.image,s.sdk,s.version,s.first,s.relocated],[
			clrPacketRuntimeImage,"8.0.424","8.0.30",p.observed+"\n",p.observed+"\n"
		]);
		for(const [k,v] of Object.entries({...p.native,...p.assemblies}))assert.equal(s.outputs[k].sha256,v);
	}
	for(const id of ids)assert.ok(!occupied.has(id),"already counted: "+id);
	return ids;
}

/**
 * Require the exact retained bytes of the control and repaired receiver.
 *
 * @param control - Earlier original caller evidence.
 * @param result - Repaired compiler and stock receiver evidence.
 * @param occupied - Already qualified positions.
 */
export function installedRepairedClrHostFields(control,result,occupied)
{
	assert.equal(sha256(control),"b6e83c011f29d34066931a1b80457a0f85eb9a4d18a2b0c1ceeb4291419df9c6");
	assert.equal(sha256(result),"f2a67d1d5d51d66ae6b12ca7a383d6b6c4c29fdf7394be7fd5c7fd0b514e3a1d");
	return repairedClrHostFieldKeys(JSON.parse(control),JSON.parse(result),occupied);
}
