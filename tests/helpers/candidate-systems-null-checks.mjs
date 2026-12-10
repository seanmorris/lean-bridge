/** @file Both installed executions, exact representations and per-language rejection semantics are required. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addSystemsNullCells} from "../../scripts/lib/candidate-systems-null-cells.mjs";
import {linkageModes,linkageProject} from "../../scripts/lib/candidate-systems-null-linkage.mjs";
import {defaultSystemDeployment} from "../../scripts/lib/candidate-system-deployment-audit.mjs";
import {chooseDeploymentIds} from "../../scripts/lib/candidate-wit-choose.mjs";
import {checkSystemsNullCalls,systemsHostNull,systemsPositions,systemsNullLibraries} from "../../scripts/lib/candidate-systems-null-packages.mjs";

test("a passing opt-in CMake client and green TAP do not clear the default deployment gate",()=>{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/systems-link-audit.json",import.meta.url));
	const d=defaultSystemDeployment(raw);assert.equal(d.status,"blocked");
	assert.equal(d.results.filter(r=>r.isDefault&&r.first===0&&r.moved===127).length,10);
	assert.equal(d.results.filter(r=>!r.isDefault&&r.moved===0).length,6);
	for(const mutate of [r=>{r.routes.ordinary.c.details["cmake-default"]=r.routes.ordinary.c.details["cmake-origin"];}
		, r=>{r.routes.reviewed["wit-wasi"].details["pkg-config"].relocated=0;}
		, r=>Object.assign(r,{compilerFreeExecution: true,tap: "ok 1",releaseReady: true})]){
		const altered=JSON.parse(raw);mutate(altered);assert.throws(()=>defaultSystemDeployment(canonicalJson(altered)),/Wrong unmodified deployment control/);
		}
});

test("the audit classifies original verifier receipts without turning unreviewed witnesses or behavior into relocation passes",()=>{
	const script=fileURLToPath(new URL("../../scripts/candidate-release-gaps.mjs",import.meta.url));
	const d=JSON.parse(execFileSync(process.execPath,[script,"--deployment-audit"],{encoding: "utf8"}));
	for(const p of ["c","cpp","wit-wasi"])
{
		const f=d.profiles[p];assert.equal(f.onlyReviewedNonqualifyingWitnesses+f.hasUnreviewedWitness+f.relocatedShippedLauncher,f.observed);
		assert.ok(f.onlyReviewedNonqualifyingWitnesses>0);
		assert.equal(f.relocatedShippedLauncher,p==="wit-wasi"?20:0);
}
	assert.equal(d.defaultDeployment.status,"blocked");
	for(const path of ["ordinary-source","reviewed-ir"])
{
		assert.equal(d.defaultWitnessById["wit-wasi/bool/"+path+"/parameter"],"wit-choose-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/result/"+path+"/result"],"wit-choose-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/bool/"+path+"/result"],undefined);
		assert.equal(d.defaultWitnessById["wit-wasi/result/"+path+"/parameter"],undefined);
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/parameter"],"wit-pair-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/field"],"wit-pair-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/nat/"+path+"/field"],"wit-pair-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/nat/"+path+"/parameter"],undefined);
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/result"],undefined);
}
	assert.deepEqual([d.groups["wit-meters"].kind,d.groups["wit-meters"].positions,d.groups["wit-exchange"].kind,d.groups["wit-exchange"].positions],
		["relocated-shipped-launcher",2,"relocated-shipped-launcher",8]);
	assert.equal(d.cursorInvestigation.contributesInstalledRows,0);
	for(const [group,kind] of [["native-recursive","relinked"],["wit-direct-fin","relinked"],["journal-c","loader-environment"],["workshop-cpp","linked-after-install"]])
{
		const g=d.groups[group];assert.equal(g.kind,kind);assert.ok(g.positions>0);
		for(const l of g.locations)
{assert.match(l.revision,/^[a-f0-9]{40}$/u);assert.ok(l.line>0);}
}
	assert.equal(d.groups["native-callback-subtype-observed"],undefined);assert.equal(d.groups["wit-callback-subtype-observed"],undefined);
});

test("Workshop.choose qualifies only the matching argument and ordinary Except result on both routes",()=>{
	const read=id=>JSON.parse(readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url)));
	const v=read("wit-choose-deployment"),o=read("wit-exchange");
	assert.equal(new Set(chooseDeploymentIds(v,o)).size,4);
	for(const edit of [
		x=>{delete x.routes.reviewed;}
		, x=>{x.routes.ordinary.archive=x.routes.reviewed.archive;}
		, x=>{x.routes.reviewed.results.original.observation=17;}
		, x=>{x.routes.ordinary.results["wrong-boolean"].diagnostic=x.routes.ordinary.results["wrong-error"].diagnostic;}
		, x=>{x.routes.reviewed.results["wrong-error"].exit=0;}
		, x=>{x.routes.ordinary.results["wrong-error"].guest=x.routes.ordinary.results.original.guest;}
	]){
		const bad=structuredClone(v);edit(bad);assert.throws(()=>chooseDeploymentIds(bad,o));
	}
});

test("linkage comparisons use package discovery without hand-written runtime flags or library lists",()=>{
	for(const p of ["c","cpp","wit-wasi"]) for(const mode of linkageModes(p))
	{
		if(mode==="pkg-config")
		{assert.throws(()=>linkageProject(p,mode));continue;}
		const source=linkageProject(p,mode);
		assert.doesNotMatch(source,/RPATH|LD_LIBRARY_PATH|libcomponent|liblean|target_link_options|target_link_directories/u);
		assert.match(source,p==="wit-wasi"?/pkg_check_modules\(Host REQUIRED IMPORTED_TARGET host-null-demo-wit\)/u:/find_package\(LeanBridgeHostNullDemo CONFIG REQUIRED\)/u);
		assert.match(source,/target_link_libraries\(consumer PRIVATE (?:PkgConfig::Host|LeanBridge::host_null_demo)\)/u);
	}
});

test("the mixed systems verdict adds only Rust and cannot substitute assisted relocation or erase failures",()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",dir));
	const ledger=JSON.parse(read("ledger")),raw=read("systems-host-null"),exact=new Map();
	assert.equal(addSystemsNullCells(exact,{},()=>assert.fail("unqualified read")),0);assert.equal(addSystemsNullCells(exact,ledger,read),10);
	assert.deepEqual([...exact.keys()].sort(),["ordinary-source","reviewed-ir"].flatMap(r=>systemsPositions.map(p=>"rust/host-null/"+r+"/"+p)).sort());
	const collision=new Map([["rust/host-null/reviewed-ir/callback-result","prior"]]);assert.throws(()=>addSystemsNullCells(collision,ledger,read));assert.equal(collision.size,1);
	for(const alter of [
		r=>{r.hosted.conclusion="success";}
		, r=>{r.report.rows[1].local.c.unaided=r.report.rows[1].local.c.assisted;}
		, r=>{r.report.rows[0].local.rust.unaided=r.report.rows[0].local.cpp.unaided;}
		, r=>delete r.report.rows[1].local["wit-wasi"]
		, r=>{r.report.rows[0].packages.rust.runtime="f".repeat(64);}
		, r=>{r.report.rows[1].local.rust.receiptSha256=r.report.rows[0].local.rust.receiptSha256;}
	]) {
		const r=JSON.parse(raw);alter(r);const b=Buffer.from(canonicalJson(r)),empty=new Map();
		const pin={...ledger.systemsHostNull,sha256: sha256(b),report: sha256(canonicalJson(r.report))};
		assert.throws(()=>addSystemsNullCells(empty,{...ledger,systemsHostNull: pin},()=>b),String(alter));assert.equal(empty.size,0);
	}
});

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
