/** @file Authenticate one installed SDK, the authoring route, and the original caller before linking. */
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readOwnedPerlCallbackVariantTar as readPackage} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {componentRecordFields} from "./candidate-component-record-fields.mjs";
import {witPositionFacts} from "./candidate-wit-positions.mjs";
import {publicWitCaller} from "./successor-wit-fixtures.mjs";

/**
 * Check package bytes in memory. Only materialize a validated SDK when running a local caller.
 *
 * @param options - Independent reference, build row, archived receipt and fresh destination.
 */
export async function installWitSdk(options)
{
	const {suite,ref,row,built,report,dir,artifactRoot,sdk,repair=false}=options;
	const receiptPath=join(dir,"handoff/package-set-receipt.json");
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath,artifactRoot});
	assert.deepEqual([row.path,report.path,result.receiptSha256,receipt.source.treeSha256],[built.route,built.route,built.receipt,row.sourceTree]);
	assert.deepEqual(receipt.packages,report.packages);assert.equal(report.receiptSha256,built.receipt);
	assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages,{name}=pkg;
	assert.deepEqual([pkg.target,pkg.runtimeDelivery,pkg.runtimeIdentity,pkg.artifacts],["wit-wasi","embedded",built.runtime,[built.archive]]);
	const files=readPackage(await readFile(join(artifactRoot,built.archive.path)),name+"-"+pkg.version+"-wit-wasi");
	const manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);
	assert.equal(manifest.toString(),canonicalJson(m));assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	const component=sha256(files.get("component/"+name+".wasm"));
	assert.deepEqual([m.name,m.runtimeIdentity,m.bindingIrSha256,m.componentSha256,m.wasmtime],[name,built.runtime,built.binding,component,"42.0.1"]);
	if(!repair)assert.deepEqual([component,built.model,built.binding],[row.component,row.model,row.binding]);
	assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),built.runtime);
	const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),ir=model.bindingIr;
	assert.deepEqual(files.get("share/lean-bridge/component/model.json"),bytes);assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),ir);
	assert.deepEqual([sha256(bytes),report.modelSha256,hashBindingIr(ir),report.bindingIrSha256,built.source],[built.model,built.model,built.binding,built.binding,row.sourceTree]);
	assert.deepEqual(model.sourceIdentity,m.sourceIdentity);assert.equal(model.sourceIdentity.sourceTreeSha256,row.sourceTree);
	const config=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))),review=model.sourceIdentity.reviewedBindingIr;
	assert.deepEqual(config.targets["wit-wasi"],{name,version: pkg.version});assert.equal(Boolean(review),row.path==="reviewed-ir");
	if(review)
	{
		assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u);assert.equal(sha256(await readFile(join(dir,review.path))),review.sourceSha256);
	}
	else assert.ok(config.exports.length);
	const caller=await publicWitCaller(suite,ir);assert.equal(sha256(caller),row.facts.caller);assert.equal(built.caller,row.facts.caller);
	if(suite==="wit-collections")assert.deepEqual(componentRecordFields(suite,ir,caller),row.facts.fields);
	else assert.deepEqual(witPositionFacts(suite,ir,caller),ref.original.positions);
	const libraries=Object.fromEntries(Object.entries(m.files).filter(([p])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)).map(([p,id])=>[p,id.sha256]));
	assert.equal(Object.keys(libraries).length,6);assert.deepEqual(Object.keys(libraries).sort(),Object.keys(row.facts.libraries).sort());
	for(const [file,data] of files)
	{
		if(file!=="lean-bridge-package.json")assert.deepEqual(m.files[file],{bytes: data.length,sha256: sha256(data)});
		if(sdk)
		{
			await mkdir(dirname(join(sdk,file)),{recursive: true});await writeFile(join(sdk,file),data,{flag: "wx"});
		}
	}
	const expected=structuredClone(report.observation??report.result??{checks: report.checks});
	delete expected.libraries;delete expected.loadedLibraries;
	assert.equal(sha256(canonicalJson(expected)),built.observation);assert.equal(expected.checks,row.facts.checks);
	if(row.facts.result)assert.deepEqual(expected,row.facts.result);
	else assert.deepEqual([expected.calls,expected.rejections],[row.facts.calls,row.facts.rejected]);
	return {sdk,name,caller,libraries,expected,built};
}
