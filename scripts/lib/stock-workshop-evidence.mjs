/** Reconcile both clean builds with the earlier ABI and the unmodified public Box client. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkWorkshopClient,checkWorkshopBuild} from "./repaired-workshop-hosts.mjs";
import {stockNativeCompilers} from "./stock-native-compiler.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedWorkshopVerifier="82e8a28984ca8bbbc472001c494a788df338e225";
const passes=["first","second"],hosts=["c","cpp"],routes=["ordinary","peer","reviewed"],authors=["ordinary","reviewed"],orders=[["workshop","peer"],["peer","workshop"]];
const hash=v=>sha256(canonicalJson(v));
export function validateWorkshopProducer(old,control,producer){
	const {product,verifier,captures,pairs,rows,roots}=producer;
	assert.deepEqual([product,verifier,rows,captures.length,pairs.length],[workshopPackageProduct,repairedWorkshopVerifier,control.build.rows,12,16]);
	assert.deepEqual(roots,captures.map(c=>c.root));assert.ok(roots.every(r=>!control.build.roots.includes(r)),"reused historical build roots");const seen=new Set();
	let i=0,j=0;
	for(const pass of passes)for(const host of hosts){
		for(const route of routes){const cap=captures[i++],row=rows.find(r=>r.host===host&&r.route===route);checkWorkshopBuild(old,pass,host,route,row,cap,seen);}
		for(const route of authors)for(const order of orders){const pair=pairs[j++];assert.deepEqual([pair.pass,pair.host,pair.route,pair.order],[pass,host,route,order]);checkWorkshopClient(old,pair);}
	}assert.equal(seen.size,36);
}
export function checkStockWorkshops(old,control,producer,receipt){
	const repair=producer.product===workshopPackageProduct;
	if(!repair)assert.deepEqual(producer,control);else{
		validateWorkshopProducer(old,control,producer.comparison);
		assert.deepEqual([producer.product,producer.verifier,producer.scope,producer.hosted.attempt],[workshopPackageProduct,repairedWorkshopVerifier,"two-builds-installed-workshop-sdks",1]);
		assert.deepEqual(producer.build,{rows:control.build.rows,sdks:control.build.sdks,roots:producer.comparison.roots});
		for(const k of ["run","job","upload"])assert.ok(Number.isSafeInteger(producer.hosted[k])&&producer.hosted[k]>0&&producer.hosted[k]!==control.origin[k]);
	}
	assert.deepEqual([receipt.scope,receipt.product,receipt.producer,receipt.origin,receipt.compilers,receipt.image],
		["independent-paired-workshops",producer.product,hash(producer),repair?producer.hosted:producer.origin,stockNativeCompilers,nativeUnitImage]);
	assert.equal(receipt.pairs.length,8);let i=0;
	for(const host of hosts)for(const route of authors)for(const order of orders){
		const pair=receipt.pairs[i++];assert.deepEqual([pair.host,pair.route,pair.order],[host,route,order]);assert.ok(!Object.hasOwn(pair,"pass"));
		for(const pass of passes)checkWorkshopClient(old,{pass,...pair});
	}return old.positions;
}
