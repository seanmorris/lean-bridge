/** @file Authenticate the recursive native SDKs and their unchanged public callers before crediting deployment. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {recursiveCFamilySources} from "./candidate-native-recursive-build.mjs";
import {aliasPositions} from "./candidate-nested-alias.mjs";
import {portableRecursiveContract,recursivePortableReview} from "./candidate-portable-recursive.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";

export const recursiveSdkProduct="c601940973e36c37c08b118f29538180f435b2ae",recursiveSdkSuite="recursive-native-sdk";
export const recursiveRoutes=["ordinary-source","reviewed-ir"];
const hosts=["c","cpp"];
/** Read the authenticated historical callers, author identities and behavior, not the old relocation verdict. */
export async function recursiveSdkFixture()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/native-recursive.json",import.meta.url));
	assert.equal(sha256(raw),"efcbfb419517763acfa5b8873849896cc82ded278f66ecf5b7e6441ac15ecdfc");
	const old=JSON.parse(raw),sources=await recursiveCFamilySources(),review=nativeRecursiveCallableReviewedIr();
	assert.equal(sha256(canonicalJson(review)),recursivePortableReview);
	assert.deepEqual(old.rows.map(x=>[x.path,x.profile]),recursiveRoutes.flatMap(r=>hosts.map(h=>[r,h])));
	for(const row of old.rows)
	{
		assert.equal(sha256(sources[row.profile]),row.source);assert.deepEqual(portableRecursiveContract(review),row.contract);
	}
	return {old,sources};
}
/**
 * Check the real archives, including their embedded model, actual public headers, runtime and every library.
 *
 * @param hand - One package receipt and its author-side model.
 * @param blobs - Original SDK archives; the reproducible second set may reuse verified identical bytes on replay.
 * @param route - Ordinary Lean or independently reviewed IR.
 * @param fixture - Previously authenticated caller/contract identities.
 * @param visit - Run a downstream consumer, or recheck its recorded observations.
 */
export async function inspectRecursiveSdk(hand,blobs,route,fixture,visit)
{
	assert.ok(recursiveRoutes.includes(route));const {old,sources}=fixture;
	const model=await readFile(join(hand,"model.json")),m=JSON.parse(model),contract=portableRecursiveContract(m.bindingIr);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(hand,"package-set-receipt.json"),artifactRoot: blobs});
	assert.equal(result.archives,2);assert.deepEqual(receipt.packages.map(p=>p.target),hosts);
	assert.deepEqual([m.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256],[old.trees[route],old.trees[route]]);
	assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
	if(route==="reviewed-ir")assert.equal(sha256(m.sourceIdentity.reviewedBindingIr.source),recursivePortableReview);
	const rows=[];
	for(const pkg of receipt.packages)
	{
		const h=pkg.target,prior=old.rows.find(r=>r.path===route&&r.profile===h),[a]=pkg.artifacts;
		assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,a.path],
			["structured","1.0.0",h,"component","native-library-v1","embedded",[],1,prior.archive.path]);
		assert.deepEqual([sha256(model),m.bindingIrSha256,hashBindingIr(m.bindingIr),contract],[prior.model,prior.binding,prior.binding,prior.contract]);
		const archive=await readFile(join(blobs,a.path)),files=readClosedPackageTarGz(archive,{root: basename(a.path,".tar.gz")});
		assert.equal(sha256(archive),a.sha256);const manifest=files.get("lean-bridge-package.json"),p=JSON.parse(manifest);
		assert.deepEqual([p.name,p.version,p.ecosystem,p.bindingIrSha256,p.runtimeIdentity,p.glibcMinimumVersion,p.cmakeTarget,p.pkgConfig],
			["structured","1.0.0",h,prior.binding,pkg.runtimeIdentity,"2.38","LeanBridge::structured","structured"]);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(p.files),"lean-bridge-package.json"].sort());
		for(const [k,id] of Object.entries(p.files))
		{
			const b=files.get(k);assert.deepEqual({bytes: b.length,sha256: sha256(b)},id);
		}
		const base="share/lean-bridge/";assert.deepEqual(files.get(base+"component/model.json"),model);
		assert.deepEqual(JSON.parse(files.get(base+"component/binding-ir.json")),m.bindingIr);
		assert.equal(sha256(files.get(base+"runtime.json")),p.runtimeIdentity);
		assert.equal(sha256(files.get("include/structured."+(h==="c"?"h":"hpp"))),prior.header);
		const libraries=Object.keys(p.files).filter(k=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)).map(k=>basename(k)).sort();
		const required=Object.keys(prior.libraries).filter(n=>h==="c"||!["libgmp.so.10","libstructured_gmp.so"].includes(n)).sort();
		assert.deepEqual(libraries,required);const selected={};
		for(const name of libraries)
		{
			assert.equal(files.get("lib/"+name).readUInt32BE(0),0x7f454c46);selected[name]=p.files["lib/"+name].sha256;
		}
		files.clear();const positions=[...contract.recursive.map(k=>[h,"recursive",route,k].join("/")),...aliasPositions.map(k=>[h,"alias",route,k].join("/"))].sort();
		const row={
			path: route,profile: h,checks: prior.checks,stdout: prior.stdout
			, caller: prior.source,header: prior.header,model: prior.model
			, binding: prior.binding,tree: prior.tree
			, runtime: pkg.runtimeIdentity
			, receipt: result.receiptSha256
			, archive: a
			, manifest: sha256(manifest)
			, libraries
			, positions
			, selected};
		const trial=await visit(row,archive,sources[h]);checkValueTrial(trial,row,recursiveSdkSuite,selected);rows.push(row);
	}
	return rows;
}
