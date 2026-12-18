/** @file Reconcile stock C and C++ nested-record deployment against the original checked callers and Lean sites. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nestedCheckedRecordNativeConfiguration as config,nestedCheckedRecordNativeCounts as counts,nestedCheckedRecordNativeReview as review} from "../../tests/helpers/nested-checked-record-native-fixture.mjs";
import {nativeNestedWitness} from "./candidate-native-field-replay.mjs";
import {nestedFieldLean} from "./candidate-nested-fin-field.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";

export const nestedProduct="c601940973e36c37c08b118f29538180f435b2ae",nestedRoutes=["ordinary","reviewed"],nestedHosts=["c","cpp"];
export const nestedTrees={ordinary: "acd81004f1c10efa01e06a66c555f8951e9d50c81b5d8f5ad9a0b62872345327",reviewed: "cde38e5686cd05034daf678fce4c4e6931522b409e7e04153f7d073466e3d2b3"};
const referencePins={ordinary: "c67e8016c502f86f8007e3a0febb71fbf30cdbaeaeb5b0ff3efcbd5949ba2b8d",reviewed: "18ad3efe6641c0221a63593a056e1b85d5be4ecabf93b4122b05031bf4adc805"};
const pkgName="nestedcheckedrecords",hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Select independently verified author/caller semantics, never the previous package's deployment results.
 *
 * @param route - Author route.
 */
export async function nestedReference(route)
{
	assert.ok(nestedRoutes.includes(route));
	const b=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/native-nested-"+route+"-full.json",import.meta.url));
	assert.equal(sha256(b),referencePins[route]);return JSON.parse(b);
}
/**
 * Inspect the closed release and both SDKs; the caller either executes the stock trials or supplies the sealed original observations.
 *
 * @param folder - Independent route build.
 * @param route - Ordinary or reviewed source.
 * @param read - Read original Git inputs from this product.
 * @param visit - Run or replay each genuine downstream caller.
 * @param blobs - Location of physically retained archive bytes.
 */
export async function inspectNestedSdk(folder,route,read,visit,blobs=folder)
{
	const ref=await nestedReference(route),expected=review("full"),configuration=config(route,"full");
	return inspectStockValueSdk(folder,route,visit,blobs,{
		name: pkgName,expected,configuration,tree: nestedTrees[route]
		, module: "NestedCheckedRecords"
		, lean: read("tests/fixtures/onboarding/nested-checked-records/NestedCheckedRecords.lean")
		, source: nestedFieldLean
		, witness: (ir,profile,header)=>{
			assert.equal(hashBindingIr(ir),ref.build.bindingIrSha256);
			const caller=Buffer.from((route==="reviewed"?'#define NESTED_PARAMETER_PREFIX "value"\n':"")+read("tests/fixtures/nested-checked-record-consumers/"+profile+"."+profile).toString());
			const sites=nativeNestedWitness(ir,profile,"full",header.toString(),caller.toString()),old=ref.callers[profile],values=counts[profile].full;
			assert.deepEqual([sha256(caller),sha256(header),sites,values],[old.source,old.header,old.positions,ref.facts.counts[profile]]);
			return {caller,sites,values,stdout: canonicalJson(values),checks: values.checks};
		}
	});
}
/**
 * Bind one author model, its two complete prepared packages and their stock C/C++ executions.
 *
 * @param folder - This author's independent build folder.
 * @param route - Ordinary or reviewed author.
 * @param visit - Run or replay the public clients.
 * @param blobs - Physical archive folder, after second-build deduplication.
 * @param spec - Pinned inputs and the API-specific caller/signature check.
 */
export async function inspectStockValueSdk(folder,route,visit,blobs,spec)
{
	const {name,expected,configuration}=spec;
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,"handoff/package-set-receipt.json"),artifactRoot: join(blobs,"handoff")});
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),nestedHosts);assert.equal(result.archives,2);
	const modelBytes=await readFile(join(folder,"model.json")),model=JSON.parse(modelBytes),ir=model.bindingIr,si=model.sourceIdentity;
	assert.equal(si.sourceTreeSha256,spec.tree);
	assert.equal(modelBytes.toString(),canonicalJson(model));assert.equal(reviewedContractDifference(expected,ir),null);
	assert.equal(hashBindingIr(ir),model.bindingIrSha256);
	assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSource,si.reviewedBindingIr?.source??null],[receipt.source.treeSha256,canonicalJson(configuration),route==="ordinary"?null:canonicalJson(expected)]);
	assert.equal(sha256(spec.lean),spec.source);assert.deepEqual(si.modules.filter(x=>x.module===spec.module).map(x=>x.source.sha256),[spec.source]);
	const rows=[];
	for(const pkg of receipt.packages)
	{
		const profile=pkg.target,c=profile==="c",[a]=pkg.artifacts,stem=name+"-1.0.0-"+profile;
		assert.deepEqual([pkg.name,pkg.version,pkg.ecosystem,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,a.path],[name,"1.0.0",profile,"native-library-v1","component","embedded",[],1,"archives/"+stem+".tar.gz"]);
		const archive=await readFile(join(blobs,"handoff",a.path)),files=readClosedPackageTarGz(archive,{root: stem});
		const raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw),share="share/lean-bridge/";
		assert.deepEqual([m.name,m.version,m.ecosystem,m.glibcMinimumVersion,m.bindingIrSha256,m.runtimeIdentity],[pkg.name,pkg.version,profile,"2.38",model.bindingIrSha256,pkg.runtimeIdentity]);
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
		for(const [p,id] of Object.entries(m.files))
		{const b=files.get(p);assert.deepEqual({bytes: b.length,sha256: sha256(b)},id,p);}
		assert.deepEqual(files.get(share+"component/model.json"),modelBytes);assert.deepEqual(JSON.parse(files.get(share+"component/binding-ir.json")),ir);
		assert.equal(sha256(files.get(share+"runtime.json")),pkg.runtimeIdentity);
		const header=files.get(spec.header?.(profile)??(c?"include/detail/"+name+"_gmp.h":"include/"+name+".hpp"));
		const {caller,sites,values,stdout,checks}=spec.witness(ir,profile,header);
		const loaded=Object.keys(m.files).filter(p=>/^lib\/libcomponent_[0-9a-f]{20}\.so$/u.test(p));assert.equal(loaded.length,1);
		const abi=spec.abi??name,libraries=[basename(loaded[0]),"lib"+abi+".so","liblean_bridge_native.so","libleanshared.so",...c?["lib"+abi+"_gmp.so","libgmp.so.10"]:[]].sort();
		const selected=Object.fromEntries(libraries.map(n=>[n,m.files["lib/"+n].sha256]));
		const row={profile,path: route==="ordinary"?"ordinary-source":"reviewed-ir",archive: a,receipt: result.receiptSha256,tree: si.sourceTreeSha256,model: sha256(modelBytes),caller: sha256(caller),header: sha256(header),binding: model.bindingIrSha256,runtime: pkg.runtimeIdentity,manifest: sha256(raw),libraries,sites,checks,stdout: sha256(stdout)};
		files.clear();const trial=await visit({row,archive,caller,values,stdout,selected});if(spec.checkControls)await spec.checkControls(row,trial);
		checkValueTrial(trial,row,name,selected);rows.push({row,trial});
	}
	return rows;
}
/**
 * Count only the five original public signatures exercised once for each host and author route.
 *
 * @param all - Four independently inspected package observations.
 */
export async function nestedDeploymentPositions(all)
{
	assert.equal(all.length,4);assert.equal(new Set(all.map(r=>r.archive.sha256)).size,4);const ids=[];
	for(const route of nestedRoutes)
	{
		const path=route==="ordinary"?"ordinary-source":"reviewed-ir",rows=all.filter(r=>r.path===path),ref=await nestedReference(route);
		assert.deepEqual(rows.map(r=>r.profile).sort(),nestedHosts);
		for(const key of ["receipt","model","tree","binding"])assert.equal(new Set(rows.map(r=>r[key])).size,1);
		for(const r of rows)
		{
			const old=ref.callers[r.profile],vals=ref.facts.counts[r.profile];
			assert.deepEqual([r.caller,r.header,r.sites,r.binding,r.checks,r.stdout],[old.source,old.header,old.positions,ref.build.bindingIrSha256,vals.checks,sha256(canonicalJson(vals))]);
			for(const v of [r.tree,r.model,r.archive.sha256,r.runtime,r.receipt,r.manifest])hex(v);
			assert.equal(r.tree,nestedTrees[route]);assert.equal(r.archive.path,"archives/nestedcheckedrecords-1.0.0-"+r.profile+".tar.gz");
			for(const s of r.sites)
			{const [shape,position]=s.split("/");ids.push([r.profile,shape,r.path,position].join("/"));}
		}
	}
	assert.equal(new Set(ids).size,20);return ids.sort();
}
