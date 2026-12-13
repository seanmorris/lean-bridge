/** Verify the four Gauge SDK packages via stock link interfaces, library providers and component initialization order. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {gaugeNative} from "./successor-gauge-contract.mjs";
import {gaugePositions,checkGaugeTrial} from "./successor-native-host-fields.mjs";
import {originalGaugeSdk,checkGaugeRebuild} from "./repaired-gauge-builds.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedNativeHostVerifier} from "./repaired-native-host-verifier.mjs";
const hash=v=>sha256(canonicalJson(v));
export const gaugeRepairVerifier=repairedNativeHostVerifier;
export async function checkGaugeInstalls(producer,receipt){
	const old=await originalGaugeSdk(),repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,old);
	else{
		assert.deepEqual([producer.scope,producer.verifier,producer.hosted.attempt],["repaired-installed-host-fields",gaugeRepairVerifier,1]);
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==old.hosted[k]);
		const {product,verifier,passes,builds}=producer;assert.equal(hash({product,verifier,passes,builds}),producer.comparison);
		assert.equal(builds.length,8);let i=0;const roots=new Set();
		for(const pass of ["first","second"])for(const e of passes[pass])checkGaugeRebuild(old,pass,e,builds[i++],roots);assert.equal(roots.size,24);
	}
	assert.deepEqual(gaugePositions(producer.passes),old.positions);assert.deepEqual(producer.positions,old.positions);
	assert.deepEqual([receipt.scope,receipt.product,receipt.image,receipt.compilers,receipt.producer,receipt.hosted],["independent-c-cpp-gauge-fields",producer.product,nativeUnitImage,stockNativeCompilers,hash(producer),producer.hosted]);
	assert.equal(receipt.applications.length,4);
	for(const [i,{caller,trial,host,route}] of receipt.applications.entries()){
		const {row,selected}=producer.passes.first[i];assert.deepEqual([host,route,caller],[row.host,row.route,gaugeNative[row.host].caller]);checkGaugeTrial(trial,row,selected);
		for(const pass of ["first","second"])for(const k of ["archive","caller","receipt","manifest","binding","unchangedExecutables","buildTree","installed","relocated","reoccupied"])
			assert.deepEqual(trial[k],producer.passes[pass][i].trial[k]);
	}
	return old.positions;
}
