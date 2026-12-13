/** Verify two independently installed SDKs, both link orders, and positive identity of the returned host object. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {originalNativeWorker,checkWorkerPair,checkWorkerRebuild} from "./repaired-native-worker-builds.mjs";
import {workerPositions,workerOrders} from "./successor-native-worker-sdk.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {repairedNativeHostVerifier} from "./repaired-native-host-verifier.mjs";
const hash=v=>sha256(canonicalJson(v));
export async function checkPairedWorkerInstall(h,producer,r){
	const old=await originalNativeWorker(h),repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,old);else{
		assert.deepEqual([producer.scope,producer.host,producer.verifier,producer.hosted.attempt],["repaired-installed-host-worker-"+h,h,repairedNativeHostVerifier,1]);
		const {product,verifier,host,passes,captures}=producer;assert.equal(hash({product,verifier,host,passes,captures}),producer.comparison);
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==old.hosted[k]);
		assert.equal(captures.length,6);let i=0;const roots=new Set();
		for(const pass of ["first","second"]){
			for(const e of passes[pass].builds)checkWorkerRebuild(old,pass,e,captures[i++],roots);
			for(const p of passes[pass].pairs)checkWorkerPair(old,pass,p);
		}assert.equal(roots.size,18);
	}
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.image,r.host,r.compiler],["independent-paired-host-workers",producer.product,hash(producer),producer.hosted,nativeUnitImage,h,stockNativeCompilers[h]]);
	assert.deepEqual(r.pairs.map(x=>[x.route,x.order]),["ordinary","reviewed"].flatMap(route=>workerOrders.map(order=>[route,order])));
	for(const [i,pair] of r.pairs.entries()){
		checkValueTrial(pair.trial,pair.row,"stock worker pair",pair.selected);
		for(const pass of ["first","second"]){
			checkWorkerPair(old,pass,pair);const p=producer.passes[pass].pairs[i];
			const {trial,...pairFacts}=pair,{trial:orig,...originalFacts}=p;assert.deepEqual(pairFacts,originalFacts);
			for(const k of ["archive","binding","manifest","receipt","unchangedExecutables","buildTree","installed","relocated","reoccupied"])assert.deepEqual(trial[k],orig[k]);
		}
	}
	const ids=workerPositions(producer.passes,h);assert.deepEqual(ids,producer.positions);assert.deepEqual(ids,old.positions);assert.equal(ids.length,4);return ids;
}
