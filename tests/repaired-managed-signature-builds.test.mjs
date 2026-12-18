/** @file Compare the managed signature package builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {mkdtemp,mkdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedSignatureColdBuild,managedSignatureRevision} from "../scripts/lib/managed-signature-cold-build.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
test("historical and repaired signature producers must be selected explicitly",()=>{
	assert.equal(managedSignatureRevision([]),corpusCandidate);
	assert.equal(managedSignatureRevision(["--repair"]),workshopPackageProduct);
	for(const flags of [["--repair","extra"],["--unknown"]])assert.throws(()=>managedSignatureRevision(flags));
});
test("cold capture joins both ecosystems to the one actual compiler call",async t=>{
	const root=await mkdtemp(join(tmpdir(),"managed-signature-invocation-"));t.after(()=>rm(root,{recursive: true}));
	const author=join(root,"author"),release=join(root,"release");await mkdir(author);await mkdir(release);
	const digest=s=>sha256(s),binding=digest("binding"),runtime=digest("runtime"),tree=digest("tree"),config=canonicalJson({test: true});
	const model=Buffer.from(canonicalJson({bindingIrSha256: binding,sourceIdentity: {sourceTreeSha256: tree}}));
	const targets=["maven","nuget"],packages=targets.map((target,i)=>({name: "pkg"+i,version: "1.0.0",target,role: "component",requires: [],runtimeIdentity: runtime,runtimeDelivery: "embedded",artifacts: [{path: "archives/p"+i,bytes: 2,sha256: digest("archive"+i)}]}));
	const r={source: {treeSha256: tree},profiles: [{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: runtime}],packages};
	await writeFile(join(release,"package-set-receipt.json"),canonicalJson(r));await writeFile(join(author,"lean-bridge.exports.json"),config);
	const options={projectRoot: author,outputRoot: release,targets,cache: {policy: "off",directory: null}},b={
		project: author
		, output: release
		, targets
		, profile: "native-library-v1"
		, configurationSha256: digest(config)
		, bindingIrSha256: binding
		, nativeRuntimeIdentity: runtime
		, packages: packages.map((p,i)=>({name: p.name,version: "1.0.0",bytes: 2,sha256: p.artifacts[0].sha256,archive: "p"+i,compilerAccess: false}))};
	const check=(o,v,route="ordinary-source")=>managedSignatureColdBuild(o,v,workshopPackageProduct,route,"first",model,tree),good=await check(options,b);
	assert.equal(good.author,digest(author));assert.equal(good.output,digest(release));assert.equal(good.receipt,digest(canonicalJson(r)));
	await assert.rejects(check({...options,cache: {policy: "use",directory: root}},b));
	await assert.rejects(check(options,{...b,nativeRuntimeIdentity: digest("wrong-runtime")}));
	await assert.rejects(check(options,{...b,packages: [b.packages[0],b.packages[0]]}));
	await assert.rejects(check(options,{...b,output: author}));await assert.rejects(check(options,b,"reviewed-ir"));
});
import {originalManagedControl,managedControlPins} from "../scripts/lib/managed-signature-controls.mjs";
import {compareManagedNugetBuilds} from "../scripts/lib/repaired-managed-signature-builds.mjs";
for(const suite of Object.keys(managedControlPins))test(suite+" publisher must reproduce both original NuGet files on both cold builds",async()=>{
	const h=await originalManagedControl(suite),routes=Object.keys(suite==="direct-fin"?h.routes:h.records);
	const record={suite
	, rows: routes.map(route=>{
		const t=suite==="direct-fin"?h.routes[route].originals[0]:h.records[route].first.trial;
		return {route,builds: ["first","second"].map(pass=>({pass,archives: structuredClone(t.release.archives)}))};
	})};
	compareManagedNugetBuilds(suite,h,record);
	for(const edit of [
		r=>r.rows.reverse()
		, r=>r.rows[1].builds.pop()
		, r=>r.rows[0].builds[1].archives.nuget[0].bytes++
		, r=>r.rows[1].builds[0].archives.nuget=r.rows[0].builds[0].archives.nuget]){
		const bad=structuredClone(record);edit(bad);assert.throws(()=>compareManagedNugetBuilds(suite,h,bad));
		}
});
