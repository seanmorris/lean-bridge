/** The packet's current field is a variant on both C profiles and C++; two build systems are not extra positions. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkVariantCapture} from "./repaired-variant-builds.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
export function checkStockVariantInstalls(old,p,r){
	if(p.product!==workshopPackageProduct)assert.deepEqual(p,old);else{
		const {product,harness,verifier,hashes,roots,rows,captures}=p;
		assert.deepEqual([p.scope,harness,verifier,p.hosted.run,p.hosted.job,p.hosted.attempt],["repaired-installed-native-variant-fields",product,"27d1c3a9386a63c79c5f21fd81c65b3da9d631e6",49081199922,150976405104,1]);
		assert.equal(p.comparison,hash({product,harness,verifier,hashes,roots,rows,captures}));assert.deepEqual(rows,old.rows);assert.deepEqual(p.positions,old.positions);
		assert.equal(roots.length,4);assert.equal(new Set(roots).size,4);assert.ok(roots.every(v=>!old.roots.includes(v)));roots.forEach(hex);
		assert.equal(captures.length,12);const seen=new Set();let i=0;
		for(const pass of ["first","second"]){assert.deepEqual(Object.keys(p.deployments[pass]).sort(),Object.keys(old.deployments[pass]).sort());
			for(const row of rows){checkVariantCapture(pass,row,captures[i++],seen);hex(p.deployments[pass][row.group+"/"+row.path]);}
			for(const host of ["c","cpp"]){hex(p.taps[pass][host]);hex(p.reports[pass][host]);}
		}assert.equal(seen.size,24);
	}
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.image,r.compilers],["independently-installed-native-variants",p.product,hash(p),p.hosted,nativeUnitImage,stockNativeCompilers]);
	assert.equal(r.records.length,6);
	for(const [i,v] of r.records.entries()){
		const row=p.rows[i],{host,group,route,runs,deployment}=v;
		assert.deepEqual([host,group,route,v.receipt,v.archive,v.source],[row.host,row.group,row.path,row.receipt,row.archive,row.caller]);hex(v.manifest);
		assert.equal(runs.length,2);assert.deepEqual(runs[0],runs[1]);const {loadedLibraries,...counts}=runs[0];assert.deepEqual(counts,row.counts);
		const names=loadedLibraries.map(lib=>lib.path),components=names.filter(n=>/^lib\/libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(components.length,1);
		assert.deepEqual(names,[...components,"lib/liblean_bridge_native.so","lib/libleanshared.so","lib/libvariants.so",...group==="gmp"?["lib/libvariants_gmp.so","lib/libgmp.so.10"]:[]].sort());
		for(const lib of loadedLibraries){hex(lib.sha256);assert.ok(Number.isSafeInteger(lib.bytes)&&lib.bytes>0);}
		assert.deepEqual(Object.keys(deployment.binaries).sort(),["variant-config","variant-pkg"]);Object.values(deployment.binaries).forEach(hex);
		assert.equal(v.executableSha256,deployment.binaries["variant-pkg"]);assert.deepEqual(Object.keys(deployment.stages).sort(),["installed","moved","reoccupied"]);
		for(const [stage,methods] of Object.entries(deployment.stages)){
			const base=stage==="installed"?"variants-1.0.0-"+host:"moved sdk";
			const providers=Object.fromEntries(loadedLibraries.map(lib=>[lib.path.slice(4),{file:base+"/"+lib.path,sha256:lib.sha256}]));
			const expected={providers,run:runs[0]};assert.deepEqual(methods,{"variant-config":expected,"variant-pkg":expected});
		}
	}return old.positions;
}
