/** @file Independently restore the earlier six JVM field releases from their original uploaded Maven handoffs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkJvmCorpusBuild,jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {checkJvmHostedResolution,withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {jvmFieldsDigest,successorJvmFieldKeys} from "./lib/successor-jvm-fields.mjs";

const [suite,out,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(jvmFieldSuites,suite)&&out&&!extra.length);
const bytes=await readFile(new URL("../docs/evidence/successor-c601940/jvm-fields-hosted.json",import.meta.url));
assert.equal(sha256(bytes),jvmFieldsDigest);const earlier=JSON.parse(bytes);successorJvmFieldKeys(earlier);
const collections=suite==="collections",parent=earlier.suites[suite],pin=earlier.hosted.uploads[collections?suite:suite+"-first"];
const a=JSON.parse(corpusApi("artifacts/"+pin.id));
assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[pin.id,earlier.hosted.run,earlier.verifier,false,pin.bytes,pin.digest]);
const restores=await withBoundedCandidateArchive(a,null,collections?256:128,root=>withRepairedMavenInstaller(async install=>{
	const base=collections?join(root,suite,"first"):root,original=await readFile(join(base,"report.json"));
	assert.equal(sha256(original),parent.originals.first.report);
	const reports=JSON.parse(original).reports,rows=await checkJvmCorpusBuild(base,suite),routes={};
	for(const row of rows)
	{
		const old=collections?parent.routes.find(r=>r.path===row.path):parent.routes[row.path];
		const jar=row.artifacts.find(f=>f.path.endsWith(".jar")),pom=row.artifacts.find(f=>f.path.endsWith(".pom"));
		assert.deepEqual([jar.sha256,pom.sha256,row.receipt,row.source,row.bindingIr,row.runtime],[old.archive,old.pom,old.receipt,old.source,old.binding,old.runtime]);
		const selected=reports.filter(r=>r.path===row.path);
		for(const r of selected)checkJvmHostedResolution(suite,r.jvm,r.packages[0],jar,pom);
		assert.deepEqual(selected.map(r=>r.profile),["java","kotlin"]);
		routes[row.path]=await install(suite,join(base,row.path,"handoff"),selected[0].jvm);
	}
	assert.deepEqual(Object.keys(routes),["ordinary-source","reviewed-ir"]);return routes;
}));
await writeFile(out,canonicalJson({scope: "historical-jvm-field-named-restores",suite,parent: jvmFieldsDigest,upload: pin.id,restores}),{flag: "wx"});
console.log(suite+": both original Maven coordinates resolved with only the component requested; no repaired-product credit");
