/**
 * Exercise the installed PHP reflection predicates against generated APIs
 * without compiling or calling Lean. Keep the transport checks separate.
 *
 * @file
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { generateCopiedPhpPackage } from "../../src/backends/php/copied-values.mjs";
import { generateCopiedPhpZendAdapter } from "../../src/backends/php/copied-zend.mjs";
import { compoundReviewedIr } from "./compound-source-fixture.mjs";
import { nativeAliasReviewedIr } from "./native-alias-fixture.mjs";
import { listReviewedIr } from "./list-fixture.mjs";
import { phpVariantReviewedIr } from "./php-variant-fixture.mjs";
import { collectionReviewedIr } from "./collection-fixture.mjs";
import { hostNullReviewedIr } from "./host-null-fixture.mjs";
import { currentPhpConsumer } from "./current-php-consumer.mjs";
import { callableReviewedIr } from "./callable-fixture.mjs";
import { structuredCallableReviewedIr } from "./structured-callable-fixture.mjs";

const variants = ["onboarding/native-variants/Variants"
	, "variant-consumers/PhpVariants", "variant-consumers/Extra"];
const collections = ["collection-consumers/Collections"
	, "onboarding/npm-arrays/Arrays", "onboarding/npm-records/Records"];
const fixtures = [
	["compounds", "compound", compoundReviewedIr, ["onboarding/npm-compounds/Compounds"]]
	, ["lists", "list", listReviewedIr, ["onboarding/npm-lists/Lists"]]
	, ["aliases", "alias", nativeAliasReviewedIr, ["onboarding/native-aliases/Aliases"]]
	, ["host-null", "host-null", hostNullReviewedIr, ["onboarding/host-null/HostNullDemo"]]
	, ["variants", "variant", phpVariantReviewedIr, variants]
	, ["collections", "collection", collectionReviewedIr, collections]
	, ["callables", "callable", callableReviewedIr, ["onboarding/callables/Callables"]]
	, ["structured", "structured-callable", structuredCallableReviewedIr, ["onboarding/structured-callables/Structured"]]
];

/**
 * Follow fixture exports such as Collections.arrayAdd := Arrays.add.
 *
 * @param source - The simple explicit binder declarations in these fixtures.
 * @param name - Lean definition name.
 * @param count - Expected runtime argument count.
 */
function binders(source, name, count)
{
	const header = source.split("\ndef " + name + " ")[1]?.split("\ndef ")[0];
	assert.ok(header, name);
	const alias = header.match(/^:= (Arrays|Records)\.(\w+)/u);
	if(alias) return binders(source.split("namespace " + alias[1] + "\n")[1].split("\nend ")[0], alias[2], count);
	const args = [...header.split(":=")[0].matchAll(/\(([\w ]+) :/gu)].flatMap(match => match[1].split(" "));
	assert.equal(args.length, count, name);
	return args;
}

/**
 * Inventory all declarations across both widths and both authoring routes.
 *
 * @param php - Local PHP CLI, used for reflection only.
 */
export async function checkPhpGraphSignatures(php)
{
	const failures = [];
	for(const [family, directory, reviewed, modules] of fixtures)
	{
		const source = (await Promise.all(modules.map(path => readFile("tests/fixtures/" + path + ".lean", "utf8")))).join("\n");
		for(const route of ["ordinary-source", "reviewed-ir"])
			for(const wasm of [false, true])
			{
				const label = [family, route, wasm ? "wasm" : "native"].join("/");
				try
				{
					const ir = reviewed();
					for(const fn of ir.declarations)
						if(fn.parameters.length)
							fn.source.extensions["lean-lang.org/parameter-names"] = route === "reviewed-ir"
								? fn.parameters.map(p => p.name) : binders(source, fn.name, fn.parameters.length);
					const files = wasm ? generateCopiedPhpZendAdapter(ir, { integerBits: 32 }) : generateCopiedPhpPackage(ir);
					const api = files["src/Api.php"].replace("require_once __DIR__ . '/Internal/Native.php';", "");
					const namespace = api.match(/^namespace (\w+);/mu)[1];
					const file = wasm && !["host-null", "structured"].includes(family) ? "php-wasm.php" : "php.php";
					const template = await readFile("tests/fixtures/" + directory + "-consumers/" + file, "utf8");
					const caller = currentPhpConsumer(template, wasm ? family : namespace);
					assert.match(caller, /check\(matchesParameter\(\$parameter\)/u);
					const predicate = caller.slice(caller.indexOf("function matchesParameter"), caller.indexOf("function check("));
					const program = api + `
namespace Probe;
use ReflectionParameter, ReflectionFunction, RuntimeException;
const PARAMETER_PREFIX = '${route === "reviewed-ir" ? "value" : "arg"}';
${predicate.replaceAll("PHP_INT_SIZE", wasm ? "4" : "8")}
$count = 0;
foreach (get_defined_functions()['user'] as $fn) {
    $function = new ReflectionFunction($fn);
    if ($function->getNamespaceName() !== '${namespace}') continue;
    foreach ($function->getParameters() as $parameter) {
        ++$count;
        try { matchesParameter($parameter); } catch (\\Throwable $error) { echo $error->getMessage(), "\\n"; }
    }
}
echo $count;
`;
					const result = spawnSync(php, ["-n"], { input: program, encoding: "utf8" });
					assert.equal(result.status, 0, result.stderr + result.stdout);
					assert.equal(result.stdout, String(ir.declarations.reduce((sum, fn) => sum + fn.parameters.length, 0)));
				}
				catch(error)
				{
					failures.push(label + ": " + error.message);
				}
			}
	}
	assert.deepEqual(failures, []);
}
