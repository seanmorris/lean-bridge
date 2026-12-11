/** @file Qualify the original Perl Fin release and both XS modes at the immutable successor. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {inspectPerlFinBuilds,perlFinOrigin,perlFinProduct,perlFinPositions,verifiedPerlFinPositions} from "./lib/successor-perl-fin.mjs";

const [out,saved,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const lane={
	...perlFinOrigin,tag: "unified-perl-fin",only: "perl-fin-replies"
	, artifactPrefix: "",artifactProduct: perlFinProduct
	, workflow: "successor-perl-fin-replies.yml"
	, title: "Two CPAN release builds across four ABIs and both installation modes"
	, setup: ["Check out the verifier and frozen negative control","Check out the immutable product","Install Lean and check the original rejected-bound controls","Verify or build each Perl version and threading mode"]
	, execution: "Build both author routes twice and run all 32 installs before and after moving"
	, uploadStep: "Retain verified release bytes, both receipts and all XS traces"
	, requireSuccess: true,maxMiB: 180
};
const {a,events,log}=singleSuccessorUpload(lane);
const {report,reportSha}=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const r=await inspectPerlFinBuilds(join(root,"releases"),join(root,"report.json"),join(root,"report.json.installs"),perlFinProduct);
	assert.deepEqual(r.verdict,{status: "passed",installs: 32,failures: []});
	assert.deepEqual(await nativeArtifactPaths(root),r.inventory);
	assert.deepEqual(events.filter(s=>/^(first|second) (ordinary|reviewed) |^Perl Fin (author|report) /u.test(s)),r.events);
	return r;
});
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)};
const r={scope: "successor-installed-perl-fin-replies",product: perlFinProduct,verifier: lane.verifier,report,reportSha,hosted,positions: perlFinPositions};
verifiedPerlFinPositions(r);await writeFile(out,canonicalJson(r),{flag: "wx"});
console.log("Verified both Perl callback-result positions across 32 exact archive installations and 64 application executions");
