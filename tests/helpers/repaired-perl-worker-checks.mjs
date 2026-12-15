/** @file Validate the CPAN compiler-return boundary without claiming an installed distribution from a model. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {capturePerlWorkerBuild,checkPerlWorkerBuilds,perlWorkerFrozenReview} from "../../scripts/lib/repaired-perl-worker-builds.mjs";
import {installPerlWorkerTrial} from "../../scripts/lib/candidate-perl-worker-install.mjs";
const base=new URL("../../docs/evidence/",import.meta.url);
const old=JSON.parse(await readFile(new URL("candidate-226b7fe8/perl-workers.json",base)));
const ir=await readFile(new URL("package-repair-f3376a0/perl-worker-review.json",base));assert.equal(sha256(ir),perlWorkerFrozenReview);
test("the repaired CPAN runtime trace receives its authenticated manifest without reopening the deleted producer",async()=>{
	const scratch=await mkdtemp(join(tmpdir(),"cpan-worker-archive-only-")),signal=new Error("runtime manifest checked"),archive=join(scratch,"rt.tar.gz");
	try
{
		await writeFile(archive,"sample");const manifest={module: "LeanBridge::Runtime",files: {}},components={Runtime: {archive,sha: sha256("sample"),manifest},Workshop: {},Peer: {}};
		const load=async()=>({
			copiedCleanEnvironment: {}
			, probeCheckedRecordPerl: async()=>({identity: {archname: "demo"}})
			, installCpanArchive: async({prefix})=>{const dir=join(prefix,"lib/perl5/demo/LeanBridge/Runtime");await mkdir(dir,{recursive: true});await writeFile(join(dir,"install-receipt.json"),"{}");}
			, traceCpanInstall: async({packageRoot})=>{assert.deepEqual(JSON.parse(await readFile(join(packageRoot,"lean-bridge-package.json"))),manifest);throw signal;}});
		const input={
			load
			, archiveOnly: true
			, command: "perl"
			, configuration: "5.36.3-threaded"
			, mode: "prebuilt-only"
			, library: "/scheduler"
			, components
			, clients: {"error-policy.pl": "","installed-pair.pl": "","public.pl": ""}
			, report: join(scratch,"report")};
		await assert.rejects(installPerlWorkerTrial(input),e=>e===signal);
		components.Runtime.sha=sha256("wrong");await assert.rejects(installPerlWorkerTrial(input),{code: "ERR_ASSERTION"});
}finally
{await rm(scratch,{recursive: true});}
});
test("CPAN capture compares the actual return to both release archives, the native profile and the frozen review",async()=>{
	const root=await mkdtemp(join(tmpdir(),"cpan-worker-build-"));
	try
{
		const out=join(root,"output"),project=join(root,"author"),p=old.packages.reviewed,binding=hashBindingIr(JSON.parse(ir)),native=p.packs.runtime.native;
		await mkdir(out);await mkdir(project);await writeFile(join(project,"lean-bridge.exports.json"),"{}");await writeFile(join(project,"public.binding-ir.json"),ir);
		const packs=Object.entries(p.packs).map(([role,v])=>({role,artifacts: [v.artifact]})),profile="native-perl-task-v1";
		const r={source: {treeSha256: p.tree},packages: packs,profiles: [{id: profile,bindingIrSha256: binding,runtimeIdentity: native}]};
		await writeFile(join(out,"package-set-receipt.json"),canonicalJson(r));await writeFile(join(out,"binding-ir.json"),ir);
		await writeFile(join(out,"host-export-evidence.json"),canonicalJson({sourceTreeSha256: p.tree,selection: {perlTaskObjects: true},reviewedSourceSha256: perlWorkerFrozenReview}));
		const opts={projectRoot: project,outputRoot: out,targets: ["cpan"]},ret={project,output: out,targets: ["cpan"],profile,packages: packs,bindingIrSha256: binding,nativeRuntimeIdentity: native};
		const observed=await capturePerlWorkerBuild(async v=>{assert.deepEqual(v,{...opts,cache: {policy: "off",directory: null}});return ret;},opts,"reviewed");
		assert.deepEqual(observed.archives,Object.fromEntries(Object.entries(p.packs).map(([role,v])=>[role,v.archive])));
		await assert.rejects(capturePerlWorkerBuild(async()=>({...ret,packages: []}),opts,"reviewed"));
		await writeFile(join(project,"public.binding-ir.json"),"{}");await assert.rejects(capturePerlWorkerBuild(async()=>ret,opts,"reviewed"));
}finally
{await rm(root,{recursive: true});}
});
test("a repeated build directory, stale package, missing peer or changed native domain is rejected",()=>{
	const trials=["first","second"].map(pass=>({pass,facts: old.packages})),caps=trials.map(t=>({pass: t.pass
	, builds: ["ordinary","peer","reviewed"].map(route=>{
		const p=t.facts[route];return {
			route
			, author: sha256("author"+t.pass+route)
			, output: sha256("out"+t.pass+route)
			, cache: {policy: "off",directory: null}
			, targets: ["cpan"]
			, profile: "native-perl-task-v1"
			, review: p.review
			, tree: p.tree
			, receipt: p.receipt
			, native: p.packs.component.native
			, binding: sha256(route==="peer"?"peer":"workshop")
			, archives: Object.fromEntries(Object.entries(p.packs).map(([k,x])=>[k,x.archive]))};
	})}));
	checkPerlWorkerBuilds(caps,trials);
	for(const change of [
		v=>{v[1].builds.pop();}
		, v=>{v[1].builds[0].author=v[0].builds[0].author;}
		, v=>{v[0].builds[2].native=v[0].builds[2].review;}

		, v=>{v[1].builds[0].archives.runtime=v[1].builds[0].archives.component;}
		, v=>{v[1].builds[2].binding=v[1].builds[1].binding;}]){
		const c=structuredClone(caps);change(c);assert.throws(()=>checkPerlWorkerBuilds(c,trials));
		}
});
