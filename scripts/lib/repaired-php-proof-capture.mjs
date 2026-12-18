/** @file Join the actual mixed-profile compiler return to both checked models and all projected package bytes. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {sourceApiIdentity} from "../../src/analyze/semantic-model.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {checkPhpProofModel,phpProofPins,phpProofProfiles} from "./repaired-php-proof-inputs.mjs";
import {zendFinArchives} from "./candidate-zend-direct-fin.mjs";
import {phpProofZendSettings} from "./repaired-php-proof-inputs.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const prefixed=(r,prefix)=>r.packages.map(p=>({...p,artifacts: p.artifacts.map(a=>({...a,path: prefix+a.path}))}));
/**
 * Match the PHP proof-erasure build to its manifest and published packages.
 *
 * @param c - Capture from one isolated compiler run.
 * @param d - Decoded manifest, configuration and package evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPhpProofCapture(c,d,roots)
{
	const {route,pass}=c,pin=phpProofPins[route];assert.ok(pin&&["first","second"].includes(pass));
	const {manifest: m,configuration,native,zend,receipt}=d;
	assert.deepEqual(c,{
		product
		, route
		, pass
		, targets: phpProofProfiles
		, cache: {policy: "off",directory: null}
		, author: c.author
		, output: c.output
		, configuration: pin.config
		, manifest: hash(m)
		, models: {native: hash(native.model),zend: hash(zend.model)}
		, receipts: {combined: hash(receipt),native: hash(native.receipt),zend: hash(zend.receipt)}});
	assert.equal(hash(configuration),pin.config);assert.deepEqual(m.policies,{sourceReadOnly: true,profilesCompiledOnce: true,componentBinariesRebuiltByProjection: false});
	assert.deepEqual([m.schemaVersion,m.kind,m.source,m.reviewedBindingIrSha256??null],[2,"lean-bridge-multi-profile-release",{treeSha256: pin.tree,lakeSnapshotSha256: pin.snapshot,configurationSha256: pin.config,toolchain: "leanprover/lean4:v4.32.2"},native.model.sourceIdentity.reviewedBindingIr?.semanticSha256??null]);
	assert.deepEqual(m.component,native.model.component);assert.deepEqual(receipt.component,m.component);assert.deepEqual(receipt.source,{treeSha256: pin.tree});
	const api=sourceApiIdentity(native.model.bindingIr,{ownedGraphs: true}).sha256;assert.equal(m.sourceApiSha256,api);assert.equal(sourceApiIdentity(zend.model.bindingIr,{ownedGraphs: true}).sha256,api);
	const profiles=[{name: "native",data: native,id: "native-library-v1",bits: 64,target: "php-native",prefix: "profiles/native/",component: "native-component.json"}
		, {name: "zend",data: zend,id: "php-wasm-copied-v1",bits: 32,target: "php-wasm",prefix: "profiles/php-wasm/",component: "php-wasm-component.json"}];
	const order=xs=>[...xs].sort((a,b)=>canonicalJson(a).localeCompare(canonicalJson(b)));
	assert.equal(native.receipt.packages.length,1);assert.deepEqual(native.receipt.packages.map(p=>[p.target,p.ecosystem,p.role,p.name,p.version,p.runtimeDelivery,p.requires,p.artifacts.length]),[["php-native","composer","component","example/directprooferasure","1.0.0","embedded",[],1]]);
	zendFinArchives(zend.receipt.packages,phpProofZendSettings["php-wasm"]);
	for(const p of profiles)
	{
		const {model,receipt: r,release}=p.data,si=model.sourceIdentity;
		const fact=d.components[p.name==="native"?"native":"phpWasm"];
		assert.deepEqual([
			fact.modelSha256
			, fact.bindingIrSha256
			, fact.bindingIrFileSha256
			, fact.erasedProofs
			, fact.runtimeParameters
			, fact[p.name==="native"?"nativeComponentReceiptSha256":"componentReceiptSha256"]],
		[hash(model),model.bindingIrSha256,hash(model.bindingIr),2,1,p.data.componentReceipt]);
		checkPhpProofModel(model,route);assert.deepEqual([model.profile,model.pointerBits,model.byteOrder,model.bindingIrSha256],[p.id,p.bits,"little",hashBindingIr(model.bindingIr)]);
		assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSource,si.exportConfigurationSha256,si.lakeDependencies.snapshotSha256],[pin.tree,canonicalJson(configuration),pin.config,pin.snapshot]);
		assert.equal(si.reviewedBindingIr?.sourceSha256??null,route==="reviewed-ir"?phpProofPins.review:null);
		assert.deepEqual(r.source,receipt.source);assert.deepEqual(r.component,m.component);assert.equal(r.profiles.length,1);assert.deepEqual(r.profiles[0],{id: p.id,bindingIrSha256: model.bindingIrSha256,runtimeIdentity: p.name==="native"?release.nativeRuntimeIdentity:release.runtimeIdentity});
		assert.equal(receipt.profiles.filter(x=>canonicalJson(x)===canonicalJson(r.profiles[0])).length,1);
		assert.deepEqual([release.configurationSha256,release.bindingIrSha256,release.component,release.profile],[pin.config,model.bindingIrSha256,model.component,p.id]);
		const choice=m.profiles.filter(x=>x.target===p.target);assert.equal(choice.length,1);
		assert.deepEqual(choice[0],{profile: p.id,target: p.target,path: p.prefix.slice(0,-1),bindingIrSha256: model.bindingIrSha256,evidence: {path: p.prefix+(p.name==="native"?"native/component/":"php-wasm/component/")+p.component,sha256: p.data.componentReceipt}});
		const selected=m.packages.filter(x=>x.target===p.target);assert.equal(selected.length,1);
		const archivePrefix=p.name==="native"?"archives/":"packages/php-wasm/archives/",entries=release.packages;
		assert.deepEqual(order(entries.map(a=>({path: archivePrefix+a.archive,bytes: a.bytes,sha256: a.sha256}))),order(r.packages.flatMap(pkg=>pkg.artifacts)));
		if(p.name==="zend")assert.deepEqual(order(p.data.packageSet.archives.map(a=>({path: archivePrefix+a.archive,bytes: a.bytes,sha256: a.sha256}))),order(r.packages.flatMap(pkg=>pkg.artifacts)));
		assert.deepEqual(selected[0],{
			target: p.target
			, path: p.prefix+(p.name==="native"?"archives":"packages/php-wasm")
			, receipt: {path: p.prefix+(p.name==="native"?"native-release.json":"packages/php-wasm/php-wasm-package-set.json"),sha256: p.name==="native"?hash(release):hash(p.data.packageSet)}
			, archives: entries.map(a=>({path: p.prefix+archivePrefix+a.archive,sha256: a.sha256}))});
	}
	assert.deepEqual([m.profiles.length,m.packages.length,receipt.profiles.length],[2,2,2]);
	assert.deepEqual(order(receipt.packages),order([...prefixed(native.receipt,"profiles/native/"),...prefixed(zend.receipt,"profiles/php-wasm/")]));
	for(const r of [native.receipt,zend.receipt])for(const pkg of r.packages)for(const a of pkg.artifacts)
	{hex(a.sha256);assert.ok(a.bytes>0);}
	for(const h of [c.author,c.output])
	{hex(h);assert.ok(!roots.has(h),"reused proof compiler root");roots.add(h);}
}
