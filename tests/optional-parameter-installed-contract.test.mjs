/** @file */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { generateJavaScriptPackage } from "../src/backends/javascript/generate.mjs";
import { generateCopiedPhpPackage } from "../src/backends/php/copied-values.mjs";
import { generateCopiedPhpZendAdapter } from "../src/backends/php/copied-zend.mjs";
import { compileCopiedPythonModel } from "../src/backends/python/copied-model.mjs";
import { renderCopiedPythonPackage } from "../src/backends/python/copied-values.mjs";
import { generateCopiedRubyPackage } from "../src/backends/ruby/copied-values.mjs";
import { optionalParameterHostedProducer } from "./helpers/hosted-matrix-producers.mjs";
import { hostedRouteAudit } from "./helpers/hosted-route-audit.mjs";
import { optionalParameterReview } from "./helpers/optional-parameter-fixture.mjs";
import {
	managedCompilationDiagnostic, managedDiagnosticCount, managedDiagnosticPattern
	, optionalParameterCppPattern, optionalParameterPhpPatterns
	, optionalParameterPhpProfilePatterns
	, optionalParameterPythonPatterns, optionalParameterRubyPatterns
	, optionalParameterTypescriptPatterns
	, optionalParameterWitPatterns
	, legacyOptionalParameterCppPattern, legacyOptionalParameterWitPatterns
} from "./helpers/optional-parameter-installed-contract.mjs";
import {
	validateOptionalParameterLanguageClosure
} from "./helpers/optional-parameter-language-report.mjs";

const ordinary = `
character: func(arg0: char) -> char;
character-default: func() -> char;
maybe: func(arg0: bridge-value-2) -> bridge-value-2;
maybe-default: func() -> bridge-value-2;
natural: func(arg0: bridge-value-3) -> bridge-value-3;
natural-default: func() -> bridge-value-3;
present: func(arg0: bridge-value-2) -> bridge-value-2;
present-default: func() -> bridge-value-2;
text: func(arg0: string) -> string;
text-default: func() -> string;
unit-value: func(arg0: bridge-value-5) -> bridge-value-5;
unit-value-default: func() -> bridge-value-5;
word: func(arg0: u32) -> u32;
word-default: func() -> u32;
`;

test("current WIT calls expose value0 on both routes and archived calls retain their original names", () => {
	for(const pattern of legacyOptionalParameterWitPatterns("ordinary"))
		assert.match(ordinary, pattern);
	const reviewed = ordinary.replaceAll("arg0", "value0");
	for(const pattern of legacyOptionalParameterWitPatterns("reviewed"))
		assert.match(reviewed, pattern);
	for(const route of ["ordinary", "reviewed"])
	{
		for(const pattern of optionalParameterWitPatterns(route)) assert.match(reviewed, pattern);
		assert.doesNotMatch(ordinary, optionalParameterWitPatterns(route).at(-2));
	}
	assert.throws(() => optionalParameterWitPatterns("foreign"), /unknown/u);
});

test("optional PHP, Python, Ruby, and TypeScript calls expose value0 even when the ABI slot is arg0", () => {
	for(const route of ["ordinary", "reviewed"])
	{
		const ir = optionalParameterReview();
		for(const fn of ir.declarations)
		{
			if(route === "ordinary") fn.parameters[0].name = "arg0";
			fn.source.extensions["lean-lang.org/parameter-names"] = ["value0"];
		}
		const python = renderCopiedPythonPackage(compileCopiedPythonModel(ir));
		for(const [source, patterns] of [
			[generateCopiedPhpPackage(ir)["src/Api.php"], optionalParameterPhpPatterns(route)]
			, [python["lean_defaults/__init__.py"], optionalParameterPythonPatterns(route)]
			, [python["lean_defaults/__init__.pyi"], optionalParameterPythonPatterns(route)]
			, [generateCopiedRubyPackage(ir)["lib/lean_bridge/defaults.rb"], optionalParameterRubyPatterns(route)]
			, [generateCopiedPhpZendAdapter(ir)["src/Api.php"]
				, optionalParameterPhpProfilePatterns(route, "php-wasm")]
			, [generateJavaScriptPackage(ir)["index.d.ts"]
				, optionalParameterTypescriptPatterns(route)]
		]) {
			for(const pattern of patterns)
			{
				assert.match(source, pattern);
				if(pattern.source.includes("value0"))
					assert.doesNotMatch(source.replaceAll("value0", "arg0"), pattern);
			}
		}
	}
	assert.throws(() => optionalParameterPhpPatterns("foreign"), /unknown/u);
	assert.throws(() => optionalParameterPhpProfilePatterns(
		"ordinary", "foreign"), /unknown/u);
	assert.throws(() => optionalParameterTypescriptPatterns("foreign"), /unknown/u);
});

test("only the pinned producer uses the archived optional parameter names", () => {
	for(const route of ["ordinary", "reviewed"])
	{
		for(const [patterns, word] of [
			[optionalParameterTypescriptPatterns, "word(NAME?: number): number;"]
			, [optionalParameterPythonPatterns, "def word(NAME: int = 7) -> int:"]
			, [optionalParameterRubyPatterns, "def word(NAME = 7)"]
			, [optionalParameterPhpPatterns, "function word(mixed $NAME = 7): int"]
			, [(path, revision) => optionalParameterPhpProfilePatterns(
				path, "php-wasm", revision)
			, "function word(mixed $NAME = null): \\Brick\\Math\\BigInteger"]
		]) {
			const legacy = route === "ordinary" || patterns === optionalParameterRubyPatterns;
			const archived = patterns(route, optionalParameterHostedProducer)[0];
			const current = patterns(route, "a".repeat(40))[0];
			const positional = word.replace("NAME", "arg0");
			const named = word.replace("NAME", "value0");
			assert.equal(archived.test(positional), legacy);
			assert.equal(archived.test(named), !legacy);
			assert.match(named, current);
			assert.doesNotMatch(positional, current);
		}
	}
});

test("hosted route audits list every failed route before reconciliation", () => {
	const passing = hostedRouteAudit();
	passing.check("npm", "ordinary", 1, () => 1);
	passing.check("npm", "reviewed", 2, () => 2);
	assert.deepEqual(passing.finish(), [1, 2]);
	const audit = hostedRouteAudit();
	audit.check("npm", "ordinary", 1, () => { throw new Error("binder mismatch"); });
	audit.check("npm", "reviewed", 2, () => 2);
	audit.check("php", "reviewed", 3, () => 4);
	assert.throws(() => audit.finish(), error => {
		assert.ok(error instanceof AggregateError);
		assert.equal(error.errors.length, 2);
		assert.match(error.message, /npm\/ordinary: binder mismatch\nphp\/reviewed:/u);
		return true;
	});
});

test("optional C++ signatures preserve public binders and archived declarations", () => {
	const cpp = "inline std::optional<uint32_t> present("
		+ "std::optional<uint32_t> const& arg0 = std::nullopt)";
	const named = cpp.replace("arg0", "value0");
	for(const route of ["ordinary", "reviewed"])
	{
		assert.match(named, optionalParameterCppPattern(route));
		assert.doesNotMatch(cpp, optionalParameterCppPattern(route));
	}
	assert.match(cpp, legacyOptionalParameterCppPattern("ordinary"));
	assert.doesNotMatch(named, legacyOptionalParameterCppPattern("ordinary"));
	assert.match(named, legacyOptionalParameterCppPattern("reviewed"));
	assert.doesNotMatch(cpp, legacyOptionalParameterCppPattern("reviewed"));
	assert.throws(() => optionalParameterPythonPatterns("foreign"), /unknown/u);
	assert.throws(() => optionalParameterRubyPatterns("foreign"), /unknown/u);
	assert.throws(() => optionalParameterCppPattern("foreign"), /unknown/u);
});

test("managed compiler diagnostics retain stdout and stderr", () => {
	assert.equal(managedCompilationDiagnostic({
		message: "command failed"
		, details: { stdout: "CS1503 one", stderr: "CS1503 two" }
	}), "CS1503 one\nCS1503 two");
	assert.equal(managedCompilationDiagnostic({
		message: "command failed", details: { stdout: "CS1503 one", stderr: "" }
	}), "CS1503 one");
	assert.equal(managedCompilationDiagnostic({ message: "command failed" })
		, "command failed");
	const kotlin = "null cannot be a value of a non-null type 'Long'\n"
		+ "null can not be a value of a non-null type 'BigInteger'";
	assert.match(kotlin, managedDiagnosticPattern("kotlin"));
	assert.equal(managedDiagnosticCount("kotlin", kotlin), 2);
	assert.throws(() => managedDiagnosticPattern("foreign"), /unknown/u);
});

test("optional Python closure retains version and receipt identity", () => {
	const sha = "a".repeat(64);
	const closure = {
		baselineSha256: sha, environmentSha256: sha, interpreterSha256: sha
		, python: "3.12.15", receiptSha256: sha
	};
	assert.doesNotThrow(() => validateOptionalParameterLanguageClosure(
		"python", closure));
	assert.throws(() => validateOptionalParameterLanguageClosure("python", {
		...closure, receiptSha256: undefined
	}));
	assert.throws(() => validateOptionalParameterLanguageClosure("python", {
		...closure, python: sha
	}));
});

test("optional npm evidence keeps the authenticated bundle identity", async () => {
	const source = await readFile(
		"tests/optional-parameter-npm-installed.test.mjs", "utf8");
	assert.match(source, /assert\.equal\(release\.report\.bindingIrSha256\s*, bundle\.bindingIrSha256\)/u);
	assert.doesNotMatch(source
		, /\.\.\.bundle, bindingIrSha256: built\.bindingIrSha256/u);
});
