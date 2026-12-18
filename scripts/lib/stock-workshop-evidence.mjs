/** @file Reconcile both clean builds with the earlier ABI and the unmodified public Box client. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkWorkshopClient,checkWorkshopBuild,originalHostWorkshops} from "./repaired-workshop-hosts.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedWorkshopVerifier="82e8a28984ca8bbbc472001c494a788df338e225";
const passes=["first","second"],hosts=["c","cpp"],routes=["ordinary","peer","reviewed"],authors=["ordinary","reviewed"],orders=[["workshop","peer"],["peer","workshop"]];
const hash=v=>sha256(canonicalJson(v));
/**
 * Check the Workshop producer against the original SDK builds.
 *
 * @param old - Original package record for the same author routes.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 */
export function validateWorkshopProducer(old,control,producer)
{
	const {product,verifier,captures,pairs,rows,roots}=producer;
	assert.deepEqual([product,verifier,rows,captures.length,pairs.length],[workshopPackageProduct,repairedWorkshopVerifier,control.build.rows,12,16]);
	assert.deepEqual(roots,captures.map(c=>c.root));assert.ok(roots.every(r=>!control.build.roots.includes(r)),"reused historical build roots");const seen=new Set();
	let i=0,j=0;
	for(const pass of passes)for(const host of hosts)
	{
		for(const route of routes)
		{const cap=captures[i++],row=rows.find(r=>r.host===host&&r.route===route);checkWorkshopBuild(old,pass,host,route,row,cap,seen);}
		for(const route of authors)for(const order of orders)
		{const pair=pairs[j++];assert.deepEqual([pair.pass,pair.host,pair.route,pair.order],[pass,host,route,order]);checkWorkshopClient(old,pair);}
	}assert.equal(seen.size,36);
}
/**
 * Verify the stock Workshop applications and their shared runtime.
 *
 * @param old - Original package record for the same author routes.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 * @param receipt - Authenticated package receipt.
 */
export function checkStockWorkshops(old,control,producer,receipt)
{
	const repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,control);else
	{
		validateWorkshopProducer(old,control,producer.comparison);
		assert.deepEqual([producer.product,producer.verifier,producer.scope,producer.hosted.attempt],[workshopPackageProduct,repairedWorkshopVerifier,"two-builds-installed-workshop-sdks",1]);
		assert.deepEqual(producer.build,{rows: control.build.rows,sdks: control.build.sdks,roots: producer.comparison.roots});
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==control.origin[k]);
	}
	assert.deepEqual([receipt.scope,receipt.product,receipt.producer,receipt.origin,receipt.compilers,receipt.image],
		["independent-paired-workshops",producer.product,hash(producer),repair?producer.hosted:producer.origin,stockNativeCompilers,nativeUnitImage]);
	assert.equal(receipt.pairs.length,8);let i=0;
	for(const host of hosts)for(const route of authors)for(const order of orders)
	{
		const pair=receipt.pairs[i++];assert.deepEqual([pair.host,pair.route,pair.order],[host,route,order]);assert.ok(!Object.hasOwn(pair,"pass"));
		for(const pass of passes)checkWorkshopClient(old,{pass,...pair});
	}return old.positions;
}

const repairedOrigin={
	run: 49078973320
	, job: 150969411628
	, attempt: 1
	, upload: 16662010165
	, bytes: 310082058
	, digest: "sha256:2e3bd05dc712e13955b27a6e6b83b505cd8c7e56907ff03df0c98ada467fd4df"
	, log: "7b061704f2c705735a2cc455501b57146584ddca4a395c504ae6051b5ca8abf6"};
/**
 * Compare both Workshop releases and identify distinct installed cases.
 *
 * @param old - Original package record for the same author routes.
 * @param build - Original producer build evidence.
 * @param control - Original installation evidence for comparison.
 * @param producer - Verified producer receipt.
 * @param receipt - Authenticated package receipt.
 * @param existing - Positions already credited to other installations.
 */
export function qualifyStockWorkshopReleases(old,build,control,producer,receipt,existing)
{
	assert.equal(hash(build),old.parent);
	assert.deepEqual([producer.product,producer.hosted],[workshopPackageProduct,repairedOrigin]);
	const baseline=checkStockWorkshops(old,build,build,control),ids=checkStockWorkshops(old,build,producer,receipt);
	assert.deepEqual(ids,baseline);
	for(const [i,pair] of receipt.pairs.entries())
	{
		const {trial,...spec}=pair,{trial: prior,...priorSpec}=control.pairs[i];assert.deepEqual(spec,priorSpec);
		// Separate builds may embed different paths; each binary must itself survive relocation unchanged.
		assert.deepEqual(withoutEvidenceFields(trial,"binaries"),withoutEvidenceFields(prior,"binaries"));
	}
	assert.equal(new Set(ids).size,8);for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Collect the authenticated Workshop cases from the retained receipts.
 *
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedStockWorkshopCases(bytes,existing)
{
	const old=await originalHostWorkshops();
	const read=async(file,pin)=>{const raw=await bytes(file);assert.equal(sha256(raw),pin,file);return JSON.parse(raw);};
	return qualifyStockWorkshopReleases(old,await read("../successor-c601940/workshop-build-hosted.json",old.parent),
		await read("workshop-stock-install-control.json","15ae57bbf715faca5b72a7bcac415188a610bfece927410397b84b377ee894b7"),
		await read("workshop-stock-producer.json","bd74681e55a5a4e2d585480a7a30b1fac1028e3ca4bfb6137838cfda1441cbb6"),
		await read("workshop-stock-installs.json","a824cffa6f6d07f69645c4cd0af0d5478d0db2b74ac03e2f151724b12ef02cf1"),existing);
}
