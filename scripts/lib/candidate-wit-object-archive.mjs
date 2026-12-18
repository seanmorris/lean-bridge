/** @file Independently reconstruct the original shipped bytes for both WIT object profiles. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";

/**
 * Reassemble the tar with the frozen archive format and compare the compressed bytes.
 *
 * @param suite - Frozen Workshop IO (meters) or object task (exchange) profile.
 * @param area - Exact verified handoff directory.
 * @param route - Independent ordinary, reviewed or peer selection.
 * @param author - Validated source tree and archive receipt observations.
 * @param hashes - Hashes of the WIT domain inputs read from the frozen candidate commit.
 */
export async function reprojectWitObject(suite,area,route,author,hashes)
{
	assert.ok(["meters","exchange"].includes(suite));
	const exchange=suite==="exchange";
	assert.ok((exchange?["ordinary","reviewed"]:["ordinary","reviewed","peer"]).includes(route));
	const profile=exchange?"native-wit-object-task-v1":"native-wit-object-io-v1";
	const inputs=exchange?["objects","callbacks","application"]:["objects","application"];
	const name=route==="peer"?"gauge":"workshop",receiptName="package-set-receipt.json";
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(area,receiptName)});
	const [pkg]=receipt.packages,[a]=pkg.artifacts,row=author.rows[route];
	assert.deepEqual([receipt.packages.length,pkg.artifacts.length,pkg.name,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],
		[1,1,name,"component",profile,"embedded",[]]);
	assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,a.sha256,a.path],
		[row.receipt,row.tree,row.archive,"archives/"+name+"-1.0.0-wit-wasi.tar.gz"]);
	const bytes=await readFile(join(area,a.path)),root=basename(a.path,".tar.gz"),members=readClosedPackageTarGz(bytes,{root,maxInput: 72*1024**2,maxBytes: 256*1024**2});
	const meta=JSON.parse(members.get("lean-bridge-package.json"));
	const domainId=sha256(canonicalJson({runtimeIdentity: pkg.runtimeIdentity,owner: "wit-wasi",hashes}));
	const hostDomain="liblb_wit_wasi_host_domain_"+domainId+".so";
	assert.equal(meta.hostDomain,hostDomain);
	assert.ok(members.has("lib/"+hostDomain));
	assert.deepEqual([meta.profile,meta.name,meta.command,meta.inputs,meta.runtimeIdentity,meta.bindingIrSha256],
		[pkg.profile,name,"bin/"+name+"-run",inputs,pkg.runtimeIdentity,receipt.profiles[0].bindingIrSha256]);
	assert.deepEqual([...members.keys()].sort(),[...Object.keys(meta.files),"lean-bridge-package.json"].sort());
	for(const [n,v] of Object.entries(meta.files))
	{
		const data=members.get(n);assert.deepEqual({bytes: data.length,sha256: sha256(data)},v);
	}
	const review="share/lean-bridge/reviewed.binding-ir.json";
	if(exchange)assert.equal(sha256(members.get("share/lean-bridge/binding-ir.json")),author.historical.review);
	if(route==="reviewed")assert.equal(sha256(members.get(review)),exchange?author.historical.review:author.historicalReview.sha256);
	else assert.equal(members.has(review),false);
	const packed=createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: [...members].map(([n,data])=>({path: root+"/"+n,bytes: data,mode: n.startsWith("bin/")?0o755:0o644}))});
	assert.equal(sha256(packed),a.sha256);
	return {archive: a.sha256,receipt: result.receiptSha256,members: members.size,inner: sha256(members.get("lean-bridge-package.json")),runtime: pkg.runtimeIdentity,hostDomain,domainLibrary: sha256(members.get("lib/"+hostDomain)),api: meta.bindingIrSha256,tree: row.tree};
}
