/** @file Replay the hosted component-only CPAN installs alongside their original release archives. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {perlFinProduct} from "./lib/successor-perl-fin.mjs";
import {resolvedFinBatch,withPerlFinParent} from "./lib/successor-perl-fin-install.mjs";

const [runId,jobId,out,savedParent,savedReinstall,...extra]=process.argv.slice(2);
const run=Number(runId),job=Number(jobId);assert.ok([run,job].every(n=>Number.isSafeInteger(n)&&n>0)&&out&&!extra.length);
const lane={
	artifactProduct: perlFinProduct
	, verifier: "78dab4114cc135bcac6695374f5dc4049581305c"
	, workflow: "successor-perl-fin-install.yml"
	, tag: "unified-perl-fin-install"
	, only: "perl-fin-install"
	, artifactPrefix: ""
	, title: "Installed Fin replies without explicit runtime wiring",run,job
	, setup: ["Check out verifier and reviewed original receipt","Check out the original consumer helpers","Prepare only downstream tooling","Download the original CPAN handoffs","Verify or build the downstream interpreter matrix"]
	, execution: "Install by component name and exercise cold and moved Fin callers"
	, uploadStep: "Retain all resolver and XS installation traces"
	, requireSuccess: true
	, maxMiB: 32
};
const {a,log,events}=singleSuccessorUpload(lane);assert.ok(events.includes("glibc 2.39"));
const verified=await withPerlFinParent(savedParent,async(parent,pairs)=>withBoundedCandidateArchive(a,savedReinstall,lane.maxMiB,async root=>{
	const installs=join(root,"installs"),batch=await resolvedFinBatch(parent,pairs,installs,events);
	assert.deepEqual(await nativeArtifactPaths(root),["comparison.json",...(await nativeArtifactPaths(installs)).map(p=>"installs/"+p)]);
	const raw=await readFile(join(root,"comparison.json"));assert.equal(raw.toString(),canonicalJson(batch));
	assert.deepEqual(events.filter(e=>e.startsWith("Resolved Fin ")),batch.installs.map(i=>"Resolved Fin "+[i.route,i.abi,i.mode].join(" ")));
	assert.deepEqual(events.filter(e=>e.startsWith("Component-only Fin receipt ")),["Component-only Fin receipt "+sha256(raw)]);
	return batch;
}));
await writeFile(out,canonicalJson({scope: "authenticated-stock-cpan-fin-installs",verifier: lane.verifier,product: perlFinProduct,hosted: {run,job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},verified}),{flag: "wx"});
console.log("Verified all sixteen component-only Fin installs; no new matrix positions");
