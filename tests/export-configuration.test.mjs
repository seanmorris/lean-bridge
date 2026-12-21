/**
 * Shared author choices are deterministic, read-only and never silently ignored.
 *
 * @file
 */
import assert from "node:assert/strict";
import "./helpers/checked-refinement-selection-tests.mjs";
import "./helpers/structural-subtype-selection-history-tests.mjs";
import { access, cp, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { assertExportConfigurationCapabilities, exportConfigurationFile, exportTargets, exportContractFor, exportContractProblem
	, readExportConfiguration, compilerExportSelection, validateExportConfiguration } from "../src/analyze/export-configuration.mjs";
import { analyzeLeanProject } from "../src/analyze/lean-project.mjs";
import { prepareComponentBuildPlan } from "../src/build/component-plan.mjs";
import { buildNativeProject } from "../src/build/native-project.mjs";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { componentNpmIdentity, parseNpmPackageCoordinate } from "../src/release/component-package-receipt.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";

const fixture = resolve("tests/fixtures/export-selection");
const workspace = async t => {
	const directory = await mkdtemp(join(tmpdir(), "lean-bridge-export-config-"));
	t.after(() => rm(directory, { recursive: true, force: true }));
	await cp(fixture, directory, { recursive: true });
	return directory;
};
const configure = (directory, value) => writeFile(join(directory, exportConfigurationFile), JSON.stringify(value));
const copySite = { ownership: "copy", lifetime: null };

test("a task callback policy names one parameter of a selected task", async () => {
	const declaration="Jobs.submit", base={schemaVersion: 1,modules: ["Jobs"],taskExports: [declaration]};
	const once={declaration,parameter: "visit",invocation: "once"};
	const valid={...base,taskCallbackPolicies: [once,{...once,parameter: "report",invocation: "many"}]};
	assert.equal(validateExportConfiguration(valid),valid);
	await assertJsonSchema("lean-export-configuration",valid);
	for(const rows of [[],[once,once],[{...once,invocation: "sometimes"}],[{...once,parameter: ""}],[{...once,declaration: "Jobs.other"}]])
		assert.throws(()=>validateExportConfiguration({...base,taskCallbackPolicies: rows}),{code: "invalid-export-configuration"});
});

test("immediate and scheduled pulls require an unambiguous selected factory", async () => {
	const direct = { open: "Counting.open", next: "Counting.next", close: "Counting.finish" };
	const scheduled = { ...direct, open: "Counting.watch", next: "Counting.poll" };
	const base = { schemaVersion: 1, modules: ["Counting"], exports: [direct.open, scheduled.open] };
	const valid = { ...base, iterators: [direct], asyncIterators: [scheduled] };
	assert.equal(validateExportConfiguration(valid), valid);
	await assertJsonSchema("lean-export-configuration", valid);
	for(const invalid of [
		{ ...valid, asyncIterators: [direct] }
		, { ...base, taskExports: [direct.open], iterators: [direct] }
		, { ...base, iterators: [direct, direct] }
		, { ...base, iterators: [{ ...direct, close: direct.next }] }
		, { ...base, exports: [scheduled.open], iterators: [direct] }
	]) assert.throws(() => validateExportConfiguration(invalid), { code: "invalid-export-configuration" });
	for(const iterators of [[], [{}], [{ open: direct.open, next: direct.next }], [{ ...direct, unchecked: true }]])
{
		const invalid = { ...base, iterators };
		assert.throws(() => validateExportConfiguration(invalid), { code: "invalid-export-configuration" });
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", invalid));
}
});

test("host imports require an exact file, explicit modules and compiler-backed export checking", async t => {
	const directory = await workspace(t);
	const hostImports = "lean-bridge.hosts.json";
	const valid = { schemaVersion: 1, modules: ["First"], hostImports };
	assert.equal(validateExportConfiguration(valid), valid);
	await assertJsonSchema("lean-export-configuration", valid);
	for(const value of [{ schemaVersion: 1, hostImports }, { ...valid, hostImports: "../host.json" }, { ...valid, modules: [] }])
	{
		assert.throws(() => validateExportConfiguration(value), { code: "invalid-export-configuration" });
		await assert.rejects(assertJsonSchema("lean-export-configuration", value));
	}
	await configure(directory, valid);
	await assert.rejects(analyzeLeanProject(directory), { code: "host-imports-require-elaboration" });
});

test("export contracts and their schema agree on closed ownership, lifetime, refinement and effect choices", async () => {
	const wrap = contract => ({ schemaVersion: 1, contracts: { "Library.run": contract } });
	const borrowed = { ownership: "borrow", lifetime: { scope: "call", anchor: null } };
	for(const value of [
		{ schemaVersion: 1, contracts: {} }
		, wrap({ parameters: [], effects: [] })
		, wrap({ parameterNames: [null, "orderId", null] })
		, wrap({ parameters: [copySite, borrowed], result: { ownership: "lease", lifetime: { scope: "explicit", anchor: null } } })
		, wrap({ parameters: [borrowed], result: { ownership: "borrow", lifetime: { scope: "parameter", anchor: "arg0" } } })
		, wrap({ result: { ...copySite, refinement: "reject" } })
		, wrap({ parameters: [{ ...copySite, refinement: { constructor: "Library.checked" } }], effects: ["async", "fails"] })
	]) {
		assert.equal(validateExportConfiguration(value), value);
		await assertJsonSchema("lean-export-configuration", value);
	}
	for(const value of [
		{ schemaVersion: 1, contracts: null }
		, { schemaVersion: 1, contracts: [] }
		, { schemaVersion: 1, contracts: { "Library.run\n": { effects: [] } } }
		, wrap({}), wrap({ guessedType: "UInt32" }), wrap({ parameters: {} })
		, wrap({ parameterNames: [] }), wrap({ parameterNames: [null] })
		, wrap({ parameterNames: ["x\n"] }), wrap({ parameterNames: ["a,b"] })
		, wrap({ parameters: Array(1025).fill(copySite) })
		, wrap({ effects: "pure" }), wrap({ effects: ["host-call", "host-call"] })
		, wrap({ effects: ["trust-me"] }), wrap({ result: null })
		, ...[{}, { ...copySite, ownership: "shared" }
			, { ...copySite, type: "UInt32" }
			, { ownership: "borrow", lifetime: null }
			, { ...copySite, lifetime: borrowed.lifetime }
			, { ...borrowed, lifetime: { scope: "call", anchor: "arg0" } }
			, { ...borrowed, lifetime: { scope: "parameter", anchor: null } }
			, { ...borrowed, lifetime: { scope: "parameter", anchor: "arg01" } }
			, { ...copySite, refinement: "erase" }
			, { ...copySite, refinement: { constructor: "Library.checked", trust: true } }
			, { ...copySite, refinement: { constructor: "Library.checked\n" } }
		].map(result => wrap({ result }))
	]) {
		assert.throws(() => validateExportConfiguration(value), { code: "invalid-export-configuration" });
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", value));
	}
	assert.throws(() => validateExportConfiguration({ ...wrap({ effects: [] }), exports: ["Library.other"] }), /selected export/);
	assert.throws(() => validateExportConfiguration(wrap({ parameters: [copySite], result: { ownership: "borrow", lifetime: { scope: "parameter", anchor: "arg1" } } })), /outside its parameters/);
	assert.deepEqual(compilerExportSelection({ contracts: {} }), {});
	assert.throws(() => validateExportConfiguration(wrap({ parameterNames: ["x", "x"] })), /repeats/);
	assert.match(exportContractProblem({ parameterNames: ["x"] }, { status: "supported", parameters: [] }), /count/);
	assert.deepEqual(compilerExportSelection(wrap({ effects: ["host-call", "fails"] })), compilerExportSelection(wrap({ effects: ["fails", "host-call"] })));
	assert.equal(exportContractFor({ other: { effects: [] } }, "constructor"), undefined);
	assert.equal(exportContractFor({ other: { effects: [] } }, "toString"), undefined);
	assert.deepEqual(exportContractFor(JSON.parse('{"constructor":{"effects":[]}}'), "constructor"), { effects: [] });
});

test("contract decisions constrain the existing adapter instead of supplying types or behavior", () => {
	const primitive = { kind: "primitive", name: "uint32" };
	const scalar = { status: "supported", parameters: [{ name: "value", type: primitive }], result: primitive };
	assert.equal(exportContractProblem({ parameters: [copySite], result: { ...copySite, refinement: "reject" }, effects: [] }, scalar), null);
	assert.match(exportContractProblem({ parameters: [] }, scalar), /runtime argument count/);
	assert.match(exportContractProblem({ effects: ["async"] }, scalar), /effects/);
	assert.match(exportContractProblem({ result: { ...copySite, refinement: { constructor: "Library.make" } } }, scalar), /does not match the compiler-checked Subtype/);
	assert.match(exportContractProblem({ result: { ownership: "lease", lifetime: { scope: "explicit", anchor: null } } }, scalar), /ownership/);
	const identity = { status: "supported", parameters: [{ name: "resource", type: { kind: "resource" } }, { name: "fn", type: { kind: "callback" } }], result: { kind: "resource" } };
	const borrow = { ownership: "borrow", lifetime: { scope: "call", anchor: null } };
	assert.equal(exportContractProblem({ parameters: [borrow, borrow], result: { ownership: "lease", lifetime: { scope: "explicit", anchor: null } }, effects: ["host-call", "fails"] }, identity), null);
	assert.match(exportContractProblem({ effects: [] }, identity), /effects/);
	assert.match(exportContractProblem({ result: { ownership: "transfer", lifetime: { scope: "explicit", anchor: null } } }, identity), /ownership/);
	assert.match(exportContractProblem({ result: { ownership: "borrow", lifetime: { scope: "parameter", anchor: "arg0" } } }, identity), /lifetime/);
	assert.equal(exportContractProblem({ effects: [] }, { status: "unsupported", reason: "unsupported-effect" }), null);
});

test("contracts require compiler authority and unsupported target fields cannot be ignored", async t => {
	const directory = await workspace(t), config = { schemaVersion: 1, exports: ["First.bump"], contracts: { "First.bump": { effects: [] } } };
	await configure(directory, config);
	await assert.rejects(() => analyzeLeanProject(directory), { code: "contracts-require-elaboration" });
	assert.throws(() => assertExportConfigurationCapabilities(config, { target: "unimplemented" }), /does not yet implement contracts/);
	const first = await readExportConfiguration(directory);
	await configure(directory, { ...config, contracts: { "First.bump": { effects: ["async"] } } });
	assert.notEqual((await readExportConfiguration(directory)).sha256, first.sha256);
});

test("PHP-Wasm config separates npm and Composer coordinates without ignored fields", async () => {
	const wrap = settings => ({ schemaVersion: 1, targets: { "php-wasm": settings } });
	for(const value of [wrap({}), wrap({ npm: {} }), wrap({ composer: {} }), wrap({ npm: { name: "@example/wasm-api", version: "2.0.0-beta.1" }, composer: { name: "example/api", version: "2.0.0-RC.1" } })])
	{
		assert.equal(validateExportConfiguration(value), value);
		await assertJsonSchema("lean-export-configuration", value);
	}
	for(const value of [
		{ name: "old-ambiguous-name" }, { loading: "lazy" }
		, { npm: null }, { composer: [] }
		, { npm: { registry: "https://example.invalid" } }
		, { npm: { name: "@lean-bridge/php-wasm-copied-runtime" } }
		, { npm: { name: "@lean-bridge/runtime" } }
		, { npm: { version: "1.0.0+metadata" } }
		, { composer: { version: "1.0.0-rc.1" } }
		, { composer: { version: "1.0.0\n" } }
		, { composer: { name: "../escape" } }
		, { composer: { name: "example/api\n" } }
	]) {
		assert.throws(() => validateExportConfiguration(wrap(value)), { code: "invalid-export-configuration" });
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", wrap(value)));
	}
});

test("shared export configuration and schema accept the same structural choices", async () => {
	const targets = Object.fromEntries(exportTargets.map(target => {
		const settings = target === "cpan"
			? { module: "LeanBridge::Demo", version: "0.001_02" }
			: target === "php-wasm" ? { npm: { name: "php-wasm-demo", version: "1.0.0" }, composer: { name: "example/demo", version: "1.0.0" } }
			: { name: "demo", version: "1.0.0" };
		return [target, settings];
	}));
	const examples = [
		{ schemaVersion: 1 }
		, JSON.parse(await readFile(join(fixture, exportConfigurationFile), "utf8"))
		, { schemaVersion: 1, resources: [], arities: {} }
		, { schemaVersion: 1, exports: ["Library.callback"], arities: { "Library.callback": 1 }, resources: ["Library.Counter"] }
		, { schemaVersion: 1, targets }
		, ...["@example/tools", "@example/_tools", "@example/.tools", "a..b"].map(name => ({
			schemaVersion: 1, targets: { npm: { name, version: "2.3.4-beta.1" } }
		}))
	];
	for(const value of examples)
	{
		assert.equal(validateExportConfiguration(value), value);
		await assertJsonSchema("lean-export-configuration", value);
	}
	const invalid = [null, [], {}, { schemaVersion: 2 }
		, { schemaVersion: 1, cpanVersion: "0.001" }
		, { schemaVersion: 1, exports: [] }
		, { schemaVersion: 1, modules: [] }
		, { schemaVersion: 1, exports: ["Bad;code"] }
		, { schemaVersion: 1, modules: ["Demo", "Demo"] }
		, { schemaVersion: 1, resources: [null] }
		, { schemaVersion: 1, arities: { run: 33 } }
		, { schemaVersion: 1, arities: { run: -1 } }
		, { schemaVersion: 1, arities: { run: 0.5 } }
		, { schemaVersion: 1, targets: { perl: {} } }
		, { schemaVersion: 1, targets: { unknown: {} } }
		, { schemaVersion: 1, targets: { npm: { registryToken: "secret" } } }
		, { schemaVersion: 1, targets: { cpan: { module: "LeanBridge::Bad;code" } } }
		, { schemaVersion: 1, targets: { cpan: { version: "1.2.3" } } }
		, ...["UPPER", "_private", ".private", "--option", "../escape"
			, "@scope/../escape"
			, "@scope/..", "@../name", "a b", "a%20b", "name\n"
			, "@lean-bridge/runtime", "node_modules", "favicon.ico"
			, "x".repeat(215), null]
			.map(name => ({ schemaVersion: 1, targets: { npm: { name } } }))
		, ...["latest", "^1.2.3", "1.2", "01.2.3", "1.2.3-01", "1.2.3-beta..1", "1.2.3+", "1.2.3+build.007", "1.2.3\n", "v1.2.3", null]
			.map(version => ({ schemaVersion: 1, targets: { npm: { version } } }))];
	for(const value of invalid)
	{
		assert.throws(() => validateExportConfiguration(value), { code: "invalid-export-configuration" });
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", value));
	}
	assert.throws(() => validateExportConfiguration({ schemaVersion: 1, exports: ["run"], arities: { other: 1 } }), /selected export/);
});

test("npm projection settings keep the Lean identity and validate exact coordinates", async t => {
	const component = { name: "lean-library", version: "1.0.0", id: "lean-library@1.0.0" };
	assert.deepEqual(componentNpmIdentity(component), { name: "lean-library", version: "1.0.0", coordinate: component.id });
	assert.equal(componentNpmIdentity(component, { name: "@scope/library" }).coordinate, "@scope/library@1.0.0");
	assert.equal(componentNpmIdentity(component, { version: "2.0.0" }).coordinate, "lean-library@2.0.0");
	assert.deepEqual(parseNpmPackageCoordinate("@scope/_library@2.3.4-beta.1"), {
		name: "@scope/_library", version: "2.3.4-beta.1"
		, coordinate: "@scope/_library@2.3.4-beta.1"
	});
	for(const coordinate of ["1.0.0", "library", "library@latest", "@scope/library", "@scope/library@", "library@9007199254740992.0.0"])
		assert.throws(() => parseNpmPackageCoordinate(coordinate), TypeError);
	assert.equal(component.id, "lean-library@1.0.0");
	const directory = await workspace(t);
	const original = await analyzeLeanProject(directory);
	await configure(directory, { schemaVersion: 1, exports: ["First.bump"], targets: { npm: { name: "@scope/_library", version: "2.3.4-beta.1" } } });
	for(const targets of [[], ["npm"], ["javascript"]])
	{
		const plan = await prepareComponentBuildPlan({ projectRoot: directory, engineRoot: process.cwd(), targets });
		assert.deepEqual(plan.document.component, original.bindingIr.document.component);
		assert.notEqual(plan.document.source.treeSha256, original.sourceTreeSha256);
	}
});

test("finite specialization choices are closed, ordered and rejected by unsupported backends", async t => {
	const item = { name: "Library.echoWord", declaration: "Library.echo", types: ["UInt32"] };
	const config = specializations => ({ schemaVersion: 1, specializations });
	for(const value of [config([]), config([item]), config([item, { ...item, name: "Library.echoText", types: ["String"] }])])
	{
		assert.equal(validateExportConfiguration(value), value);
		await assertJsonSchema("lean-export-configuration", value);
	}
	for(const invalid of [
		null, {}, [null], [{ ...item, ignored: true }]
		, [{ ...item, name: "Library.bad\n" }]
		, [{ ...item, declaration: "Library.echo\r" }]
		, [{ ...item, types: ["UInt32\u2028"] }]
		, [{ ...item, types: [] }], [{ ...item, types: ["Array UInt32"] }]
		, [{ ...item, types: Array(9).fill("UInt32") }]
		, Array(129).fill(item)
	]) {
		assert.throws(() => validateExportConfiguration(config(invalid)), { code: "invalid-export-configuration" });
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", config(invalid)));
	}
	for(const value of [config([item, item])
		, config([{ ...item, name: item.declaration }])
		, config([item, { name: "Library.chain", declaration: item.name, types: ["Nat"] }])
		, { ...config([item]), exports: {} }
		, { ...config([item]), exports: ["Library.echo"] }])
		assert.throws(() => validateExportConfiguration(value), { code: "invalid-export-configuration" });
	const unsorted = [item, { ...item, name: "Library.echoText", types: ["String"] }];
	assert.deepEqual(compilerExportSelection(config(unsorted)), compilerExportSelection(config(unsorted.toReversed())));
	assert.deepEqual(compilerExportSelection(config([])), {});
	assert.doesNotThrow(() => assertExportConfigurationCapabilities(config([item]), { target: "cpan", fields: ["modules", "exports", "resources", "arities", "specializations"] }));
	assert.throws(() => assertExportConfigurationCapabilities(config([item]), { target: "unimplemented", fields: ["modules", "exports"] }), /does not yet implement specializations/);
	const directory = await workspace(t);
	await configure(directory, config([item]));
	await assert.rejects(() => analyzeLeanProject(directory), { code: "specialization-requires-elaboration" });
});

test("host-null projections name one exact Lean wrapper and its two constructors", async () => {
	const text = { name: "Host.HostNull", nullConstructor: "Host.HostNull.null", valueConstructor: "Host.HostNull.value" };
	const count = { name: "Host.MaybeCount", nullConstructor: "Host.MaybeCount.absent", valueConstructor: "Host.MaybeCount.present" };
	for(const value of [
		{ schemaVersion: 1, hostProjections: [] }
		, { schemaVersion: 1, hostProjections: [text] }
		, { schemaVersion: 1, hostProjections: [text, count] }
	]) {
		assert.equal(validateExportConfiguration(value), value);
		await assertJsonSchema("lean-export-configuration", value);
	}
	assert.deepEqual(compilerExportSelection({ hostProjections: [text, count] }), {
		hostProjections: [text, count].toSorted((left, right) => left.name.localeCompare(right.name))
	});
	const schemaInvalid = [
		null, {}, [null], [{ ...text, ignored: true }]
		, [{ ...text, name: "Host.Bad\n" }]
		, [text, text]
		, Array(33).fill(null).map((_, index) => ({
			name: `Host.Null${index}`, nullConstructor: `Host.Null${index}.null`
			, valueConstructor: `Host.Null${index}.value`
		}))
	];
	for(const hostProjections of [
		...schemaInvalid
		, [{ ...text, nullConstructor: "Other.null" }]
		, [{ ...text, valueConstructor: text.nullConstructor }]
	]) {
		const value = { schemaVersion: 1, hostProjections };
		assert.throws(() => validateExportConfiguration(value), { code: "invalid-export-configuration" });
	}
	for(const hostProjections of schemaInvalid)
	{
		const value = { schemaVersion: 1, hostProjections };
		await assert.rejects(() => assertJsonSchema("lean-export-configuration", value));
	}
});

test("absent configuration preserves defaults without creating a file", async t => {
	const directory = await workspace(t);
	await rm(join(directory, exportConfigurationFile));
	const before = await readdir(directory);
	const record = await readExportConfiguration(directory);
	assert.deepEqual(record.configuration, { schemaVersion: 1 });
	assert.equal(record.path, null);
	assert.equal(record.sourceSha256, null);
	assert.deepEqual(await readdir(directory), before);
});

test("configuration has canonical and exact source identities and immutable values", async t => {
	const directory = await workspace(t);
	const before = await readFile(join(directory, exportConfigurationFile));
	const first = await readExportConfiguration(directory);
	assert.equal(first.sourceSha256, sha256(before));
	assert.equal(first.sha256, sha256(canonicalJson(first.configuration)));
	assert.throws(() => first.configuration.exports.push("Second.bump"));
	await configure(directory, { targets: first.configuration.targets, exports: ["First.bump"], modules: ["Selections"], schemaVersion: 1 });
	const second = await readExportConfiguration(directory);
	assert.equal(second.sha256, first.sha256);
	assert.notEqual(second.sourceSha256, first.sourceSha256);
});

test("old Perl configuration is rejected even beside a shared configuration", async t => {
	const directory = await workspace(t);
	await writeFile(join(directory, "lean-bridge.native.json"), "invalid old content is not parsed");
	for(const operation of [() => readExportConfiguration(directory)
		, () => analyzeLeanProject(directory)
		, () => buildNativeProject({ projectRoot: directory, outputRoot: join(directory, "output") })])
		await assert.rejects(operation, error => error.code === "legacy-export-configuration"
			&& /targets\.cpan\.module/.test(error.message) && /targets\.cpan\.version/.test(error.message));
	await assert.rejects(() => access(join(directory, "output")), { code: "ENOENT" });
	await rm(join(directory, exportConfigurationFile));
	await assert.rejects(() => readExportConfiguration(directory), { code: "legacy-export-configuration" });
});

test("malformed, oversized, symlink and cancelled reads fail closed", async t => {
	const directory = await workspace(t);
	const path = join(directory, exportConfigurationFile);
	await writeFile(path, "{");
	await assert.rejects(() => readExportConfiguration(directory), { code: "invalid-export-configuration" });
	await writeFile(path, " ".repeat(1024 * 1024 + 1));
	await assert.rejects(() => readExportConfiguration(directory), /at most 1 MiB/);
	await rm(path);
	await symlink(join(fixture, exportConfigurationFile), path);
	await assert.rejects(() => readExportConfiguration(directory), /regular file/);
	await assert.rejects(() => readExportConfiguration(directory, { signal: AbortSignal.abort() }), { name: "AbortError" });
});

test("configured source exports exclude unrelated collisions and unsupported signatures", async () => {
	const analysis = await analyzeLeanProject(fixture);
	assert.deepEqual(analysis.proposedExports, ["lean:First.bump"]);
	assert.deepEqual(analysis.adapterHints, []);
	assert.deepEqual(analysis.exportCandidates.map(item => item.declaration), ["First.bump"]);
	assert.ok(analysis.declarations.some(item => item.name === "Second.bump"), "discovery still reports unselected source declarations");
	const record = await readExportConfiguration(fixture);
	assert.equal(analysis.inputs.find(input => input.path === exportConfigurationFile).sha256, record.sourceSha256);
	// Internal source planning does not satisfy the compiler-backed public report.
	await assert.rejects(() => assertJsonSchema("project-analysis", analysis));
	const plan = await prepareComponentBuildPlan({ projectRoot: fixture, engineRoot: process.cwd(), targets: ["npm"] });
	assert.deepEqual(plan.document.bindingIr.declarations, ["lean:First.bump"]);
	assert.ok(plan.document.source.inputs.some(input => input.path === exportConfigurationFile));
});

test("build planning rejects configuration changes between validation and analysis", async t => {
	const directory = await workspace(t);
	const original = { schemaVersion: 1, exports: ["First.bump"] };
	for(const [before, after] of [
		[original, { ...original, resources: ["Library.Counter"] }]
		, [original, { schemaVersion: 1, exports: ["Second.bump"] }]
		, [null, original]
		, [original, null]
	]) {
		if(before === null) await rm(join(directory, exportConfigurationFile));
		else await configure(directory, before);
		await assert.rejects(() => prepareComponentBuildPlan({
			projectRoot: directory, engineRoot: process.cwd(), targets: ["npm"]
			, analyze: async root => {
				if(after === null) await rm(join(directory, exportConfigurationFile));
				else await configure(directory, after);
				return analyzeLeanProject(root);
			}
		}), { code: "export-configuration-drift" });
	}
});

test("missing modules, exports, non-callables and conflicting selections fail", async t => {
	const directory = await workspace(t);
	for(const [selection, code] of [
		[{ modules: ["Missing"] }, "unknown-export-module"]
		, [{ exports: ["First.missing"] }, "unknown-export-declaration"]
		, [{ modules: ["Extra"], exports: ["First.bump"] }, "unknown-export-declaration"]
		, [{ exports: ["First.reflexive"] }, "invalid-export-declaration"]
	]) {
		await configure(directory, { schemaVersion: 1, ...selection });
		await assert.rejects(() => analyzeLeanProject(directory), { code });
	}
	await configure(directory, { schemaVersion: 1, modules: ["Extra"] });
	assert.deepEqual((await analyzeLeanProject(directory)).proposedExports, ["lean:extra"]);
});

test("configured changes cannot be silently ignored by a compiler or reviewed IR", async t => {
	const directory = await workspace(t);
	for(const settings of [{ resources: ["Library.Counter"] }, { arities: { "First.bump": 0 } }])
	{
		await configure(directory, { schemaVersion: 1, exports: ["First.bump"], ...settings });
		await assert.rejects(() => prepareComponentBuildPlan({ projectRoot: directory, engineRoot: process.cwd(), targets: ["npm"] }), { code: settings.arities ? "arity-requires-elaboration" : "unsupported-export-configuration" });
	}
	const record = await readExportConfiguration(fixture);
	assert.doesNotThrow(() => assertExportConfigurationCapabilities(record.configuration, { target: "npm" }));
	assert.doesNotThrow(() => assertExportConfigurationCapabilities(record.configuration, { target: "cpan", targetFields: ["module", "version"] }));
	await configure(directory, { schemaVersion: 1, exports: ["First.bump"] });
	const analysis = await analyzeLeanProject(directory);
	await writeFile(join(directory, "reviewed.binding-ir.json"), canonicalJson(analysis.bindingIr.document));
	await assert.rejects(() => analyzeLeanProject(directory), { code: "export-configuration-reviewed-ir" });
	await assert.rejects(() => buildNativeProject({ projectRoot: directory, targets: ["cpan", "composer"] }), { code: "unsupported-native-targets" });
});
