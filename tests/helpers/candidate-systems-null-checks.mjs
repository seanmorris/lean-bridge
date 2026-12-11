/** @file Both installed executions, exact representations and per-language rejection semantics are required. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addSystemsNullCells} from "../../scripts/lib/candidate-systems-null-cells.mjs";
import {linkageModes,linkageProject} from "../../scripts/lib/candidate-systems-null-linkage.mjs";
import {defaultSystemDeployment,installedSystemDeployment} from "../../scripts/lib/candidate-system-deployment-audit.mjs";
import {installedCMakeProject} from "../../scripts/lib/candidate-systems-cmake-install.mjs";
import {installedHandoffVerdict} from "../../scripts/lib/candidate-systems-install-handoff.mjs";
import {installBaseline,layouts,summarizeLayouts} from "../../scripts/lib/candidate-layout-verdict.mjs";
import {chooseDeploymentIds} from "../../scripts/lib/candidate-wit-choose.mjs";
import {readScalarDeployment,readU32Deployment,scalarDeploymentIds,u32DeploymentIds} from "../../scripts/lib/candidate-wit-scalar-deployment.mjs";
import {dialsDeploymentVerdict,frozenDialsFinding} from "../../scripts/lib/candidate-wit-dials-verdict.mjs";
import {checkSystemsNullCalls,systemsHostNull,systemsPositions,systemsNullLibraries} from "../../scripts/lib/candidate-systems-null-packages.mjs";

test("Dials rejects a stale prefix, mismatched builds and a relink-only success; the derivative cannot qualify the original",()=>{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/wit-dials-deployment.json",import.meta.url));
	const r=JSON.parse(raw);assert.equal(frozenDialsFinding(raw).status,"blocked");
	for(const [pass,route] of [["first","ordinary"],["first","reviewed"],["second","ordinary"],["second","reviewed"]])
	{
		const row=r.runs[pass][route];
		assert.equal(row.relocated.outcomes.external.exit,127);assert.equal(row.experiment.moved.outcomes.external.exit,0);
		assert.equal(row.experiment.moved.outcomes.trap.finalizer,false);assert.equal(row.relinked.outcomes.abandoned.finalizer,true);
	}
	for(const change of [
		x=>{x.author.rows.first.ordinary.binding=x.author.rows.first.ordinary.receipt;}
		, x=>{delete x.runs.second.reviewed;}
		, x=>{for(const p of Object.values(x.runs))p.ordinary.sameInstalledBinary=false;}
		, x=>{for(const p of Object.values(x.runs))p.ordinary.relocated.outcomes.trap=p.ordinary.initial.outcomes.trap;}
		, x=>{for(const p of Object.values(x.runs))p.reviewed.relinked.outcomes.trap.finalizer=true;}
		, x=>{for(const p of Object.values(x.runs))p.reviewed.experiment.moved.selected={};}
	]){
		const x=structuredClone(r);change(x);assert.throws(()=>dialsDeploymentVerdict(x.author,x.runs));
	}
	const clean=structuredClone(r);
	for(const pass of Object.values(clean.runs))for(const row of Object.values(pass))
	{
		row.initial=row.relocated=structuredClone(row.experiment.moved);delete row.experiment;
	}
	assert.equal(dialsDeploymentVerdict(clean.author,clean.runs).status,"passed");
	assert.throws(()=>dialsDeploymentVerdict(clean.author,clean.runs,true));
	for(const pass of Object.values(clean.runs))for(const row of Object.values(pass))row.occupied=structuredClone(row.relocated);
	assert.equal(dialsDeploymentVerdict(clean.author,clean.runs,true).status,"passed");
	for(const pass of Object.values(clean.runs))pass.reviewed.occupied.outcomes.trap.finalizer=true;
	assert.throws(()=>dialsDeploymentVerdict(clean.author,clean.runs,true));
	for(const pass of Object.values(clean.runs))pass.ordinary.relocated.search[0].paths.push("/former/prefix/lib");
	assert.deepEqual(dialsDeploymentVerdict(clean.author,clean.runs).blocked,[{route: "ordinary",reason: "nonportable-search"}]);
});

test("the exact Workshop scalar guest checks both original archives; a wrong sign or swapped error cannot qualify",()=>{
	const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	const original=JSON.parse(read("wit-exchange")),v=JSON.parse(read("wit-scalar-deployment"));
	const ids=readScalarDeployment(read);assert.equal(ids.length,14);assert.equal(new Set(ids).size,14);
	for(const [key,file] of [["replay","scripts/replay-candidate-wit-scalars.mjs"],["fixture","tests/fixtures/candidate-wit-exchange/scalars.wat.in"],["helper","scripts/lib/candidate-workshop-delivery-replay.mjs"]])
		assert.equal(sha256(readFileSync(new URL("../../"+file,import.meta.url))),v[key]);
	for(const change of [
		x=>{x.routes.ordinary.archive=x.routes.reviewed.archive;}
		, x=>{delete x.routes.reviewed.results.empty;}
		, x=>{x.routes.ordinary.results.wide.observation=0;}
		, x=>{x.routes.reviewed.results["wrong-sign"].guest=x.routes.reviewed.results.positive.guest;}
		, x=>{x.routes.reviewed.results["negative-zero"].diagnostic=x.routes.reviewed.results["nat-padding"].diagnostic;}
	]){
		const copy=structuredClone(v);change(copy);assert.throws(()=>scalarDeploymentIds(copy,original));
	}
});

test("both UInt32 routes preserve the high bit and reject signed arguments and signed results independently",()=>{
	const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	const r=JSON.parse(read("wit-uint32-deployment")),original=JSON.parse(read("wit-exchange")),immediate=JSON.parse(read("wit-immediate"));
	assert.deepEqual(readU32Deployment(read),["wit-wasi/uint32/ordinary-source/parameter","wit-wasi/uint32/ordinary-source/result","wit-wasi/uint32/reviewed-ir/parameter","wit-wasi/uint32/reviewed-ir/result"]);
	for(const [key,file] of [["replay","scripts/replay-candidate-wit-u32.mjs"],["helper","scripts/lib/candidate-workshop-delivery-replay.mjs"],["fixture","tests/fixtures/candidate-wit-exchange/immediate.wat.in"]])
		assert.equal(sha256(readFileSync(new URL("../../"+file,import.meta.url))),r[key]);
	for(const change of [
		x=>{delete x.routes.reviewed;}
		, x=>{x.routes.reviewed.archive=x.routes.ordinary.archive;}
		, x=>{x.routes.ordinary.results["high-bit"].observation=-2147483648;}
		, x=>{x.routes.reviewed.results["signed-result"].diagnostic=x.routes.reviewed.results["signed-parameter"].diagnostic;}
		, x=>{x.routes.ordinary.results["wrong-bits"].exit=0;}
	]){
		const copy=structuredClone(r);change(copy);assert.throws(()=>u32DeploymentIds(copy,original,immediate));
	}
});

test("the metadata experiment distinguishes the moved SDK from a stale prefix containing identical bytes",()=>{
	const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
	const b=read("systems-cmake-install"),base=JSON.parse(b),r=JSON.parse(read("systems-layout-experiment"));
	assert.equal(sha256(b),installBaseline);
	assert.deepEqual([r.scope,r.contributesInstalledRows,r.originalInstallControl,r.candidate],["metadata-only-layout-experiment",0,installBaseline,base.candidate]);
	assert.deepEqual(Object.keys(r.routes).sort(),["ordinary","reviewed"]);
	for(const [route,d] of Object.entries(r.routes))
	{
		const ref=base.routes[route];assert.deepEqual(d.upload,ref.upload);
		assert.deepEqual(Object.keys(d.profiles).sort(),["c","cpp","wit-wasi"]);
		for(const [profile,value] of Object.entries(d.profiles))
		{
			const control=ref.results[profile+"/pkg-config"],trials={};
			for(const layout of layouts)
			{
				const v=value.cases[layout],rows={};
				for(const [mode,row] of Object.entries(v.rows))
				{
					const raw={sameBinary: row.sameInstalledBinary,reoccupied: row.reoccupied};
					for(const k of ["installed","relocated"])
					{
						const {selection,...s}=row[k];raw[k]={...s,search: row.search};
						if(s.exit===0)
						{
							assert.equal(selection,sha256(canonicalJson(control.built.selected)));
							raw[k].selected=control.built.selected;
						}
					}
					rows[mode]=raw;
				}
				trials[layout]={caller: value.caller,archive: value.archive,edits: v.edits,rows};
			}
			assert.deepEqual(summarizeLayouts(profile,control,trials),value);
			for(const change of [
				v=>{v["stale-first"].rows.direct.reoccupied="moved-sdk";}
				, v=>{v["response-file"].rows.direct.relocated.selected={};}
				, v=>{v.inline.rows["pkg-config"].installed.search=v.inline.rows.direct.installed.search;}
				, v=>{delete v.original.rows.direct;}
			]) {
				const copy=structuredClone(trials);change(copy);assert.throws(()=>summarizeLayouts(profile,control,copy));
			}
		}
	}
});

test("stock CMake install and relocation are independent; equal binary identity and all discovery modes are mandatory",()=>{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/systems-cmake-install.json",import.meta.url));
	const report=JSON.parse(raw),control=installedSystemDeployment(raw);
	assert.equal(control.results.filter(r=>r.built===0&&r.installed===127).length,4);
	assert.equal(control.results.filter(r=>r.installed===0&&r.moved===127).length,6);
	const rows=structuredClone(report.routes.ordinary.results);
	// Per-run executable hashes depend on the temp root. Simulate matching identities for validator unit tests.
	for(const r of Object.values(rows))for(const k of ["built","installed","relocated"])r[k].executable="a".repeat(64);
	assert.deepEqual(installedHandoffVerdict(rows).results,report.routes.ordinary.results);
	for(const mutation of [
		r=>{delete r["cpp/config"];}
		, r=>{r["c/config"].relocated.executable="b".repeat(64);}
		, r=>{r["c/config"].relocated.exit=0;}
		, r=>{r["c/pkg-config"].installed.selected={};}
		, r=>{r["c/config"].caller=r["cpp/config"].caller;}
		, r=>{r["c/config"].project="b".repeat(64);}
		, r=>{delete r["c/pkg-config"].built.search;}
	]){
		const copy=structuredClone(rows);mutation(copy);assert.throws(()=>installedHandoffVerdict(copy));
	}
	for(const [id,row] of Object.entries(rows))
	{
		const [host,mode]=id.split("/"),project=installedCMakeProject(host,mode);
		assert.match(project,/install\(TARGETS consumer RUNTIME DESTINATION bin\)/u);
		assert.doesNotMatch(project,/RPATH|LD_LIBRARY_PATH|-Wl,|target_link_options/u);
		row.installed=structuredClone(row.built);row.relocated=structuredClone(row.built);
		for(const stage of [row.installed,row.relocated])stage.search=[{tag: "RUNPATH",paths: ["${ORIGIN}/../lib"]}];
	}
	assert.equal(installedHandoffVerdict(rows).status,"passed");
	for(const bad of ["<trial>/previous-sdk/lib","", "$$ORIGIN/../lib","$ORIGIN/../../outside/lib","lib"])
	{
		const copy=structuredClone(rows),row=copy["c/pkg-config"];
		for(const stage of [row.installed,row.relocated])stage.search[0].paths.push(bad);
		const v=installedHandoffVerdict(copy);
		assert.equal(v.status,"blocked");assert.equal(v.results["c/pkg-config"].firstFailure,null);
		assert.equal(v.results["c/pkg-config"].nonportableSearch,true);
	}
	report.routes.ordinary.status="passed";
	assert.throws(()=>installedSystemDeployment(canonicalJson(report)),/Wrong CMake install-tree control/u);
});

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
		assert.equal(f.relocatedShippedLauncher,Object.keys(d.defaultWitnessById).filter(id=>id.startsWith(p+"/")).length);
}
	assert.equal(d.defaultDeployment.status,"blocked");
	for(const path of ["ordinary-source","reviewed-ir"])
{
		assert.equal(d.defaultWitnessById["wit-wasi/bool/"+path+"/parameter"],"wit-choose-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/closure/"+path+"/result"],"wit-closure-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/uint64/"+path+"/result"],"wit-uint64-deployment");
		for(const shape of ["uint64","record","callback","closure"])for(const pos of ["field","parameter","callback-parameter","callback-result"])
			assert.ok(!["wit-closure-deployment","wit-uint64-deployment"].includes(d.defaultWitnessById["wit-wasi/"+shape+"/"+path+"/"+pos]));
		for(const pos of ["parameter","result"])assert.equal(d.defaultWitnessById["wit-wasi/uint32/"+path+"/"+pos],"wit-uint32-deployment");
		for(const pos of ["field","callback-parameter","callback-result"])assert.notEqual(d.defaultWitnessById["wit-wasi/uint32/"+path+"/"+pos],"wit-uint32-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/result/"+path+"/result"],"wit-choose-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/bool/"+path+"/result"],undefined);
		assert.equal(d.defaultWitnessById["wit-wasi/result/"+path+"/parameter"],undefined);
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/parameter"],"wit-pair-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/field"],"wit-pair-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/nat/"+path+"/field"],"wit-pair-deployment");
		for(const shape of ["nat","int","string"])for(const pos of ["parameter","result"])
			assert.equal(d.defaultWitnessById["wit-wasi/"+shape+"/"+path+"/"+pos],"wit-scalar-deployment");
		assert.equal(d.defaultWitnessById["wit-wasi/bytes/"+path+"/result"],"wit-scalar-deployment");
		for(const shape of ["io","eio","declared-error"])assert.equal(d.defaultWitnessById["wit-wasi/"+shape+"/"+path+"/signature"],"wit-immediate");
		for(const shape of ["task","async-iterator","cancellation"])assert.equal(d.defaultWitnessById["wit-wasi/"+shape+"/"+path+"/signature"],"wit-delivery");
		assert.equal(d.defaultWitnessById["wit-wasi/iterator/"+path+"/signature"],undefined);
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
