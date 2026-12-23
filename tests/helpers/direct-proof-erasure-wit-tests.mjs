/**
 * Compiler-free controls for WIT/WASI direct proof erasure.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { compileWitPackageModel } from "../../src/backends/wit/generate.mjs";
import {
	renderWitHostHeader, renderWitHostSource
} from "../../src/backends/wit/copied-host.mjs";
import { directProofErasureReview } from "./direct-proof-erasure-fixture.mjs";
import { assertProofErasedWit } from "./direct-proof-erasure-wit-report.mjs";

const forbidden = /(?:\bTrue\b|\bproof\b|_before|_after)/iu;
const callerForbidden = /(?:True\.intro|_before|_after)/u;

test("WIT direct proof API exposes one word and no proof slot", () => {
	const model = compileWitPackageModel(directProofErasureReview());
	assert.ok(model.copied);
	assertProofErasedWit(model.wit);
	assert.deepEqual(model.manifest.declarations, [{
		id: "lean:DirectProofErasure.keep", witName: "keep"
	}]);
	assert.equal(model.copied.surface.functions.length, 1);
	assert.equal(model.copied.surface.functions[0].parameters.length, 1);
	const header = renderWitHostHeader(model.copied);
	assert.match(header
		, /directprooferasure_wasmtime_call\([\s\S]*?const wasmtime_component_val_t \*args, size_t count,[\s\S]*?wasmtime_component_val_t \*out\);/u);
	assert.doesNotMatch(header, forbidden);
	const host = renderWitHostSource(model.copied, new Uint8Array());
	assert.equal((host.match(/uint32_t value = \{0\};/gu) ?? []).length, 1);
	assert.match(host, /uint32_t value_1 = \{0\};/u);
	assert.match(host, /directprooferasure_keep\(value, &value_1/u);
});

test("WIT documentation cannot supply a signature or hide an extra parameter", () => {
	const keep = "keep: func(value: u32) -> u32;";
	const doc = "  /// Return one runtime word while two closed proof arguments remain compiler-owned.\n";
	assertProofErasedWit(keep + "\n" + doc + keep);
	assertProofErasedWit(doc + keep, "value", true);
	assert.throws(() => assertProofErasedWit(keep + "\n  /// " + keep));
	assert.throws(() => assertProofErasedWit("/// " + keep, "value", true));
	const legacy = keep.replace("value", "arg0");
	assertProofErasedWit(legacy + "\n" + legacy, "arg0");
	assert.throws(() => assertProofErasedWit(legacy + "\n" + legacy));
	for(const argument of ["proof: u32", "_before: u32", "_after: u32", "extra: u32"])
	{
		const leaked = keep + "\n" + doc + keep.replace("value:", argument + ", value:");
		assert.throws(() => assertProofErasedWit(leaked));
		assert.throws(() => assertProofErasedWit(leaked, "value", true));
	}
});

test("WIT direct proof caller supplies one payload and the negative probe supplies three", async () => {
	const source = await readFile(
		"tests/fixtures/direct-proof-erasure-consumers/wit-wasi.c", "utf8"
	);
	assert.match(source
		, /directprooferasure_wasmtime_call\([\s\S]*?session, "keep", &input, 1, &output\)/u);
	assert.match(source, /direct-proof-wit-wasi:%u/u);
	assert.doesNotMatch(source, callerForbidden);
	const installed = await readFile(
		"tests/direct-proof-erasure-wit-installed.test.mjs", "utf8"
	);
	assert.match(installed, /wasmtime_component_val_t args\[3\]/u);
	assert.match(installed
		, /directprooferasure_wasmtime_call\([\s\S]*?session, "keep", args, 3, &output\)/u);
	assert.match(installed
		, /Unknown export, invalid WIT input or 16 MiB conversion limit/u);
});

test("WIT direct proof runner owns both routes and retained verification", async () => {
	const source = await readFile(
		"scripts/run-direct-proof-erasure-wit-ci.sh", "utf8"
	);
	for(const required of [
		"LEAN_BRIDGE_DIRECT_PROOF_WIT_TEST=1"
		, "LEAN_BRIDGE_DIRECT_PROOF_WIT_ROUTES"
		, "LEAN_BRIDGE_DIRECT_PROOF_WIT_OUTPUT"
		, "for route in ordinary reviewed"
		, "check-direct-proof-erasure-wit-ci.mjs"
	]) assert.ok(source.includes(required), required);
	assert.doesNotMatch(source, /continue-on-error/u);
	const workflow = await readFile(
		".github/workflows/consumer-matrix.yml", "utf8"
	);
	for(const required of [
		"id: direct_proof_wit"
		, "bash scripts/run-direct-proof-erasure-wit-ci.sh"
		, "name: direct-proof-erasure-wit-${{ github.sha }}"
		, "steps.direct_proof_wit.outcome != 'success'"
	]) assert.ok(workflow.includes(required), required);
});
