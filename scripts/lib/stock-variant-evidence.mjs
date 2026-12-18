/** @file The packet's current field is a variant on both C profiles and C++; two build systems are not extra positions. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkVariantCapture,originalVariantBuilds} from "./repaired-variant-builds.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Check installed C and C++ variant clients against their original controls.
 *
 * @param old - Original package record for the same author routes.
 * @param p - Authenticated package producer.
 * @param r - Recorded evidence for the selected release.
 */
export function checkStockVariantInstalls(old,p,r)
{
	if(p.product!==workshopPackageProduct)assert.deepEqual(p,old);else
	{
		const {product,harness,verifier,hashes,roots,rows,captures}=p;
		assert.deepEqual([p.scope,harness,verifier,p.hosted.run,p.hosted.job,p.hosted.attempt],["repaired-installed-native-variant-fields",product,"27d1c3a9386a63c79c5f21fd81c65b3da9d631e6",49081199922,150976405104,1]);
		assert.equal(p.comparison,hash({product,harness,verifier,hashes,roots,rows,captures}));assert.deepEqual(rows,old.rows);assert.deepEqual(p.positions,old.positions);
		assert.equal(roots.length,4);assert.equal(new Set(roots).size,4);assert.ok(roots.every(v=>!old.roots.includes(v)));roots.forEach(hex);
		assert.equal(captures.length,12);const seen=new Set();let i=0;
		for(const pass of ["first","second"])
		{assert.deepEqual(Object.keys(p.deployments[pass]).sort(),Object.keys(old.deployments[pass]).sort());
			for(const row of rows)
			{checkVariantCapture(pass,row,captures[i++],seen);hex(p.deployments[pass][row.group+"/"+row.path]);}
			for(const host of ["c","cpp"])
			{hex(p.taps[pass][host]);hex(p.reports[pass][host]);}
		}assert.equal(seen.size,24);
	}
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.image,r.compilers],["independently-installed-native-variants",p.product,hash(p),p.hosted,nativeUnitImage,stockNativeCompilers]);
	assert.equal(r.records.length,6);
	for(const [i,v] of r.records.entries())
	{
		const row=p.rows[i],{host,group,route,runs,deployment}=v;
		assert.deepEqual([host,group,route,v.receipt,v.archive,v.source],[row.host,row.group,row.path,row.receipt,row.archive,row.caller]);hex(v.manifest);
		assert.equal(runs.length,2);assert.deepEqual(runs[0],runs[1]);const {loadedLibraries,...counts}=runs[0];assert.deepEqual(counts,row.counts);
		const names=loadedLibraries.map(lib=>lib.path),components=names.filter(n=>/^lib\/libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(components.length,1);
		assert.deepEqual(names,[...components,"lib/liblean_bridge_native.so","lib/libleanshared.so","lib/libvariants.so",...group==="gmp"?["lib/libvariants_gmp.so","lib/libgmp.so.10"]:[]].sort());
		for(const lib of loadedLibraries)
		{hex(lib.sha256);assert.ok(Number.isSafeInteger(lib.bytes)&&lib.bytes>0);}
		assert.deepEqual(Object.keys(deployment.binaries).sort(),["variant-config","variant-pkg"]);Object.values(deployment.binaries).forEach(hex);
		assert.equal(v.executableSha256,deployment.binaries["variant-pkg"]);assert.deepEqual(Object.keys(deployment.stages).sort(),["installed","moved","reoccupied"]);
		for(const [stage,methods] of Object.entries(deployment.stages))
		{
			const base=stage==="installed"?"variants-1.0.0-"+host:"moved sdk";
			const providers=Object.fromEntries(loadedLibraries.map(lib=>[lib.path.slice(4),{file: base+"/"+lib.path,sha256: lib.sha256}]));
			const expected={providers,run: runs[0]};assert.deepEqual(methods,{"variant-config": expected,"variant-pkg": expected});
		}
	}return old.positions;
}
/**
 * Compare variants across independent releases and relocated applications.
 *
 * @param old - Original package record for the same author routes.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 * @param repaired - Repaired release and application evidence.
 * @param existing - Positions already credited to other installations.
 */
export function qualifyVariantReleases(old,control,producer,repaired,existing)
{
	assert.equal(hash(control),"c7014f28f6957db8ebca7d6e05610fc53c38128eddd51c11d1d5922361bf01e5");
	assert.equal(producer.product,workshopPackageProduct);
	assert.deepEqual(producer.hosted,{
		run: 49081199922
		, job: 150976405104
		, attempt: 1
		, upload: 16662348052
		, bytes: 317792801
		, digest: "sha256:28648fcea1739f00b774f21892db888742ad2b106fbaceaaefa1eab58d0c8150"
		, log: "2a6264394f2e0e32bc4c2d22a204659aaf9defaf3c08880b6c69334b2b9f456e"});
	const before=checkStockVariantInstalls(old,old,control),ids=checkStockVariantInstalls(old,producer,repaired);
	assert.deepEqual(ids,before);
	for(const [i,r] of repaired.records.entries())
	{
		const {deployment}=r,{deployment: other}=control.records[i];
		const facts=withoutEvidenceFields(r,"deployment","executableSha256"),prior=withoutEvidenceFields(control.records[i],"deployment","executableSha256");
		// The independently linked downstream executable may embed its own build path. It must not be relinked during the move.
		assert.deepEqual(facts,prior);assert.deepEqual(deployment.stages,other.stages);
	}
	assert.equal(new Set(ids).size,4);for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Read the variant receipts and collect installed field positions.
 *
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedStockVariantFields(bytes,existing)
{
	const read=async(name,digest)=>{const raw=await bytes("native-variant-stock-"+name+".json");assert.equal(sha256(raw),digest);return JSON.parse(raw);};
	return qualifyVariantReleases(await originalVariantBuilds(),
		await read("install-control","c7014f28f6957db8ebca7d6e05610fc53c38128eddd51c11d1d5922361bf01e5"),
		await read("producer","675bcd62dab0ce294ecac44318f75768b2422ef77a27a3d855be05b6d5dd0db5"),
		await read("installs","31fab34113c144eba75ca809057faec3d20b175c27742965be5b55f8569411da"),existing);
}
