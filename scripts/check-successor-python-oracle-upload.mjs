/** @file Authenticate the secondary interpreter run and match all four result sets to the original wheels. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {pythonOracleClaims} from "./lib/successor-python-oracle.mjs";

const [output,...extra]=process.argv.slice(2);assert.ok(output&&!extra.length);
const lane={
	only: "python312-oracle"
	, tag: "unified-python312-oracle"
	, workflow: "candidate-successor-python-oracle.yml"
	, verifier: "2b70aca6bb592ddce5162755d3701372f7cf3727"
	, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, run: 48927832406
	, job: 150482540829
	, title: "Install and move four original wheels on CPython 3.12.16"
	, setup: ["Run actions/setup-python@v6","Install the verifier dependencies"]
	, execution: "Verify exact uploads and run the relocated public callers"
	, uploadStep: "Retain the four independent interpreter observations"
	, requireSuccess: true
	, maxMiB: 1
};
const {a,log,events}=singleSuccessorUpload(lane);
assert.deepEqual([a.id,a.size_in_bytes,a.digest],[16596915135,5039,"sha256:229a3059432491aa52bddc841e3348f8d50f6eedae137fbb3d54c47da83e889c"]);
assert.ok(events.includes("Python 3.12.16"));assert.ok(events.includes("glibc 2.39"));
const receipt=await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	assert.deepEqual(await nativeArtifactPaths(root),["python312.json"]);
	const raw=await readFile(join(root,"python312.json")),r=JSON.parse(raw);assert.equal(r.verifier,lane.verifier);assert.equal(r.product,lane.artifactProduct);
	assert.deepEqual(r.positions,await pythonOracleClaims(r));
	for(const [k,s] of Object.entries(r.results))assert.equal(events.filter(e=>e===k+": "+s.observed.results.length+" results before and after relocation").length,1);
	return {report: r,original: sha256(raw)};
});
const hosted={run: lane.run,job: lane.job,attempt: 1,id: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
await writeFile(resolve(output),canonicalJson({scope: "authenticated-secondary-python-oracle",hosted,...receipt}),{flag: "wx"});
console.log(receipt.report.positions.length,"positions verified on both required CPython versions");
