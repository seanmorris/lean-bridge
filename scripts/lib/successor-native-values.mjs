/** @file Authenticate original public C/C++ value callers against the two independent archive builds. */
import assert from "node:assert/strict";
import {readFile,realpath} from "node:fs/promises";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nativeCompoundConsumer} from "../../tests/helpers/native-compound-consumers.mjs";
import {nativeCollectionConsumer} from "../../tests/helpers/native-collection-consumers.mjs";
import {nativeCollectionExecution,nativeCollectionFields,nativeCollectionsTitle} from "./candidate-native-collection.mjs";
import {cFamilyPositionFacts} from "./candidate-c-family-positions.mjs";
import {cRoutes,nativeCorpusSuites} from "./candidate-c-family-corpus.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {callbackSdkFailures} from "./candidate-callback-sdk-verdict.mjs";

export const valuesProduct="c601940973e36c37c08b118f29538180f435b2ae";
const refs={
	collections: ["native-collections","7fc379c2d5005c8fe0a98c7536f7bead9c9c71de395856a64ffdce2441c99c42",nativeCollectionsTitle]
	, compounds: ["c-family-native-compounds","b9a724ce5e51f143c668f00ee1d16348c7dafb923bc14537cb61dc6050ab2c0f",nativeCorpusSuites["native-compounds"][3]]
};
/**
 * Read the four pinned route/profile baselines for a suite.
 *
 * @param suite - Collections or compounds.
 */
export async function nativeValueReference(suite)
{
	assert.ok(Object.hasOwn(refs,suite));const [name,pin,title]=refs[suite];
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));assert.equal(sha256(raw),pin);
	return {...JSON.parse(raw),title};
}
/**
 * Check both the observed counts and the real directory for every reported library.
 *
 * @param stdout - Actual caller output.
 * @param sdk - Expected SDK at this stage.
 * @param names - Expected library filenames.
 * @param summary - Pinned first line containing all four operation counts.
 */
export async function collectionOutput(stdout,sdk,names,summary)
{
	assert.ok(stdout.endsWith("\n"));const [first,...lines]=stdout.slice(0,-1).split("\n");assert.equal(first,summary);
	const files=await Promise.all(lines.map(async line=>{
		assert.ok(line.startsWith("library:/"));const path=await realpath(line.slice(8));
		assert.equal(path,join(sdk,"lib",basename(path)),"Caller used a foreign library");return basename(path);
	}));
	assert.deepEqual(files.sort(),names.toSorted());return first+"\n";
}
/**
 * Validate one entire build before handing archive bytes to a downstream compiler or accepting a hosted replay.
 *
 * @param root - One original build's evidence.
 * @param suite - Collections or compounds.
 * @param ref - Authenticated original fixture facts.
 * @param visit - Run the stock callers or return the exact hosted observation.
 * @param blobs - Archive root; may point to the verified first pass after deduplication.
 */
export async function inspectValueBuild(root,suite,ref,visit,blobs=root)
{
	checkCorpusTap(await readFile(join(root,"run.tap"),"utf8"),ref.title);
	const {schemaVersion,reports}=JSON.parse(await readFile(join(root,"report.json")));assert.equal(schemaVersion,1);
	const hosts=["c","cpp"],keys=cRoutes.flatMap(path=>hosts.map(h=>[path,h]));
	assert.deepEqual(reports.map(r=>[r.path,r.profile]),keys);assert.deepEqual(ref.rows.map(r=>[r.path,r.profile]),keys);
	const rows=[];
	for(const route of cRoutes)
	{
		const dir=join(root,route),hand=join(dir,"handoff"),artifactRoot=join(blobs,route,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(hand,"package-set-receipt.json"),artifactRoot});
		assert.deepEqual(receipt.packages.map(p=>p.target),hosts);assert.equal(result.archives,2);
		const model=await readFile(join(dir,"model.json")),m=JSON.parse(model),cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json")));
		assert.equal(hashBindingIr(m.bindingIr),m.bindingIrSha256);assert.equal(m.sourceIdentity.sourceTreeSha256,receipt.source.treeSha256);
		assert.deepEqual(Object.keys(cfg.targets).sort(),hosts);assert.equal(Boolean(m.sourceIdentity.reviewedBindingIr),route==="reviewed-ir");
		if(route==="reviewed-ir")assert.equal(sha256(await readFile(join(dir,"reviewed.binding-ir.json"))),m.sourceIdentity.reviewedBindingIr.sourceSha256);
		else assert.ok(cfg.exports.length);
		for(const profile of hosts)
		{
			const index=keys.findIndex(([p,h])=>p===route&&h===profile),old=ref.rows[index],r=reports[index],pkg=receipt.packages.find(p=>p.target===profile);
			const caller=await (suite==="collections"?nativeCollectionConsumer:nativeCompoundConsumer)(profile);
			assert.deepEqual([sha256(caller),r.consumerSha256,r.modelSha256,sha256(model),r.sourceTreeSha256,r.bindingIrSha256],
				[old.caller,old.caller,old.model,old.model,old.sourceTree,old.binding]);
			assert.deepEqual([r.sourceRemovedBeforeInstallation,r.offlineInstall,r.receiptSha256,m.bindingIrSha256,m.sourceIdentity.sourceTreeSha256],[true,true,result.receiptSha256,old.binding,old.sourceTree]);
			assert.deepEqual(r.packages,[pkg]);const [a]=pkg.artifacts;
			assert.deepEqual([pkg.artifacts.length,pkg.target,pkg.name,pkg.version,pkg.profile,pkg.role,pkg.runtimeDelivery,a.path],[1,profile,suite,"1.0.0","native-library-v1","component","embedded",old.archive.path]);
			const archive=await readFile(join(artifactRoot,a.path));const files=readClosedPackageTarGz(archive,{root: basename(a.path,".tar.gz")});
			const raw=files.get("lean-bridge-package.json"),manifest=JSON.parse(raw);
			assert.deepEqual([manifest.name,manifest.ecosystem,manifest.bindingIrSha256,manifest.runtimeIdentity],[suite,profile,old.binding,pkg.runtimeIdentity]);
			assert.deepEqual([...files.keys()].sort(),[...Object.keys(manifest.files),"lean-bridge-package.json"].sort());
			for(const [path,f] of Object.entries(manifest.files))
			{const bytes=files.get(path);assert.deepEqual({bytes: bytes.length,sha256: sha256(bytes)},f);}
			assert.equal(sha256(files.get("include/"+suite+(profile==="cpp"?".hpp":".h"))),old.header);
			assert.deepEqual(files.get("share/lean-bridge/component/model.json"),model);files.clear();
			let libraries,checks,stdout,positions,normalize;
			if(suite==="collections")
			{
				const facts=nativeCollectionExecution(r,caller),{loadedLibraries,...counts}=facts.executed,{loadedLibraries: prior,...expected}=old.executed;
				assert.deepEqual(counts,expected);assert.deepEqual([facts.header,facts.dependency,r.installedFiles],[old.header,old.dependency,manifest.files]);
				libraries=loadedLibraries.map(x=>basename(x.path));assert.deepEqual(libraries,prior.map(x=>basename(x.path)));
				const fields=nativeCollectionFields(m.bindingIr,profile,caller);assert.deepEqual(fields,old.fields);
				positions=fields.map(shape=>[profile,shape,route,"field"].join("/"));
				checks=counts.checks;const first="collection-ok:"+[checks,counts.calls,counts.rejected,counts.allocationFailures].join(":");
				stdout=sha256(first+"\n");normalize=(output,sdk)=>collectionOutput(output,sdk,libraries,first);
			}
			else
			{
				assert.equal(r.compilerFreePath,true);assert.ok(r.faultChecks.native>0 && r.faultChecks.gmp>0);
				checks=r.checks;assert.equal(checks,old.checks);stdout=sha256("compound-ok:"+checks+"\n");assert.equal(stdout,old.stdout);
				libraries=old.libraries;const scope=cFamilyPositionFacts(suite,m.bindingIr,profile,caller);assert.deepEqual(scope,ref.scopes[profile]);
				positions=scope.flatMap(f=>f.positions.map(p=>[profile,f.shape,route,p].join("/")));
			}
			const row={profile,path: route,checks,stdout,libraries,positions: positions.sort(),archive: a,receipt: result.receiptSha256,manifest: sha256(raw),header: old.header,caller: old.caller,source: old.sourceTree,binding: old.binding,model: old.model,runtime: pkg.runtimeIdentity};
			const selected=Object.fromEntries(libraries.map(n=>[n,manifest.files["lib/"+n].sha256]));
			const trial=await visit({row,archive,caller,normalize,selected});checkValueTrial(trial,row,suite,selected);rows.push(row);
		}
	}
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,4);return rows;
}
/**
 * Require both delivery mechanisms to select the same files even with the original prefix reoccupied.
 *
 * @param trial - Real tool observations.
 * @param row - Authenticated source and archive identities.
 * @param suite - Name in failure diagnostics.
 * @param selected - Expected hashes from the closed SDK.
 */
export function checkValueTrial(trial,row,suite,selected)
{
	assert.deepEqual(callbackSdkFailures(trial,row,suite),[]);
	assert.deepEqual(trial.reoccupied,trial.relocated);
	const providers=sdk=>Object.fromEntries(row.libraries.map(name=>[name,sdk+"/lib/"+name]));
	assert.deepEqual(trial.buildTree.providers,providers("installed sdk"));
	assert.deepEqual(Object.keys(trial.binaries).sort(),["config","pkg"]);
	for(const method of ["pkg","config"])
	{
		assert.match(trial.binaries[method],/^[a-f0-9]{64}$/u);
		for(const stage of ["installed","relocated","reoccupied"])
		{
			const o=trial[stage][method];assert.deepEqual(o.selected,selected);
			assert.deepEqual(o.providers,providers(stage==="installed"?"installed sdk":"moved sdk"));
			assert.deepEqual(o.search.map(s=>s.paths),[["$ORIGIN/../lib"]]);
		}
	}
}
