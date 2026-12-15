/** @file Bind the independent native clients to both stock SDK interfaces and to the exact original uploader. */
import assert from "node:assert/strict";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {stockSubtypePositions,checkStockSubtypeObservations} from "./successor-subtype-upload.mjs";
import {nativeSubtypeControl,repairedNativeSubtypeInputs,repairedNativeSubtypeCalls} from "./repaired-native-subtype-controls.mjs";
import {checkStockSubtype} from "./successor-native-subtype.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
const hash=v=>sha256(canonicalJson(v)),hosts=["c","cpp"],routes=["ordinary","reviewed"];
/**
 * Validate the installed delivery against the native Subtype producer.
 *
 * @param current - Producer record for the current release.
 * @param r - Installation evidence for the selected release.
 */
export async function checkNativeSubtypeDelivery(current,r)
{
	const old=await nativeSubtypeControl(),repair=current.candidate===workshopPackageProduct;
	const ids=stockSubtypePositions(old);
	if(repair)
	{
		assert.deepEqual([current.scope,current.verifier,current.hosted.attempt],["repaired-stock-c-family-callback-subtypes","e4ecf5a8fa7704b0bc707603bd052027c7bd557f",1]);
		for(const k of ["run","job"])assert.ok(Number.isSafeInteger(current.hosted[k])&&current.hosted[k]>0&&current.hosted[k]!==old.hosted[k]);
		repairedNativeSubtypeInputs(old,{product: current.candidate,...current});assert.deepEqual(checkStockSubtypeObservations(current),ids);
		for(const t of current.trials)for(const route of routes)repairedNativeSubtypeCalls(old,t.pass,route,t.packs[route],current.observations[t.pass].traces[route]);
	}else assert.deepEqual(current,old);
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.log,r.image,r.compilers],["independent-c-cpp-callback-subtype-installations",current.candidate,hash(current),current.hosted,current.log,nativeUnitImage,stockNativeCompilers]);
	assert.deepEqual(r.rows.map(x=>[x.route,x.profile]),routes.flatMap(route=>hosts.map(h=>[route,h])));
	for(const {route,profile: h,upload,row,trial} of r.rows)
	{
		const p=current.trials[0].packs[route],f=p.packs[h];assert.deepEqual(upload,current.hosted.uploads["first-"+route]);
		assert.deepEqual(row,{
			profile: h
			, path: route
			, callbackSubtype: true
			, archive: f.archive
			, caller: f.caller
			, receipt: p.receipt
			, manifest: f.manifest
			, binding: p.binding
			, runtime: p.runtime
			, checks: f.checks
			, libraries: Object.keys(f.libraries).sort()
			, stdout: sha256("callback-subtype-native-ok:"+f.checks+"\n")});
		checkStockSubtype(trial,row,f.libraries);
		for(const pass of ["first","second"])for(const k of ["archive","caller","receipt","manifest","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(trial[k],current.observations[pass].traces[route][h][k]);
	}
	return ids;
}
const subtypeRun={run: 49075855743,job: 150959595889,log: "978ba7009649ddce5f332675c3b37ef1350e663c1cc450dbb1087fac20deed95",uploads: "36765b8823e457a374aa1d89fd82a9b3196197c05bc8fe7989d73019c616ef8a"};
/**
 * Check native callback Subtype coverage across the two releases.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param current - Producer record for the current release.
 * @param repaired - Installation receipt for the repaired release.
 * @param existing - Positions already credited to other installations.
 */
export async function qualifyNativeCallbackSubtypes(control,current,repaired,existing)
{
	const h=await nativeSubtypeControl();assert.equal(current.candidate,workshopPackageProduct);
	assert.deepEqual([current.hosted.run,current.hosted.job,current.log,hash(current.hosted.uploads)],[subtypeRun.run,subtypeRun.job,subtypeRun.log,subtypeRun.uploads]);
	const before=await checkNativeSubtypeDelivery(h,control),now=await checkNativeSubtypeDelivery(current,repaired);assert.deepEqual(now,before);assert.equal(now.length,8);
	assert.deepEqual([control.clientPath,repaired.clientPath],["fixed-in-private-tmpfs","fixed-in-private-tmpfs"]);
	for(const [i,r] of repaired.rows.entries())
	{
		const earlier=control.rows[i];
		assert.equal(r.trial.clientBuildDirectory,"/tmp/callback-sdk-repro/app");
		// The sources, compiler and internal directory are identical, but the filesystems are independent.
		// Compare every observation, including both downstream executable hashes.
		assert.deepEqual([r.profile,r.route,r.row,r.trial],[earlier.profile,earlier.route,earlier.row,earlier.trial]);
	}
	for(const id of now)assert.ok(!existing.has(id),"already credited: "+id);return now;
}

/**
 * Authenticate the native Subtype receipts and return installed positions.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedNativeCallbackSubtypes(bytes,existing)
{
	const read=async(name,digest)=>{const raw=await bytes("native-callback-subtype-"+name+".json");assert.equal(sha256(raw),digest);return JSON.parse(raw);};
	const producer=await read("producer","22ac8fb930106230f34c74a704b3c98331abf486b7ce6bbcc7d71ce2f2a62876");
	const control=await read("fixed-control","f40d59a3c39cf8cd74af4173eda1399c3b6f595849d7feaf337b3c95f9a54b01");
	const repaired=await read("fixed-installs","15cc61a0bec488bc5b6942b6dd763a2fae98f792df761e4dfdb5b247139e00fb");
	const ids=await qualifyNativeCallbackSubtypes(control,producer,repaired,existing);
	// Additional genuinely random consumer paths exercise relocation separately from the reproducibility check.
	const prior=await read("install-control","6fe729046487560a815d3b5f8830c58d48fa27a1cd0362055de1f151ba01be27");
	const fresh=await read("installs","12b2190a3e10cf317f89d3875d9525978e9bc07bb7e0da8576ab7f34cdccf217");
	for(const [source,release] of [[await nativeSubtypeControl(),prior],[producer,fresh]])
	{
		assert.ok(!Object.hasOwn(release,"clientPath"));assert.deepEqual(await checkNativeSubtypeDelivery(source,release),ids);
	}return ids;
}
