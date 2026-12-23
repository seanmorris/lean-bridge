/**
 * Original record names and exact constructors shared by FFI and Zend packages.
 *
 * @file
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { compilePrimitiveCSurface } from "../src/backends/c/primitive-surface.mjs";
import { generateCopiedNativeCalls } from "../src/backends/c/native-copied-values.mjs";
import { finRecordCompilerModel } from "./helpers/fin-record-model.mjs";
import { compileCopiedPhpModel } from "../src/backends/php/copied-model.mjs";
import { generateCopiedPhpPackage } from "../src/backends/php/copied-values.mjs";
import { generateCopiedPhpZendAdapter } from "../src/backends/php/copied-zend.mjs";
import { collectionReviewedIr } from "./helpers/collection-fixture.mjs";
import { corpusLibraries } from "./fixtures/type-corpus/cases.mjs";
import { corpusReviewedIr } from "./helpers/type-corpus-reviewed-ir.mjs";
import { corpusPhpRequest, corpusPhpSource } from "./helpers/type-corpus-php-source.mjs";
import { checkPhpGraphSignatures } from "./helpers/php-graph-signatures.mjs";
import { currentPhpConsumer } from "./helpers/current-php-consumer.mjs";
import { runCopied } from "./helpers/copied-fixture-install.mjs";
import { saveLakeFile } from "./helpers/lake-workspace.mjs";

const generators = [
	["ffi", generateCopiedPhpPackage]
	, ["zend32", ir => generateCopiedPhpZendAdapter(ir, { integerBits: 32 })]
	, ["zend64", ir => generateCopiedPhpZendAdapter(ir, { integerBits: 64 })]
];

test("PHP collections preserve all source properties and escape keyword class names", () => {
	for(const integerBits of [32, 64])
	{
		const model = compileCopiedPhpModel(collectionReviewedIr(), { integerBits });
		const records = model.surface.copies.filter(copy => copy.record);
		assert.equal(records.length, 7);
		assert.equal(model.surface.functions.length, 35);
		assert.equal(records.find(copy => copy.record.name === "Empty").publicName, "Empty_");
		for(const copy of records)
			assert.deepEqual(copy.fields.map(field => field.publicName), copy.record.fields.map(field => field.name));
		assert.equal(records.find(copy => copy.record.name === "Primitives").fields.length, 19);
	}
	for(const [, generate] of generators)
	{
		const ir = collectionReviewedIr(), files = generate(ir);
		assert.deepEqual(files, generate(structuredClone(ir)));
		assert.match(files["src/Api.php"], /final readonly class Empty_/u);
		assert.match(files["src/Api.php"], /public Bytes \$bytes;/u);
		assert.match(files["src/Api.php"], /public string \$char;/u);
		assert.doesNotMatch(files["src/Api.php"], /public string \$char_;/u);
		assert.doesNotMatch(files["src/Api.php"], /FFI|CData|lean_ctor_|uint32_t/u);
	}
});

test("PHP record names retain underscores and reject reserved variables or escaped collisions", () => {
	const original = collectionReviewedIr();
	const renamed = structuredClone(original), pair = renamed.types.find(type => type.name === "Pair");
	pair.fields[0].name = "class"; pair.fields[1].name = "tail__";
	for(const [, generate] of generators)
	{
		const files = generate(renamed);
		assert.match(files["src/Api.php"], /mixed \$class, mixed \$tail__/u);
		assert.match(files["src/Internal/Native.php"], /\$value->class\b/u);
		assert.match(files["src/Internal/Native.php"], /\$value->tail__\b/u);
		const duplicate = structuredClone(renamed);
		duplicate.types.find(type => type.name === "Pair").fields[1].name = "class_";
		assert.throws(() => generate(duplicate), /reserved|duplicated|collid/iu);
		for(const field of ["this", "GLOBALS", "_SERVER", "__lbBudget"])
		{
			const invalid = structuredClone(original);
			invalid.types.find(type => type.name === "Pair").fields[0].name = field;
			assert.throws(() => generate(invalid), /reserved|invalid|collid/iu);
		}
		for(const name of ["Empty_", "eMpTy_", "Bytes", "BigInteger", "Internal"])
		{
			const invalid = structuredClone(original);
			invalid.types.find(type => type.name === "Single").name = name;
			assert.throws(() => generate(invalid), /reserved|duplicated|collid/iu);
		}
	}
});

test("PHP and C select the same checked inputs for bounds stored on nominal fields", () => {
	const model = structuredClone(finRecordCompilerModel());
	for(const fn of model.bindingIr.declarations)
		fn.source.extensions["lean-lang.org/parameter-names"] = fn.parameters.map(p => p.name);
	const files = generateCopiedPhpPackage(model.bindingIr);
	const surface = compilePrimitiveCSurface(model.bindingIr, {
		wordBits: model.pointerBits, callables: true, structuredCallables: true
		, compounds: true, lists: true, variants: true
	});
	const calls = generateCopiedNativeCalls(model, surface);
	const symbols = text => [...text.matchAll(/\b(lb_checked_[a-f0-9]{24})\(/gu)].map(m => m[1]);
	const ffi = symbols(files["src/Internal/Native.php"]);
	const zend = generateCopiedPhpZendAdapter(model.bindingIr);
	const extension = Object.keys(zend).find(path => path.startsWith("extension/"));
	assert.deepEqual(new Set(symbols(zend[extension])), new Set(symbols(calls)));
	assert.match(zend["src/Api.php"], /final class Tile_sumInput/u);
	assert.doesNotMatch(zend["src/Api.php"], /Make_shapeInput/u);
	assert.doesNotMatch(zend["src/Internal/Native.php"], /FFI/u);
	assert.equal(new Set(ffi).size, 12);
	assert.deepEqual(new Set(ffi), new Set(symbols(calls)));
	assert.match(files["src/Api.php"], /final class Tile_sumInput/u);
	assert.doesNotMatch(files["src/Api.php"], /Make_shapeInput/u);
	assert.ok(calls.includes(JSON.stringify('[0,"validation.fin",["digit"],{"bound":"5"}]')));
	assert.ok(calls.includes(JSON.stringify('[0,"validation.fin",["never","value"],{"bound":"0"}]')));
});

const php = process.env.LEAN_BRIDGE_PHP ?? "/usr/bin/php";

test("LeanStructured keeps the recursive caller intact and requires the ordinary name check", async () => {
	const root = "tests/fixtures/structured-callable-consumers";
	const recursive = await readFile(join(root, "php-recursive.php"), "utf8");
	const ordinary = await readFile(join(root, "php.php"), "utf8");
	const adapt = source => currentPhpConsumer(source, "LeanStructured");
	const strict = recursive.replace("strict_types=0", "strict_types=1");
	assert.notEqual(strict, recursive);
	assert.equal(adapt(recursive), recursive);
	assert.equal(adapt(strict), strict);
	assert.match(adapt(ordinary), /check\(matchesParameter\(\$parameter\)/u);
	assert.throws(() => adapt(recursive.replaceAll("call_recursive", "unknown")), /structured/u);
	assert.throws(() => adapt(ordinary + "LeanStructured\\call_recursive("), /php-recursive/u);
	assert.throws(() => adapt(ordinary.replace("getName()", "missing()")), /structured/u);
	assert.throws(() => adapt(recursive.replace("isPassedByReference()", "missing()")), /php-recursive/u);
	assert.throws(() => adapt(recursive + recursive), /php-recursive/u);
});

test("PHP graph signatures agree with all eight installed consumers before loading Lean",
	{ skip: !existsSync(php) }, () => checkPhpGraphSignatures(php));

test("checked calls expose only constrained inputs and reject malformed diagnostics",
	{ skip: !existsSync(php) }, async t => {
		const root = await mkdtemp(join(tmpdir(), "lean-php-checked-"));
		t.after(() => rm(root, { recursive: true, force: true }));
		const ir = JSON.parse(await readFile("integrations/guarantees/consumers/intervals.binding-ir.json", "utf8"));
		assert.doesNotMatch(generateCopiedPhpPackage(ir)["src/Api.php"], /WidthInput/u);
		assert.doesNotMatch(generateCopiedPhpZendAdapter(ir)["src/Api.php"], /WidthInput/u);
		for(const fn of ir.declarations)
			fn.source.extensions["lean-lang.org/parameter-names"] = fn.parameters.map(p => p.name);
		const files = generateCopiedPhpPackage(ir);
		assert.deepEqual(JSON.parse(files["binding-manifest.json"]).exports.slice(-2),
			["LeanIntervals\\Checked\\WidthInput", "LeanIntervals\\Checked\\WidthsInput"]);
		for(const [file, bytes] of Object.entries(files)) await saveLakeFile(root, file, bytes);
		const ordinary = collectionReviewedIr();
		for(const fn of ordinary.declarations)
			fn.source.extensions["lean-lang.org/parameter-names"] = fn.parameters.map(p => p.name);
		assert.doesNotMatch(generateCopiedPhpPackage(ordinary)["src/Api.php"], /function tryCreate/u);
		await saveLakeFile(root, "issue.php", String.raw`<?php
require 'src/Api.php';
$method = new ReflectionMethod(LeanIntervals\Internal\Native::class, 'issue');
$read = fn($data, $status = 1) => $method->invoke(null, $status, $data, 2, [['interval.reversed', 'hi']]);
// Only the FFI entry can have a null pointer instead of a diagnostic string.
if ($argv[1] === 'ffi' && $read(null) !== null) throw new RuntimeException('Missing diagnostic');
foreach ([
    '[0,"validation.rejected",[],{}]', '[0,"interval.reversed",[0,1,"hi"],{}]',
    '[0,"validation.fin",[],{"bound":"18446744073709551616"}]',
    '[1,"validation.fin",[],{"boundArgument":0}]'
] as $wire) {
    $issue = $read($wire);
    if ($issue['kind'] !== 'validation' || $issue['status'] !== 1) throw new RuntimeException($wire);
}
foreach ([
    '[0,"interval.reversed",["lo"],{}]', '[0,"other.error",["hi"],{}]',
    '[0,"validation.rejected",[-1],{}]', '[2,"validation.rejected",[],{}]',
    '[0,"validation.rejected",[],{"private":"data"}]', '[1,"validation.fin",[],{"boundArgument":1}]',
    '[1,"validation.fin",[],{"bound":3}]', '[0,"validation.rejected",{},{}]', '[]', '{'
] as $wire) {
    try { $read($wire); } catch (UnexpectedValueException|JsonException $e) { continue; }
    throw new RuntimeException("Malformed issue accepted: $wire");
}
try { $read('[0,"validation.rejected",[],{}]', 2); }
catch (UnexpectedValueException $e) { exit(0); }
throw new RuntimeException('Unexpected status accepted');
`);
		await runCopied(php, ["-n", "issue.php", "ffi"], root);
		const wasm = join(root, "wasm");
		const zend = generateCopiedPhpZendAdapter(ir);
		assert.match(zend["src/Api.php"], /function width\(mixed \$interval\)/u);
		assert.match(zend["src/Api.php"], /final class WidthsInput/u);
		assert.doesNotMatch(generateCopiedPhpZendAdapter(ordinary)["src/Api.php"], /function tryCreate/u);
		for(const file of ["src/Api.php", "src/Internal/Native.php"])
			await saveLakeFile(wasm, file, zend[file]);
		await runCopied(php, ["-n", "../issue.php", "zend"], wasm);
	}
);

test("Shop and Telemetry callers check PHP names and integer widths before loading Lean",
	{ skip: !existsSync(php) }, async t => {
		const root = await mkdtemp(join(tmpdir(), "lean-php-reflection-"));
		t.after(() => rm(root, { recursive: true, force: true }));
		for(const library of corpusLibraries)
		{
			const lean = await readFile("tests/fixtures/type-corpus/"
				+ library.module.replaceAll(".", "/") + ".lean", "utf8");
			for(const route of ["ordinary-source", "reviewed-ir"])
			{
				const ir = corpusReviewedIr(library);
				for(const fn of ir.declarations)
				{
					// The two fixtures use simple grouped binders. Compare to the
					// independent table in the PHP caller, not to generated PHP.
					const line = lean.split("\n").find(s => s.startsWith("def " + fn.name + " "));
					const names = [...line.matchAll(/\(([a-zA-Z ]+) :/gu)].flatMap(m => m[1].split(" "));
					assert.equal(names.length, fn.parameters.length, fn.name);
					fn.source.extensions["lean-lang.org/parameter-names"] = route === "reviewed-ir"
						? fn.parameters.map(p => p.name) : names;
				}
				for(const [target, generate] of generators)
				{
					const wasm = target === "zend32";
					const profile = wasm ? "php-wasm" : "php-native";
					const request = corpusPhpRequest(library, profile);
					const source = corpusPhpSource("strict", profile, route, "named");
					await saveLakeFile(root, "request.json", JSON.stringify(request));
					// Reflect the actual declarations; omit the transport and model
					// the target width only in the independent expected types.
					const api = generate(ir)["src/Api.php"].replace("require_once __DIR__ . '/Internal/Native.php';", "");
					const reflection = source.split("$root = rtrim(__DIR__")[0]
						.replaceAll("PHP_INT_SIZE", wasm ? "4" : "8");
					await saveLakeFile(root, "Api.php", api);
					await saveLakeFile(root, "client.php", reflection
						+ "require 'Api.php'; declarations(json_decode(file_get_contents('request.json'), true)); echo 'ok';");
					const result = await runCopied(php, ["-n", "client.php"], root);
					assert.equal(result.stdout, "ok");
					assert.equal(result.stderr, "");
				}
			}
		}
	}
);

test("PHP record constructors parse and reject extra or uninitialized fields without a Lean runtime", { skip: !existsSync(php) }, async t => {
	const root = await mkdtemp(join(tmpdir(), "lean-bridge-php-collection-contract-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	for(const [profile, generate] of generators)
	{
		const ir = collectionReviewedIr();
		// Keep this syntax/constructor probe independent of Brick Math installation.
		ir.types.find(type => type.name === "Pair").fields[0].type = { kind: "primitive", name: "uint8" };
		const model = compileCopiedPhpModel(ir), pair = model.surface.copies.find(copy => copy.record?.name === "Pair");
		const empty = model.surface.copies.find(copy => copy.record?.name === "Empty");
		const directory = join(root, profile);
		for(const [path, source] of Object.entries(generate(ir)))
		{
			await saveLakeFile(directory, path, source);
			if(path.endsWith(".php")) await runCopied(php, ["-n", "-l", path], directory);
		}
		await saveLakeFile(directory, "check.php", `<?php
require __DIR__ . '/src/Api.php';
use LeanCollections\\{Pair, Empty_};
use LeanCollections\\Internal\\{Budget, Checks};
function check(bool $value): void { if (!$value) throw new RuntimeException('PHP record contract'); }
function reject(callable $call, string $kind): void { try { $call(); } catch (Throwable $error) { check($error instanceof $kind); return; } throw new RuntimeException('Missing rejection'); }
$value = new Pair(first: 42, second: "ok\\0");
check($value->first === 42 && $value->second === "ok\\0");
check(Checks::check${pair.index}($value, new Budget()) === $value);
check(Checks::check${empty.index}(new Empty_(), new Budget()) instanceof Empty_);
reject(fn() => new Pair('42', 'ok'), TypeError::class);
reject(fn() => new Pair(42, 1), TypeError::class);
reject(fn() => new Pair(256, 'ok'), ValueError::class);
reject(fn() => new Pair(42, 'ok', 1), ArgumentCountError::class);
reject(fn() => new Empty_(1), ArgumentCountError::class);
reject(fn() => $value->first = 7, Error::class);
reject(fn() => Checks::check${pair.index}((new ReflectionClass(Pair::class))->newInstanceWithoutConstructor(), new Budget()), TypeError::class);
reject(fn() => Checks::check${pair.index}((object) ['first' => 42, 'second' => 'ok'], new Budget()), TypeError::class);
echo 'php-collections-contract-ok';
`);
		const result = await runCopied(php, ["-n", "check.php"], directory);
		assert.equal(result.stdout, "php-collections-contract-ok"); assert.equal(result.stderr, "");
	}
});
