/** @file Independently restore the earlier six JVM field releases from their original uploaded Maven handoffs. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {jvmFieldSuites} from "./lib/candidate-jvm-corpus.mjs";
import {withRepairedMavenInstaller} from "./lib/repaired-jvm-resolution.mjs";
import {jvmFieldPass} from "./lib/repaired-jvm-field-pass.mjs";
import {jvmFieldsDigest,successorJvmFieldKeys} from "./lib/successor-jvm-fields.mjs";

const [suite,out,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(jvmFieldSuites,suite)&&out&&!extra.length);
const bytes=await readFile(new URL("../docs/evidence/successor-c601940/jvm-fields-hosted.json",import.meta.url));
assert.equal(sha256(bytes),jvmFieldsDigest);const earlier=JSON.parse(bytes);successorJvmFieldKeys(earlier);
const collections=suite==="collections",parent=earlier.suites[suite],pin=earlier.hosted.uploads[collections?suite:suite+"-first"];
const a=JSON.parse(corpusApi("artifacts/"+pin.id));
assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[pin.id,earlier.hosted.run,earlier.verifier,false,pin.bytes,pin.digest]);
const restores=await withBoundedCandidateArchive(a,null,collections?256:128,root=>withRepairedMavenInstaller(async install=>{
	const base=collections?join(root,suite,"first"):root,test=collections?parent.test:parent.originals.first.test;
	const v=await jvmFieldPass(base,suite,test,install);assert.equal(v.original.report,parent.originals.first.report);assert.equal(v.original.tap,parent.originals.first.tap);
	for(const [route,row] of Object.entries(v.routes))
	{
		const old=collections?parent.routes.find(r=>r.path===route):parent.routes[route];
		for(const k of ["archive","pom","receipt","source","binding","runtime","model","manifest"])assert.equal(row[k],old[k]);
		for(const h of ["java","kotlin"])
		{
			for(const k of ["source","signatures","classes","checks","calls"])assert.deepEqual(row.callers[h][k],old.callers[h][k]);
			assert.deepEqual(row.callers[h].fields,old.callers[h].fields.map(f=>collections?f:f.shape));
		}
	}
	return v.restores;
}));
await writeFile(out,canonicalJson({scope: "historical-jvm-field-named-restores",suite,parent: jvmFieldsDigest,upload: pin.id,restores}),{flag: "wx"});
console.log(suite+": both original Maven coordinates resolved with only the component requested; no repaired-product credit");
