/** @file Verify two independently installed SDKs, both link orders, and positive identity of the returned host object. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {originalNativeWorker,checkWorkerPair,checkWorkerRebuild} from "./repaired-native-worker-builds.mjs";
import {workerPositions,workerOrders} from "./successor-native-worker-sdk.mjs";
import {checkValueTrial} from "./successor-native-values.mjs";
import {repairedNativeHostVerifier} from "./repaired-native-host-verifier.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Check the paired worker consumers against their published SDKs.
 *
 * @param h - Downstream host under review.
 * @param producer - Verified producer receipt.
 * @param r - Recorded evidence for the selected release.
 */
export async function checkPairedWorkerInstall(h,producer,r)
{
	const old=await originalNativeWorker(h),repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,old);else
	{
		assert.deepEqual([producer.scope,producer.host,producer.verifier,producer.hosted.attempt],["repaired-installed-host-worker-"+h,h,repairedNativeHostVerifier,1]);
		const {product,verifier,host,passes,captures}=producer;assert.equal(hash({product,verifier,host,passes,captures}),producer.comparison);
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==old.hosted[k]);
		assert.equal(captures.length,6);let i=0;const roots=new Set();
		for(const pass of ["first","second"])
		{
			for(const e of passes[pass].builds)checkWorkerRebuild(old,pass,e,captures[i++],roots);
			for(const p of passes[pass].pairs)checkWorkerPair(old,pass,p);
		}assert.equal(roots.size,18);
	}
	assert.deepEqual([r.scope,r.product,r.producer,r.hosted,r.image,r.host,r.compiler],["independent-paired-host-workers",producer.product,hash(producer),producer.hosted,nativeUnitImage,h,stockNativeCompilers[h]]);
	assert.deepEqual(r.pairs.map(x=>[x.route,x.order]),["ordinary","reviewed"].flatMap(route=>workerOrders.map(order=>[route,order])));
	for(const [i,pair] of r.pairs.entries())
	{
		checkValueTrial(pair.trial,pair.row,"stock worker pair",pair.selected);
		for(const pass of ["first","second"])
		{
			checkWorkerPair(old,pass,pair);const p=producer.passes[pass].pairs[i];
			const {trial,...pairFacts}=pair,{trial: orig,...originalFacts}=p;assert.deepEqual(pairFacts,originalFacts);
			for(const k of ["archive","binding","manifest","receipt","unchangedExecutables","buildTree","installed","relocated","reoccupied"])assert.deepEqual(trial[k],orig[k]);
		}
	}
	const ids=workerPositions(producer.passes,h);assert.deepEqual(ids,producer.positions);assert.deepEqual(ids,old.positions);assert.equal(ids.length,4);return ids;
}
/**
 * Compare both worker releases and their independently installed clients.
 *
 * @param h - Downstream host under review.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 * @param repaired - Repaired release and application evidence.
 * @param expectedOrigin - Pinned workflow, job and upload identities.
 * @param existing - Positions already credited to other installations.
 */
export async function qualifyPairedWorkerInstall(h,control,producer,repaired,expectedOrigin,existing)
{
	assert.deepEqual([producer.product,producer.host,producer.hosted],[workshopPackageProduct,h,expectedOrigin]);
	const prior=await checkPairedWorkerInstall(h,await originalNativeWorker(h),control),ids=await checkPairedWorkerInstall(h,producer,repaired);
	assert.deepEqual(ids,prior);
	for(const [i,p] of repaired.pairs.entries())
	{
		const before=control.pairs[i],{trial,...spec}=p,{trial: old,...oldSpec}=before;assert.deepEqual(spec,oldSpec);
		// Each consumer was compiled independently. Compare both clients' behavior and the archive/library identities.
		// checkValueTrial and the underlying installer also require that neither client is relinked when moved.
		assert.deepEqual(withoutEvidenceFields(trial,"binaries"),withoutEvidenceFields(old,"binaries"));
	}
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
export const repairedWorkerInstalls={
	c: {
		control: "9237b830876c90ed0346674a9ec656d06c6ea988bd7397a11cd75bca05e59360"
		, producer: "665764d758e6358b6e7f6f6ffe6e73e689283edcb2e49da27c8893797f429abd"
		, installs: "d06793668d33a710e5ef71549f716bcbfbdce74d33fa1b2520f72bb4b0fcf911"
		, hosted: {
			run: 49077970304
			, job: 150966261626
			, attempt: 1
			, upload: 16661196766
			, bytes: 155175247
			, digest: "sha256:9c36f08a5e18cc6311999f904d9139f51ff43c09b21e4d0e97d85f45a57ea294"
			, log: "298fe91e3cebcdb5b57e4c64cb4fdf91ea01b13d7b478427b006dacee88b241b"}}
	, cpp: {
		control: "815cde613ec8ccdb25e38432893732392a02789d73d90d854a1d6373b6aa0c99"
		, producer: "0614334ff3fe12c6138e4d0de44ae2ecc1615e48ab82735b2ffd4b3e872878aa"
		, installs: "744373958aea9e24450585727ee05b6d626118712a45f159578280e57ddb135c"
		, hosted: {
			run: 49078391814
			, job: 150967592455
			, attempt: 1
			, upload: 16661506994
			, bytes: 156580407
			, digest: "sha256:7aec40b59635c092448b69f16bc1ee9a04ddbfef46de402e9cdc567e303626a1"
			, log: "c2ac7cd3335271f5b722d18fbfc08568e6e7dadec996fc71c60db539bc97cc15"}}
};
/**
 * Read the worker receipts and return the distinct positions for one host.
 *
 * @param host - Downstream runtime or language.
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedPairedWorkerPositions(host,bytes,existing)
{
	const pin=repairedWorkerInstalls[host];assert.ok(pin);
	const read=async(name,digest)=>{const raw=await bytes("native-host-worker-"+host+"-"+name+".json");assert.equal(sha256(raw),digest);return JSON.parse(raw);};
	return qualifyPairedWorkerInstall(host,await read("install-control",pin.control),await read("producer",pin.producer),await read("installs",pin.installs),pin.hosted,existing);
}
