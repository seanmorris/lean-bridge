/** @file Test policy evidence against the original Journal and Workshop observations, never as candidate receipts. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp,realpath,rm,symlink,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { checkJournalObservation,checkJournalWheel,checkNativeIoPass,checkWorkshopPolicy,nativeIoSuites,workshopTitle } from "../../scripts/lib/candidate-native-io.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";

const original=p=>execFileSync("git",["show",corpusCandidate+":"+p]),json=p=>JSON.parse(original("docs/evidence/"+p+".json"));
const workshop=h=>Object.fromEntries(["ordinary","reviewed"].map(route=>[route,json(h+"-host-error-policy-20261126/"+route)]));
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
});
