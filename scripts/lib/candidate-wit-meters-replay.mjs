/** @file Check and reconstruct each native WIT archive before executing its authenticated public runner. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkInstalledSuiteOrigin} from "./candidate-installed-origin.mjs";
import {checkUploadEvent} from "./candidate-actions-upload.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const meterLane={
	only: "wit-meters"
	, tag: "wit-meters"
	, verifier: "a6b4e28f72a7a3d9de8ab187473dcf74bf158bae"
	, run: 48480763100
	, job: 148927493693
	, workflow: "candidate-wit-meters.yml"
	, title: "Rebuild Workshop and Gauge twice and run moved WIT launchers"
	, setup: ["Run actions/setup-node@v6","Run ./candidate/.github/actions/bounded-apt","Install the pinned publisher tools"]
	, execution: "Compare independent builds and relocated clean consumers"
	, uploadStep: "Run actions/upload-artifact@v7"
	, requireSuccess: true
	, maxMiB: 208
};

export const meterUpload={id: 16370162525,size_in_bytes: 183012741,digest: "sha256:13b56f39d4ec9dfdff2726f1aac660a03818b8bb538cdb14db113b2a5f2da7ec"};
/**
 * Bind the successful producer, both executions and the original upload.
 *
 * @param run - Workflow metadata.
 * @param job - Original job in the first attempt.
 * @param list - Artifacts for that workflow run.
 * @param a - Selected artifact's original metadata.
 * @param events - Timestamp-stripped runner log events.
 */
export function meterOrigin(run,job,list,a,events)
{
	checkInstalledSuiteOrigin(meterLane,meterLane.only,run,job,a);
	assert.equal(job.runner_group_name,"GitHub Actions");
	assert.deepEqual(job.steps.filter(s=>s.name==="Run actions/checkout@v6").map(s=>s.conclusion),["success","success"]);
	assert.equal(list.total_count,1);assert.equal(list.artifacts.length,1);
	for(const [key,value] of Object.entries(meterUpload))assert.equal(a[key],value);
	for(const k of ["id","name","digest","size_in_bytes","expired"])assert.equal(list.artifacts[0][k],a[k]);
	assert.equal(events.filter(l=>l==="Two standalone and four composed executions from relocated packages returned 42.").length,2);
	checkUploadEvent(events,a);
}

/**
 * Reject matching build reports that describe the wrong source, caller or launch profile.
 *
 * @param first - First author report.
 * @param second - Independent second author report.
 * @param reported - Installed calls from the first build.
 * @param repeat - Installed calls from the second build.
 * @param baseline - Verifier-pinned local source, API and caller identities.
 */
export function meterReports(first,second,reported,repeat,baseline)
{
	assert.deepEqual(first,second);assert.deepEqual(reported,repeat);
	assert.deepEqual([first.candidate,reported.candidate,first.profile,reported.profile],
		[corpusCandidate,corpusCandidate,"native-wit-object-io-v1","native-wit-object-io-v1"]);
	assert.deepEqual(first.historicalReview,baseline.author.historicalReview);
	assert.deepEqual(Object.keys(first.rows).sort(),["ordinary","peer","reviewed"]);
	assert.deepEqual(Object.keys(reported.packages).sort(),["ordinary","peer","reviewed"]);
	const domain=reported.packages.peer.hostDomain;
	assert.match(domain,/^liblb_wit_wasi_host_domain_[0-9a-f]{64}\.so$/u);
	for(const route of ["ordinary","peer","reviewed"])
	{
		const row=first.rows[route],local=baseline.author.rows[route],p=reported.packages[route],host=baseline.installed.packages[route];
		assert.deepEqual([row.tree,row.configuration],[local.tree,local.configuration]);
		assert.deepEqual([p.receipt,p.archive,p.runpath,p.command,p.hostDomain],[row.receipt,row.archive,"$ORIGIN/../lib",host.command,domain]);
	}
	assert.deepEqual(reported.guests,baseline.installed.guests);
	assert.equal(reported.client,baseline.installed.client);
	const expected={standalone: 42,workshopFirst: 42,peerFirst: 42};
	assert.deepEqual(reported.cases,{ordinary: expected,reviewed: expected});
}

/**
 * Reassemble the tar with the frozen archive format and compare the compressed bytes.
 *
 * @param area - Exact verified handoff directory.
 * @param route - Independent ordinary, reviewed or peer selection.
 * @param author - Validated source tree and archive receipt observations.
 * @param hashes - Hashes of the WIT domain inputs read from the frozen candidate commit.
 */
export async function reprojectMeters(area,route,author,hashes)
{
	const name=route==="peer"?"gauge":"workshop",receiptName="package-set-receipt.json";
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(area,receiptName)});
	const [pkg]=receipt.packages,[a]=pkg.artifacts,row=author.rows[route];
	assert.deepEqual([receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],
		[1,1,name,"component","native-wit-object-io-v1","embedded",[]]);
	assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,a.sha256,a.path],
		[row.receipt,row.tree,row.archive,"archives/"+name+"-1.0.0-wit-wasi.tar.gz"]);
	const bytes=await readFile(join(area,a.path)),root=basename(a.path,".tar.gz"),members=readClosedPackageTarGz(bytes,{root,maxInput: 72*1024**2,maxBytes: 256*1024**2});
	const meta=JSON.parse(members.get("lean-bridge-package.json"));
	const domainId=sha256(canonicalJson({runtimeIdentity: pkg.runtimeIdentity,owner: "wit-wasi",hashes}));
	const hostDomain="liblb_wit_wasi_host_domain_"+domainId+".so";
	assert.equal(meta.hostDomain,hostDomain);
	assert.ok(members.has("lib/"+hostDomain));
	assert.deepEqual([meta.profile,meta.name,meta.command,meta.inputs,meta.runtimeIdentity,meta.bindingIrSha256],
		[pkg.profile,name,"bin/"+name+"-run",["objects","application"],pkg.runtimeIdentity,receipt.profiles[0].bindingIrSha256]);
	assert.deepEqual([...members.keys()].sort(),[...Object.keys(meta.files),"lean-bridge-package.json"].sort());
	for(const [n,v] of Object.entries(meta.files))
	{
		const data=members.get(n);assert.deepEqual({bytes: data.length,sha256: sha256(data)},v);
	}
	const review="share/lean-bridge/reviewed.binding-ir.json";
	if(route==="reviewed")assert.equal(sha256(members.get(review)),author.historicalReview.sha256);
	else assert.equal(members.has(review),false);
	const packed=createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: [...members].map(([n,data])=>({path: root+"/"+n,bytes: data,mode: n.startsWith("bin/")?0o755:0o644}))});
	assert.equal(sha256(packed),a.sha256);
	return {archive: a.sha256,receipt: result.receiptSha256,members: members.size,inner: sha256(members.get("lean-bridge-package.json")),runtime: pkg.runtimeIdentity,hostDomain,domainLibrary: sha256(members.get("lib/"+hostDomain)),api: meta.bindingIrSha256,tree: row.tree};
}
