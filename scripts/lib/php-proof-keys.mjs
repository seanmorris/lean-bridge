/** @file Count proof-erasure sites only after both profile archives have passed independent installed calls. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {phpProofRoutes,phpProofProfiles,phpProofPins,proofBoundarySource,checkPhpProofModel,phpProofBoundaryOutput} from "./repaired-php-proof-inputs.mjs";
import {checkPhpProofCapture} from "./repaired-php-proof-capture.mjs";
import {directProofErasurePhpConsumerSource,directProofErasurePhpReturnType} from "../../tests/helpers/direct-proof-erasure-php-report.mjs";
import {phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {checkStockZendSignatureResult} from "./stock-zend-signature-results.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const verifier="48b97366c16c5b0e20bccc8d2321ff0361f086dc";
const scope="independent-installed-php-proof-parameter-and-signature";
export const phpProofUploads={
	"ordinary-source": {id: 16716791733,bytes: 53447138,digest: "sha256:8fa069cba3add6bff9ec3ed95486b89de0dc532dd7131a7a09c12203c3e3ec71"}
	, "reviewed-ir": {id: 16716333060,bytes: 53486261,digest: "sha256:74f5b4f01fad03a31100685876012b6b4d86e8f7305c4bf2af6aca7ca2b4b66c"}
};
/**
 * Reconstruct caller identities from the same frozen source and route-specific API names.
 *
 * @param sources - Source identities for the downstream application.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param profile - Selected host and toolchain profile.
 */
function callerSources(sources,route,profile)
{
	const file="tests/fixtures/direct-proof-erasure-consumers/php.php";
	const original=readFileSync(new URL("../../"+file,import.meta.url));
	const boundary=readFileSync(new URL("../../tests/fixtures/candidate-php-proof/boundary.php",import.meta.url));
	assert.equal(sha256(original),sources[file]);assert.equal(sha256(boundary),sources["verifier:boundary.php"]);
	const client=Buffer.from(directProofErasurePhpConsumerSource(original.toString(),{route: route==="ordinary-source"?"ordinary":"reviewed",profile}));
	const bounds=proofBoundarySource(boundary,route,profile);
	return Object.fromEntries([["original",client],["boundary",bounds]].map(([which,weak])=>[which,{weak: sha256(weak),strict: sha256(strictFinPhp(weak))}]));
}
/**
 * Require the entire native and wasm32 public-name install, rather than a proof-only compiler report.
 *
 * @param record - Recorded stock installation.
 * @param sources - Source identities for the downstream application.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
function checkInstall(record,sources,route)
{
	const i=record.installed,n=i.native,z=i.zend,models={native: record.native.model,zend: record.zend.model};
	for(const m of Object.values(models))checkPhpProofModel(m,route);
	assert.deepEqual([models.native.profile,models.native.pointerBits,models.zend.profile,models.zend.pointerBits],["native-library-v1",64,"php-wasm-copied-v1",32]);
	for(const [name,profile] of [["native","php-native"],["zend","php-wasm"]])
	{
		const declaration={signature: "function keep(mixed $"+(route==="ordinary-source"?"arg0":"value")+"): "+directProofErasurePhpReturnType(profile),runtimeParameters: 1,proofSlots: 0,erasedProofs: 2};
		assert.deepEqual(name==="native"?n.declarations:z.packages.declarations,declaration);
	}
	for(const h of [n.receipt,n.inner,n.archive.sha256,z.receipt,z.inventory.sha256])hex(h);
	assert.deepEqual(Object.keys(n.applications).sort(),["boundary","original"]);
	const callers=callerSources(sources,route,"php-native");
	for(const which of ["original","boundary"])
	{
		const {sources: actual,call}=n.applications[which];assert.deepEqual(actual,callers[which]);
		assert.deepEqual(call.direct,{"example/directprooferasure": "1.0.0"});assert.deepEqual(call.resolved,{"example/directprooferasure": "1.0.0","brick/math": "1.0.0"});
		assert.equal(call.php,"8.3.6");hex(call.phpSha256);hex(call.composerSha256);
		const observed=call.observations.installed.weak;
		assert.deepEqual(Object.keys(observed).sort(),["api","component","stdout"]);hex(observed.api);hex(observed.component);
		assert.equal(observed.stdout,which==="original"?"direct-proof-php:1005\n":phpProofBoundaryOutput);
		assert.deepEqual(call.observations,{installed: {weak: observed,strict: observed},relocated: {weak: observed,strict: observed}});
	}
	const first=n.applications.original.call,second=n.applications.boundary.call;
	assert.deepEqual([first.phpSha256,first.composerSha256,first.observations.installed.weak.api,first.observations.installed.weak.component],
		[second.phpSha256,second.composerSha256,second.observations.installed.weak.api,second.observations.installed.weak.component]);
	const p=z.packages,t=z.expected;assert.equal(t.route,route);assert.equal(t.release.receipt,z.receipt);assert.equal(t.release.model,hash(models.zend));assert.equal(t.release.binding,models.zend.bindingIrSha256);
	assert.equal(t.release.sourceTree,models.zend.sourceIdentity.sourceTreeSha256);assert.deepEqual(p.drivers,phpWasmDriverHashes);
	assert.equal(p.component,record.components.phpWasm.componentReceiptSha256);assert.equal(p.tools.runtime,p.runtime);
	const wasm=callerSources(sources,route,"php-wasm");
	assert.deepEqual(t.clients["php-wasm"].rows.map(r=>[r.id,r.source]),["original","boundary"].map(which=>[which,wasm[which].weak]));
	checkStockZendSignatureResult("proof",z.stock,p,t);
}
/**
 * Validate the historical control without assigning any repaired-product case credit.
 *
 * @param r - Installation evidence for the selected release.
 */
export function checkPhpProofControl(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,scope,corpusCandidate,verifier]);
	assert.deepEqual(Object.keys(r.records).sort(),phpProofRoutes);assert.equal(r.provenance.kind,"authenticated-historical-control");
	assert.equal(r.provenance.acceptance,"60c941bb5267275fa89404d3eb670b97a77624a142ca72676ec4f446e4945a87");
	assert.deepEqual(r.provenance.artifact,{id: 16149818305,bytes: 106219706,digest: "sha256:4d1f71d421f4d2c0a6c9caab42dcd0705b6e9a8986200695bf40cbf08f6f145e"});
	assert.deepEqual([r.provenance.hosted.run,r.provenance.hosted.job,r.provenance.hosted.attempt],[48010228804,147312497999,1]);
	for(const route of phpProofRoutes)
	{
		const v=r.records[route];assert.equal(v.original.derivedSubreceipts,true);assert.equal(v.original.build.erasedProofs,2);assert.equal(v.original.build.runtimeParameters,1);
		assert.equal(v.installed.zend.inventory.origin,"derived-from-authenticated-archives");checkInstall(v,r.sources,route);
	}
	return r;
}
/**
 * Check the actual repaired compiler captures and both installed profiles before counting eight distinct sites.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param r - Installation evidence for the selected release.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function phpProofCases(control,r,occupied)
{
	checkPhpProofControl(control);assert.deepEqual([r.schemaVersion,r.scope,r.product,r.verifier],[1,scope,product,verifier]);assert.equal(hash(r.sources),phpProofPins.sources);
	assert.deepEqual(Object.keys(r.records).sort(),phpProofRoutes);const provenance=r.provenance;
	assert.deepEqual([provenance.kind,provenance.hosted],["authenticated-repaired-producer",{run: 49210264902,job: 151388100131,attempt: 1}]);hex(provenance.log);
	assert.deepEqual(provenance.uploads,phpProofUploads);assert.equal(new Set(Object.values(provenance.uploads).map(a=>a.id)).size,2);
	const roots=new Set(),groups={},keys=[];
	for(const route of phpProofRoutes)
	{
		const row=r.records[route],{group,trials,installed,...data}=row;
		assert.deepEqual([group.product,group.verifier,group.route,group.sources],[product,verifier,route,r.sources]);assert.equal(trials.length,2);
		assert.deepEqual(trials.map(t=>t.capture.pass),["first","second"]);assert.deepEqual(data,trials[0].data);assert.deepEqual(trials[0].data,trials[1].data);
		for(const t of trials)checkPhpProofCapture(t.capture,t.data,roots);
		assert.deepEqual(group.trials,trials.map(t=>({capture: hash(t.capture),semantic: hash(t.data)})));groups[route]=hash(group);
		assert.equal(installed.native.receipt,hash(data.native.receipt));assert.deepEqual(installed.native.archive,data.native.receipt.packages[0].artifacts[0]);
		assert.equal(installed.zend.receipt,hash(data.zend.receipt));assert.equal(installed.zend.inventory.origin,"retained-producer-inventory");assert.equal(installed.zend.inventory.sha256,hash(data.zend.packageSet));
		const z=installed.zend.packages,set=data.zend.packageSet;
		assert.equal(z.api,set.files["composer/src/Api.php"].sha256);assert.equal(z.fileSet,hash(set.files));assert.equal(z.loader,set.loaderIdentity);assert.equal(z.runtime,set.runtimeIdentity);
		const libs=Object.entries(set.files).filter(([p])=>/^(?:component|runtime)\/package\/compiled\/lib\/[^/]+\.so$/u.test(p));
		assert.equal(libs.length,2);assert.deepEqual(z.libs,Object.fromEntries(libs.map(([p,f])=>[basename(p),f])));
		assert.deepEqual(installed.zend.expected.release.archives,Object.fromEntries(data.zend.receipt.packages.map(p=>[p.role,p.artifacts[0]])));
		assert.deepEqual(z.archives,Object.fromEntries(data.zend.receipt.packages.map(p=>[p.role,p.artifacts[0].sha256])));
		checkInstall(row,r.sources,route);
		for(const profile of phpProofProfiles)for(const site of ["parameter","signature"])
		{const key=[profile,"proof",route,site].join("/");assert.ok(!occupied.has(key),"already counted: "+key);keys.push(key);}
	}
	assert.equal(roots.size,8);assert.equal(hash(groups),provenance.comparison);return keys;
}
/**
 * Admit only the exact separately executed control and repaired receipts into the full release ledger.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param raw - Bytes of the retained receipt.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function installedPhpProofCases(control,raw,occupied)
{
	assert.equal(sha256(control),"6f1b7dd2b051a332b6e21fd2dc1e58eac15a2102905c399470dc7ea1184428c6");
	assert.equal(sha256(raw),"5408db1d923ad70fc72ff7457c148f145d40729254f029823b3fa37f03e08c21");
	const c=JSON.parse(control),r=JSON.parse(raw);assert.equal(control.toString(),canonicalJson(c));assert.equal(raw.toString(),canonicalJson(r));
	return phpProofCases(c,r,occupied);
}
