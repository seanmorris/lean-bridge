/** @file Authenticate both packages in a shared Workshop deployment, never substituting Peer for either author. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostPublicHash} from "../../src/analyze/host-records.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {valuesProduct as product} from "./successor-native-values.mjs";
import {workshopPins,workshopReview} from "./successor-workshop-contract.mjs";

export const workshopBuilder={
	run: 48913021257
	, job: 150432955409
	, verifier: "1c9f3db82f32db8d55a24826cfcd355faadeb4af"
	, workflow: "successor-native-values.yml",tag: "unified-workshop"
	, title: "workshop – stock pkg-config and CMake",only: "native-workshop"
	, artifactPrefix: "",artifactProduct: product
	, setup: ["Prepare compilers and preflight the verifier checkout"]
	, execution: "Reproduce the stock releases and run the selected qualification"
	, uploadStep: "Retain both original runs and the distinct release archives"
	, requireSuccess: true,maxMiB: 330
};
const pins={c: "907aae1d392e6d5792912a7fe17c31244a6e3f5166ceb998224caf8abbebaf42",cpp: "8d78ccfff8aea05cb4dfe4a63a9ad5b8cffcc50a13f450cbf1d2ace7bc1c56ee"};
export const workshopOutput={
	c: "error policy: sole owner 23->42; nested calls 1,1; destructions 3\npublic C owners: exactly one destruction per payload, including after runtime retirement\n"
	, cpp: "error policy: sole owner 23->42; nested calls 1; destructions 4\nC++ shared identity and original exception, cleanup after retirement\n"
};
/**
 * Require the original two independent source contracts, Lean module, API, compiler witness and complete SDK.
 *
 * @param root - Original build upload.
 * @param host - Installed target.
 * @param route - Ordinary Workshop, Peer, or reviewed Workshop.
 * @param pass - First or second fresh author root.
 * @param archivePass - Build pass supplying the archive bytes for this SDK inspection.
 */
export async function workshopSdk(root,host,route,pass,archivePass="first")
{
	assert.ok(Object.hasOwn(pins,host)&&["ordinary","peer","reviewed"].includes(route)&&["first","second"].includes(pass));
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/workshop-"+host+".json",import.meta.url));assert.equal(sha256(raw),pins[host]);
	assert.ok(["first","second"].includes(archivePass));
	const ref=JSON.parse(raw).routes.find(r=>r.route===route),dir=join(root,pass,host,route),blobs=join(root,archivePass,host,route,"handoff");
	return inspectHostSdk({dir,blobs,ref,host,route,expectedApi: imports=>workshopReview(host,imports,route==="peer"?"peer":"workshop"),caller: workshopPins[host].caller});
}
/**
 * Validate the receipt and every archived file against the independent source and expected host API.
 *
 * @param spec - Isolated one-package handoff, expected author inputs and original caller.
 */
export async function inspectHostSdk(spec)
{
	const {dir,blobs,ref,host,route,expectedApi,caller}=spec;
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json"),artifactRoot: blobs});
	const [pkg]=receipt.packages,[archive]=pkg.artifacts,name=route==="peer"?"peer":"workshop",profile="native-"+host+"-host-v1",stem=name+"-1.0.0-"+host;
	assert.deepEqual([receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.target,pkg.profile,pkg.runtimeDelivery,pkg.requires,receipt.source.treeSha256,archive.path,receipt.component.id],[1,1,name,host,profile,"embedded",[],ref.sourceTree,"archives/"+stem+".tar.gz",name+"@1.0.0"]);
	assert.deepEqual(receipt.profiles,[{id: profile,bindingIrSha256: ref.binding,runtimeIdentity: pkg.runtimeIdentity}]);
	const archivePath=join(blobs,archive.path),files=readClosedPackageTarGz(await readFile(archivePath),{root: stem}),mr=files.get("lean-bridge-package.json"),manifest=JSON.parse(mr);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());
	for(const [k,id] of Object.entries(manifest.files))
	{const b=files.get(k);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)},k);}
	const {library,hostDomain}=manifest;assert.match(library,/^liblb_(?:c|cpp)_host_\w+\.so$/u);assert.match(hostDomain,/^liblb_(?:c|cpp)_host_\w+\.so$/u);assert.notEqual(hostDomain,library);
	assert.deepEqual([manifest.name,manifest.version,manifest.ecosystem,manifest.profile,manifest.runtimeIdentity,manifest.bindingIrSha256,manifest.pkgConfig,manifest.cmakePackage,manifest.cmakeTarget,manifest.glibcMinimumVersion],[name,"1.0.0",host,profile,pkg.runtimeIdentity,ref.binding,name,"LeanBridge"+name[0].toUpperCase()+name.slice(1),"LeanBridge::"+name,"2.38"]);
	const api=await readFile(join(dir,"binding-ir.json")),elab=await readFile(join(dir,"host-export-evidence.json")),e=JSON.parse(elab);
	const imports=files.get("share/lean-bridge/host-imports.json"),review=expectedApi(JSON.parse(imports));
	assert.deepEqual(api,files.get("share/lean-bridge/binding-ir.json"));assert.deepEqual(elab,files.get("share/lean-bridge/elaboration.json"));assert.equal(api.toString(),canonicalJson(review));
	assert.deepEqual([hostPublicHash(review),manifest.hostImportsSourceSha256,e.hostImportsSourceSha256,e.reviewedSourceSha256,e.sourceTreeSha256],[ref.binding,sha256(imports),sha256(imports),ref.review,ref.sourceTree]);
	assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);
	const libs=[library,hostDomain,"liblean_bridge_native.so","libleanshared.so"];for(const lib of libs)assert.ok(manifest.files["lib/"+lib]);
	assert.equal(basename(archivePath),stem+".tar.gz");files.clear();
	const record={host,route,tree: ref.sourceTree,receipt: result.receiptSha256,archive,runtime: pkg.runtimeIdentity,binding: ref.binding,document: sha256(api),elaboration: sha256(elab)};
	return {manifest,archivePath,record,manifestSha256: sha256(mr),caller};
}
