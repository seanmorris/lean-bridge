/**
 * Compiler-free controls for native PHP and PHP-Wasm proof erasure.
 *
 * @file
 */
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson } from "../../src/capsule/node.mjs";
import { generateCopiedPhpPackage } from "../../src/backends/php/copied-values.mjs";
import { generateCopiedPhpZendAdapter } from "../../src/backends/php/copied-zend.mjs";
import { phpParameterNames } from "../../src/backends/php/copied-names.mjs";
import { parameterNamesKey } from "../../src/binding-ir/public-parameters.mjs";
import { copiedCleanEnvironment, runCopied } from "./copied-fixture-install.mjs";
import { directProofErasureReview } from "./direct-proof-erasure-fixture.mjs";
import {
	directProofErasurePhpComponentFact
	, directProofErasurePhpComponentFactKeys
} from "./direct-proof-erasure-packages.mjs";
import {
	assertDirectProofErasurePhpApi, checkDirectProofErasurePhpRecords
	, directProofErasurePhpConsumerSource, directProofErasurePhpParameter
	, directProofErasurePhpReturnType
	, validateDirectProofErasurePhpBuildFact
} from "./direct-proof-erasure-php-report.mjs";
import { directProofErasureHostedProducer } from "./hosted-matrix-producers.mjs";
import { saveLakeFile } from "./lake-workspace.mjs";

test("PHP direct proof facts identify both compiled components", () => {
	const hash = suffix => suffix.repeat(64).slice(0, 64);
	const component = prefix => ({
		artifactsSha256: hash(prefix)
		, bindingIrFileSha256: hash("b")
		, bindingIrSha256: hash("c")
		, componentReceiptSha256: hash("d")
		, erasedProofs: 2
		, generatedLeanSha256: hash("e")
		, metadataSha256: hash("f")
		, modelSha256: hash("0")
		, runtimeParameters: 1
	});
	const native = component("a");
	native.nativeComponentReceiptSha256 = native.componentReceiptSha256;
	delete native.componentReceiptSha256;
	const fact = directProofErasurePhpComponentFact({
		native, phpWasm: component("1")
	});
	assert.deepEqual(Object.keys(fact).sort()
		, [...directProofErasurePhpComponentFactKeys].sort());
	assert.ok(Object.values(fact).every(value => value !== undefined));
});

test("PHP direct proof report accepts canonical facts in any key order", () => {
	const hash = suffix => suffix.repeat(64).slice(0, 64);
	const component = prefix => ({
		artifactsSha256: hash(prefix)
		, bindingIrFileSha256: hash("b")
		, bindingIrSha256: hash("c")
		, componentReceiptSha256: hash("d")
		, erasedProofs: 2
		, generatedLeanSha256: hash("e")
		, metadataSha256: hash("f")
		, modelSha256: hash("0")
		, runtimeParameters: 1
	});
	const native = component("a");
	native.nativeComponentReceiptSha256 = native.componentReceiptSha256;
	delete native.componentReceiptSha256;
	const fact = {
		...directProofErasurePhpComponentFact({
			native, phpWasm: component("1")
		})
		, archives: Object.fromEntries(["a", "b", "c", "d"].map((key
			, index) => [key, hash(String(index + 2))]))
		, packageSetReceiptSha256: hash("9")
	};
	const reversed = Object.fromEntries(Object.entries(fact).reverse());
	assert.equal(validateDirectProofErasurePhpBuildFact(reversed), reversed);
	assert.throws(() => validateDirectProofErasurePhpBuildFact({
		...reversed, unexpected: true
	}));
});

test("PHP direct proof callers retain each author route's exact binder", async () => {
	const fixture = await readFile(
		"tests/fixtures/direct-proof-erasure-consumers/php.php", "utf8"
	);
	for(const [route, parameter] of [
		["ordinary", "arg0"], ["reviewed", "value"]
	]) {
		assert.equal(directProofErasurePhpParameter(route), parameter);
		const native = directProofErasurePhpConsumerSource(fixture, {
			route, profile: "php-native"
		});
		assert.match(native, new RegExp(`getName\\(\\) === '${parameter}'`, "u"));
		assert.match(native, new RegExp(
			`keep\\(_before: true, ${parameter}: 0, _after: true\\)`, "u"
		));
		assert.equal(directProofErasurePhpReturnType("php-native"), "int");
		const wasm = directProofErasurePhpConsumerSource(fixture, {
			route, profile: "php-wasm"
		});
		assert.match(wasm, /use Brick\\Math\\BigInteger;/u);
		assert.match(wasm, /getName\(\) === BigInteger::class/u);
		assert.match(wasm, new RegExp(
			`keep\\(_before: true, ${parameter}: BigInteger::of\\(0\\), _after: true\\)`, "u"
		));
		assert.match(wasm, /keep\(\$input\)->isEqualTo\(\$input\)/u);
		assert.equal(directProofErasurePhpReturnType("php-wasm")
			, "\\Brick\\Math\\BigInteger");
	}
	assert.throws(() => directProofErasurePhpParameter("unknown"));
	assert.throws(() => directProofErasurePhpReturnType("unknown"));
});

test("a PHP report cannot select its own signature format", async () => {
	for(const [producerCommit, expected] of [
		[directProofErasureHostedProducer, 1], ["a".repeat(40), 2]
	]) {
		const schemaVersion = expected === 1 ? 2 : 1;
		const route = "ordinary";
		const read = async () => Buffer.from(canonicalJson({ producerCommit, route, schemaVersion }));
		await assert.rejects(checkDirectProofErasurePhpRecords(read, {
			producerCommit, route, version: schemaVersion
		}), { code: "ERR_ASSERTION", actual: schemaVersion, expected });
	}
});

test("archived PHP-Wasm takes mixed, while current APIs require BigInteger", () => {
	const type = directProofErasurePhpReturnType("php-wasm");
	for(const [route, name] of [["ordinary", "arg0"], ["reviewed", "value"]])
	{
		const api = `/** @param ${type} $${name} */ function keep(mixed $${name}): ${type}`;
		assertDirectProofErasurePhpApi(api, "php-wasm", route, 1);
		assert.throws(() => assertDirectProofErasurePhpApi(api, "php-wasm", route, 2));
		assert.throws(() => assertDirectProofErasurePhpApi(
			api.replace("mixed", type), "php-wasm", route, 1));
	}
});

test("Current PHP calls expose the runtime binder without changing proof or ABI slots", () => {
	for(const route of ["ordinary", "reviewed"])
	{
		const ir = directProofErasureReview();
		const fn = ir.declarations[0];
		fn.parameters[0].name = directProofErasurePhpParameter(route, 1);
		fn.source.extensions[parameterNamesKey] = ["value"];
		fn.documentation.summary = "Return one word after proof erasure. */ ?> @internal";
		const original = structuredClone(ir);
		assert.equal(directProofErasurePhpParameter(route, 2), "value");
		for(const [profile, generate] of [
			["php-native", generateCopiedPhpPackage]
			, ["php-wasm", generateCopiedPhpZendAdapter]
		]) {
			const api = generate(ir)["src/Api.php"];
			assertDirectProofErasurePhpApi(api, profile);
			assert.match(api, /Return one word after proof erasure\. \* \//u);
			assert.doesNotMatch(api, /\?>|@internal/u);
			assert.throws(() => assertDirectProofErasurePhpApi(api.replaceAll("$value", "$arg0"), profile));
			assert.deepEqual(ir, original);
		}
	}
});

test("PHP arguments cannot shadow the receiver, superglobals, or other arguments", () => {
	const fn = directProofErasureReview().declarations[0];
	const names = ["this", "_GET", "__lbBudget", "class", "n!", "n_u21_", "n!", null];
	fn.parameters = names.map((_, index) => ({ name: "arg" + index }));
	assert.equal(phpParameterNames(fn), null);
	fn.source.extensions[parameterNamesKey] = names;
	assert.deepEqual(phpParameterNames(fn), [
		"this_", "_GET_", "__lbBudget_", "class_"
		, "n_u21_", "n_u21__2", "n_u21__3", "arg7"
	]);
});

test("PHP direct proof callers expose one word and refuse named proof arguments", async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-direct-proof-php-static-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	const api = generateCopiedPhpPackage(directProofErasureReview())["src/Api.php"];
	assert.match(api, /namespace LeanDirectprooferasure;/u);
	assert.match(api, /function keep\(mixed \$value\): int/u);
	assert.doesNotMatch(api, /(?:\bTrue\b|\bproof\b|_before|_after)/iu);
	const model = `<?php
namespace LeanDirectprooferasure;
function keep(mixed $value): int { return $value; }
`;
	await saveLakeFile(root, "model.php", model);
	const caller = (await readFile(
		"tests/fixtures/direct-proof-erasure-consumers/php.php", "utf8"
	)).replace("require 'vendor/autoload.php';", "require __DIR__ . '/model.php';");
	await saveLakeFile(root, "consumer.php", caller);
	const php = process.env.LEAN_BRIDGE_PHP ?? "/usr/bin/php";
	const syntax = await runCopied(php, ["-n", "-l", "consumer.php"], root);
	assert.equal(syntax.stderr, "");
	const run = await runCopied(php, ["-n", "consumer.php"], root
		, { ...copiedCleanEnvironment, PATH: "/usr/bin:/bin" });
	assert.equal(run.stderr, "");
	assert.equal(run.stdout, "direct-proof-php:1005\n");
});

test("PHP direct proof runner owns both routes and retained verification", async () => {
	const source = await readFile("scripts/run-direct-proof-erasure-php-ci.sh", "utf8");
	for(const required of [
		"LEAN_BRIDGE_DIRECT_PROOF_PHP_TEST=1"
		, "LEAN_BRIDGE_DIRECT_PROOF_PHP_ROUTES"
		, "LEAN_BRIDGE_DIRECT_PROOF_PHP_OUTPUT"
		, "for route in ordinary reviewed"
		, "check-direct-proof-erasure-php-ci.mjs"
	]) assert.ok(source.includes(required), required);
	assert.doesNotMatch(source, /continue-on-error/u);
	const installed = await readFile(
		"tests/direct-proof-erasure-php-installed.test.mjs", "utf8");
	assert.match(installed, /assertDirectProofErasurePhpComponents/u);
	assert.match(installed, /retainDirectProofErasurePhpComponents/u);
	assert.doesNotMatch(installed, /join\(outputRoot, "bundle"\)/u);
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	for(const required of [
		"id: direct_proof_php"
		, "bash scripts/run-direct-proof-erasure-php-ci.sh"
		, "name: direct-proof-erasure-php-${{ github.sha }}"
		, "steps.direct_proof_php.outcome != 'success'"
	]) assert.ok(workflow.includes(required), required);
});
