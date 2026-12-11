/** @file Bind iterator lifecycle observations to every byte in the two authentic releases. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {checkDialsProtocols,dialsSites} from "./candidate-dials.mjs";

/**
 * Compare both receipt originals to the retained archive. The hosted verdict has already
 * checked all lifecycle outcomes and requires the occupied and moved observations to agree.
 *
 * @param options - Verified author inputs, upstream producer rows and actual consumer observations.
 * @param options.folder - Original uploads for both builds of one target.
 * @param options.target - C, C++ or WIT/WASI package target.
 * @param options.route - Ordinary source or independently reviewed IR.
 * @param options.ref - Archive, receipt and interface identities from the producer.
 * @param options.observation - Public caller and loader records from this route.
 * @param options.tree - Expected tree of the original, unchanged fixture source.
 * @param options.review - Hash of the independently archived reviewed interface.
 */
export async function checkIteratorHandoff({folder,target,route,ref,observation,tree,review})
{
	const handoff=p=>join(folder,p,route),first=handoff("first"),receiptName="package-set-receipt.json";
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(first,receiptName)});
	for(const f of [receiptName,receiptName+".sha256"])assert.deepEqual(await readFile(join(first,f)),await readFile(join(handoff("second"),f)));
	const [pkg]=receipt.packages,[a]=pkg.artifacts,stem="dials-1.0.0-"+target,wit=target==="wit-wasi",profile="native-"+(wit?"wit":target)+"-io-v1";
	assert.deepEqual([receipt.packages.length,receipt.profiles.length,pkg.target,pkg.profile,pkg.version,pkg.requires,pkg.runtimeDelivery,pkg.artifacts.length,a.path],
		[1,1,target,profile,"1.0.0",[],"embedded",1,"archives/"+stem+".tar.gz"]);
	assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,ref.tree,a.sha256,receipt.profiles[0].bindingIrSha256],[ref.receipt,tree,tree,ref.archive,ref.binding]);
	const members=readClosedPackageTarGz(await readFile(join(first,a.path)),{root: stem});
	const raw=members.get("lean-bridge-package.json"),manifest=JSON.parse(raw),meta="share/lean-bridge/",ir=JSON.parse(members.get(meta+"binding-ir.json")),compiler=JSON.parse(members.get(meta+"elaboration.json"));
	assert.deepEqual([...members.keys()].sort(),["lean-bridge-package.json",...Object.keys(manifest.files)].sort());
	for(const [k,v] of Object.entries(manifest.files))
	{
		const bytes=members.get(k);assert.deepEqual(v,{bytes: bytes.length,sha256: sha256(bytes)});
	}
	assert.deepEqual([sha256(raw),manifest.name,manifest.profile,manifest.runtimeIdentity,hashBindingIr(ir),manifest.bindingIrSha256],[observation.manifest,"dials",profile,pkg.runtimeIdentity,ref.binding,ref.binding]);
	assert.deepEqual([compiler.sourceTreeSha256,compiler.reviewedSourceSha256??null],[tree,route==="reviewed"?review:null]);
	checkDialsProtocols(dialsSites(ir,target));
	const stages=wit?[observation.initial,observation.occupied,observation.relocated,observation.relinked]:[observation.buildTree,...["installed","relocated","occupied"].flatMap(s=>Object.values(observation[s]))];
	for(const stage of stages)for(const [name,h] of Object.entries(stage.selected))assert.equal(h,manifest.files[name]?.sha256);
	if(wit)
	{
		assert.equal(sha256(members.get("component/dials.wasm")),observation.component);
		assert.equal(members.has(meta+"reviewed.binding-ir.json"),route==="reviewed");
		if(route==="reviewed")assert.equal(sha256(members.get(meta+"reviewed.binding-ir.json")),review);
	}
	members.clear();
	return {target,route,archive: a,receipt: ref.receipt,tree,binding: ref.binding,runtime: pkg.runtimeIdentity,manifest: observation.manifest,caller: observation.caller,providers: stages[0].selected};
}
