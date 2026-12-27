/**
 * Validate the native Perl profile without requiring a compiler.
 *
 * @file
 */
import assert from "node:assert/strict";
import { chmod, copyFile, cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { validateExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { createNativeModel, validateNativeType, generateNativeLeanAdapters, nativeCallbackDefault } from "../src/build/native-model.mjs";
import { generatePerlBindingPackage } from "../src/backends/perl/generate.mjs";
import { renderPerlDefault } from "../src/backends/perl/default-value.mjs";
import { perlAliasApiDocs } from "../src/backends/perl/copied-aliases.mjs";
import { validateNativeElf } from "../src/build/native-artifacts.mjs";
import { createDeterministicTarGzFromFiles, tarGzipPackingIdentity } from "../src/release/deterministic-archive.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";
import { auditGeneratedPublicSurface, generateNativeBindingPackages } from "../src/binding-ir/package-gate.mjs";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { execFileSync } from "node:child_process";
import { assertArchiveBytesEqual } from "./helpers/archive-bytes.mjs";
import { nativeMetadataFixture } from "./helpers/native-metadata.mjs";
import { projectNativeMetadata } from "../src/analyze/native-metadata.mjs";
import { createMetadataRequest } from "../src/analyze/elaborated-metadata.mjs";
import { projectElaboratedMetadata } from "../src/analyze/project-elaborated.mjs";
import { perlConfigurations, runPerlConsumers, selectPerlConfigurations } from "../scripts/test-perl-consumers.mjs";

const scalar = { kind: "primitive", name: "uint32", lean: "UInt32", abi: { cType: "uint32_t", box: "lean_box_uint32", unbox: "lean_unbox_uint32", heap: false } };
const fixture = () => createNativeModel({
	component: { id: "sample@1.0.0", name: "sample", version: "1.0.0" }
	, moduleName: "LeanBridge::Sample"
	, ...nativeMetadataFixture()
});

test("Perl alias documentation selects the exact specialized export identity", () => {
	const model = fixture(), base = model.bindingIr.declarations[0];
	const declaration = (name, type) => ({ ...structuredClone(base), id: `lean:Sample.${name}`
		, source: { ...base.source, declaration: "Sample.echo" }
		, parameters: [{ ...base.parameters[0], name: "value", type }]
		, result: { ...base.result, type } });
	model.bindingIr.declarations = [
		declaration("echoText", { kind: "primitive", name: "string" })
		, declaration("echoWord", { kind: "primitive", name: "uint32" })
	];
	assert.equal(perlAliasApiDocs(model, { name: "Sample.echoWord" }), "Parameter C<value>: C<uint32>. Returns C<uint32>.");
	assert.equal(perlAliasApiDocs(model, { name: "Sample.echoText" }), "Parameter C<value>: C<string>. Returns C<string>.");
	assert.throws(() => perlAliasApiDocs(model, { name: "Sample.echo" }), /missing Perl alias declaration/);
});

const matrixFixture = async t => {
	const directory = await mkdtemp(join(tmpdir(), "lean-perl-matrix-test-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	const calls = [], built = [], errors = [];
	const options = {
		outputRoot: join(directory, "configurations")
		, performanceDirectory: join(directory, "performance")
		, buildToolchain: async selection => {
			built.push(selection);
			assert.equal(selection.outputRoot, ".toolchains/perl");
			return `/toolchains/perl/${selection.version}-${selection.threaded ? "threaded" : "unthreaded"}/bin/perl`;
		}
		, runner: { capture: async request => {
			calls.push(request);
			assert.equal(request.command, process.execPath);
			assert.deepEqual(request.args, ["--test", "tests/perl-native.test.mjs"]);
			assert.equal(request.env.LEAN_BRIDGE_PERL_NATIVE_TEST, "1");
			const root = request.env.LEAN_BRIDGE_PERL_BENCHMARK_DIR;
			await writeFile(join(root, "benchmark.json"), JSON.stringify({
				schemaVersion: 1, consumer: "perl", nativeLibrarySha256: "a".repeat(64)
				, cases: { scalar: { perl: { iterations: 100, medianNs: 10 + calls.length } } }
			}));
			await writeFile(join(root, "acceptance.json"), JSON.stringify({
				schemaVersion: 1, nativeLibrarySha256: "a".repeat(64)
				, perl: request.env.LEAN_BRIDGE_TEST_PERL
			}));
			return { stdout: "acceptance passed\n" };
		} }
		, stdout: { write: () => {} }
		, stderr: { write: message => errors.push(message) }
	};
	return { options, calls, built, errors, aggregate: join(options.performanceDirectory, "perl.json") };
};

test("Perl CI selection accepts only the complete matrix or one exact pinned configuration", () => {
	assert.deepEqual(selectPerlConfigurations([]).map(item => item.label), [
		"5.36.3-threaded", "5.36.3-unthreaded", "5.38.2-threaded", "5.38.2-unthreaded"
	]);
	for(const configuration of perlConfigurations)
	{
		assert.deepEqual(selectPerlConfigurations(["--configuration", configuration.label]), [configuration]);
		assert.equal(configuration.label, `${configuration.version}-${configuration.threaded ? "threaded" : "unthreaded"}`);
	}
	for(const argv of [
		["5.38.2-threaded"], ["--configuration"], ["--configuration", ""]
		, ["--configuration", "5.40.0-threaded"]
		, ["--configuration", "../5.38.2-threaded"]
		, ["--config", "5.38.2-threaded"]
		, ["--configuration", "5.38.2-threaded", "extra"]
		, ["--configuration", "5.38.2-threaded", "--configuration", "5.36.3-threaded"]
	]) assert.throws(() => selectPerlConfigurations(argv), /Usage:/);
});

test("the local Perl command still runs every ABI and copies the designated runner's measurement", async t => {
	const context = await matrixFixture(t);
	assert.equal(await runPerlConsumers(context.options), true);
	assert.equal(context.calls.length, 4);
	assert.deepEqual(context.built.map(item => [item.version, item.threaded]), perlConfigurations.map(item => [item.version, item.threaded]));
	const preferred = JSON.parse(await readFile(join(context.options.outputRoot, "5.38.2-threaded/perl.json"), "utf8"));
	assert.deepEqual(JSON.parse(await readFile(context.aggregate, "utf8")), preferred);
	assert.equal(preferred.nanosecondsPerOperation, 13);
	assert.equal(preferred.durationNanoseconds, 1300);
	assert.equal(preferred.environment.platform, process.platform);
	assert.equal(preferred.environment.architecture, process.arch);
	assert.ok(preferred.environment.cpu.length > 0);
	assert.match(preferred.scope, /Perl 5\.38\.2 threaded; median of 9 warmed/);
	assert.deepEqual(context.errors, []);
});

test("each Perl shard runs only its selected suite and does not claim a complete matrix", async t => {
	for(const configuration of perlConfigurations) await t.test(configuration.label, async t => {
		const context = await matrixFixture(t);
		await mkdir(context.options.performanceDirectory, { recursive: true });
		await writeFile(context.aggregate, "stale aggregate");
		assert.equal(await runPerlConsumers({ ...context.options, argv: ["--configuration", configuration.label] }), true);
		assert.equal(context.calls.length, 1);
		assert.equal(context.built.length, 1);
		assert.equal(context.built[0].version, configuration.version);
		assert.equal(context.built[0].threaded, configuration.threaded);
		const observation = JSON.parse(await readFile(join(context.options.outputRoot, configuration.label, "perl.json"), "utf8"));
		assert.equal(observation.nanosecondsPerOperation, 11);
		assert.ok(observation.scope.startsWith(`Perl ${configuration.label.replace(/-/g, " ")};`));
		await assert.rejects(readFile(context.aggregate), { code: "ENOENT" });
	});
});

test("failed Perl setup or acceptance clears stale evidence and still runs the remaining ABIs", async t => {
	for(const failure of ["toolchain", "suite", "benchmark", "acceptance"]) await t.test(failure, async t => {
		const context = await matrixFixture(t), label = "5.36.3-unthreaded";
		const selected = join(context.options.outputRoot, label);
		await mkdir(selected, { recursive: true });
		await mkdir(context.options.performanceDirectory, { recursive: true });
		for(const path of [context.aggregate, ...["perl.json", "benchmark.json", "acceptance.json"].map(name => join(selected, name))])
			await writeFile(path, "stale evidence");
		const build = context.options.buildToolchain, capture = context.options.runner.capture;
		context.options.buildToolchain = async selection => {
			const perl = await build(selection);
			if(failure === "toolchain" && selection.version === "5.36.3" && !selection.threaded) throw new Error("setup failed");
			return perl;
		};
		context.options.runner.capture = async request => {
			const result = await capture(request);
			if(request.env.LEAN_BRIDGE_PERL_BENCHMARK_DIR === selected)
			{
				if(failure === "suite") throw new Error("an assertion after the benchmark failed");
				if(["benchmark", "acceptance"].includes(failure)) await rm(join(selected, `${failure}.json`));
			}
			return result;
		};
		assert.equal(await runPerlConsumers(context.options), false);
		assert.equal(context.built.length, 4);
		assert.equal(context.calls.length, failure === "toolchain" ? 3 : 4);
		assert.equal(context.errors.length, 1);
		await assert.rejects(readFile(context.aggregate), { code: "ENOENT" });
		await assert.rejects(readFile(join(selected, "perl.json")), { code: "ENOENT" });
		assert.equal(JSON.parse(await readFile(join(context.options.outputRoot, "5.38.2-unthreaded/perl.json"), "utf8")).consumer, "perl");
	});
});

test("Perl observations reject invalid timings and mismatched installed-artifact evidence", async t => {
	for(const [label, mutate] of [
		["missing case", report => { delete report.cases.scalar; }]
		, ["zero iterations", report => { report.cases.scalar.perl.iterations = 0; }]
		, ["fractional iterations", report => { report.cases.scalar.perl.iterations = 0.5; }]
		, ["zero duration", report => { report.cases.scalar.perl.medianNs = 0; }]
		, ["overflow", report => { report.cases.scalar.perl.medianNs = Number.MAX_VALUE; }]
		, ["wrong consumer", report => { report.consumer = "rust"; }]
		, ["wrong artifact", report => { report.nativeLibrarySha256 = "b".repeat(64); }]
		, ["wrong Perl", (_report, acceptance) => { acceptance.perl = "/wrong/bin/perl"; }]
	]) await t.test(label, async t => {
		const context = await matrixFixture(t), capture = context.options.runner.capture;
		context.options.runner.capture = async request => {
			const result = await capture(request), root = request.env.LEAN_BRIDGE_PERL_BENCHMARK_DIR;
			const report = JSON.parse(await readFile(join(root, "benchmark.json"), "utf8"));
			const acceptance = JSON.parse(await readFile(join(root, "acceptance.json"), "utf8"));
			mutate(report, acceptance);
			await writeFile(join(root, "benchmark.json"), JSON.stringify(report));
			await writeFile(join(root, "acceptance.json"), JSON.stringify(acceptance));
			return result;
		};
		assert.equal(await runPerlConsumers({ ...context.options, argv: ["--configuration", "5.38.2-threaded"] }), false);
		assert.match(context.errors[0], /missing or invalid acceptance\/benchmark evidence/);
		await assert.rejects(readFile(join(context.options.outputRoot, "5.38.2-threaded/perl.json")), { code: "ENOENT" });
	});
});

test("Perl CI runs four independent ABI jobs and gates its single observation on every prerequisite", async () => {
	const workflow = await readFile(".github/workflows/perl-consumer.yml", "utf8");
	const job = name => workflow.match(new RegExp(`^  ${name}:\\n([\\s\\S]*?)(?=^  [a-z-]+:|$(?![\\s\\S]))`, "m"))[1];
	const matrix = job("perl"), shared = job("compiler-checks"), summary = job("perl-summary");
	assert.deepEqual([...matrix.matchAll(/^ {10}- ([\w.-]+)$/gm)].map(match => match[1]), perlConfigurations.map(item => item.label));
	assert.match(matrix, /fail-fast: false/);
	assert.doesNotMatch(matrix, /needs:|lake-workspace\.test/);
	// Every step the job tolerates is named here, so each one has an id and an enforced outcome.
	assert.equal([...matrix.matchAll(/^ {8}continue-on-error: true$/gmu)].length, 4);
	for(const id of [
		"direct_proof_language", "host_null_scripting"
		, "optional_parameters_language", "type_corpus_perl"
	]) {
		assert.match(matrix
			, new RegExp(`id: ${id}\\n {8}continue-on-error: true`, "u"));
		assert.match(matrix
			, new RegExp(`steps\\.${id}\\.outcome != 'success'`, "u"));
	}
	assert.match(matrix, /npm run test:consumer:perl -- --configuration "\$\{\{ matrix\.configuration \}\}"/);
	assert.match(matrix, /path: \.toolchains\/perl\/\$\{\{ matrix\.configuration \}\}/);
	assert.match(matrix, /key: perl-abi-v2-\$\{\{ runner\.os \}\}-\$\{\{ matrix\.configuration \}\}/);
	assert.match(matrix, /name: perl-abi-\$\{\{ matrix\.configuration \}\}-\$\{\{ github\.sha \}\}/);
	for(const name of ["benchmark", "acceptance", "perl"])
		assert.ok(matrix.includes(`build/consumer-ci/perl/*/${name}.json`));
	assert.match(matrix, /if-no-files-found: error/);
	assert.match(matrix, /LEAN_BRIDGE_PERL_COMPOUND_TEST=1 node --test tests\/perl-compounds\.test\.mjs/);
	assert.match(matrix, /test -s build\/compounds\/perl\.json/);
	assert.match(matrix, /^ {12}build\/compounds\/perl\.json$/m);
	assert.doesNotMatch(shared, /test:consumer:perl|matrix:/);
	assert.ok(shared.includes("unlocked builds reject (new dependencies|target metadata|export contract)"));
	for(const name of [
		"lake-workspace", "lake-wasm", "unlocked-component", "elaborated-metadata"
		, "compiler-analysis", "lake-generators", "lake-generator-prerequisites"
		, "compiler-variant-metadata", "compiler-alias-metadata"
		, "compiler-callable-aliases"
		, "lake-generated-workspace", "lake-generated-packages"
	]) assert.ok(shared.includes(`tests/${name}.test.mjs`), name);
	assert.match(summary, /if: always\(\)/);
	for(const dependency of ["compiler-checks", "nix-engine", "perl"])
	{
		assert.ok(summary.includes(`      - ${dependency}\n`));
		assert.ok(summary.includes(`needs.${dependency}.result == 'success' &&`));
	}
	assert.match(summary, /&& steps\.evidence\.outcome == 'success' \}\}/);
	assert.match(summary, /pattern: perl-abi-\*-\$\{\{ github\.sha \}\}/);
	assert.match(summary, /merge-multiple: true/);
	assert.match(summary, /--performance build\/consumer-ci\/perl\/5\.38\.2-threaded\/perl\.json/);
	assert.match(summary, /--test-result "\$test_result"/);
	assert.match(summary, /--package-installation "\$PERL_ACCEPTED"/);
	assert.match(summary, /--real-lean-execution "\$PERL_ACCEPTED"/);
	assert.match(summary, /test "\$PERL_ACCEPTED" = true/);
	assert.equal((workflow.match(/name: consumer-results-perl-/g) ?? []).length, 1);
	assert.match(summary, /name: perl-benchmarks-\$\{\{ github\.sha \}\}/);
});

test("the pinned Perl CI installs the runtime and component archives named by its build receipt", async t => {
	const workflow = await readFile(".github/workflows/perl-consumer.yml", "utf8");
	const step = workflow.split("      - name: Install the prepared archives with the pinned Perl\n")[1].split("\n  compiler-checks:")[0];
	const root = await mkdtemp(join(tmpdir(), "lean-perl-ci-receipt-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, "build/perl-nix"), { recursive: true });
	const runtime = `LeanBridge-Runtime-0.002${"1".repeat(79)}.tar.gz`;
	const component = "LeanBridge-Custom-2.034.tar.gz";
	await writeFile(join(root, "build/perl-nix/native-release.json"), JSON.stringify({ packages: [{ archive: runtime }, { archive: component }] }));
	const queries = [...step.matchAll(/node -p '([^']+)'/g)].map(match => match[1]);
	assert.equal(queries.length, 2);
	assert.deepEqual(queries.map(query => execFileSync(process.execPath, ["-p", query], { cwd: root, encoding: "utf8" }).trim()), [runtime, component]);
	for(const role of ["RUNTIME", "COMPONENT"])
		assert.ok(step.includes(`--archive "build/perl-nix/archives/$LEAN_BRIDGE_NIX_${role}_ARCHIVE"`));
	assert.ok(step.includes("export LEAN_BRIDGE_NIX_RUNTIME_ARCHIVE LEAN_BRIDGE_NIX_COMPONENT_ARCHIVE"));
	assert.doesNotMatch(step, /LeanBridge-[\w-]+-[0-9.]+\.tar\.gz/);
});

test("native projection retains compiler documentation and theorem references without granting assurance", async () => {
	const input = nativeMetadataFixture(), model = fixture();
	await assertJsonSchema("elaborated-export-metadata", input.metadata);
	const declaration = model.bindingIr.declarations[0];
	assert.equal(model.exports[0].parameters[0].name, "value");
	assert.equal(declaration.parameters[0].name, "arg0");
	assert.equal(declaration.documentation.summary, "Increment a word.");
	assert.deepEqual(declaration.source.extensions["lean-lang.org/theorem-references"], ["Sample.increment_spec"]);
	assert.equal(declaration.source.extensions["lean-lang.org/source-position"].startLine, 2);
	assert.deepEqual(declaration.assurance, []);
	assert.deepEqual(model.bindingIr.assurance, []);
	input.metadata.modules[0].declarations[0].typeExpression = "Not a type or an ABI";
	assert.deepEqual(projectNativeMetadata(input.metadata, input.sourceIdentity).declarations[0].result, scalar);
	assert.throws(() => projectElaboratedMetadata({}, [], { request: input.sourceIdentity.request, metadata: input.metadata }), /scalar metadata profile/);
	assert.throws(() => projectNativeMetadata({ schemaVersion: 1, kind: "lean-bridge-native-elaborated-exports", declarations: [] }, input.sourceIdentity), /metadata fields/);
});

test("native metadata rejects stale identities, unbound selection and unchecked representations", () => {
	for(const change of [
		value => { value.sourceIdentity.extractorSha256 = "0".repeat(64); }
		, value => { value.sourceIdentity.leanCompilerSha256 = "0".repeat(64); }
		, value => { value.sourceIdentity.modules[0].interface.interfaceSha256 = "0".repeat(64); }
		, value => { value.sourceIdentity.modules[0].source.path = "../Sample.lean"; }
		, value => { value.sourceIdentity.request.exports = []; }
		, value => { value.sourceIdentity.request.arities = [["Sample.increment", 0]]; }
		, value => { value.sourceIdentity.request.profile = "component-scalars-v1"; }
		, value => { value.sourceIdentity.request.types = [scalar]; }
		, value => { value.metadata.producer.invocationIdentitySha256 = "0".repeat(64); }
		, value => { value.metadata.modules[0].sourceSha256 = "0".repeat(64); }
		, value => { value.metadata.modules[0].declarations[0].projection.bindingShape = "pure-function"; }
		, value => { value.metadata.modules[0].declarations[0].projection.result.abi.cType = "uint64_t"; }
		, value => { value.metadata.modules[0].declarations[0].projection.parameters[0].name = "notTheBinder"; }
		, value => { value.metadata.modules[0].declarations[0].parameters[0].binderInfo = "implicit"; }
		, value => { value.metadata.modules[0].declarations[0].source = null; }
		, value => { value.metadata.modules[0].declarations[0].selected = false; }
	]) {
		const input = nativeMetadataFixture(); change(input);
		assert.throws(() => projectNativeMetadata(input.metadata, input.sourceIdentity));
	}
});

test("native arity and resources stay bound to configuration in the shared report", async () => {
	const input = nativeMetadataFixture(), declaration = input.metadata.modules[0].declarations[0];
	const rebind = changes => {
		const { metadata: context, ...selection } = input.sourceIdentity.request;
		input.sourceIdentity.request = createMetadataRequest({ ...selection, ...changes }, { toolchain: context.toolchain
			, modules: context.modules
			, leanCompilerSha256: input.sourceIdentity.leanCompilerSha256
			, extractorSha256: input.sourceIdentity.extractorSha256 });
		input.metadata.producer.invocationIdentitySha256 = input.sourceIdentity.request.metadata.invocationIdentitySha256;
	};
	const object = { cType: "lean_object*", box: "lean_box", unbox: "lean_unbox", heap: true };
	declaration.projection.result = { kind: "resource", name: "Sample.Counter", lean: "Sample.Counter", module: "Sample", abi: object };
	assert.throws(() => projectNativeMetadata(input.metadata, input.sourceIdentity), /configured source identity/);
	rebind({ resources: ["Sample.Counter"] });
	assert.equal(projectNativeMetadata(input.metadata, input.sourceIdentity).declarations[0].result.kind, "resource");
	await assertJsonSchema("elaborated-export-metadata", input.metadata);
	declaration.projection.result = { kind: "array", element: declaration.projection.result, abi: object };
	assert.throws(() => projectNativeMetadata(input.metadata, input.sourceIdentity), /ownership policy/);
	declaration.projection.result = { kind: "callback", parameters: [scalar], result: scalar, abi: object };
	declaration.parameters.push({ name: "extra", binderInfo: "explicit", typeExpression: "UInt32" });
	assert.throws(() => projectNativeMetadata(input.metadata, input.sourceIdentity), /supported projection/);
	rebind({ arities: [["Sample.increment", 1]] });
	assert.equal(projectNativeMetadata(input.metadata, input.sourceIdentity).declarations[0].result.kind, "callback");
	await assertJsonSchema("elaborated-export-metadata", input.metadata);
});

test("native export contracts bind the invocation and model without adding assurance", () => {
	const input = nativeMetadataFixture();
	const copy = { ownership: "copy", lifetime: null };
	const contract = { parameters: [copy], result: copy, effects: [] };
	const { metadata: context, ...selection } = input.sourceIdentity.request;
	input.sourceIdentity.request = createMetadataRequest({ ...selection, contracts: { "Sample.increment": contract } }, {
		toolchain: context.toolchain, modules: context.modules
		, leanCompilerSha256: input.sourceIdentity.leanCompilerSha256
		, extractorSha256: input.sourceIdentity.extractorSha256 });
	assert.throws(() => projectNativeMetadata(input.metadata, input.sourceIdentity), /producer differs from the authorized invocation/);
	input.metadata.producer.invocationIdentitySha256 = input.sourceIdentity.request.metadata.invocationIdentitySha256;
	const model = createNativeModel({ ...input, component: fixture().component, moduleName: "LeanBridge::Sample" });
	assert.deepEqual(model.bindingIr.declarations[0].source.extensions["lean-lang.org/export-contract"], contract);
	assert.deepEqual(model.bindingIr.declarations[0].assurance, []);
	assert.deepEqual(model.bindingIr.assurance, []);
	for(const change of [
		value => { delete value.contracts; }
		, value => { value.contracts["Sample.increment"].effects = ["async"]; }
		, value => { value.contracts["Sample.increment"].parameters = []; }
	]) {
		const changed = structuredClone(input); change(changed.sourceIdentity.request);
		assert.throws(() => projectNativeMetadata(changed.metadata, changed.sourceIdentity), /invocation differs/);
	}
});

test("native specializations retain original provenance and require matching concrete selections", async () => {
	const input = nativeMetadataFixture(), declarations = input.metadata.modules[0].declarations;
	const original = declarations[0], concrete = structuredClone(original);
	original.selected = false;
	concrete.identity = "Sample.incrementWord";
	concrete.specialization = { declaration: original.identity, types: ["UInt32"], application: "(@_root_.Sample.increment (@_root_.UInt32))" };
	declarations.push(concrete);
	const { metadata: context, ...selection } = input.sourceIdentity.request;
	input.sourceIdentity.request = createMetadataRequest({ ...selection, exports: [concrete.identity]
		, specializations: [{ name: concrete.identity, declaration: original.identity, types: ["UInt32"] }] }, {
		toolchain: context.toolchain, modules: context.modules
		, leanCompilerSha256: input.sourceIdentity.leanCompilerSha256
		, extractorSha256: input.sourceIdentity.extractorSha256 });
	input.metadata.producer.invocationIdentitySha256 = input.sourceIdentity.request.metadata.invocationIdentitySha256;
	await assertJsonSchema("elaborated-export-metadata", input.metadata);
	const model = createNativeModel({ ...input, component: fixture().component, moduleName: "LeanBridge::Sample" });
	assert.equal(model.exports[0].publicName, "increment_word");
	const declaration = model.bindingIr.declarations[0];
	assert.equal(declaration.source.declaration, original.identity);
	assert.deepEqual(declaration.source.extensions["lean-lang.org/specialization"], { name: concrete.identity, ...concrete.specialization });
	assert.deepEqual(declaration.assurance, []);
	assert.deepEqual(declaration.typeParameters, []);
	assert.ok(generateNativeLeanAdapters(model).leanSource.includes(concrete.specialization.application));
	for(const change of [
		value => { delete value.sourceIdentity.request.specializations; }
		, value => { value.sourceIdentity.request.specializations[0].types = ["String"]; }
		, value => { value.metadata.modules[0].declarations[1].specialization.types = ["String"]; }
		, value => { value.metadata.modules[0].declarations[1].specialization.application = null; }
		, value => { value.metadata.modules[0].declarations[1].specialization.declaration = "Sample.missing"; }
		, value => { value.metadata.modules[0].declarations[1].theoremReferences = []; }
	]) {
		const forged = structuredClone(input); change(forged);
		assert.throws(() => projectNativeMetadata(forged.metadata, forged.sourceIdentity));
	}
});

test("shared source configuration selects native declarations and CPAN metadata", async () => {
  const config = JSON.parse(await readFile("tests/fixtures/perl/ordinary/lean-bridge.exports.json"));
  assert.equal(validateExportConfiguration(config), config);
  await assertJsonSchema("lean-export-configuration", config);
  for(const invalid of [{ ...config, wasmMemory: 32 }
    , { ...config, schemaVersion: 2 }
    , { ...config, exports: ["bad;system"] }
    , { ...config, arities: { "Workshop.add": -1 } }
    , { ...config, targets: { cpan: { version: "1.2.3" } } }]) assert.throws(() => validateExportConfiguration(invalid));
});

test("Perl requires compiler-checked representations and does not guess from semantic IR", () => {
  assert.throws(() => validateNativeType({ ...scalar, abi: undefined }), /representation/);
  assert.throws(() => validateNativeType({ ...scalar, abi: { ...scalar.abi, cType: "void *; invalid" } }), /representation/);
  assert.throws(() => validateNativeType({ ...scalar, unexpected: true }), /fields/);
  assert.throws(() => generatePerlBindingPackage({ profile: "side-lazy", pointerBits: 32 }, {}), /native-library-v1/);
  const model = fixture();
  assert.equal(model.bindingIr.schemaVersion, 3);
  const receipt = { library: "libcomponent_test.so", nativeLibrary: { sha256: "b".repeat(64) }, runtimeIdentity: "c".repeat(64), initializer: "initialize_Sample" };
  const files = generatePerlBindingPackage(model, receipt);
  assert.match(files["Component.xs"], /lbp_check_interpreter/);
  assert.doesNotMatch(files["Component.xs"], /LBP_ENTER/);
  assert.match(files["lib/LeanBridge/Sample.pm"], /LeanBridge::Runtime/);
  assert.deepEqual(auditGeneratedPublicSurface("perl", files).publicFiles, ["lib/LeanBridge/Sample.pm"]);
  assert.ok(generateNativeBindingPackages(model, { ...receipt, bindingIrSha256: model.bindingIrSha256 }).perl);
  assert.throws(() => generateNativeBindingPackages(model.bindingIr, receipt), /native metadata/);
  assert.throws(() => generatePerlBindingPackage({ ...model, types: [{ ...model.types[0], key: "bad" }] }, receipt), /identity changed/);
});

test("Perl canonical defaults preserve Option, Unit, exact integers and text", () => {
	const primitive = name => ({ kind: "primitive", name });
	const option = type => ({ kind: "apply", constructor: "option", arguments: [type] });
	const render = (value, type) => renderPerlDefault(value, type
		, () => null, "LeanBridge::Defaults");
	assert.equal(render({ kind: "unit" }, primitive("unit")), "undef");
	assert.equal(render({ kind: "boolean", value: true }, primitive("bool")), "true()");
	assert.equal(render({ kind: "integer", value: "7" }, primitive("uint32")), "7");
	assert.equal(render({ kind: "integer", value: "184467440737095516160" }
		, primitive("nat")), "Math::BigInt->new('184467440737095516160')");
	assert.equal(render({ kind: "integer", value: "-184467440737095516160" }
		, primitive("int")), "Math::BigInt->new('-184467440737095516160')");
	assert.equal(render({ kind: "string", value: "Lean\nBridge" }
		, primitive("string")), "'Lean\nBridge'");
	assert.equal(render({ kind: "char", value: "λ" }, primitive("char")), "'λ'");
	assert.equal(render({ kind: "option-none" }, option(primitive("uint32")))
		, "undef");
	assert.equal(render({ kind: "option-some", value: { kind: "integer", value: "9" } }
		, option(primitive("uint32"))), "LeanBridge::Defaults::Some->new(9)");
});

test("Perl wrappers apply authenticated defaults only to omitted arguments", async t => {
	const model = structuredClone(fixture());
	const declaration = model.bindingIr.declarations[0];
	declaration.parameters[0].optional = true;
	declaration.parameters[0].default = { kind: "integer", value: "7" };
	model.bindingIrSha256 = hashBindingIr(model.bindingIr);
	const receipt = { library: "libcomponent_test.so"
		, nativeLibrary: { sha256: "b".repeat(64) }
		, runtimeIdentity: "c".repeat(64), initializer: "initialize_Sample" };
	const files = generatePerlBindingPackage(model, receipt);
	const source = files["lib/LeanBridge/Sample.pm"];
	assert.match(source, /my \$native = \\&increment;/u);
	assert.match(source, /push @args, 7 if @args == 0;/u);
	assert.match(source, /if @_ < 0 \|\| @_ > 1;/u);

	const root = await mkdtemp(join(tmpdir(), "lean-bridge-perl-defaults-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, "Sample.pm"), source);
	await writeFile(join(root, "consumer.pl"), `BEGIN {
  $INC{'LeanBridge/Runtime.pm'} = 1;
  package LeanBridge::Runtime;
  sub import {}
  sub _load_component {}
  $INC{'XSLoader.pm'} = 1;
  package XSLoader;
  sub import {}
  sub load {
    no strict 'refs';
    *{'LeanBridge::Sample::increment'} = sub { return [@_] };
  }
}
use lib '.';
require 'Sample.pm';
my $omitted = LeanBridge::Sample::increment();
die 'missing default' unless @$omitted == 1 && $omitted->[0] == 7;
my $explicit = LeanBridge::Sample::increment(11);
die 'changed explicit value' unless @$explicit == 1 && $explicit->[0] == 11;
my $undef = LeanBridge::Sample::increment(undef);
die 'explicit undef became omission' unless @$undef == 1 && !defined($undef->[0]);
`);
	const result = execFileSync("/usr/bin/perl", ["consumer.pl"], {
		cwd: root, encoding: "utf8"
	});
	assert.equal(result, "");
});

test("Perl wrappers compile authenticated Unicode defaults as characters", async t => {
	const model = structuredClone(fixture());
	const parameter = model.exports[0].parameters[0];
	Object.assign(parameter, {
		kind: "primitive", name: "char", lean: "Char"
		, abi: {
			cType: "uint32_t", box: "lean_box_uint32"
			, unbox: "lean_unbox_uint32", heap: false
		}
	});
	const declaration = model.bindingIr.declarations[0];
	declaration.parameters[0].type = { kind: "primitive", name: "char" };
	declaration.parameters[0].optional = true;
	declaration.parameters[0].default = { kind: "char", value: "λ" };
	model.bindingIrSha256 = hashBindingIr(model.bindingIr);
	const receipt = { library: "libcomponent_test.so"
		, nativeLibrary: { sha256: "b".repeat(64) }
		, runtimeIdentity: "c".repeat(64), initializer: "initialize_Sample" };
	const files = generatePerlBindingPackage(model, receipt);
	const source = files["lib/LeanBridge/Sample.pm"];
	assert.match(source, /use warnings;\nuse utf8;\nuse Math::BigInt;/u);

	const root = await mkdtemp(join(tmpdir(), "lean-bridge-perl-unicode-default-"));
	t.after(() => rm(root, { recursive: true, force: true }));
	await writeFile(join(root, "Sample.pm"), source);
	await writeFile(join(root, "consumer.pl"), `BEGIN {
  $INC{'LeanBridge/Runtime.pm'} = 1;
  package LeanBridge::Runtime;
  sub import {}
  sub _load_component {}
  $INC{'XSLoader.pm'} = 1;
  package XSLoader;
  sub import {}
  sub load {
    no strict 'refs';
    *{'LeanBridge::Sample::increment'} = sub { return [@_] };
  }
}
use lib '.';
require 'Sample.pm';
my $omitted = LeanBridge::Sample::increment();
die 'Unicode default is not one scalar'
  unless @$omitted == 1 && length($omitted->[0]) == 1
    && ord($omitted->[0]) == 0x3bb;
`);
	assert.equal(execFileSync("/usr/bin/perl", ["consumer.pl"], {
		cwd: root, encoding: "utf8"
	}), "");
});

test("Perl wrappers reject a default before a required positional argument", () => {
	const model = structuredClone(fixture());
	const declaration = model.bindingIr.declarations[0];
	const second = structuredClone(declaration.parameters[0]);
	second.name = "required";
	declaration.parameters = [declaration.parameters[0], second];
	declaration.parameters[0].optional = true;
	declaration.parameters[0].default = { kind: "integer", value: "7" };
	model.exports[0].parameters.push(structuredClone(model.exports[0].parameters[0]));
	model.bindingIrSha256 = hashBindingIr(model.bindingIr);
	const receipt = { library: "libcomponent_test.so"
		, nativeLibrary: { sha256: "b".repeat(64) }
		, runtimeIdentity: "c".repeat(64), initializer: "initialize_Sample" };
	assert.throws(() => generatePerlBindingPackage(model, receipt)
		, /default before a required positional parameter/u);
});

test("adapters expose explicit typed native prototypes", () => {
  const model = fixture();
  const adapters = generateNativeLeanAdapters(model);
  assert.match(adapters.header, /uint32_t lb_[a-f0-9]+\(uint32_t a0\)/);
  assert.match(adapters.leanSource, /@\[export lb_/);
  assert.match(adapters.leanSource, /_root_\.Sample\.increment a0/);
  assert.match(adapters.leanSource, /a0 : _root_\.UInt32/);
  assert.throws(() => nativeCallbackDefault({ kind: "resource" }), /callback results/);
});

test("native ELF validation rejects wasm and wrong architecture binaries", () => {
  assert.throws(() => validateNativeElf(Buffer.from("\0asm")), /ELF/);
  const bytes = Buffer.alloc(64);
  bytes.set([0x7f, 69, 76, 70, 2, 1]); bytes.writeUInt16LE(3, 16); bytes.writeUInt16LE(62, 18);
  validateNativeElf(bytes);
  bytes.writeUInt16LE(183, 18);
  assert.throws(() => validateNativeElf(bytes), /x86-64/);
});

test("CPAN archive assembly uses verified byte snapshots", () => {
  const files = [{ path: "Example-0.001/data", bytes: Buffer.from("verified"), mode: 0o644 }];
  assert.deepEqual(createDeterministicTarGzFromFiles({ files, sourceDateEpoch: 1 }), createDeterministicTarGzFromFiles({ files, sourceDateEpoch: 1 }));
  assert.throws(() => createDeterministicTarGzFromFiles({ files: [...files, ...files], sourceDateEpoch: 1 }), /entry/);
  assert.throws(() => createDeterministicTarGzFromFiles({ files: [{ ...files[0], path: "../escape" }], sourceDateEpoch: 1 }), /entry/);
});

test("runtime packing identity binds each host tool and default collation", async () => {
	const first = await tarGzipPackingIdentity();
	assert.deepEqual(await tarGzipPackingIdentity(), first);
	assert.equal(first.implementationSha256, sha256(await readFile("src/release/deterministic-archive.mjs")));
	for(const [object, key, field] of [
		[process.versions, "node", "nodeVersion"]
		, [process.versions, "zlib", "zlibVersion"]
		, [process.versions, "icu", "icuVersion"]
		, [process, "platform", "platform"], [process, "arch", "architecture"]
	]) {
		const descriptor = Object.getOwnPropertyDescriptor(object, key);
		try
		{
			Object.defineProperty(object, key, { value: "changed-packing-test", configurable: true });
			const changed = await tarGzipPackingIdentity();
			assert.equal(changed[field], "changed-packing-test");
			assert.notEqual(sha256(canonicalJson(changed)), sha256(canonicalJson(first)));
		} finally
		{ if(descriptor) Object.defineProperty(object, key, descriptor); else delete object[key]; }
	}
	const script = 'import {tarGzipPackingIdentity} from "./src/release/deterministic-archive.mjs"; console.log(JSON.stringify(await tarGzipPackingIdentity()));';
	const locale = name => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
		env: { ...process.env, LANG: name, LC_ALL: name }, encoding: "utf8"
	}));
	assert.notEqual(locale("en_US.UTF-8").collationLocale, locale("sv_SE.UTF-8").collationLocale);
});

test("binary archive assertions reject changed bytes without an unbounded text diff", () => {
	assertArchiveBytesEqual(Buffer.from("same"), Buffer.from("same"));
	assert.throws(() => assertArchiveBytesEqual(Buffer.from("left"), Buffer.from("right")), /Archive bytes differ:.*SHA-256/);
	const result = execFileSync(process.execPath, ["--input-type=module", "-e"
		, `
		import { assertArchiveBytesEqual } from "./tests/helpers/archive-bytes.mjs";
		try { assertArchiveBytesEqual(Buffer.alloc(32768, 1), Buffer.alloc(32768, 2)); }
		catch (error) { console.log(error.message); process.exit(0); }
		process.exit(1);
	`], { encoding: "utf8", timeout: 3000, maxBuffer: 4096 });
	assert.match(result, /^Archive bytes differ:/);
	assert.ok(result.length < 256);
});

test("CPAN stages a versioned runtime from read-only Nix-style templates", async t => {
	const scratch = await mkdtemp(join(tmpdir(), "lean-bridge-readonly-cpan-"));
	t.after(() => rm(scratch, { recursive: true, force: true }));
	const source = join(scratch, "source"), runtimeRoot = join(scratch, "runtime");
	const { includedFiles } = JSON.parse(await readFile("nix/perl-engine-source-boundary.json"));
	for(const path of includedFiles)
	{
		const target = join(source, path);
		await mkdir(dirname(target), { recursive: true });
		await copyFile(path, target);
		await chmod(target, 0o444);
	}
	const template = join(source, "src/backends/perl/Runtime.pm"), before = await readFile(template);
	const elf = Buffer.alloc(64);
	elf.set([0x7f, 69, 76, 70, 2, 1]); elf.writeUInt16LE(3, 16); elf.writeUInt16LE(62, 18);
	const files = {};
	for(const path of ["lib/libleanshared.so", "lib/liblean_bridge_native.so", "include/lean_bridge_native_runtime.h", "include/lean/lean.h"])
	{
		const bytes = path.endsWith(".so") ? elf : Buffer.from("/* fixture */\n");
		await mkdir(dirname(join(runtimeRoot, path)), { recursive: true });
		await writeFile(join(runtimeRoot, path), bytes);
		files[path] = { bytes: bytes.length, sha256: sha256(bytes) };
	}
	await writeFile(join(runtimeRoot, "runtime.json"), canonicalJson({ schemaVersion: 1, profile: "native-library-v1", pointerBits: 64, leanCommit: "a".repeat(40), files }));
	const { stageCpanPackage, archiveCpanPackage, readVerifiedCpanPackage, refreshCpanInventory } = await import(pathToFileURL(join(source, "src/release/cpan-package.mjs")));
	const outputRoot = join(scratch, "output");
	const { manifest } = await stageCpanPackage({ outputRoot, runtimeRoot });
	assert.match(manifest.version, /^0\.002[0-9]{78}1$/);
	assert.equal(BigInt(manifest.version.slice(5, -1)), BigInt(`0x${manifest.runtimePackageIdentity}`));
	const rendered = join(outputRoot, "lib/LeanBridge/Runtime.pm");
	assert.ok((await readFile(rendered, "utf8")).includes(`our $VERSION = '${manifest.version}';`));
	assert.ok((await stat(rendered)).mode & 0o200);
	assert.deepEqual(await readFile(template), before);
	assert.equal((await stat(template)).mode & 0o777, 0o444);
	await assert.rejects(() => stageCpanPackage({ outputRoot: join(scratch, "override"), runtimeRoot, version: "0.009" }), /version is derived/);
	const archive = await archiveCpanPackage({ packageRoot: outputRoot, outputRoot: join(scratch, "archives") });
	await assert.rejects(() => archiveCpanPackage({ packageRoot: outputRoot, outputRoot: join(scratch, "archives"), sourceDateEpoch: 2 }), /timestamp/);
	const repeat = join(scratch, "repeat");
	await stageCpanPackage({ outputRoot: repeat, runtimeRoot });
	const reproduced = await archiveCpanPackage({ packageRoot: repeat, outputRoot: join(scratch, "reproduced") });
	assert.equal(reproduced.receipt.sha256, archive.receipt.sha256);
	const overwriteCopy = async (path, bytes) => {
		// Copied Nix templates retain mode 0444. Corrupt only the task-owned copy;
		// the immutable source template must remain read-only and unchanged.
		await chmod(path, 0o644);
		await writeFile(path, bytes);
	};
	for(const [label, mutate] of [
		["helper", async (directory) => overwriteCopy(join(directory, "LeanBridgeBuild.pm"), "# changed helper\n")]
		, ["notice", async (directory) => overwriteCopy(join(directory, "notices/lean.txt"), "changed notice\n")]
		, ["metadata", async directory => {
			const path = join(directory, "META.json"), value = JSON.parse(await readFile(path));
			value.abstract = "changed runtime description"; await writeFile(path, canonicalJson(value));
		}]
		, ["library", async (directory) => writeFile(join(directory, "lib/LeanBridge/Runtime/native/libleanshared.so"), "changed binary")]
		, ["platform", async (_directory, value) => { value.glibcMinimumVersion = "2.99"; }]
		, ["packer", async (_directory, value) => { value.runtimePacking.zlibVersion = "different"; }]
		, ["prebuilt-selection", async (_directory, value) => { value.prebuilt.push({ abiKey: "f".repeat(64), abi: {}, path: "prebuilt/fixture.so" }); }]
		, ["prebuilt-bytes", async directory => { await mkdir(join(directory, "prebuilt")); await writeFile(join(directory, "prebuilt/fixture.so"), "fixture XS"); }]
	]) await t.test(label, async () => {
		const directory = join(scratch, label); await cp(outputRoot, directory, { recursive: true });
		const value = JSON.parse(canonicalJson(manifest));
		await mutate(directory, value);
		// Re-sealing file hashes must not let changed bytes keep an old coordinate.
		for(const path of Object.keys(value.files)) value.files[path] = sha256(await readFile(join(directory, path)));
		await writeFile(join(directory, "lean-bridge-package.json"), canonicalJson(value));
		await assert.rejects(() => archiveCpanPackage({ packageRoot: directory, outputRoot: join(scratch, "invalid") }), /coordinate differs|unrecorded/);
		await refreshCpanInventory(directory, value);
		assert.notEqual(value.version, manifest.version);
		assert.equal((await readVerifiedCpanPackage(directory)).manifest.version, value.version);
		const version = value.version;
		await refreshCpanInventory(directory, value);
		assert.equal(value.version, version, "finalization is idempotent");
		if(label === "packer") await assert.rejects(() => archiveCpanPackage({ packageRoot: directory, outputRoot: join(scratch, "invalid") }), /archive implementation/);
	});
});

test("the Nix Perl source boundary includes the complete import and template closure", async () => {
  const { includedFiles } = JSON.parse(await readFile("nix/perl-engine-source-boundary.json"));
  const paths = new Set(includedFiles.map(path => resolve(path)));
  for(const path of includedFiles)
{
    const source = await readFile(path, "utf8");
    if(!path.endsWith(".mjs")) continue;
    for(const match of source.matchAll(/from\s+["'](\.[^"']+)["']/g)) assert.ok(paths.has(resolve(dirname(path), match[1])), `${path}: ${match[1]}`);
}
  for(const template of [
	"Build.pm"
	, "Platform.pm"
	, "Runtime.pm"
	, "Runtime.xs"
	, "runtime.h"
	, "host-domain.h"
	, "host-domain.inc"

    , "host-frame.h"
    , "host-scope.h"
    , "host-wire.h"
    , "sync-wire.h"
    , "host-worker-xs.h"
    , "host-worker-scope.pm"
    , "worker-ledger.h"
    , "worker-ledger.c"]) assert.ok(paths.has(resolve("src/backends/perl", template)));
  for(const template of ["src/analyze/NativeExports.lean", "src/build/ResolveLakeWorkspace.lean"]) assert.ok(paths.has(resolve(template)));
});

test("the pinned Perl engine exposes libxcrypt headers outside a Nix build shell", async () => {
	const source = await readFile("flake.nix", "utf8");
	const engine = source.slice(source.indexOf("perl-build-engine = pkgs.writeShellApplication"), source.indexOf("component-build-engine = pkgs.writeShellApplication"));
	assert.match(engine, /export C_INCLUDE_PATH='\$\{pkgs\.lib\.getDev pkgs\.libxcrypt\}\/include'/);
	assert.ok(engine.indexOf("export C_INCLUDE_PATH=") < engine.indexOf("/scripts/run-perl-engine.mjs"));
	assert.doesNotMatch(engine, /export NIX_CFLAGS_COMPILE=/);
});

test("the filtered Perl engine loads without undeclared checkout modules", async t => {
	const directory = await mkdtemp(join(tmpdir(), "lean-bridge-perl-filtered-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	const { includedFiles } = JSON.parse(await readFile("nix/perl-engine-source-boundary.json"));
	for(const path of includedFiles)
	{
		await mkdir(dirname(join(directory, path)), { recursive: true });
		await copyFile(path, join(directory, path));
	}
	const script = [
		'import assert from "node:assert/strict"'
		, 'import "./src/build/native-project.mjs"'
		, 'import {perlHostWorkerAssets} from "./src/backends/perl/host-worker-scheduler.mjs"'
		, 'import {perlHostHeaders} from "./src/build/perl-host-component.mjs"'
		, 'const assets = await perlHostWorkerAssets()'
		, 'const headers = await perlHostHeaders({assets})'
		, 'assert.ok(assets.scopeModule.includes("package __LBNS__::_HostWorkers"))'
		, 'assert.ok(headers["host-worker-xs.h"].includes("phw_end"))'
		, 'assert.ok(headers["host-scope.h"].includes("#include \\"host-worker-xs.h\\""))'
		, 'console.log("filtered-engine-ready")'
	].join("; ");
	const run = () => execFileSync(process.execPath, ["--input-type=module", "-e", script], {
		cwd: directory, encoding: "utf8", env: { PATH: "/unavailable" }, stdio: "pipe"
	});
	assert.equal(run(), "filtered-engine-ready\n");
	for(const path of ["src/analyze/reviewed-owned-source.mjs", "src/backends/dotnet/owned-callback-arguments.mjs"])
	{
		await rm(join(directory, path));
		assert.throws(run, error => error.stderr.includes("ERR_MODULE_NOT_FOUND")
			&& error.stderr.includes(path.split("/").at(-1)));
		await copyFile(path, join(directory, path));
		assert.equal(run(), "filtered-engine-ready\n");
	}
});
