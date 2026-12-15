/** @file Read original packages one at a time; retain no second copy of their JARs. */
import assert from "node:assert/strict";
import {realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {assertNativeFieldOrigin,jvmFieldOrigin} from "./lib/candidate-native-field-origin.mjs";
import {historicalNestedMaven,nestedMavenRoutes,readNestedMavenControl} from "./lib/nested-maven-controls.mjs";
const [out,selection,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length&&(!selection||nestedMavenRoutes.includes(selection)));
const directory=await realpath(out),api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+jvmFieldOrigin.run),job=api("jobs/"+jvmFieldOrigin.job),log=sha256(corpusApi("jobs/"+job.id+"/logs"));
for(const key of selection?[selection]:nestedMavenRoutes)
{
	const [route,...t]=key.split("-"),r=await historicalNestedMaven(route,t.join("-")),a=api("artifacts/"+r.hosted.upload);
	assertNativeFieldOrigin(r.suite,run,job,a);assert.deepEqual([log,a.digest,a.size_in_bytes],[r.log,r.hosted.digest,r.hosted.bytes]);
	const c=await withBoundedCandidateArchive(a,zip??null,256,root=>readNestedMavenControl(root,r));
	const bytes=canonicalJson(c);await writeFile(join(directory,key+".json"),bytes,{flag: "wx"});console.log(key,sha256(bytes));
}
