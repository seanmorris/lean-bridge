/** @file Count mathematical signature sites, not repeated PHP executions; require both independent release installs. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {optionalParameterExports,optionalParameterReview} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {dependentFinReviewedIr} from "../../tests/helpers/managed-dependent-fin.mjs";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
import {nativeSpecializations,nativeSpecializationSignatures} from "../../tests/helpers/native-specialization-install.mjs";
import {composerSignatures} from "./candidate-composer-signatures.mjs";
import {zendSignatureKeys} from "./candidate-zend-signature-cells.mjs";
import {zendSignaturePins,zendSignatureSettings} from "./candidate-zend-signatures.mjs";
import {checkZendSignatureClientHashes} from "./candidate-zend-signature-replay.mjs";
import {repairedZendSignatureSources,signatureSnapshots} from "./repaired-zend-signature-build.mjs";
import {checkStockZendSignatureResult} from "./stock-zend-signature-results.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const verifier="e1a2050c3a60c27c5e6c9caa0eb32c2caae1e380",host="php-wasm",roles=["api","component","runtime"];
export const zendSignatureControls={defaults: "0fc35197d21266c73c59a082fdb060e3cb7e810c865692608175934a99591900",dependent: "ecbd91d3c8c071d729cdcd9f781a2b8724a1f8e67ea65375504e2080d2f76079",specializations: "10a794d90473e622b94ad11a9c93c22fc2d4bfd4a37ec440e4e0c903a872f23e"};
const uploadsBySuite={
	defaults: {
		"ordinary-source": {id: 16712865722,bytes: 4905603,digest: "sha256:6503d9446cbe0079761323d2b9e4128fa4f0640a1f1560d0e805d924abd2e07a"}
		, "reviewed-ir": {id: 16712751928,bytes: 5043970,digest: "sha256:e4cc4bfd51cf430ef8bafb66fa2aec537c33bd1e915a2a5b6e200ecf13fb1ef2"}}
	, dependent: {
		"ordinary-source": {id: 16712791725,bytes: 4706407,digest: "sha256:7f9e05916d0aadafef7108bb69ba07f64d33e85c00fd8a2475e8e0e1bb3ccc3d"}
		, "reviewed-ir": {id: 16712128623,bytes: 4754521,digest: "sha256:c9692daac728e4d29b522fcd55516267c7dd68c855bbc1aa6e3f8fcc6572a6e1"}}
	, specializations: {
		"ordinary-source": {id: 16713680806,bytes: 4836653,digest: "sha256:d0d11521cebc3b165aa3ed1e1abe041120c427c1e040b68bd122d9daba77bc7c"}
		, "reviewed-ir": {id: 16712997500,bytes: 5006095,digest: "sha256:ea2464a91fa5c26960a733dba0c4018965a737171674904672991d59756b72a0"}}
};
/**
 * Historical installs exercise the verifier but never qualify a repaired release.
 *
 * @param history - Original producer records before the repair.
 * @param raw - Bytes of the retained receipt.
 */
export function readStockZendSignatureControl(history,raw)
{
	const r=JSON.parse(raw),id=r.suite;assert.ok(Object.hasOwn(zendSignatureControls,id));
	assert.equal(hash(history),zendSignatureControls[id]);zendSignatureKeys(history,id);
	assert.deepEqual([r.schemaVersion,r.product,r.verifier,r.scope,r.control,r.hosted,r.comparison,r.log],
		[1,corpusCandidate,history.verifier,"independent-php-wasm-named-signature-installations",hash(history),{run: history.hosted.run,job: history.hosted.job,attempt: history.hosted.attempt},history.comparison,history.log]);
	assert.deepEqual(r.uploads,history.hosted.uploads);assert.deepEqual(Object.keys(r.routes).sort(),Object.keys(history.routes).sort());
	for(const [route,{stock,...row}] of Object.entries(r.routes))
	{
		assert.deepEqual(row,history.routes[route]);checkStockZendSignatureResult(id,stock,row.packages.zend,row.trials.first);
	}
	assert.equal(raw.toString(),canonicalJson(r));return r;
}
/**
 * Check stock PHP-Wasm signature positions for overlap.
 *
 * @param history - Original producer records before the repair.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function stockZendSignatureKeys(history,r,occupied)
{
	const id=r.suite,pin=zendSignaturePins[id];assert.ok(pin);assert.equal(hash(history),zendSignatureControls[id]);
	const keys=zendSignatureKeys(history,id),routes=Object.keys(pin.trees),roots=new Set(),groups={},uploads=new Set(),components=new Set();
	const review={defaults: optionalParameterReview,dependent: dependentFinReviewedIr,specializations: reviewedNativeSpecializationIr}[id]();assert.equal(hash(review),pin.reviewSha);
	assert.deepEqual([r.schemaVersion,r.product,r.verifier,r.scope,r.hosted,r.control],[1,product,verifier,"independent-php-wasm-named-signature-installations",{run: 49199824812,job: 151354519367,attempt: 1},hash(history)]);hex(r.log);
	for(const o of [r.routes,r.uploads])assert.deepEqual(Object.keys(o).sort(),routes);
	for(const route of routes)
	{
		const {group: g,trials,packages: {zend: p},stock}=r.routes[route],prior=history.routes[route],reviewed=route==="reviewed-ir",u=r.uploads[route];
		assert.deepEqual(u,uploadsBySuite[id][route]);uploads.add(u.id);
		assert.deepEqual([g.candidate,g.verifier,g.route,g.bounds,g.tools,hash(g.sources)],[product,verifier,route,prior.group.bounds,p.tools,repairedZendSignatureSources(g.sources,pin.sources)]);
		assert.deepEqual([p.declarations,p.drivers,p.coordinates],[prior.packages.zend.declarations,prior.packages.zend.drivers,prior.packages.zend.coordinates]);
		assert.equal(p.tools.runtime,p.runtime);assert.deepEqual(Object.keys(p.archives).sort(),roles);components.add(p.archives.component);
		for(const value of [p.fileSet,p.api,p.component,p.loader,p.runtime,p.tools.nodeSha,p.tools.chromium])hex(value);
		const tree=pin.trees[route],settings=zendSignatureSettings(id),ordinary=reviewed?{}:id==="defaults"?{exports: [...optionalParameterExports]}:id==="specializations"?{exports: Object.keys(nativeSpecializationSignatures),specializations: nativeSpecializations}:{};
		const config=hash({schemaVersion: 1,modules: [composerSignatures[id].module],...ordinary,targets: settings});
		assert.deepEqual(Object.keys(trials).sort(),["first","second"]);const originals=[];
		for(const pass of ["first","second"])
		{
			const t=trials[pass],c=t.capture,m=c.manifest,rel=t.release,o=prior.trials[pass];
			assert.deepEqual([t.route,t.pass,Object.keys(t.clients),rel.sourceTree,rel],[route,pass,[host],tree,trials.first.release]);
			if(id==="defaults")
			{
				assert.equal(rel.contract.fields,o.release.contract.fields);assert.deepEqual(Object.keys(rel.contract.records).sort(),Object.keys(o.release.contract.records).sort());
				Object.values(rel.contract.records).forEach(hex);assert.equal(rel.contract.records["model.json"],rel.model);
			}else assert.deepEqual(rel.contract,o.release.contract);
			assert.deepEqual(c,{product,route,pass,author: c.author,output: c.output,cache: {policy: "off",directory: null},targets: [host],config,review: reviewed?pin.reviewSha:null,model: rel.model,receipt: rel.receipt,manifest: m});
			for(const h of [c.author,c.output])
			{hex(h);assert.ok(!roots.has(h));roots.add(h);}
			assert.deepEqual([m.schemaVersion,m.profile,m.packageSet,m.configurationSha256,m.bindingIrSha256,m.runtimeIdentity,m.reviewedBindingIrSha256??null,m.source],
				[1,"php-wasm-copied-v1","packages/php-wasm/php-wasm-package-set.json",config,rel.binding,p.runtime,reviewed?hashBindingIr(review):null,{treeSha256: tree,lakeSnapshotSha256: signatureSnapshots[id][route],toolchain: "leanprover/lean4:v4.32.2"}]);
			assert.deepEqual(m.component,review.component);assert.deepEqual(Object.keys(rel.archives).sort(),roles);assert.equal(m.packages.length,3);
			for(const role of roles)
			{
				const a=rel.archives[role];assert.ok(a.bytes>0);hex(a.sha256);assert.equal(a.sha256,p.archives[role]);
				assert.deepEqual(m.packages.filter(v=>v.role===role),[{...a,...p.coordinates[role],role,archive: a.path.split("/").at(-1),ecosystem: role==="api"?"composer":"npm"}]);
			}
			const obs=checkZendSignatureClientHashes(id,o.clients[host].rows.map(row=>row.source),t.clients[host],p.archives);
			originals.push({original: hash(t),semantic: hash({release: rel,observations: {[host]: obs}})});
		}
		assert.equal(originals[0].semantic,originals[1].semantic);assert.notEqual(originals[0].original,originals[1].original);assert.deepEqual(g.trials,originals);groups[route]=hash(g);
		checkStockZendSignatureResult(id,stock,p,trials.first);
	}
	assert.deepEqual([roots.size,uploads.size,components.size,hash(groups)],[8,2,2,r.comparison]);
	for(const k of keys)assert.ok(!occupied.has(k),"already counted: "+k);return keys;
}
export const zendSignatureRepairedReceipts={
	defaults: "83dbaacf14d91e9b33355ede6eba6ee5102e1283723db6f6d9c1b097dcba6b91"
	, dependent: "c680eaa323ed4f3b1884f97311d64d3a0c083bb33827132a4e1a0cf158c4ac7e"
	, specializations: "5242b7bd4936bc11ef4c81a5cfe783a374554c810a1329cb7f2497c429dc720e"
};
/**
 * Read the signature receipts and return distinct installed positions.
 *
 * @param read - Read a retained input by name.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedStockZendSignatures(read,occupied)
{
	const keys=[],seen=new Set(occupied);
	for(const [suite,pin] of Object.entries(zendSignatureRepairedReceipts))
	{
		const raw=await read("zend-signature-"+suite+"-installs.json");assert.equal(sha256(raw),pin);
		const history=JSON.parse(await read("../candidate-226b7fe8/zend-"+suite+".json")),r=JSON.parse(raw);assert.equal(r.suite,suite);
		const ids=stockZendSignatureKeys(history,r,seen);for(const id of ids)
		{seen.add(id);keys.push(id);}
	}
	return keys;
}
