/** @file Changing a nullable position or substituting a test run cannot qualify a managed release. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkManagedNullObservation} from "../../scripts/lib/candidate-managed-null-route.mjs";
import {managedPositions} from "../../scripts/lib/candidate-managed-null-origin.mjs";
import {installedNullPositions} from "../../scripts/lib/candidate-npm-contracts.mjs";
import {hostNullReviewedIr} from "./host-null-fixture.mjs";

test("HostNull must be explicit at the public boundary, not just somewhere in the IR",()=>{
	const ir=hostNullReviewedIr();assert.deepEqual(installedNullPositions(ir),managedPositions);
	for(const alter of [
		r=>r.types.find(t=>t.name==="Packet").fields.reverse()
		, r=>{const [a,b]=["echo","nullableOption"].map(n=>r.declarations.find(x=>x.id==="lean:HostNullDemo."+n));a.result.type=b.result.type;}
		, r=>{const cb=r.types.find(t=>t.kind==="callback");cb.callable.result.type=cb.callable.parameters[0].type;}
	]) {
		const broken=structuredClone(ir);alter(broken);assert.throws(()=>installedNullPositions(broken));
	}
});

test("a managed HostNull observation needs its exact caller, archive receipt, closed files and two installed executions",()=>{
	const hash="a".repeat(64),embedded={packageReceipt: "b".repeat(64),fileSet: "c".repeat(64)};
	for(const [g,p] of [["jvm","java"],["jvm","kotlin"],["dotnet","dotnet"]])
	{
		const obs={profile: p,consumerSha256: hash,checks: 22,offlineInstall: true,compilerFreePath: true,nestedOptionDistinct: true,positions: managedPositions,executions: [{checks: 22,relocated: false},{checks: 22,relocated: true}],receiptSha256: embedded.packageReceipt,packageFileSetSha256: embedded.fileSet,interpreterSha256: hash};
		for(const k of g==="jvm"?["classpathFilesSha256"]:["cacheFilesSha256","buildInputsSha256","deployedFilesSha256"]) obs[k]=hash;
		checkManagedNullObservation(obs,g,p,hash,embedded);
		for(const change of [{checks: 21},{executions: obs.executions.slice(0,1)},{positions: managedPositions.slice(1)},{consumerSha256: embedded.fileSet},{packageFileSetSha256: hash},{receiptSha256: hash},{nestedOptionDistinct: false},{compilerFreePath: false}])
			assert.throws(()=>checkManagedNullObservation({...obs,...change},g,p,hash,embedded));
	}
});
