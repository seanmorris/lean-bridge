/** @file Both installed executions, exact representations and per-language rejection semantics are required. */
import assert from "node:assert/strict";
import test from "node:test";
import {checkSystemsNullCalls,systemsHostNull,systemsPositions,systemsNullLibraries} from "../../scripts/lib/candidate-systems-null-packages.mjs";

test("Cargo embeds exactly the same authenticated libraries under its own loader layout",()=>{
	const entry={sha256: "1".repeat(64),bytes: 100},component={library: "libcomponent_ab12.so",nativeLibrary: entry},adapter={library: "libhost_null_demo.so"};
	const runtime={files: {"lib/libleanshared.so": entry,"lib/liblean_bridge_native.so": entry}};
	for(const profile of Object.keys(systemsHostNull))
	{
		const base=profile==="rust"?"native/linux-x64/":"lib/",names=["libleanshared.so","liblean_bridge_native.so",component.library,adapter.library];
		if(profile==="wit-wasi") names.push("libwasmtime.so","libhost_null_demo_wasmtime.so");
		const files=Object.fromEntries(names.map(n=>[base+n,entry]));
		assert.deepEqual(systemsNullLibraries(profile,files,component,adapter,runtime),Object.keys(files).sort());
		assert.throws(()=>systemsNullLibraries(profile,{...files,[base+"extra.so"]: entry},component,adapter,runtime));
		assert.throws(()=>systemsNullLibraries(profile,{...files,[base+"libleanshared.so"]: {...entry,bytes: 1}},component,adapter,runtime));
		const moved={...files};delete moved[base+component.library];moved["other/"+component.library]=entry;
		assert.throws(()=>systemsNullLibraries(profile,moved,component,adapter,runtime));
	}
});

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
