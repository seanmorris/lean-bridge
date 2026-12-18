/**
 * Keep original Python/Ruby generated identities verifiable after close repairs.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { sha256 } from "../src/capsule/node.mjs";
import { createCompiledNativeModel } from "../src/build/native-graph-model.mjs";
import { generateOwnedPythonPackage } from "../src/backends/python/owned-package.mjs";
import { ownedPythonRuntime } from "../src/backends/python/owned-runtime.mjs";
import { ownedRubyCloseProducer } from "./helpers/owned-ruby-borrow-evidence.mjs";
import { moduleAtProducerWithSourceReads } from "./helpers/producer-module.mjs";
import { beforeManagedCloseGenerated, historicalManagedClosePythonPackage
	, historicalManagedCloseRubyPackage } from "./helpers/managed-close-generated-history.mjs";

const capabilities = { ownedGraphs: true, ownedHostCallbacks: true
	, ownedInputTransfers: true, ownedAnchoredResults: true };
const options = { transferredInputs: true, anchoredResults: true };
// Reverse the close change from its actual generator, before later Ruby conversions.
const rubyGenerator = async () => {
	const { generateOwnedRubyPackage } = await moduleAtProducerWithSourceReads(
		ownedRubyCloseProducer, "src/backends/ruby/owned-package.mjs");
	const { ownedRubyRuntime } = await moduleAtProducerWithSourceReads(
		ownedRubyCloseProducer, "src/backends/ruby/owned-runtime.mjs");
	return [generateOwnedRubyPackage, ownedRubyRuntime];
};

for(const [language, path, generator, restore] of [
	["python", "docs/evidence/owned-python-borrows-20260930.json"
		, () => [generateOwnedPythonPackage, ownedPythonRuntime]
		, historicalManagedClosePythonPackage]
	, ["ruby", "docs/evidence/owned-ruby-borrows-20260930.json"
		, rubyGenerator, historicalManagedCloseRubyPackage]
]) test(`${language} close repair reconstructs only authenticated generated predecessors`, async () => {
	const [generate, runtime] = await generator();
	const record = JSON.parse(await readFile(path, "utf8"));
	for(const item of record.runtime)
	{
		const model = createCompiledNativeModel(item.input, capabilities);
		const generated = generate(model.bindingIr, null, options);
		const source = runtime(generated.c.prefix, options), expected = item.runtimeSha256;
		assert.notEqual(sha256(source), expected);
		const prior = beforeManagedCloseGenerated(source, expected);
		assert.equal(sha256(prior), expected);
		assert.equal(beforeManagedCloseGenerated(prior, expected), prior);
		assert.equal(beforeManagedCloseGenerated(source, "0".repeat(64)), source);
		const unknown = source + "\n# unrecorded generated edit\n";
		assert.equal(beforeManagedCloseGenerated(unknown, expected), unknown);
	}
	for(const item of record.packages)
	{
		const model = createCompiledNativeModel(item.input, capabilities);
		const current = generate(model.bindingIr, null, options);
		const expected = item.adapterReceipt[`${language}Values`];
		const prior = restore(current, expected);
		assert.notEqual(current.contract.runtimeSha256, expected.runtimeSha256);
		assert.deepEqual(prior.contract, expected);
		assert.deepEqual(JSON.parse(prior.files["binding-manifest.json"]).contract, expected);
		assert.strictEqual(restore(prior, expected), prior);
	}
});
