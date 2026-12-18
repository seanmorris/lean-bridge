/** @file Reopen the delivered wasm32 libraries and match the offline dependency and install identities. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {readOwnedPerlCallbackVariantTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {exchangeBindingHash} from "./candidate-exchange-placements.mjs";
import {applicationContract} from "./candidate-application-callback.mjs";
import {inspectWasmArchiveMembers} from "./candidate-php-wasm-installed.mjs";
import {checkPhpWasmHandoff} from "./candidate-php-wasm-handoff.mjs";

const hash=x=>sha256(canonicalJson(x)),coords=x=>({name: x.name,version: x.version});
/**
 * Hash the component/API install inventories independently, then inspect metadata from the original archives.
 *
 * @param handoff - Retained outer package-set, sidecar and three archives only.
 * @param row - One route's reported results.
 * @param author - Independently reconstructed source tree, Lean input and reviewed IR.
 * @param load - Import from the immutable candidate.
 */
export async function openZendPrices(handoff,row,author,load)
{
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual([result.receiptSha256,result.archives,receipt.source.treeSha256],[row.receipt,3,author.tree]);assert.equal(row.tree,author.tree);assert.equal(receipt.profiles.length,1);
	const profile=receipt.profiles[0];assert.deepEqual([profile.id,profile.runtimeIdentity,profile.bindingIrSha256],["php-wasm-copied-v1",row.runtime,row.identity.bindingIrSha256]);
	const all={},inventories={},npmLocks={},roles=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
	assert.deepEqual(Object.keys(roles).sort(),["api","component","runtime"]);assert.equal(roles.component.name,"@example/tariff-quotes");assert.equal(roles.api.name,"example/tariff-quotes");
	for(const pkg of receipt.packages)
	{
		assert.equal(pkg.artifacts.length,1);const [arc]=pkg.artifacts,b=await readFile(join(handoff,arc.path));assert.equal(sha256(b),arc.sha256);assert.equal(b.length,arc.bytes);
		const files=pkg.role==="api"?readClosedPackageZip(b):readOwnedPerlCallbackVariantTar(b,"package");all[pkg.role]=files;
		inventories[pkg.role]=hash(Object.fromEntries([...files].map(([p,v])=>[p,{bytes: v.length,sha256: sha256(v)}])));
		if(pkg.role!=="api")npmLocks["node_modules/"+pkg.name]={version: pkg.version,integrity: "sha512-"+createHash("sha512").update(b).digest("base64")};
	}
	assert.deepEqual([row.installed.component,row.installed.composer],[inventories.component,inventories.api]);
	const model=JSON.parse(all.component.get("compiled/model.json")),npm=JSON.parse(all.component.get("package.json")),api=JSON.parse(all.api.get("composer.json"));
	const loader=JSON.parse(all.runtime.get("package.json")).leanBridge.loaderIdentity;assert.equal(roles.runtime.version,"0.0.0-copied1."+loader);
	const set={schemaVersion: 1,kind: "lean-bridge-php-wasm-copied-package-set",profile: npm.leanBridge.profile,component: npm.leanBridge.component,runtimeIdentity: row.runtime,archives: row.archives,npmSettings: coords(roles.component),composerSettings: coords(roles.api),componentIdentity: npm.leanBridge.componentIdentity,loaderIdentity: loader};
	checkPhpWasmHandoff(model,set,receipt.packages);const {libs}=inspectWasmArchiveMembers(all,{packages: receipt.packages,bindingIrSha256: row.identity.bindingIrSha256,modelSha256: row.model},set);
	assert.deepEqual(api.require,{php: ">=8.4 <8.5","brick/math": "1.0.0"});assert.equal(model.sourceIdentity.modules.find(m=>m.module==="Owned").source.sha256,author.source);
	assert.equal(model.sourceIdentity.sourceTreeSha256,author.tree);assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,author.review);
	assert.equal(exchangeBindingHash(model.bindingIr),row.identity.bindingIrSha256);assert.equal(row.identity.reviewedSourceSha256,author.review===null?null:sha256(author.review));
	assert.deepEqual(applicationContract(model.bindingIr),author.contract);assert.deepEqual(row.contract,author.contract);
	const {bundledBrickMath}=await load("src/backends/php/brick-math.mjs");for(const [path,source] of Object.entries(bundledBrickMath())) assert.deepEqual(all.component.get("php/"+path),Buffer.from(source));
	const boundApi=all.api.get("src/Api.php"),embed=[...all.component.keys()].filter(p=>p.startsWith("compiled/") && p.endsWith("/src/Api.php"));
	assert.equal(embed.length,1);assert.deepEqual(all.component.get(embed[0]),boundApi);
	for(const fn of ["apply_tariff_with_host_fields","echo_tariff_with_host_fields","visit_application_quote","pass_application_quote","make_tariff","with_recovery","staged_quote"])assert.ok(boundApi.includes(Buffer.from("function "+fn+"(")),fn);
	assert.deepEqual(row.observer.runtimeIdentity,row.runtime);assert.equal(row.observer.testOnly,true);
	return {inventories,libs,npmLocks,api: sha256(boundApi),component: set.componentIdentity,files: receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))};
}
