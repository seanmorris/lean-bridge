/** @file Both installed executions, exact representations and per-language rejection semantics are required. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkSystemsNullCalls,systemsHostNull,systemsPositions} from "../../scripts/lib/candidate-systems-null-packages.mjs";

test("only an installed original systems caller with the appropriate rejection behavior proves HostNull",()=>{
	const hash="1".repeat(64),embedded={inner: "2".repeat(64),fileSet: "3".repeat(64)};
	for(const [profile,{checks,target}] of Object.entries(systemsHostNull))
	{
		const pkg={target},enforcement=["c","wit-wasi"].includes(profile)?"runtime-validation":"typed-public-carrier";
		const good={profile,checks,consumerSha256: hash,receiptSha256: embedded.inner,packageFileSetSha256: embedded.fileSet,positions: systemsPositions,packages: [pkg],executions: [{checks,relocated: false},{checks,relocated: true}],offlineInstall: true,compilerFreePath: true,nestedOptionDistinct: true,invalidRepresentationRejected: true,ownershipCleanup: true,sourceFreeRelocatedExecution: true,invalidRepresentationEnforcement: enforcement};
		checkSystemsNullCalls(good,profile,hash,pkg,embedded);
		for(const change of [{positions: systemsPositions.slice(1)},{invalidRepresentationEnforcement: enforcement==="runtime-validation"?"typed-public-carrier":"runtime-validation"},{receiptSha256: hash},{executions: good.executions.slice(0,1)},{packages: []},{sourceFreeRelocatedExecution: false},{checks: checks-1},{ownershipCleanup: false},{nestedOptionDistinct: false}])
			assert.throws(()=>checkSystemsNullCalls({...good,...change},profile,hash,pkg,embedded));
	}
});
