/**
 * Exercise compiler-owned metadata without executing a target ABI or package initializer.
 *
 * @file
 */
import { fixtureLeanVersion, leanToolchain } from "./helpers/lean-toolchain.mjs";
import assert from "node:assert/strict";
import { access, chmod, cp, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createMetadataRequest, identifyLeanInterface, validateElaboratedMetadata } from "../src/analyze/elaborated-metadata.mjs";
import { projectElaboratedMetadata } from "../src/analyze/project-elaborated.mjs";
import { generateJavaScriptPackage } from "../src/backends/javascript/generate.mjs";
import { inspectLeanProject } from "../src/analyze/lean-project.mjs";
import { prepareLakeEntryIntent } from "../src/build/lake-entry-intent.mjs";
import { resolveLakeBuildWorkspace } from "../src/build/lake-build-workspace.mjs";
import { elaborateLakeEntryModules } from "../src/build/lake-entry-elaboration.mjs";
import { generateCompilerAdapters } from "../src/build/compiler-adapters.mjs";
import { processBuildRunner } from "../src/build/process-runner.mjs";
import { runExportChecker } from "../src/build/lean-export-checker.mjs";
import { canonicalJson } from "../src/capsule/node.mjs";
import { lakeWorkspaceFixture, lakeInputState, saveLakeFile } from "./helpers/lake-workspace.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";

const enabled = process.env.LEAN_BRIDGE_ELABORATED_METADATA_TEST === "1";
const engineRoot = process.cwd();
const leanCommand = process.env.LEAN_BRIDGE_LEAN
	?? (process.env.LEAN_BRIDGE_LEAN_PREFIX ? join(process.env.LEAN_BRIDGE_LEAN_PREFIX, "bin/lean")
		: join(engineRoot, ".toolchains/elan/bin/lean"));
const leanPrefix = async () => (await processBuildRunner.capture({ command: leanCommand, args: ["--print-prefix"], cwd: engineRoot })).stdout.trim();
const sample = () => {
	const selection = { modules: ["Sample"], exportModules: ["Sample"], exports: ["Sample.keep"], resources: [], arities: [] };
	const source = { name: "Sample", sourcePath: "root/Sample.lean", sourceSha256: "a".repeat(64), interfaceSha256: "b".repeat(64) };
	const request = createMetadataRequest(selection, { toolchain: leanToolchain, modules: [source], leanCompilerSha256: "c".repeat(64), extractorSha256: "d".repeat(64) });
	const type = { kind: "primitive", name: "uint32" };
	const declaration = { identity: "Sample.keep"
		, kind: "definition"
		, visibility: "public"
		, selected: true
		, source: { path: source.sourcePath, startLine: 1, startColumn: 0, endLine: 1, endColumn: 43 }
		, documentation: "Keep the value."
		, typeExpression: "UInt32 → UInt32"
		, parameters: [{ name: "value", binderInfo: "explicit", typeExpression: "UInt32" }]
		, resultExpression: "UInt32"
		, effects: []
		, theoremReferences: []
		, projection: { status: "supported", bindingShape: "pure-function", parameters: [{ name: "value", type }], result: type } };
	const report = { schemaVersion: 2
		, kind: "lean-bridge-elaborated-exports"
		, profile: "component-scalars-v1"
		, producer: { adapter: "lean-bridge-elaborator", adapterVersion: 2, tool: "Lean", toolVersion: fixtureLeanVersion, toolchain: request.metadata.toolchain, invocationIdentitySha256: request.metadata.invocationIdentitySha256 }
		, modules: [{ ...source, directImports: ["Init"], declarations: [declaration] }]
		, diagnostics: [] };
	return { request, report };
};

test("shared compiler report closes fields, context identities, binders and runtime shapes", async () => {
	const { request, report } = sample();
	assert.equal(validateElaboratedMetadata(report, request), true);
	await assertJsonSchema("elaborated-export-metadata", report);
	for(const change of [
		value => { value.extra = true; }
		, value => { value.modules = [null]; }
		, value => { value.modules[0].declarations = [null]; }
		, value => { value.producer.invocationIdentitySha256 = "0".repeat(64); }
		, value => { value.modules[0].sourceSha256 = "0".repeat(64); }
		, value => { value.modules[0].interfaceSha256 = "0".repeat(64); }
		, value => { value.modules[0].directImports.push("Init"); }
		, value => { value.modules[0].declarations.push(value.modules[0].declarations[0]); }
		, value => { value.modules[0].declarations[0].parameters[0].binderInfo = "implicit"; }
		, value => { value.modules[0].declarations[0].projection.result = { kind: "apply", constructor: "array", arguments: [] }; }
		, value => { value.modules[0].declarations[0].source.path = "root/Other.lean"; }
		, value => { value.modules[0].declarations[0].source.endLine = 0; }
	]) {
		const invalid = structuredClone(report); change(invalid);
		assert.throws(() => validateElaboratedMetadata(invalid, request), { code: "invalid-elaborated-metadata" });
	}
});

test("Binding IR uses structural compiler types and never parses rendered expressions", () => {
	const { request, report } = sample();
	const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain, toolVersion: fixtureLeanVersion };
	const analysis = () => projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report });
	report.modules[0].declarations[0].typeExpression = "Printed text is not an ABI description";
	assert.deepEqual(analysis().bindingIr.document.declarations[0].parameters[0].type, { kind: "primitive", name: "uint32" });
	assert.deepEqual(analysis().bindingIr.document.assurance, []);
});

test("compiler metadata erases an exact closed True proof parameter without changing runtime arity", async () => {
	const { request, report } = sample();
	const declaration = report.modules[0].declarations[0];
	declaration.typeExpression = "(value : UInt32) → (_proof : True) → UInt32";
	declaration.parameters.push({ name: "_proof", binderInfo: "explicit", typeExpression: "True" });
	declaration.projection.erasedProofs = [{ sourceIndex: 1, name: "_proof"
		, proposition: "True", witness: "True.intro" }];
	assert.equal(validateElaboratedMetadata(report, request), true);
	await assertJsonSchema("elaborated-export-metadata", report);
	const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain };
	const analysis = projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }
		, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report });
	const runtime = analysis.bindingIr.document.declarations[0];
	assert.equal(runtime.parameters.length, 1);
	assert.deepEqual(runtime.source.extensions["lean-lang.org/erased-proofs"], {
		parameters: declaration.projection.erasedProofs
	});
	for(const change of [
		value => { value.sourceIndex = 0; }
		, value => { value.sourceIndex = 2; }
		, value => { value.name = "other"; }
		, value => { value.proposition = "False"; }
		, value => { value.witness = "fabricated"; }
	]) {
		const invalid = structuredClone(report);
		change(invalid.modules[0].declarations[0].projection.erasedProofs[0]);
		assert.throws(() => validateElaboratedMetadata(invalid, request)
			, { code: "invalid-elaborated-metadata" });
	}
});

test("runtime names skip proof slots and survive optional arguments without renaming IR anchors", async () => {
	const { request, report } = sample();
	const declaration = report.modules[0].declarations[0];
	const first = declaration.parameters[0];
	first.anonymous = false;
	declaration.parameters.push({ ...first, name: "h", typeExpression: "True" }
		, { ...first, name: "unused", anonymous: true }, { ...first, name: "result" });
	const projection = declaration.projection;
	projection.erasedProofs = [{ sourceIndex: 1, name: "h", proposition: "True", witness: "True.intro" }];
	const { type } = projection.parameters[0];
	projection.parameters.push({ name: "unused", type }
		, { name: "result", type, optional: true, default: { kind: "integer", value: "7" } });
	await assertJsonSchema("elaborated-export-metadata", report);
	const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain };
	const lower = () => projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }
		, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report }).bindingIr.document;
	const ir = lower();
	assert.deepEqual(ir.declarations[0].parameters.map(p => p.name), ["arg0", "arg1", "arg2"]);
	const files = generateJavaScriptPackage(ir);
	assert.match(files["index.mjs"], /function keep\(value, arg1, _result\)/);
	assert.match(files["index.d.ts"], /keep\(value: number, arg1: number, _result\?: number\)/);
	assert.match(files["index.mjs"], /arguments.length <= 2\) _result = 7;/);
	request.contracts = { "Sample.keep": { parameterNames: [null, "units", "limit"] } };
	assert.match(generateJavaScriptPackage(lower())["index.mjs"], /function keep\(value, units, limit\)/);
	request.contracts["Sample.keep"].parameterNames.pop();
	assert.throws(lower, /contract/);
});

test("compiler-owned optional defaults remain typed and distinct from no default", async () => {
	const { request, report } = sample();
	const parameter = report.modules[0].declarations[0].projection.parameters[0];
	parameter.optional = true;
	parameter.default = { kind: "integer", value: "7" };
	assert.equal(validateElaboratedMetadata(report, request), true);
	await assertJsonSchema("elaborated-export-metadata", report);
	const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain };
	const analysis = projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }
		, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report });
	assert.deepEqual(analysis.bindingIr.document.declarations[0].parameters[0], {
		name: "arg0"
		, type: { kind: "primitive", name: "uint32" }
		, ownership: "copy"
		, lifetime: null
		, mutability: "immutable"
		, optional: true
		, default: { kind: "integer", value: "7" }
	});
	for(const change of [
		value => { value.default = null; }
		, value => { value.default = { kind: "integer", value: "-1" }; }
		, value => { value.default = { kind: "option-none" }; }
		, value => { delete value.optional; }
	]) {
		const invalid = structuredClone(report);
		change(invalid.modules[0].declarations[0].projection.parameters[0]);
		assert.throws(() => validateElaboratedMetadata(invalid, request), { code: "invalid-elaborated-metadata" });
	}
});

for(const reason of ["unsupported-effect", "missing-declaration"])
	test(`analysis preserves ${reason} when no usable declarations remain`, () => {
		const { request, report } = sample();
		if(reason === "missing-declaration") report.modules[0].declarations = [];
		else report.modules[0].declarations[0].projection = { status: "unsupported", reason, expression: "IO UInt32" };
		report.diagnostics = [{ category: "unsupported-meaning"
			, code: reason, severity: "error"
			, module: "Sample", declaration: "Sample.keep"
			, message: "Compiler rejected the selected declaration." }];
		const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain };
		const analysis = projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }
			, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report });
		assert.equal(analysis.bindingIr, null);
		assert.deepEqual(analysis.proposedExports, []);
		assert.ok(analysis.adapterHints.some(hint => hint.reason === reason && hint.required));
		assert.ok(analysis.diagnostics.some(item => item.code === reason && item.severity === "error"));
		assert.ok(analysis.diagnostics.some(item => item.code === "binding-ir-unavailable"));
	});

test("supported metadata must honor contracts and report every unused contract", () => {
	const { request, report } = sample();
	request.contracts = { "Sample.keep": { parameters: [{ ownership: "copy", lifetime: null }], effects: [] } };
	assert.equal(validateElaboratedMetadata(report, request), true);
	request.contracts["Sample.keep"].effects = ["async"];
	assert.throws(() => validateElaboratedMetadata(report, request), /violates its configured export contract/);
	request.contracts = { "Sample.missing": { effects: [] } };
	request.exports = [];
	assert.throws(() => validateElaboratedMetadata(report, request), /unused without a compiler diagnostic/);
});

const inspect = async (context, runner = processBuildRunner, signal) => {
	const intent = await prepareLakeEntryIntent({ projectRoot: context.root });
	const prefix = await leanPrefix();
	const workspace = await resolveLakeBuildWorkspace({ snapshot: intent.lakeSnapshot, modules: intent.document.modules.map(module => module.module), leanPrefix: prefix });
	try
	{
		return await elaborateLakeEntryModules({ inventory: await inspectLeanProject(context.root), entries: intent.document.modules, workspace, leanPrefix: prefix, engineRoot, runner, signal });
	}
	finally
	{ await workspace.dispose(); }
};

test("injected transports retain the original checker command and cancellation signal", async () => {
	const request = { command: "lean", args: ["--run", "NativeExports.lean", "--metadata", "request.json"], signal: new AbortController().signal };
	const runner = { capture: async received => {
		assert.equal(received, request);
		return "checked";
	} };
	assert.equal(await runExportChecker(runner, request), "checked");
});

test("precompiled export checker rechecks each input and repairs damaged cache entries", {
	skip: !enabled || process.platform !== "linux" || process.arch !== "x64"
}, async t => {
	const { directory } = await lakeWorkspaceFixture(t);
	const prefix = await leanPrefix(), command = join(prefix, "bin/lean");
	const env = { LEAN_SYSROOT: prefix, LEAN_PATH: directory, PATH: join(prefix, "bin") };
	const checker = join(engineRoot, "src/analyze/NativeExports.lean");
	const input = join(directory, "request.json"), cache = join(directory, "cache");
	const previous = process.env.XDG_CACHE_HOME;
	t.after(() => {
		if(previous === undefined) delete process.env.XDG_CACHE_HOME;
		else process.env.XDG_CACHE_HOME = previous;
	});
	process.env.XDG_CACHE_HOME = cache;
	await saveLakeFile(directory, "Sample.lean", "def keep (x : Nat) : Nat := x\n");
	await processBuildRunner.capture({ command, cwd: directory, env, args: ["-o", "Sample.olean", "Sample.lean"] });
	// Project search paths must never select the executable checker.
	await saveLakeFile(directory, "NativeExports.olean", "not a checker");
	const check = async names => {
		await writeFile(input, JSON.stringify({ modules: ["Sample"], exports: names, resources: [], arities: [] }));
		const args = ["--run", checker, "--check-bodies", input];
		return (await runExportChecker(processBuildRunner, { command, env, args, cwd: directory })).stdout;
	};
	const first = await check(["keep"]);
	assert.deepEqual(JSON.parse(first), { checked: ["keep"] });
	const modules = (await readdir(cache, { recursive: true })).filter(path => path.endsWith(".olean"));
	assert.equal(modules.length, 1);
	const path = join(cache, modules[0]), bytes = await readFile(path), original = await stat(path);
	await assert.rejects(check([]), error => {
		assert.equal(error.code, "build-command-failed");
		assert.match(error.details.stderr, /no exports supplied/u);
		return true;
	});
	assert.equal(await check(["keep"]), first);
	assert.equal((await stat(path)).ino, original.ino);
	await chmod(path, 0o600);
	await writeFile(path, "damaged");
	assert.equal(await check(["keep"]), first);
	assert.deepEqual(await readFile(path), bytes);
});

test("Lean binds selected claims to the exact application and keeps hypotheses", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	const source = `namespace Shop
def keep {α : Type} (x : α) := x
def other (x : Nat) := x
def PreservesZero (f : Nat → Nat) : Prop := ∀ n, n = 0 → f n = 0
theorem keeps : PreservesZero (@keep Nat) := by intro n h; exact h
theorem unrelated : PreservesZero other := by intro n h; exact h
theorem mentions (n : Nat) : keep n = keep n := rfl
theorem unfinished : PreservesZero (@keep Nat) := by sorry
end Shop
`;
	await saveLakeFile(context.root, "Shop.lean", source);
	const select = async (theorem, pin = {}) => {
		const claim = { theorem: "Shop." + theorem
			, specification: "Shop.PreservesZero", ...pin };
		const config = { schemaVersion: 1, modules: ["Shop"]
			, exports: ["Shop.keepNat"]
			, specializations: [{ name: "Shop.keepNat", declaration: "Shop.keep", types: ["Nat"] }]
			, contracts: { "Shop.keepNat": { claims: [claim] } } };
		await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson(config));
		return inspect(context);
	};
	const report = await select("keeps");
	await assertJsonSchema("elaborated-export-metadata", report.elaboration.metadata);
	const symbol = report.bindingIr.document.declarations[0];
	const [claim] = symbol.source.extensions["lean-lang.org/checked-claims"];
	assert.equal(claim.subject, "Shop.keep");
	assert.equal(claim.export, "Shop.keepNat");
	assert.deepEqual(claim.specialization.types, ["Nat"]);
	assert.match(claim.statement, /→/u);
	assert.match(claim.notation, /\(n = 0\) →/u);
	assert.doesNotMatch(claim.notation, /✝/u);
	assert.equal(claim.parameter, null);
	assert.deepEqual(claim.axioms, []);
	assert.match(claim.evidenceSha256, /^[a-f0-9]{64}$/u);
	for(const [name, reason] of [["unrelated", "expected"], ["mentions", "expected"], ["unfinished", "sorryAx"]])
		await t.test(name, () => assert.rejects(() => select(name),
			error => error.code === "lean-metadata-extractor-failed" && JSON.stringify(error.details).includes(reason)));
	await saveLakeFile(context.root, "Shop.lean", source.replace("n = 0 → f n = 0", "n = 1 → f n = 1"));
	await assert.rejects(() => select("keeps", { evidenceSha256: claim.evidenceSha256 }), /evidence has changed/u);
});

test("Lean accepts checked recursion but rejects partial and foreign callees", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
private def count : Nat → UInt32
  | 0 => 0
  | n + 1 => count n + 1
def checked (n : UInt32) := count n.toNat
private def halve (n : Nat) : UInt32 :=
  if n = 0 then 0 else halve (n / 2) + 1
termination_by n
decreasing_by omega
def checkedWF (n : UInt32) := halve n.toNat
private partial def loop (n : UInt32) : UInt32 := loop n
def viaPartial (n : UInt32) := loop n
inductive Flag where | enabled | disabled
def checkedTag (b : Bool) := (if b then Flag.enabled else Flag.disabled).ctorIdx
unsafe def custom (n : UInt32) := n + 1
@[implemented_by custom] def replacement (n : UInt32) := n
def viaReplacement (n : UInt32) := replacement n
@[extern "foreign_word"] opaque other : UInt32 → UInt32
private def callsOther : Nat → UInt32
  | 0 => other 0
  | n + 1 => callsOther n
def viaForeign (n : UInt32) := callsOther n.toNat
end Shop
`);
	const names = ["checked", "checkedWF", "checkedTag", "viaPartial", "viaForeign", "viaReplacement"];
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({
		schemaVersion: 1, modules: ["Shop"]
		, exports: names.map(name => "Shop." + name)
	}));
	const { elaboration } = await inspect(context);
	const items = elaboration.metadata.modules.flatMap(module => module.declarations);
	for(const name of names)
	{
		const value = items.find(item => item.identity === "Shop." + name).projection;
		if(name.startsWith("checked")) assert.equal(value.status, "supported", value.expression);
		else assert.equal(value.reason, "unreviewed-implementation", name);
	}
});

test("Lean checks contracts against selected signatures without erasing refinements or effects", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
abbrev Word := UInt32
/-- Keep a copied word. -/
def keep (value : Word) : Word := value
def borrowWord (value : Word) : Word := value
def wrongArity (value : Word) : Word := value
def wrongEffects (value : Word) : Word := value
def checkedWord (value : Word) : Word := value
def bounded (value : Fin 5) : Fin 5 := value
def effect (value : Word) : IO Word := pure value
end Shop
`);
	const copy = { ownership: "copy", lifetime: null };
	const contracts = {
		"Shop.keep": { parameters: [copy], result: { ...copy, refinement: "reject" }, effects: [] }
		, "Shop.borrowWord": { parameters: [{ ownership: "borrow", lifetime: { scope: "call", anchor: null } }] }
		, "Shop.wrongArity": { parameters: [] }
		, "Shop.wrongEffects": { effects: ["async"] }
		, "Shop.checkedWord": { result: { ...copy, refinement: { constructor: "Shop.checked" } } }
		, "Shop.bounded": { parameters: [{ ...copy, refinement: "reject" }] }
		, "Shop.effect": { effects: [] }
		, "Shop.missing": { effects: [] }
	};
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], contracts }));
	const before = await lakeInputState(context.workspace), analysis = await inspect(context);
	await assertJsonSchema("lake-entry-elaboration", analysis.elaboration);
	await assertJsonSchema("elaborated-export-metadata", analysis.elaboration.metadata);
	assert.deepEqual(analysis.proposedExports, ["lean:Shop.keep"]);
	assert.deepEqual(analysis.bindingIr.document.declarations[0].source.extensions["lean-lang.org/export-contract"], contracts["Shop.keep"]);
	assert.deepEqual(analysis.bindingIr.document.declarations[0].assurance, []);
	const declarations = analysis.elaboration.metadata.modules.flatMap(module => module.declarations);
	for(const name of ["borrowWord", "wrongArity", "wrongEffects", "checkedWord"])
		assert.equal(declarations.find(item => item.identity === `Shop.${name}`).projection.reason, "export-contract-mismatch");
	assert.equal(declarations.find(item => item.identity === "Shop.bounded").projection.status, "unsupported");
	assert.equal(declarations.find(item => item.identity === "Shop.effect").projection.reason, "unsupported-effect");
	assert.ok(analysis.diagnostics.some(item => item.code === "unused-export-contract" && item.declaration === "Shop.missing"));
	assert.ok(analysis.diagnostics.some(item => item.code === "export-contract-mismatch" && item.path === "root/Shop.lean"));
	assert.deepEqual(await lakeInputState(context.workspace), before);
});

test("callback Subtype constraints survive metadata validation for semantic direction checks", () => {
	const subtype = constructor => ({
		kind: "refinement"
		, base: { kind: "primitive", name: "nat" }
		, predicate: { kind: "subtype", constructor } });
	for(const type of [
		{ kind: "callback", parameters: [subtype("Sample.checked")], result: { kind: "primitive", name: "nat" } }
		, { kind: "callback", parameters: [{ kind: "primitive", name: "nat" }], result: { kind: "array", element: subtype("Sample.checked") } }
		, { kind: "callback", parameters: [{ kind: "record", name: "Sample.Record", fields: [{ name: "value", type: subtype("Sample.checked") }] }], result: { kind: "primitive", name: "nat" } }
		, { kind: "callback", parameters: [subtype(null)], result: { kind: "primitive", name: "nat" } }
	]) {
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.parameters[0].type = type;
		assert.equal(validateElaboratedMetadata(report, request), true);
	}
});

test("component nominal metadata preserves per-use Subtypes and constructor-free result leaves", async () => {
	const leaf = { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "subtype", constructor: "Sample.checked" } };
	const wrappers = [
		value => ({ kind: "record", name: "Sample.Record", fields: [{ name: "value", type: { kind: "array", element: value } }] })
		, value => ({ kind: "variant", name: "Sample.Choice", cases: [{ name: "empty", fields: [] }, { name: "item", fields: [{ name: "value", type: value }] }] })
		, value => ({ kind: "alias", name: "Sample.Records", target: { kind: "list", element: { kind: "record", name: "Sample.Record", fields: [{ name: "value", type: value }] } } })
	];
	for(const wrap of wrappers) for(const result of [false, true])
	{
		const { request, report } = sample(), projection = report.modules[0].declarations[0].projection;
		const refined = structuredClone(leaf);
		if(result) refined.predicate.constructor = null;
		const type = wrap(refined);
		if(result) projection.result = type;
		else projection.parameters[0].type = type;
		const before = canonicalJson(report);
		assert.equal(validateElaboratedMetadata(report, request), true);
		await assertJsonSchema("elaborated-export-metadata", report);
		assert.equal(canonicalJson(report), before);
		const project = { name: "sample", version: "1.0.0", toolchain: request.metadata.toolchain, toolVersion: fixtureLeanVersion };
		const analysis = projectElaboratedMetadata({ project, inputs: [], sourceTreeSha256: "e".repeat(64) }, [{ module: "Sample", path: "Sample.lean" }], { request, metadata: report });
		const selection = analysis.bindingIr.document.declarations[0].source.extensions["lean-lang.org/refinements"];
		const expected = JSON.stringify({ kind: "subtype", constructor: result ? null : "Sample.checked" });
		assert.ok(JSON.stringify(result ? selection.result : selection.parameters[0]).includes(expected));
		assert.doesNotMatch(JSON.stringify(analysis.bindingIr.document.types), /Sample\.checked/u);
		refined.predicate.constructor = null;
		projection.parameters[0].type = wrap(refined);
		assert.throws(() => validateElaboratedMetadata(report, request), /Invalid Subtype refinement/u);
	}
});

test("component nominal Subtypes and Fin cross generic fields independently", () => {
	const leaf = { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "subtype", constructor: "Sample.checked" } };
	const extension = { provenance: { structure: "Sample.Generic", arguments: [{ kind: "primitive", name: "nat" }] } };
	for(const result of [false, true])
	{
		const { request, report } = sample(), projection = report.modules[0].declarations[0].projection;
		const type = { kind: "record", name: "Sample.Record", fields: [{ name: "value", type: structuredClone(leaf) }], ...extension };
		if(result)
{ type.fields[0].type.predicate.constructor = null; projection.result = type; }
		else projection.parameters[0].type = type;
		assert.equal(validateElaboratedMetadata(report, request), true);
	}
	const { request, report } = sample();
	report.modules[0].declarations[0].projection.parameters[0].type = {
		kind: "record", name: "Sample.Record"
		, ...extension
		, fields: [{ name: "value", type: { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "fin", bound: "5" } } }]
	};
	assert.equal(validateElaboratedMetadata(report, request), true);
});

test("Lean-produced checked records retain refined fields without weakening input constructors", () => {
	const record = constructor => ({
		kind: "record"
		, name: "Sample.Packet"
		, fields: [
			{ name: "bounded", type: { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "fin", bound: "5" } } }
			, { name: "payload", type: { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "subtype", constructor } } }
		]
		, erased: ["proof"]
	});
	{
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.result = record(null);
		assert.equal(validateElaboratedMetadata(report, request), true);
	}
	{
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.parameters[0].type = record("Sample.checked");
		assert.throws(() => validateElaboratedMetadata(report, request), /Unsupported nested refinement position/u);
	}
	{
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.parameters[0].type = {
			kind: "alias", name: "Sample.PacketAlias"
			, target: record("Sample.checked")
		};
		assert.throws(() => validateElaboratedMetadata(report, request)
			, /Unsupported nested refinement position/u);
	}
	{
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.parameters[0].type = {
			kind: "refinement"
			, base: record("Sample.checked")
			, predicate: { kind: "checked-record", constructor: "Sample.mkPacket" }
		};
		assert.equal(validateElaboratedMetadata(report, request), true);
		const item = report.modules[0].declarations[0];
		const label = { constructor: "Sample.mkPacket", code: "packet.invalid", field: "payload" };
		item.rejections = [label];
		assert.equal(validateElaboratedMetadata(report, request), true);
		for(const invalid of [
			[], [label, label], [{ ...label, field: "proof" }]
			, [{ ...label, constructor: "Sample.notSelected" }]
			, [{ ...label, code: "validation.fin" }], [{ ...label, field: "__proto__" }]
			, [{ ...label, parameters: { raw: "secret" } }]
		]) {
			item.rejections = invalid;
			assert.throws(() => validateElaboratedMetadata(report, request)
				, { code: "invalid-elaborated-metadata" });
		}
	}
	{
		const { request, report } = sample();
		report.modules[0].declarations[0].projection.parameters[0].type = {
			kind: "refinement"
			, base: {
				kind: "alias", name: "Sample.PacketAlias"
				, target: record("Sample.checked")
			}
			, predicate: { kind: "checked-record", constructor: "Sample.mkPacket" }
		};
		assert.equal(validateElaboratedMetadata(report, request), true);
	}
});

test("structural Subtype metadata retains checked leaves and refuses malformed constructors", async () => {
	const leaf = { kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "subtype", constructor: "Sample.checked" } };
	const wrappers = [value => ({ kind: "array", element: value })
		, value => ({ kind: "list", element: value })
		, value => ({ kind: "option", element: value })
		, value => ({ kind: "tuple", arguments: [value, { kind: "primitive", name: "string" }] })
		, value => ({ kind: "result", arguments: [{ kind: "primitive", name: "string" }, value] })
		, value => ({ kind: "alias", name: "Sample.Values", target: { kind: "array", element: { kind: "option", element: value } } })];
	for(const wrap of wrappers) for(const result of [false, true])
	{
		const { request, report } = sample();
		const projection = report.modules[0].declarations[0].projection;
		if(result) projection.result = wrap(structuredClone(leaf));
		else projection.parameters[0].type = wrap(structuredClone(leaf));
		const before = structuredClone(report);
		assert.equal(validateElaboratedMetadata(report, request), true);
		await assertJsonSchema("elaborated-export-metadata", report);
		assert.deepEqual(report, before);
		for(const constructor of [undefined, "", "invalid name", "Sample.checked()"])
		{
			const malformed = structuredClone(leaf);
			if(constructor === undefined) delete malformed.predicate.constructor;
			else malformed.predicate.constructor = constructor;
			if(result) projection.result = wrap(malformed);
			else projection.parameters[0].type = wrap(malformed);
			assert.throws(() => validateElaboratedMetadata(report, request), {
				message: constructor === undefined ? "Elaborated metadata fields must be closed" : "Invalid Subtype refinement"
			});
		}
	}
});

test("literal Fin bounds remain compiler-owned while the runtime signature erases only the proof", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
abbrev Slot := Fin 7
def bounded (value : Fin 5) : Fin 5 := value
def aliased (value : Slot) : Slot := value
def impossible (value : Fin 0) : Nat := value.val
def nested (values : Array (Fin 5)) : Nat := values.size
def refused (values : Array (Fin 5)) : Nat := values.size
def callback (_f : Slot → Nat) : Nat := 0
def refusedCallback (_f : Slot → Nat) : Nat := 0
structure Bad where
  value : Array Slot
def record (value : Bad) : Bad := value
abbrev Slots := Array Slot
def aliasContainer (value : Slots) : Slots := value
def refusedRecord (value : Bad) : Bad := value
def refusedAlias (value : Slots) : Slots := value
inductive Tree where
  | leaf : Slot → Tree
  | branch : Array Tree → Tree
def refusedTree (value : Tree) : Tree := value
end Shop
`);
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1
		, modules: ["Shop"]
		, exports: ["aliased", "bounded", "impossible", "nested", "refused", "callback", "record", "aliasContainer", "refusedRecord", "refusedAlias", "refusedTree", "refusedCallback"].map(name => `Shop.${name}`)
		, contracts: Object.fromEntries(["refused", "refusedRecord", "refusedAlias", "refusedTree", "refusedCallback"].map(name => [`Shop.${name}`, { parameters: [name === "refusedCallback" ? { ownership: "borrow", lifetime: { scope: "call", anchor: null }, refinement: "reject" } : { ownership: "copy", lifetime: null, refinement: "reject" }] }])) }));
	const before = await lakeInputState(context.workspace), analysis = await inspect(context);
	await assertJsonSchema("lake-entry-elaboration", analysis.elaboration);
	await assertJsonSchema("elaborated-export-metadata", analysis.elaboration.metadata);
	const declarations = analysis.elaboration.metadata.modules.flatMap(module => module.declarations);
	const aliased = declarations.find(item => item.identity === "Shop.aliased");
	const bounded = declarations.find(item => item.identity === "Shop.bounded");
	const impossible = declarations.find(item => item.identity === "Shop.impossible");
	const nested = declarations.find(item => item.identity === "Shop.nested");
	for(const name of ["callback", "record", "aliasContainer"])
		assert.equal(declarations.find(item => item.identity === `Shop.${name}`).projection.status, "supported", name);
	for(const name of ["refused", "refusedRecord", "refusedAlias", "refusedTree", "refusedCallback"])
		assert.equal(declarations.find(item => item.identity === `Shop.${name}`).projection.reason, "export-contract-mismatch", name);
	const fin = bound => ({ kind: "refinement", base: { kind: "primitive", name: "nat" }, predicate: { kind: "fin", bound } });
	assert.deepEqual(aliased.projection.parameters[0].type, fin("7"));
	assert.deepEqual(aliased.projection.result, fin("7"));
	assert.deepEqual(bounded.projection.parameters[0].type, fin("5"));
	assert.deepEqual(bounded.projection.result, fin("5"));
	assert.deepEqual(impossible.projection.parameters[0].type, fin("0"));
	assert.deepEqual(nested.projection.parameters[0].type, { kind: "array", element: fin("5") });
	const types = analysis.bindingIr.document.types;
	for(const name of ["Bad", "Slots"])
	{
		const type = types.find(item => item.id === `lean:Shop.${name}`);
		const refinement = { kind: "array", arguments: [{ kind: "fin", bound: "7" }] };
		assert.deepEqual(type.source.extensions["lean-lang.org/nominal-refinements"], name === "Bad"
			? { kind: "record", fields: [refinement] } : { kind: "alias", target: refinement });
	}
	const callback = types.find(type => type.kind === "callback");
	assert.deepEqual(callback.source.extensions["lean-lang.org/refinements"], { parameters: [{ kind: "fin", bound: "7" }], result: null });
	const ir = analysis.bindingIr.document.declarations.filter(item => !["lean:Shop.callback", "lean:Shop.record", "lean:Shop.aliasContainer"].includes(item.id));
	assert.deepEqual(ir.map(item => item.id), ["lean:Shop.aliased", "lean:Shop.bounded", "lean:Shop.impossible", "lean:Shop.nested"]);
	assert.deepEqual(ir[1].parameters[0].type, { kind: "primitive", name: "nat" });
	assert.deepEqual(ir[1].result.type, { kind: "primitive", name: "nat" });
	assert.deepEqual(ir[0].source.extensions["lean-lang.org/refinements"], {
		parameters: [{ kind: "fin", bound: "7" }], result: { kind: "fin", bound: "7" }
	});
	assert.deepEqual(ir[1].source.extensions["lean-lang.org/refinements"], {
		parameters: [{ kind: "fin", bound: "5" }], result: { kind: "fin", bound: "5" }
	});
	assert.deepEqual(ir[2].source.extensions["lean-lang.org/refinements"], {
		parameters: [{ kind: "fin", bound: "0" }], result: null
	});
	assert.deepEqual(ir[3].source.extensions["lean-lang.org/refinements"], {
		parameters: [{ kind: "array", arguments: [{ kind: "fin", bound: "5" }] }]
		, result: null
	});
	assert.deepEqual(await lakeInputState(context.workspace), before);
});

test("checked constructors admit exact scalar Subtype parameters and results", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
abbrev Small := { value : UInt32 // value < 10 }
def checkedSmall (value : UInt32) : Option Small :=
  if bound : value < 10 then some ⟨value, bound⟩ else none
def echoSmall (value : Small) : Small := value
abbrev NonEmptyText := { value : String // value != "" }
def checkedText (value : String) : Option NonEmptyText :=
  if present : value != "" then some ⟨value, present⟩ else none
def echoText (value : NonEmptyText) : NonEmptyText := value
def unchecked (value : { value : UInt32 // value != 0 }) : UInt32 := value.val
end Shop
`);
	const copy = { ownership: "copy", lifetime: null };
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({
		schemaVersion: 1
		, modules: ["Shop"]
		, exports: ["Shop.echoSmall", "Shop.echoText", "Shop.unchecked"]
		, contracts: { "Shop.echoSmall": {
			parameters: [{ ...copy, refinement: { constructor: "Shop.checkedSmall" } }]
			, result: { ...copy, refinement: { constructor: "Shop.checkedSmall" } }
			, effects: []
		}
		, "Shop.echoText": {
			parameters: [{ ...copy, refinement: { constructor: "Shop.checkedText" } }]
			, result: { ...copy, refinement: { constructor: "Shop.checkedText" } }
			, effects: []
		} }
	}));
	const before = await lakeInputState(context.workspace), analysis = await inspect(context);
	await assertJsonSchema("lake-entry-elaboration", analysis.elaboration);
	await assertJsonSchema("elaborated-export-metadata", analysis.elaboration.metadata);
	const declarations = analysis.elaboration.metadata.modules.flatMap(module => module.declarations);
	const checked = declarations.find(item => item.identity === "Shop.echoSmall");
	const checkedText = declarations.find(item => item.identity === "Shop.echoText");
	const unchecked = declarations.find(item => item.identity === "Shop.unchecked");
	assert.equal(checked.projection.status, "supported", JSON.stringify(checked.projection));
	const subtype = { kind: "refinement"
		, base: { kind: "primitive", name: "uint32" }
		, predicate: { kind: "subtype", constructor: "Shop.checkedSmall" } };
	assert.deepEqual(checked.projection.parameters[0].type, subtype);
	assert.deepEqual(checked.projection.result, subtype);
	assert.deepEqual(checkedText.projection.parameters[0].type, { kind: "refinement"
		, base: { kind: "primitive", name: "string" }
		, predicate: { kind: "subtype", constructor: "Shop.checkedText" } });
	assert.deepEqual(checkedText.projection.result, checkedText.projection.parameters[0].type);
	assert.equal(unchecked.projection.status, "unsupported");
	assert.equal(unchecked.projection.reason, "unsupported-parameter-type");
	const declaration = analysis.bindingIr.document.declarations.find(item => item.name === "echoSmall");
	assert.deepEqual(declaration.parameters[0].type, { kind: "primitive", name: "uint32" });
	assert.deepEqual(declaration.result.type, { kind: "primitive", name: "uint32" });
	assert.deepEqual(declaration.source.extensions["lean-lang.org/refinements"], {
		parameters: [{ kind: "subtype", constructor: "Shop.checkedSmall" }]
		, result: { kind: "subtype", constructor: "Shop.checkedSmall" }
	});
	assert.deepEqual(await lakeInputState(context.workspace), before);
});

test("fresh metadata preserves aliases, documentation, UTF-16 ranges and actual theorem relationships after relocation", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `import Catalog
namespace Shop
abbrev Word := UInt32
abbrev Unary := Word → Word
/-- Keep a quote, including its compiler-resolved alias. -/
def quote : Unary := fun value => Catalog.quote value + 1
theorem quote_eq (value : Word) : quote value = Catalog.quote value + 1 := rfl
namespace Shadow
def quote (value : Word) : Word := value
theorem quote_eq (value : Word) : quote value = value := rfl
end Shadow
private def secret : Word := 7
protected def hidden : Word := 8
abbrev Effect := IO Word
def effect (value : Word) : Effect := pure value
def acceptsEffect (_action : IO Word) : Word := 0
def returnsActions : Array (IO Word) := #[]
/-- 🙂 -/ def marker (value : Word) : Word := value
end Shop
`);
	await saveLakeFile(context.root, ".lake/build/lib/lean/Shop.ilean", '{"module":"Shop","decls":{"Forged.theorem":[]}}');
	const before = await lakeInputState(context.workspace);
	const first = await inspect(context);
	await assertJsonSchema("elaborated-export-metadata", first.elaboration.metadata);
	await assertJsonSchema("lake-entry-elaboration", first.elaboration);
	assert.equal(first.bindingIr.origin, "lean-elaborated");
	const declarations = first.elaboration.metadata.modules.find(module => module.name === "Shop").declarations;
	const quote = declarations.find(item => item.identity === "Shop.quote");
	assert.deepEqual(quote.theoremReferences, ["Shop.quote_eq"]);
	assert.match(quote.documentation, /compiler-resolved alias/);
	assert.equal(quote.source.startLine, 5);
	assert.equal(quote.source.startColumn, 0);
	assert.equal(declarations.find(item => item.identity === "Shop.marker").source.endColumn, "/-- 🙂 -/ def marker (value : Word) : Word := value".length);
	assert.deepEqual(quote.projection.parameters[0].type, { kind: "alias", name: "Shop.Word", target: { kind: "primitive", name: "uint32" } });
	assert.deepEqual(quote.projection.result, quote.projection.parameters[0].type);
	assert.deepEqual(declarations.find(item => item.identity === "Shop.effect").effects, ["IO"]);
	assert.deepEqual(declarations.find(item => item.identity === "Shop.acceptsEffect").effects, []);
	assert.deepEqual(declarations.find(item => item.identity === "Shop.returnsActions").effects, []);
	assert.ok(declarations.some(item => item.visibility === "private"));
	assert.ok(declarations.some(item => item.visibility === "protected"));
	assert.equal(declarations.some(item => item.identity === "Forged.theorem"), false);
	assert.deepEqual(first.bindingIr.document.assurance, []);
	const moved = join(context.directory, "moved");
	await cp(context.workspace, moved, { recursive: true });
	const second = await inspect({ ...context, root: join(moved, "project") });
	assert.deepEqual(first, second);
	assert.deepEqual(await lakeInputState(context.workspace), before);
});

test("compiler diagnostics isolate unsupported selections while admitting direct dependent Fin", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `import Catalog
namespace Shop
def implicitValue {value : UInt32} : UInt32 := value
def instanceValue [Inhabited UInt32] : UInt32 := default
def dependentValue (size : Nat) (_value : Fin size) : UInt32 := 0
universe u
def genericValue {α : Type u} (value : α) : α := value
def effectValue (value : UInt32) : IO UInt32 := pure value
theorem proofValue : True := True.intro
end Shop
`);
	const names = ["implicitValue", "instanceValue", "dependentValue", "genericValue", "effectValue", "proofValue"];
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], exports: names.map(name => `Shop.${name}`) }));
	const report = await inspect(context);
	const expected = [
		["implicitValue", "implicit-parameter"]
		, ["instanceValue", "instance-parameter"]
		, ["dependentValue", null]
		, ["genericValue", "specialization-required"]
		, ["effectValue", "unsupported-effect"]
		, ["proofValue", "proof-only"]
	];
	const declarations = report.elaboration.metadata.modules.flatMap(module => module.declarations);
	const runtime = new Map(report.bindingIr.document.declarations.map(item => [item.name, item]));
	for(const [name, reason] of expected)
		await t.test(name, () => {
			const declaration = declarations.find(item => item.identity === `Shop.${name}`);
			assert.ok(declaration, `missing compiler declaration Shop.${name}`);
			assert.equal(declaration.projection.status, reason === null ? "supported" : "unsupported");
			if(reason !== null) assert.equal(declaration.projection.reason, reason);
			assert.equal(runtime.has(name), reason === null);
			const hint = report.adapterHints.find(item => item.declaration === `Shop.${name}`);
			if(reason === null) assert.equal(hint, undefined);
			else
			{
				assert.equal(hint?.reason, reason);
				assert.equal(hint?.required, true);
			}
		});
	assert.equal(report.adapterHints.length, expected.filter(([, reason]) => reason !== null).length);
	assert.deepEqual(report.elaboration.metadata.diagnostics.map(item => item.code).sort()
		, ["implicit-parameter", "instance-parameter", "proof-only", "specialization-required", "unsupported-effect"]);
	assert.deepEqual([...runtime.keys()], ["dependentValue"]);
	const dependent = runtime.get("dependentValue");
	assert.deepEqual(dependent.parameters.map(item => item.type), [
		{ kind: "primitive", name: "nat" }
		, { kind: "primitive", name: "nat" }
	]);
	assert.deepEqual(dependent.source.extensions["lean-lang.org/refinements"], {
		parameters: [null, { kind: "fin-parameter", parameter: 0 }], result: null
	});
	await assertJsonSchema("elaborated-export-metadata", report.elaboration.metadata);
	await assertJsonSchema("binding-ir", report.bindingIr.document);
});

test("fresh Lean erases a closed proof binder and refuses conditional or proof-result APIs", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
def keep (value : UInt32) (_proof : True) : UInt32 := value
theorem keep_eq (value : UInt32) (proof : True) : keep value proof = value := rfl
def conditional (value : UInt32) (_proof : value = 0) : UInt32 := value
def proofValue : True := True.intro
end Shop
`);
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({
		schemaVersion: 1, modules: ["Shop"]
		, exports: ["Shop.keep", "Shop.conditional", "Shop.proofValue"]
	}));
	const report = await inspect(context);
	const declarations = report.elaboration.metadata.modules[0].declarations;
	const keep = declarations.find(item => item.identity === "Shop.keep");
	assert.equal(keep.projection.status, "supported");
	assert.equal(keep.projection.parameters.length, 1);
	assert.deepEqual(keep.projection.erasedProofs, [{ sourceIndex: 1
		, name: "_proof"
		, proposition: "True", witness: "True.intro" }]);
	assert.deepEqual(keep.theoremReferences, ["Shop.keep_eq"]);
	const runtime = report.bindingIr.document.declarations.find(item => item.id === "lean:Shop.keep");
	assert.equal(runtime.parameters.length, 1);
	assert.deepEqual(runtime.source.extensions["lean-lang.org/erased-proofs"], {
		parameters: keep.projection.erasedProofs
	});
	assert.deepEqual(report.elaboration.metadata.diagnostics.map(item => item.code).sort()
		, ["proof-only", "unsupported-proof-obligation"]);
	assert.equal(declarations.find(item => item.identity === "Shop.conditional").projection.reason
		, "unsupported-proof-obligation");
	assert.equal(declarations.find(item => item.identity === "Shop.proofValue").projection.reason
		, "proof-only");
	await assertJsonSchema("elaborated-export-metadata", report.elaboration.metadata);
});

test("fresh Lean preserves literal defaults and distinguishes Option.none", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
def add (base : UInt32) (increment : UInt32 := 7) : UInt32 := base + increment
def choose (value : Option UInt32 := none) : UInt32 := value.getD 11
def chooseSome (value : Option UInt32 := some 5) : UInt32 := value.getD 11
def unitDefault (value : Unit := ()) : UInt32 := if value == () then 1 else 0
def namedStep : UInt32 := 7
def refused (value : UInt32 := namedStep) : UInt32 := value
end Shop
`);
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({
		schemaVersion: 1, modules: ["Shop"]
		, exports: ["add", "choose", "chooseSome", "unitDefault", "refused"].map(name => `Shop.${name}`)
	}));
	const report = await inspect(context);
	const declarations = report.elaboration.metadata.modules[0].declarations;
	const parameter = name => declarations.find(item => item.identity === `Shop.${name}`).projection.parameters.at(-1);
	assert.deepEqual(parameter("add").default, { kind: "integer", value: "7" });
	assert.deepEqual(parameter("choose").default, { kind: "option-none" });
	assert.deepEqual(parameter("chooseSome").default, { kind: "option-some", value: { kind: "integer", value: "5" } });
	assert.deepEqual(parameter("unitDefault").default, { kind: "unit" });
	for(const name of ["add", "choose", "chooseSome", "unitDefault"])
		assert.equal(parameter(name).optional, true, name);
	assert.equal(declarations.find(item => item.identity === "Shop.refused").projection.status, "unsupported");
	assert.match(declarations.find(item => item.identity === "Shop.refused").projection.expression, /closed nonnegative literals/u);
	const binding = new Map(report.bindingIr.document.declarations.map(item => [item.name, item]));
	assert.deepEqual(binding.get("add").parameters[1].default, { kind: "integer", value: "7" });
	assert.deepEqual(binding.get("choose").parameters[0].default, { kind: "option-none" });
	assert.deepEqual(binding.get("chooseSome").parameters[0].default, { kind: "option-some", value: { kind: "integer", value: "5" } });
	assert.deepEqual(binding.get("unitDefault").parameters[0].default, { kind: "unit" });
	await assertJsonSchema("elaborated-export-metadata", report.elaboration.metadata);
	await assertJsonSchema("binding-ir", report.bindingIr.document);
});

test("namespace collisions remain explicit adapter decisions instead of merged host exports", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", "def First.quote (value : UInt32) := value\ndef Second.quote (value : UInt32) := value\n");
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"] }));
	const report = await inspect(context);
	assert.equal(report.bindingIr, null);
	assert.equal(report.adapterHints.length, 2);
	assert.ok(report.adapterHints.every(item => item.reason === "public-name-collision"));
});

test("Lean authenticates explicit host-null wrappers without collapsing Option", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `namespace Shop
universe u
inductive HostNull (α : Type u) where
  | null
  | value (value : α)
inductive BadNull (α : Type u) where
  | null
  | value (left right : α)
inductive ProofNull (α : Type u) where
  | null
  | value (value : α) (proof : True)
inductive RenamedNull (α : Type u) where
  | null
  | value (value : α)
inductive NonGeneric where
  | null
  | value (value : UInt32)
inductive UnmappedNull (α : Type u) where
  | null
  | value (value : α)
structure Packet where
  nullable : HostNull (Option UInt32)
  optional : Option (HostNull UInt32)
def echo (value : HostNull UInt32) : HostNull UInt32 := value
def nested (value : HostNull (Option UInt32)) : Option (HostNull UInt32) :=
  match value with
  | .null => none
  | .value inner => inner.map HostNull.value
def packet (value : Packet) : Packet := value
def viaCallback (callback : HostNull UInt32 → HostNull (Option UInt32))
    (value : HostNull UInt32) : HostNull (Option UInt32) := callback value
def bad (value : BadNull UInt32) : BadNull UInt32 := value
def proofBearing (value : ProofNull UInt32) : ProofNull UInt32 := value
def renamed (value : RenamedNull UInt32) : RenamedNull UInt32 := value
def nongeneric (value : NonGeneric) : NonGeneric := value
def unmapped (value : UnmappedNull UInt32) : UnmappedNull UInt32 := value
end Shop
`);
	const projection = (name, nullConstructor = "null", valueConstructor = "value") => ({
		name: `Shop.${name}`, nullConstructor: `Shop.${name}.${nullConstructor}`
		, valueConstructor: `Shop.${name}.${valueConstructor}`
	});
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({
		schemaVersion: 1, modules: ["Shop"]
		, exports: ["echo", "nested", "packet", "viaCallback", "bad", "proofBearing", "renamed", "nongeneric", "unmapped"].map(name => `Shop.${name}`)
		, hostProjections: [
			projection("HostNull"), projection("BadNull"), projection("ProofNull")
			, projection("RenamedNull", "null", "missing"), projection("NonGeneric")
		]
	}));
	const before = await lakeInputState(context.workspace), analysis = await inspect(context);
	await assertJsonSchema("lake-entry-elaboration", analysis.elaboration);
	await assertJsonSchema("elaborated-export-metadata", analysis.elaboration.metadata);
	await assertJsonSchema("binding-ir", analysis.bindingIr.document);
	assert.deepEqual(analysis.elaboration.request.hostProjections, [
		projection("BadNull"), projection("HostNull"), projection("NonGeneric")
		, projection("ProofNull"), projection("RenamedNull", "null", "missing")
	]);
	const hostNull = argument => ({ kind: "apply", constructor: "host-null", arguments: [argument] });
	const option = argument => ({ kind: "apply", constructor: "option", arguments: [argument] });
	const uint32 = { kind: "primitive", name: "uint32" };
	const declarations = new Map(analysis.bindingIr.document.declarations.map(item => [item.name, item]));
	const echoMetadata = analysis.elaboration.metadata.modules[0].declarations.find(item => item.identity === "Shop.echo");
	assert.deepEqual(echoMetadata.projection.parameters[0].type, {
		kind: "host-null"
		, element: uint32
		, nullConstructor: "Shop.HostNull.null"
		, valueConstructor: "Shop.HostNull.value"
	});
	assert.deepEqual(declarations.get("echo").parameters[0].type, hostNull(uint32));
	assert.deepEqual(declarations.get("echo").result.type, hostNull(uint32));
	assert.deepEqual(declarations.get("nested").parameters[0].type, hostNull(option(uint32)));
	assert.deepEqual(declarations.get("nested").result.type, option(hostNull(uint32)));
	const callbackDeclaration = declarations.get("viaCallback");
	const callback = analysis.bindingIr.document.types.find(type => type.id === callbackDeclaration.parameters[0].type.id);
	assert.equal(callback.kind, "callback");
	assert.deepEqual(callback.callable.parameters[0].type, hostNull(uint32));
	assert.deepEqual(callback.callable.result.type, hostNull(option(uint32)));
	assert.deepEqual(callbackDeclaration.parameters[1].type, hostNull(uint32));
	assert.deepEqual(callbackDeclaration.result.type, hostNull(option(uint32)));
	const packet = analysis.bindingIr.document.types.find(type => type.id === "lean:Shop.Packet");
	assert.deepEqual(packet.fields.map(field => field.type), [hostNull(option(uint32)), option(hostNull(uint32))]);
	for(const name of ["bad", "proofBearing", "renamed", "nongeneric", "unmapped"])
	{
		assert.equal(declarations.has(name), false);
		const rejected = analysis.elaboration.metadata.modules[0].declarations.find(item => item.identity === `Shop.${name}`);
		assert.equal(rejected.projection.status, "unsupported");
		assert.ok(analysis.diagnostics.some(item => item.declaration === `Shop.${name}` && item.code === "unsupported-parameter-type"));
	}
	const bad = analysis.elaboration.metadata.modules[0].declarations.find(item => item.identity === "Shop.bad");
	assert.match(bad.projection.expression, /Shop\.BadNull/u);
	assert.match(bad.projection.expression, /UInt32/u);
	assert.doesNotMatch(canonicalJson(analysis.bindingIr.document), /(?:null|value)Constructor/u);
	const componentPlan = { sha256: "0".repeat(64)
		, document: { bindingIr: { semanticSha256: analysis.bindingIr.semanticSha256 } } };
	const generated = generateCompilerAdapters({ analysis, componentPlan });
	assert.equal(generated.plan.privateAbi.version, 9);
	assert.match(generated.files["LeanBridgeGenerated.lean"], /_root_\.Shop\.HostNull \(_root_\.Option _root_\.UInt32\)/u);
	assert.match(generated.files["LeanBridgeGenerated.lean"], /_root_\.Shop\.HostNull\.null/u);
	assert.match(generated.files["LeanBridgeGenerated.lean"], /_root_\.Shop\.HostNull\.value/u);
	assert.doesNotMatch(generated.files["LeanBridgeGenerated.lean"], /sorry|axiom|unsafeCast/u);
	const ambiguous = structuredClone(analysis);
	const ambiguousEcho = ambiguous.elaboration.metadata.modules[0].declarations.find(item => item.identity === "Shop.echo");
	ambiguousEcho.projection.result.nullConstructor = "Shop.BadNull.null";
	ambiguousEcho.projection.result.valueConstructor = "Shop.BadNull.value";
	assert.throws(() => generateCompilerAdapters({ analysis: ambiguous, componentPlan }), { code: "compiler-host-null-ambiguity" });
	const forged = structuredClone(analysis.elaboration.metadata);
	forged.modules[0].declarations.find(item => item.identity === "Shop.echo")
		.projection.parameters[0].type.nullConstructor = "Shop.HostNull.other";
	assert.throws(
		() => validateElaboratedMetadata(forged, analysis.elaboration.request),
		/Host-null metadata differs from the authorized projection/u,
	);
	const missingSelection = structuredClone(analysis.elaboration.request);
	delete missingSelection.hostProjections;
	assert.throws(
		() => validateElaboratedMetadata(analysis.elaboration.metadata, missingSelection),
		/Host-null metadata differs from the authorized projection/u,
	);
	const missingCompilerSelection = structuredClone(analysis);
	delete missingCompilerSelection.elaboration.request.hostProjections;
	assert.throws(() => generateCompilerAdapters({ analysis: missingCompilerSelection, componentPlan }), { code: "compiler-host-null-evidence" });
	assert.deepEqual(await lakeInputState(context.workspace), before);
});

test("finite specializations resolve aliases, universes and instance dictionaries in Lean", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `import Catalog
initialize IO.FS.writeFile ${JSON.stringify(join(context.directory, "initializer-ran"))} "unexpected"
namespace Shop
universe u v
abbrev Word := UInt32
abbrev Words := Array UInt32
/-- Keep the chosen concrete value. -/
def keep {α : Type u} (value : α) : α := value
theorem keep_eq {α : Type u} (value : α) : keep value = value := rfl
instance (priority := high) : Inhabited UInt32 := ⟨37⟩
def pick {α : Type u} [Inhabited α] (useValue : Bool) (value : α) : α :=
  if useValue then value else default
def first (α : Type u) (β : Type v) (a : α) (_b : β) : α := a
end Shop
`);
	const specializations = [
		{ name: "Shop.keepWord", declaration: "Shop.keep", types: ["Shop.Word"] }
		, { name: "Shop.keepWords", declaration: "Shop.keep", types: ["Shop.Words"] }
		, { name: "Shop.keepText", declaration: "Shop.keep", types: ["String"] }
		, { name: "Shop.pickWord", declaration: "Shop.pick", types: ["UInt32"] }
		, { name: "Shop.firstWord", declaration: "Shop.first", types: ["UInt32", "String"] }
	];
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], exports: specializations.map(item => item.name), specializations }));
	const before = await lakeInputState(context.workspace), first = await inspect(context);
	assert.deepEqual(first.adapterHints, [], JSON.stringify(first.diagnostics));
	await assertJsonSchema("elaborated-export-metadata", first.elaboration.metadata);
	await assertJsonSchema("lake-entry-elaboration", first.elaboration);
	const definitions = first.bindingIr.document.declarations;
	assert.deepEqual(definitions.map(item => item.name), ["firstWord", "keepText", "keepWord", "keepWords", "pickWord"]);
	const words = definitions.find(item => item.name === "keepWords");
	assert.deepEqual(words.parameters[0].type, { kind: "named", id: "lean:Shop.Words" });
	assert.deepEqual(first.bindingIr.document.types.find(type => type.id === "lean:Shop.Words").target, { kind: "apply", constructor: "array", arguments: [{ kind: "primitive", name: "uint32" }] });
	assert.deepEqual(words.result.type, words.parameters[0].type);
	assert.deepEqual(definitions.find(item => item.name === "firstWord").parameters.map(item => item.type.name), ["uint32", "string"]);
	const keep = definitions.find(item => item.name === "keepWord");
	const names = name => definitions.find(item => item.name === name).source.extensions["lean-lang.org/parameter-names"];
	assert.deepEqual(names("keepWord"), ["value"]);
	assert.deepEqual(names("firstWord"), ["a", "_b"]);
	assert.deepEqual(names("pickWord"), ["useValue", "value"]);
	assert.equal(keep.source.declaration, "Shop.keep");
	assert.deepEqual(keep.source.extensions["lean-lang.org/theorem-references"], ["Shop.keep_eq"]);
	assert.deepEqual(keep.assurance, []);
	assert.deepEqual(keep.parameters[0].type, { kind: "named", id: "lean:Shop.Word" });
	assert.deepEqual(first.bindingIr.document.types.find(type => type.id === "lean:Shop.Word").target, { kind: "primitive", name: "uint32" });
	assert.match(definitions.find(item => item.name === "pickWord").source.extensions["lean-lang.org/specialization"].application, /Shop\.instInhabitedUInt32/);
	const moved = join(context.directory, "moved");
	await cp(context.workspace, moved, { recursive: true });
	assert.deepEqual(await inspect({ ...context, root: join(moved, "project") }), first);
	assert.deepEqual(await lakeInputState(context.workspace), before);
	await assert.rejects(() => access(join(context.directory, "initializer-ran")), { code: "ENOENT" });
	for(const change of [
		item => { item.specialization.types = ["Nat"]; }
		, item => { item.specialization.declaration = "Shop.first"; }
		, item => { item.specialization.application = null; }
		, item => { delete item.specialization; }
		, item => { item.theoremReferences = []; }
	]) {
		const forged = structuredClone(first.elaboration.metadata);
		change(forged.modules.find(module => module.name === "Shop").declarations.find(item => item.identity === "Shop.keepWord"));
		assert.throws(() => validateElaboratedMetadata(forged, first.elaboration.request), { code: "invalid-elaborated-metadata" });
	}
});

test("finite specializations isolate rejections while admitting direct dependent Fin", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", `import Catalog
namespace Shop
universe u v
def keep {α : Type u} (value : α) : α := value
def two {α : Type u} {β : Type v} (a : α) (_b : β) : α := a
def dependent {α : Type} (size : Nat) (_value : Fin size) (_a : α) : Nat := size
def effect {α : Type} (a : α) : IO α := pure a
def admitted {α : Type} (a : α) : α := by sorry
class Missing (α : Type) where value : α
def needsMissing {α : Type} [Missing α] : α := Missing.value
class UnsafeDefault (α : Type) where value : α
instance : UnsafeDefault UInt32 := ⟨by sorry⟩
def needsUnsafe {α : Type} [UnsafeDefault α] : α := UnsafeDefault.value
abbrev Words := Sum UInt32 UInt32
end Shop
`);
	const accepted = ["dependentArg", "dependent", ["UInt32"]];
	const rejected = [
		["unknownType", "keep", ["UnknownType"], "invalid-specialization"]
		, ["extraType", "keep", ["UInt32", "String"], "invalid-specialization"]
		, ["remainingType", "two", ["UInt32"], "invalid-specialization"]
		, ["effectful", "effect", ["UInt32"], "unsupported-effect"]
		, ["unproven", "admitted", ["UInt32"], "invalid-specialization"]
		, ["missingInstance", "needsMissing", ["UInt32"], "invalid-specialization"]
		, ["admittedInstance", "needsUnsafe", ["UInt32"], "invalid-specialization"]
		, ["container", "keep", ["Shop.Words"], "unsupported-parameter-type"]
	];
	const specializations = [accepted, ...rejected].map(([name, declaration, types]) => ({ name: `Shop.${name}`, declaration: `Shop.${declaration}`, types }));
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], exports: specializations.map(item => item.name), specializations }));
	const before = await lakeInputState(context.workspace), result = await inspect(context);
	for(const [name, , , reason] of rejected)
		await t.test(name, () => {
			const hint = result.adapterHints.find(item => item.declaration === `Shop.${name}`);
			assert.equal(hint?.reason, reason, JSON.stringify(result.diagnostics));
			assert.equal(hint?.required, true);
		});
	assert.equal(result.adapterHints.length, rejected.length);
	assert.equal(result.adapterHints.some(item => item.declaration === "Shop.dependentArg"), false);
	assert.deepEqual(result.bindingIr.document.declarations.map(item => item.name), ["dependentArg"]);
	const dependent = result.bindingIr.document.declarations[0];
	assert.deepEqual(dependent.parameters.map(item => item.type), [
		{ kind: "primitive", name: "nat" }
		, { kind: "primitive", name: "nat" }
		, { kind: "primitive", name: "uint32" }
	]);
	assert.deepEqual(dependent.source.extensions["lean-lang.org/refinements"], {
		parameters: [
			null, { kind: "fin-parameter", parameter: 0 }, null
		]
		, result: null
	});
	assert.deepEqual(dependent.source.extensions["lean-lang.org/specialization"], {
		name: "Shop.dependentArg"
		, application: "(@_root_.Shop.dependent (@_root_.UInt32))"
		, declaration: "Shop.dependent"
		, types: ["UInt32"]
	});
	assert.match(result.diagnostics.find(item => item.declaration === "Shop.admittedInstance").message, /sorry/);
	assert.deepEqual(await lakeInputState(context.workspace), before);
	await assertJsonSchema("elaborated-export-metadata", result.elaboration.metadata);
	await assertJsonSchema("binding-ir", result.bindingIr.document);
});

test("specialization names cannot shadow declarations or expose a dependency as a public root", { skip: !enabled }, async t => {
	const context = await lakeWorkspaceFixture(t);
	await saveLakeFile(context.root, "Shop.lean", "import Catalog\ndef Shop.keep {α : Type} (value : α) := value\ndef Shop.exists : UInt32 := 2\n");
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], specializations: [{ name: "Shop.keepWord", declaration: "Shop.keep", types: ["UInt32"] }] }));
	assert.deepEqual((await inspect(context)).bindingIr.document.declarations.map(item => item.name), ["exists", "keepWord"]);
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], specializations: [{ name: "Shop.exists", declaration: "Shop.keep", types: ["UInt32"] }] }));
	await assert.rejects(() => inspect(context), error => error.code === "lean-metadata-extractor-failed" && /specialization name already exists/.test(JSON.stringify(error.details)));
	await saveLakeFile(context.root, "lean-bridge.exports.json", canonicalJson({ schemaVersion: 1, modules: ["Shop"], exports: ["Shop.fromDependency"], specializations: [{ name: "Shop.fromDependency", declaration: "Catalog.quote", types: ["UInt32"] }] }));
	const result = await inspect(context);
	assert.equal(result.bindingIr, null);
	assert.equal(result.adapterHints[0].reason, "missing-declaration");
});

test("interface identity includes server/private sidecars and detects changed bytes", async t => {
	const context = await lakeWorkspaceFixture(t), path = join(context.directory, "Sample.olean");
	await writeFile(path, "interface");
	const first = await identifyLeanInterface(path);
	await writeFile(`${path}.server`, "documentation");
	const second = await identifyLeanInterface(path);
	assert.equal(first.oleanSha256, second.oleanSha256);
	assert.notEqual(first.interfaceSha256, second.interfaceSha256);
	await writeFile(`${path}.private`, "private declarations");
	assert.notEqual(second.interfaceSha256, (await identifyLeanInterface(path)).interfaceSha256);
});

test("extractor failures and in-flight interface drift clean owned staging and never edit the project", { skip: !enabled }, async t => {
	for(const mode of ["failure", "json", "sidecar", "cancel"])
	{
		await t.test(mode, async t => {
			const context = await lakeWorkspaceFixture(t);
			if(mode === "sidecar") await saveLakeFile(context.root, "Shop.lean", "module\n/-- Checked module-system export. -/\npublic def Shop.quote (value : UInt32) : UInt32 := value + 1\n");
			const before = await lakeInputState(context.workspace);
			const cancellation = new AbortController();
			let staging;
			const runner = { capture: async request => {
				if(request.args.includes("--metadata"))
				{
					staging = request.cwd;
					if(mode === "cancel")
					{
						cancellation.abort(new Error("Cancelled extraction"));
						throw cancellation.signal.reason;
					}
					if(mode === "failure") throw new Error("Extractor execution failed");
					if(mode === "json") return { stdout: "{incomplete", stderr: "", code: 0 };
					const result = await processBuildRunner.capture(request);
					const report = JSON.parse(result.stdout);
					const declaration = report.modules.find(module => module.name === "Shop").declarations.find(item => item.identity === "Shop.quote");
					assert.match(declaration.documentation, /Checked module-system export/);
					assert.equal(declaration.source.startLine, 2);
					assert.equal(declaration.projection.status, "supported");
					assert.deepEqual(report.diagnostics, []);
					const path = join(request.env.LEAN_PATH, "Shop.olean.server");
					await chmod(path, 0o644);
					await writeFile(path, "changed");
					return result;
				}
				return processBuildRunner.capture(request);
			} };
			await assert.rejects(() => inspect(context, runner, cancellation.signal), error => {
				const expected = mode === "cancel" ? error === cancellation.signal.reason : mode === "sidecar" ? /Interface changed/.test(error.message)
					: error.code === "lean-metadata-extractor-failed" && error.details.category === "extractor-failure";
				assert.equal(expected, true, JSON.stringify(error.details ?? error.message));
				return true;
			});
			assert.ok(staging);
			await assert.rejects(() => readdir(staging), { code: "ENOENT" });
			assert.deepEqual(await lakeInputState(context.workspace), before);
		});
	}
});
