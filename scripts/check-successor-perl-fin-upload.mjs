/** @file Qualify the original Perl Fin release and both XS modes at the immutable successor. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {inspectPerlFinBuilds,perlFinOrigin,perlFinProduct,perlFinPositions,verifiedPerlFinPositions} from "./lib/successor-perl-fin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {originalPerlFinBuilds,checkPerlFinRepair} from "./lib/repaired-perl-fin-builds.mjs";
import {reinstallStockPerlFin} from "./lib/stock-perl-fin-installer.mjs";
import {checkStockPerlFin} from "./lib/stock-perl-fin-evidence.mjs";

const args=process.argv.slice(2),install=args.at(-4)==="--install"?args.splice(-4):null,repair=args.at(-3)==="--repair"?args.splice(-3):null;
const [out,saved,...extra]=args;assert.ok(out&&!extra.length);
const old=await originalPerlFinBuilds(),product=repair?workshopPackageProduct:perlFinProduct;
const lane={
	...repair?{run: Number(repair[1]),job: Number(repair[2]),verifier: "3eef1d662db09995c447a7e04da87724d962064f"}:perlFinOrigin
	, tag: repair?"repaired-perl-fin":"unified-perl-fin",only: "perl-fin-replies"
	, artifactPrefix: "",artifactProduct: product
	, workflow: "successor-perl-fin-replies.yml"
	, title: "Two CPAN release builds across four ABIs and both installation modes"
	, setup: ["Check out the verifier and frozen negative control","Check out the immutable product","Install Lean and check the original rejected-bound controls","Verify or build each Perl version and threading mode"]
	, execution: "Build both author routes twice and run all 32 installs before and after moving"
	, uploadStep: "Retain verified release bytes, both receipts and all XS traces"
	, requireSuccess: true,maxMiB: 180
};
const {a,events,log}=singleSuccessorUpload(lane);
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,log: sha256(log)};
const record=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const r=await inspectPerlFinBuilds(join(root,"releases"),join(root,"report.json"),join(root,"report.json.installs"),product);
	assert.deepEqual(r.verdict,{status: "passed",installs: 32,failures: []});
	assert.deepEqual(await nativeArtifactPaths(root),r.inventory);
	assert.deepEqual(events.filter(s=>/^(first|second) (ordinary|reviewed) |^Perl Fin (author|report) /u.test(s)),r.events);
	const {report,reportSha}=r,record={scope: repair?"repaired-installed-perl-fin-replies":"successor-installed-perl-fin-replies",product,verifier: lane.verifier,report,reportSha,hosted,positions: perlFinPositions};
	if(repair)checkPerlFinRepair(old,report);else
{verifiedPerlFinPositions(record);assert.deepEqual(record,old);}
	if(install)
{const receipt=await reinstallStockPerlFin(install[1],install[2],root,record);checkStockPerlFin(old,record,receipt);await writeFile(install[3],canonicalJson(receipt),{flag: "wx"});}
	return record;
});
await writeFile(out,canonicalJson(record),{flag: "wx"});
console.log("Verified both Perl callback-result positions across 32 exact archive installations and 64 application executions");
