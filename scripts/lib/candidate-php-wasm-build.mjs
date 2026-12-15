/** @file Compare independent PHP-Wasm builds while keeping both complete handoffs for replay. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkPhpWasmHandoff } from "./candidate-php-wasm-handoff.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";
import { componentRecordFields } from "./candidate-component-record-fields.mjs";
import { replayWasmPackages } from "./candidate-php-wasm-installed.mjs";
import {zendPacketSuites,zendPacketFacts} from "./candidate-zend-packet-fields.mjs";

export const phpWasmSuites={
	"php-wasm-callables": ["php-wasm","callables","CALLABLE","installed PHP-Wasm callables preserve nineteen primitives in Node and Chromium"]
	, "php-wasm-compounds": ["php-wasm","compounds","COMPOUND","installed PHP-Wasm compounds preserve copied values in Node and Chromium"]
	, "php-wasm-structured-callables": ["php-wasm","structured-callables","STRUCTURED_CALLABLE","installed PHP-Wasm structured callbacks preserve eight copied shapes in every loading arrangement"]
};
export const wasmRecordSuite=["php-wasm","collections","COLLECTION","installed PHP-Wasm arrays and records preserve copied values in Node and Chromium"];

/**
 * Compare product identities and caller outcomes, not build-directory names or
 * TAP durations. Host-specific position attribution is a separate replay step.
 *
 * @param folder - Directory containing one original executed build.
 * @param suite - Named original candidate test.
 */
export async function checkPhpWasmBuild(folder,suite)
{
	const record=suite==="php-wasm-collections",packet=Object.hasOwn(zendPacketSuites,suite),[,fixture,,title]=record ? wasmRecordSuite : (zendPacketSuites[suite]??phpWasmSuites[suite]); checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const {reports}=JSON.parse(await readFile(join(folder,"report.json"))); assert.deepEqual(reports.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	const rows=[];
	for(const row of reports)
	{
		const dir=join(folder,row.path),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"handoff/package-set-receipt.json")});
		assert.deepEqual(row.packages,receipt.packages);assert.equal(result.archives,3);assert.equal(row.receiptSha256,result.receiptSha256);
		const modelBytes=await readFile(join(dir,"model.json")),model=JSON.parse(modelBytes),setBytes=await readFile(join(dir,"php-wasm-package-set.json")),set=JSON.parse(setBytes);
		checkPhpWasmHandoff(model,set,receipt.packages);
		assert.equal(row.modelSha256,sha256(modelBytes)); assert.equal(row.bindingIrSha256,hashBindingIr(model.bindingIr)); assert.equal(row.bindingIrSha256,model.bindingIrSha256);
		assert.equal(row.sourceTreeSha256,receipt.source.treeSha256); assert.equal(row.sourceTreeSha256,model.sourceIdentity.sourceTreeSha256);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))),review=model.sourceIdentity.reviewedBindingIr;
		const slug=fixture==="structured-callables" ? "structured" : fixture;
		assert.deepEqual(cfg.targets["php-wasm"],{npm: {name: "lean-bridge-"+slug+"-wasm",version: "1.0.0"},composer: {name: "lean-bridge-"+slug+"/wasm",version: "1.0.0"}});
		assert.equal(Boolean(review),row.path==="reviewed-ir");
		if(review)
		{
			assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u);assert.equal(review.sourceSha256,sha256(await readFile(join(dir,review.path))));
		}
		else assert.ok(cfg.exports.length);
		assert.equal(row.profile,"php-wasm"); assert.equal(row.sourceRemovedBeforeInstallation,true);
		const e=row.phpWasm??row; assert.equal(e.executions.length,12);
		const calls=e.executions.map(x=>[x.realm,x.arrangement,x.loading,x.mode,x.observation?.checks??x.checks]);
		const facts={};
		if(packet)
		{
			facts.installed=await replayWasmPackages(dir,suite,row);
			facts.packet=await zendPacketFacts(suite,model.bindingIr,row);
		}
		if(record)
		{
			const {phpWasmCollectionConsumer: caller,phpWasmCollectionRequest: request,phpWasmCollectionDocumentation: doc}=await import("../../tests/helpers/php-wasm-collection-fixture.mjs");
			const verified=await replayWasmPackages(dir,suite,row);assert.deepEqual(row.documentation,doc());
			for(const mode of ["weak","strict"])
			{
				const source=caller(mode,row.path),hash=sha256(source);assert.equal(e.consumerSources[mode],hash);assert.equal(e.deployment[mode+".php"].sha256,hash);
				const fields=componentRecordFields(suite,model.bindingIr,source);if(facts.fields) assert.deepEqual(facts.fields,fields);else facts.fields=fields;
			}
			for(const k of ["composer","embedded"]) assert.equal(e.requests[k],sha256(request(k)));
			facts.installed={...verified,sources: e.consumerSources,requests: e.requests,driver: e.driverSha256,node: e.nodeSha256,browser: e.browserSha256};
		}
		rows.push({path: row.path,packages: receipt.packages,receipt: result.receiptSha256,model: row.modelSha256,binding: row.bindingIrSha256,sourceTree: row.sourceTreeSha256,set: sha256(setBytes),runtime: set.runtimeIdentity,calls,...facts});
	}
	return rows;
}
