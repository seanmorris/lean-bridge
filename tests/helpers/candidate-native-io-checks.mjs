/** @file Test policy evidence against the original Journal and Workshop observations, never as candidate receipts. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,readFile,realpath,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { addNativeIoCells } from "../../scripts/lib/candidate-native-io-cells.mjs";
import { checkJournalObservation,checkJournalWheel,checkNativeIoPass,checkWorkshopPolicy,nativeIoSuites,workshopTitle } from "../../scripts/lib/candidate-native-io.mjs";
import { assertNativeIoOrigin,ioProducer,nativeIoOrigin } from "../../scripts/lib/candidate-native-io-origin.mjs";
import { inspectNativeIoPackage,workshopObject } from "../../scripts/lib/candidate-native-io-package.mjs";
import { checkIoTools,nativeIoCallers } from "../../scripts/lib/candidate-native-io-replay.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p]),json=p=>JSON.parse(original("docs/evidence/"+p+".json"));
const recordedLean = JSON.parse(original("bridge.config.json")).toolchains.lean;
const workshop=h=>Object.fromEntries(["ordinary","reviewed"].map(route=>[route,json(h+"-host-error-policy-20261126/"+route)]));
test("selected native IO step must be green even if its partial archive uploaded successfully",()=>{
	const {run: id,job: jobId,verifier}=nativeIoOrigin,suite="journal-python311",repo={full_name: "seanmorris/lean-bridge"};
	const run={id,repository: repo,head_repository: repo,event: "create",path: ".github/workflows/candidate-native-io.yml",head_sha: verifier,head_branch: "ci/vo1224-native-io/"+verifier,status: "completed",conclusion: "failure",run_attempt: 1};
	const steps=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tooling","Select CPython 3.11.18","Verify "+suite+" packages","Retain "+suite+" originals"].map(name=>({name,status: "completed",conclusion: "success"}));
	const job={run_id: id,id: jobId,head_sha: verifier,status: "completed",conclusion: "failure",run_attempt: 1,name: "Installed native IO and two-package failure semantics",labels: ["ubuntu-24.04"],started_at: "2026-12-08T12:00:00Z",completed_at: "2026-12-08T15:00:00Z",steps};
	const a={workflow_run: {id,head_sha: verifier},name: "candidate-"+suite+"-"+corpusCandidate+"-"+verifier,expired: false,size_in_bytes: 100,id: 5,digest: "sha256:"+"0".repeat(64),created_at: "2026-12-08T13:00:00Z"};
	assertNativeIoOrigin(suite,run,job,a);
	for(const edit of [j=>{j.steps[4].conclusion="failure";},j=>{j.steps[3].name="Select CPython 3.12.16";},j=>j.steps.push(j.steps[5]),j=>{j.run_attempt=2;},j=>{j.head_sha=corpusCandidate;}])
	{const j=structuredClone(job);edit(j);assert.throws(()=>assertNativeIoOrigin(suite,run,j,a));}
	assert.throws(()=>assertNativeIoOrigin(suite,run,job,{...a,expired: true}));assert.throws(()=>assertNativeIoOrigin(suite,run,job,{...a,created_at: "2026-12-07T12:00:00Z"}));
	const rust="journal-rust",lane=ioProducer(rust);assert.throws(()=>assertNativeIoOrigin(rust,run,job,a));
	const retry={...run,id: lane.run,head_sha: lane.verifier,path: ".github/workflows/candidate-journal-rust.yml",head_branch: "ci/vo1224-journal-rust/"+lane.verifier,conclusion: "success"};
	const rustSteps=[...steps.slice(0,3),...["Install pinned Rust 1.90.0","Prepare the locked offline Cargo registry","Verify journal-rust packages","Retain journal-rust originals"].map(name=>({name,status: "completed",conclusion: "success"}))];
	const rjob={...job,run_id: lane.run,id: lane.job,head_sha: lane.verifier,name: "Installed Rust Journal with locked offline dependencies",steps: rustSteps,conclusion: "success"};
	const zip={...a,name: "candidate-"+rust+"-"+corpusCandidate+"-"+lane.verifier,workflow_run: {id: lane.run,head_sha: lane.verifier}};
	assertNativeIoOrigin(rust,retry,rjob,zip);
	assert.throws(()=>assertNativeIoOrigin(rust,retry,{...rjob,steps: rustSteps.filter(s=>!s.name.startsWith("Prepare"))},zip));
	assert.throws(()=>assertNativeIoOrigin(rust,{...retry,conclusion: "failure"},{...rjob,conclusion: "failure"},zip));
});
test("tool versions cannot be substituted between Python floor, Rust or C suites",()=>{
	const t={node: "v22.1.2",lean: `Lean (version ${recordedLean.version.slice(1)}, x86_64-unknown-linux-gnu, commit ${recordedLean.commit}, Release)`,cc: "cc (Ubuntu 13)",cxx: "c++ (Ubuntu 13)",cmake: "cmake version 3.28",glibc: "glibc 2.39"};
	const p={...t,python: "Python 3.11.18"},r={...t,rust: "rustc 1.90.0 (abc)",cargo: "cargo 1.90.0 (abc)"};
	assert.throws(()=>checkIoTools("journal-c",{...t,lean: t.lean.replace(recordedLean.commit,"0".repeat(40))}));
	checkIoTools("journal-c",t);checkIoTools("journal-python311",p);checkIoTools("journal-rust",r);
	for(const [s,v] of [["journal-python312",p],["journal-rust",t],["journal-c",p],["journal-rust",{...r,rust: "rustc 1.91.0 (abc)"}],["journal-c",{...t,glibc: "glibc 2.38"}]])
		assert.throws(()=>checkIoTools(s,v));
});
test("historical Journal controls distinguish both Python ABIs and synchronous Rust from an async package",()=>{
	assert.equal(Object.keys(nativeIoSuites).length,7);
	const reports=json("native-sync-cpp-rust-20261122").routes;assert.equal(reports.length,8);
	for(const o of reports)
	{
		const suffix={c: "c",cpp: "cpp",cargo: "rs",pypi: "py"}[o.target],source=sha256(original("tests/fixtures/native-sync-io-clients/consumer."+suffix));
		const facts={route: o.route,receipt: o.receiptSha256,binding: o.bindingIrSha256,sourceTree: o.sourceTreeSha256,profile: o.profile,artifacts: o.archives};
		checkJournalObservation(o,facts,o.target,source);
		if(o.target==="pypi")
		{
			const wheel=o.archives.find(a=>a.path.includes("lean_journal")).path;checkJournalWheel("journal-python311",wheel);
			assert.throws(()=>checkJournalWheel("journal-python312",wheel));assert.throws(()=>checkJournalWheel("journal-python311",o.archives.find(a=>a.path!==wheel).path));
		}
		for(const edit of [v=>{v.target="npm";},v=>{v.consumerSha256="";},v=>{v.archives=[];},v=>{v.installed={asyncReactor: true};}])
		{const bad=structuredClone(o);edit(bad);assert.throws(()=>checkJournalObservation(bad,facts,o.target,source));}
	}
});
test("the Python IO profile is awarded once, only for both installed ABI wheels and both author routes",()=>{
	const digest=sha256("control"),suiteOf=abi=>"journal-python"+abi;
	const entries={},pins={},projection=()=>{
		const m=new Map();addNativeIoCells(m,{candidate: corpusCandidate,nativeIoCorpus: pins},s=>Buffer.from(canonicalJson(entries[s])));return [...m.keys()];
	};
	const set=(abi,upload)=>{
		const suite=suiteOf(abi),versions={node: "v22.23.5",lean: `Lean (version ${recordedLean.version.slice(1)}, x86_64-unknown-linux-gnu, commit ${recordedLean.commit}, Release)`,cc: "cc (Ubuntu 13)",cxx: "c++ (Ubuntu 13)",cmake: "cmake version 3.28",glibc: "glibc 2.39",python: abi==="311" ? "Python 3.11.18" : "Python 3.12.16"};
		const routes=["ordinary","reviewed"].map(route=>({route,receipt: sha256(abi+route),sourceTree: sha256(route),binding: digest,runtime: digest,profile: "native-python-io-v1",review: route==="reviewed" ? digest : null,executed: digest,artifacts: [{path: "archives/runtime.whl",bytes: 10,sha256: digest},{path: "archives/lean_journal-1.0.0-cp"+abi+"-cp"+abi+"-linux_x86_64.whl",bytes: 10,sha256: sha256("archive"+abi+route)}]}));
		const hosted={run: nativeIoOrigin.run,job: nativeIoOrigin.job,attempt: 1,upload,bytes: 100,conclusion: "success",digest: "sha256:"+sha256(abi)};
		const r=entries[suite]={schemaVersion: 1,scope: "installed-native-io",candidate: corpusCandidate,verifier: nativeIoOrigin.verifier,suite,target: "pypi",source: nativeIoCallers[suite],log: digest,comparison: digest,observations: digest,toolchain: sha256(canonicalJson(versions)),versions,hosted,routes,originals: {first: {observations: digest},second: {observations: digest}},packages: routes.map(v=>({route: v.route,archive: v.artifacts[1].sha256,manifest: digest,model: digest,elaboration: digest,component: digest}))};
		pins[suite]={voComment: 1,upload,digest: hosted.digest,sha256: sha256(canonicalJson(r))};
	};
	set("312",2);assert.deepEqual(projection(),[]);set("311",1);
	assert.deepEqual(projection(),["python/io/ordinary-source/signature","python/io/reviewed-ir/signature"]);
	const r=entries[suiteOf("312")],p=pins[suiteOf("312")];r.routes[0].sourceTree=sha256("different inputs");p.sha256=sha256(canonicalJson(r));assert.throws(projection);
	set("312",1);assert.throws(projection);set("312",2);
	entries[suiteOf("312")].log=sha256("different log");assert.throws(projection);
});
test("historical Workshop controls reject wrong owners, missing linkers, wrong release and changed caller",()=>{
	for(const h of ["c","cpp"])
	{
		const obs=workshop(h),source=sha256(original("tests/fixtures/c-host-members/consumer."+h));
		const releases=[...obs.ordinary.releases,obs.reviewed.releases[1]].map(r=>({route: r.route,receipt: r.receipt,binding: r.interface,review: r.reviewedSourceSha256,artifacts: [{sha256: r.archive}]}));
		checkWorkshopPolicy(obs,releases,h,source);
		for(const edit of [v=>v.reviewed.executions.pop(),v=>{v.ordinary.executions[0].observation="borrowed";},v=>v.reviewed.releases.reverse(),v=>{v.ordinary.consumerSha256="";}])
		{const bad=structuredClone(obs);edit(bad);assert.throws(()=>checkWorkshopPolicy(bad,releases,h,source));}
	}
});

// Optional verifier-only exercise with real retained package bytes. TAP stubs here
// are explicit test controls; they are not a release run and produce no receipt.
for(const h of ["c","cpp"]) test("verify retained historical "+h+" archive bytes",{skip: !process.env["LB_CONTROL_"+h.toUpperCase()+"_HANDOFF"]},async t=>{
	const handoff=await realpath(process.env["LB_CONTROL_"+h.toUpperCase()+"_HANDOFF"]),dir=await mkdtemp(join(tmpdir(),"lb-io-control-"));
	t.after(()=>rm(dir,{recursive: true,force: true}));await symlink(handoff,join(dir,"handoffs"),"dir");
	const obs=workshop(h);await writeFile(join(dir,"observations.json"),canonicalJson(obs));
	for(const phase of ["build","replay"])
	{
		const name=workshopTitle(h,phase);await writeFile(join(dir,phase+".tap"),"TAP version 13\n# Subtest: "+name+"\nok 1 - "+name+"\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1\n");
	}
	const facts=await checkNativeIoPass(dir,"workshop-"+h,original);assert.equal(facts.routes.length,3);assert.equal(facts.routes[0].receipt,obs.ordinary.releases[0].receipt);
	for(const r of facts.routes)
	{
		const result=await inspectNativeIoPackage(join(handoff,r.route),"workshop-"+h,h,r,"2.36");assert.equal(result.archive,r.artifacts[0].sha256);assert.equal(result.route,r.route);
	}
	const api=JSON.parse(await readFile(join(handoff,"ordinary/binding-ir.json")));
	const identity=api.declarations.find(v=>v.id==="lean:Workshop.identity");identity.result.ownership="copy";assert.throws(()=>workshopObject(api,h));
});
