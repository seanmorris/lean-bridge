/**
 * Compiler and loader admission for copied-payload callback components.
 *
 * @file
 */
import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { assertComponentStructuredCallableBindings, componentStructuredCallableSignatureText } from "../src/abi/component-structured-callables.mjs";
import { callbackRefinement } from "../src/abi/refinements.mjs";
import { generateJavaScriptPackage } from "../src/backends/javascript/generate.mjs";
import { createComponentPrivateAbi } from "../src/build/component-callable-adapters.mjs";
import { generateComponentStructuredCallableAdapters } from "../src/build/component-structured-callable-adapters.mjs";
import { generateComponentRecursiveAdapters } from "../src/build/component-recursive-adapters.mjs";
import { generateCompilerAdapters, validateCompilerAdapterPlan } from "../src/build/compiler-adapters.mjs";
import { createComponentRuntime } from "../src/release/component-runtime.mjs";
import { assertJsonSchema } from "./helpers/json-schema.mjs";
import { callableReviewedIr } from "./helpers/callable-fixture.mjs";
import { structuredCallableReviewedIr } from "./helpers/structured-callable-fixture.mjs";
import { npmStructuredCallableReviewedIr } from "./helpers/npm-structured-callable-install-fixture.mjs";
import { descriptor } from "./helpers/npm-structured-callable-fixture.mjs";

const plan = ir => generateCompilerAdapters({ analysis: {
	bindingIr: { origin: "lean-elaborated", document: ir, semanticSha256: "1".repeat(64) }
	, exportCandidates: ir.declarations.map(item => ({ declaration: item.source.declaration, sourceModule: "Structured", status: "exportable" }))
}
, componentPlan: { sha256: "2".repeat(64), document: { bindingIr: { semanticSha256: "1".repeat(64) } } } });

const fin = bound => ({ kind: "fin", bound });
const finCallback = (bound = "3") => {
	const ir = callableReviewedIr([{ name: "Structured.call", parameters: [{ callback: { parameters: ["nat"], result: "nat" } }], result: "nat" }]);
	ir.types[0].source.extensions["lean-lang.org/refinements"] = { parameters: [fin(bound)], result: fin(bound) };
	return ir;
};

test("structured callable exports keep authenticated defaults outside the full-arity ABI", () => {
	const ir = structuredCallableReviewedIr();
	const abi = createComponentPrivateAbi(ir);
	const defaulted = structuredClone(ir);
	const parameter = defaulted.declarations.find(item => item.id === "lean:Structured.makeOption").parameters[0];
	parameter.optional = true;
	parameter.default = { kind: "option-none" };
	const defaultedAbi = createComponentPrivateAbi(defaulted);
	assert.deepEqual(defaultedAbi, abi);
	assertComponentStructuredCallableBindings(defaultedAbi, defaulted);
});

test("Fin callback keys retain bounds and authenticate compiler and public metadata", async () => {
	const ir = finCallback(), generated = plan(ir), abi = generated.plan.privateAbi;
	assert.equal(abi.version, 9);
	assert.deepEqual(abi.types, []);
	assert.equal(generated.plan.exports[0].parameters[0].leanType, "((_root_.Fin 3) → (_root_.Fin 3))");
	assertComponentStructuredCallableBindings(abi, ir);
	assertComponentStructuredCallableBindings(JSON.parse(canonicalJson(abi)), ir);
	assert.equal(componentStructuredCallableSignatureText(abi.callbacks[0], []), componentStructuredCallableSignatureText(JSON.parse(canonicalJson(abi.callbacks[0])), []));
	await assertJsonSchema("compiler-adapter-plan", generated.plan);
	const other = plan(finCallback("5")).plan.privateAbi;
	assert.notEqual(abi.callbacks[0].key, other.callbacks[0].key);
	assert.notEqual(componentStructuredCallableSignatureText(abi.callbacks[0], []), componentStructuredCallableSignatureText(other.callbacks[0], []));
	assert.match(generated.files["LeanBridgeGenerated.lean"], /Fin 3.*→.*Fin 3/);
	assert.match(generated.files["LeanBridgeGenerated.lean"], /⟨0, by decide⟩ : _root_\.Fin 3/);
	assert.doesNotMatch(generated.files["LeanBridgeGenerated.lean"], /sorry|unsafeCast|axiom|panic!/);
	const c = generateComponentStructuredCallableAdapters(abi, generated.plan.exports);
	assert.match(c, /refinement_0\(a0\)\) \{ lean_dec\(closure\); lean_dec\(a0\);/);
	assert.match(c, /result_refinement_0\(result\)\) status = 5/);
	for(const mutate of [
		value => { value.privateAbi.callbacks[0].refinements.parameters = []; }
		, value => { value.privateAbi.callbacks[0].refinements.parameters[0].bound = "03"; }
		, value => { value.privateAbi.callbacks[0].refinements.result = { kind: "checked-record", constructor: "Structured.checked" }; }
		, value => { value.privateAbi.callbacks[0].refinements = { parameters: [null], result: null }; }
		, value => { value.privateAbi.callbacks[0].refinements.extra = true; }
		, value => { value.privateAbi.nominalRefinements = []; }
	]) {
		const forged = structuredClone(generated.plan); mutate(forged);
		assert.throws(() => validateCompilerAdapterPlan(forged));
	}
	const schemaSubtype = structuredClone(generated.plan);
	schemaSubtype.privateAbi.callbacks[0].refinements.result = {
		kind: "subtype", constructor: "Structured.checked"
	};
	await assert.doesNotReject(() => assertJsonSchema(
		"compiler-adapter-plan", schemaSubtype));
	const mismatched = structuredClone(abi); mismatched.callbacks[0].refinements.result.bound = "5";
	assert.throws(() => assertComponentStructuredCallableBindings(mismatched, ir), /refinement mismatch/);
});

test("Fin callback JS wrappers validate both directions and preserve closure disposal", async () => {
	const ir = finCallback(), files = generateJavaScriptPackage(ir);
	const validators = await import(`data:text/javascript,${encodeURIComponent(files["internal/validators.mjs"])}`);
	const wrap = validators[`wrap${ir.types[0].name}`];
	let calls = 0, disposed = false;
	const closure = value => { calls++; return value; };
	Object.defineProperties(closure, { dispose: { value: () => { disposed = true; } }, disposed: { get: () => disposed } });
	Object.freeze(closure);
	const checked = wrap(closure, "callback");
	assert.throws(() => checked(3n), /below/); assert.equal(calls, 0);
	assert.throws(() => checked(1), /bigint/);
	assert.throws(() => checked(), /expects 1 arguments/);
	assert.throws(() => checked(1n, 2n), /expects 1 arguments/);
	assert.equal(checked(2n), 2n);
	assert.throws(() => wrap(() => 3n, "callback")(1n), /below/);
	assert.equal(checked.dispose, closure.dispose); checked.dispose(); assert.equal(checked.disposed, true);
});

test("nominal Fin callback metadata binds field constraints and rejects missing recovery values", async () => {
	const ir = structuredCallableReviewedIr({ recursive: true });
	const tree = ir.types.find(type => type.name === "Tree");
	tree.source.extensions["lean-lang.org/nominal-refinements"] = { kind: "variant", cases: [[fin("0")], [null]] };
	const generated = plan(ir), abi = generated.plan.privateAbi;
	assert.deepEqual(generated.plan.nominalRefinements, abi.nominalRefinements);
	assertComponentStructuredCallableBindings(abi, ir);
	await assertJsonSchema("compiler-adapter-plan", generated.plan);
	assert.match(generated.files["LeanBridgeGenerated.lean"], /Tree\.«branch» \(#\[\]\)/);
	for(const mutate of [
		value => { delete value.nominalRefinements; }
		, value => { value.privateAbi.nominalRefinements = structuredClone(value.privateAbi.nominalRefinements); value.privateAbi.nominalRefinements[0].refinement.cases[0][0].bound = "1"; }
		, value => { value.privateAbi.nominalRefinements.push(value.privateAbi.nominalRefinements[0]); }
	]) {
		const forged = structuredClone(generated.plan); mutate(forged);
		assert.throws(() => validateCompilerAdapterPlan(forged));
	}
	assert.throws(() => plan(finCallback("0")), /no finite recovery value/);
});

test("source-level nominal Fin trees share the structured callback ABI", () => {
	const ir = structuredCallableReviewedIr({ recursive: true });
	const declaration = ir.declarations.find(item => item.name === "callRecord");
	const payload = ir.types.find(type => type.id === "lean:Structured.Payload");
	const callback = ir.types.find(type => type.kind === "callback" && type.callable.parameters.length === 1
		&& type.callable.parameters[0].type.id === payload.id);
	payload.source.extensions["lean-lang.org/nominal-refinements"] = { kind: "record"
		, fields: payload.fields.map(field => field.name === "count" ? { kind: "fin", bound: "3" } : null) };
	const selected = () => ({ kind: "record", name: "Structured.Payload"
		, fields: payload.fields.map(field => ({ name: field.name
			, refinement: field.name === "count"
				? { kind: "fin", bound: "3" } : null })) });
	callback.source.extensions["lean-lang.org/refinements"] = { parameters: [selected()], result: selected() };
	declaration.source.extensions["lean-lang.org/refinements"] = {
		parameters: [selected(), null], result: selected()
	};
	const generated = plan(ir), abi = generated.plan.privateAbi;
	assert.equal(abi.version, 9);
	assert.equal(abi.dispatch, "copied-callable-frame-v1");
	assert.ok(abi.callbacks.length > 0);
	assert.deepEqual(abi.callbacks.find(type => type.id === callback.id).refinements
		, callback.source.extensions["lean-lang.org/refinements"]);
	assert.equal(abi.nominalRefinements.length, 1);
	assertComponentStructuredCallableBindings(abi, ir);
	const lean = generated.files["LeanBridgeGenerated.lean"];
	const key = abi.callbacks.find(type => type.id === callback.id).key;
	// Recovery is a public refined value, while wire validators keep using the
	// compiler-normalized erased mirror selected for this callback signature.
	assert.match(lean, /def callbackDefault_[a-f0-9]+ : _root_\.Structured\.Payload := \{[\s\S]*«count» := \(⟨0, by decide⟩ : _root_\.Fin 3\)/u);
	assert.match(lean, new RegExp(`def checked_${key}_result_refinement_0[\\s\\S]*LbErased\\.Structured\\.Payload\\.check`, "u"));
	assert.match(lean, new RegExp(`def wrap_${key}[\\s\\S]*\\| \\.none => callbackDefault_[a-f0-9]+`, "u"));
	assert.doesNotMatch(lean, /LbErased\.undefined/u);
	assert.match(generateJavaScriptPackage(ir)["internal/validators.mjs"], /refinement\.kind === 'record'/u);
	const c = generateComponentStructuredCallableAdapters(abi, generated.plan.exports);
	const callbackPrefix = `${abi.exports[0].symbol}_structured_${key}`;
	assert.match(c, new RegExp(`if \\(!${callbackPrefix}_result_refinement_0\\(result\\)\\) status = 5`, "u"));
	const symbol = abi.exports.find(item => item.bindingId === declaration.id).symbol;
	assert.doesNotMatch(c, new RegExp(`${symbol}_refinement_0`, "u"));
});

test("structured callbacks authenticate one constructor direction and install host-result recovery", () => {
	const ir = structuredCallableReviewedIr({ recursive: true });
	const payload = ir.types.find(type => type.id === "lean:Structured.Payload");
	const callback = ir.types.find(type => type.kind === "callback" && type.callable.parameters.length === 1
		&& type.callable.parameters[0].type.id === payload.id);
	const selected = () => ({ kind: "record", name: "Structured.Payload"
		, fields: payload.fields.map(field => ({ name: field.name
			, refinement: field.name === "count"
				? { kind: "subtype", constructor: "Structured.checkedCount" } : null })) });
	callback.source.extensions["lean-lang.org/refinements"] = { parameters: [selected()], result: selected() };
	assert.throws(() => plan(ir), /direction/u);
	for(const site of ["parameter", "result"])
	{
		const bare = finCallback();
		const definition = bare.types.find(type => type.kind === "callback");
		const subtype = { kind: "subtype", constructor: "Structured.checkedCount" };
		const refinements = { parameters: [site === "parameter" ? subtype : null]
			, result: site === "result" ? subtype : null };
		definition.source.extensions["lean-lang.org/refinements"] = refinements;
		const signature = {
			parameters: definition.callable.parameters.map(parameter => parameter.type)
			, result: definition.callable.result.type
		};
		assert.deepEqual(callbackRefinement(signature, refinements, bare.types), refinements);
		if(site === "parameter") assert.throws(() => plan(bare), /direction differs from its export site/u);
		else
		{
			const generated = plan(bare), lean = generated.files["LeanBridgeGenerated.lean"];
			assert.match(lean, /checkedCount _bridgeRecoveryRaw/u);
			assert.match(lean, /opaque recovery_/u);
			assert.match(generateJavaScriptPackage(bare)["index.mjs"], /export function withRecovery/u);
			assert.doesNotMatch(lean, /axiom|unsafeCast|sorry|panic!/u);
		}
	}
});

test("structured compiler admission matches independent acyclic, recursive and mixed primitive contracts", async () => {
	for(const ir of [structuredCallableReviewedIr(), structuredCallableReviewedIr({ recursive: true }), npmStructuredCallableReviewedIr()])
	{
		const generated = plan(ir), abi = generated.plan.privateAbi;
		assert.deepEqual(abi, descriptor(ir)); assertComponentStructuredCallableBindings(abi, ir);
		validateCompilerAdapterPlan(generated.plan); await assertJsonSchema("compiler-adapter-plan", generated.plan);
		assert.match(generated.files["LeanBridgeGenerated.lean"], /carrierResult \(do/);
		assert.doesNotMatch(generated.files["LeanBridgeGenerated.lean"], /ClosureCarry|unsafe|sorry|panic!/);
		const c = generateComponentStructuredCallableAdapters(abi);
		assert.doesNotMatch(c, /lean_ctor_get|lean_ctor_set|lean_alloc_ctor|lean_apply_/);
		let depth = 0;
		for(const character of c)
		{
			depth += character === "{" ? 1 : character === "}" ? -1 : 0;
			assert.ok(depth >= 0, "generated C closes no more braces than it opens");
		}
		assert.equal(depth, 0);
		assert.doesNotMatch(c, /^\}\n\n {2}bridge_recursive_frame_clear\(frame\);/mu);
		assert.match(c, /frame->version = 8/);
		assert.match(c, /frame->status = status;\n +bridge_callable_dispatch/);
		for(const item of abi.exports)
		{
			const body = c.slice(c.indexOf(`LEAN_EXPORT uint32_t ${item.symbol}(`));
			const end = body.indexOf("\n}\n");
			const operation = body.slice(0, end);
			if(operation.includes("_decode(&frame->args")) assert.ok(operation.lastIndexOf("_validate(&frame->args") < operation.indexOf("_decode(&frame->args"));
			assert.match(operation, /bridge_recursive_arena_open/);
		}
	}
	assert.equal(createComponentPrivateAbi(callableReviewedIr()).version, 3);
});

test("recursive and structured packages reject refinements before dispatch with owned carrier cleanup", () => {
	for(const version of [8, 9])
	{
		const ir = structuredCallableReviewedIr({ recursive: true });
		const declaration = ir.declarations.find(item => item.name === "afterFailure");
		declaration.parameters[0].type = { kind: "primitive", name: "string" };
		declaration.source.extensions["lean-lang.org/refinements"] = {
			parameters: [{ kind: "subtype", constructor: "Structured.checkedText" }, null]
			, result: null
		};
		if(version === 8)
		{
			ir.declarations = [declaration];
			ir.types = ir.types.filter(type => type.name === "Tree");
			Object.assign(declaration.parameters[1], { type: { kind: "named", id: "lean:Structured.Tree" }, ownership: "copy", lifetime: null });
			declaration.effects = [];
			ir.errors = [];
			declaration.failure = { mode: "none", errors: [], unexpected: "poison-runtime" };
		}
		const generated = plan(ir), item = generated.plan.exports.find(item => item.bindingId === declaration.id);
		assert.equal(generated.plan.privateAbi.version, version);
		const lean = generated.files["LeanBridgeGenerated.lean"];
		assert.match(lean, /carrier : _root_\.Array _root_\.String/);
		assert.match(lean, /match carrierValue carrier with\n {2}\| \.none => 0/);
		assert.match(lean, /match _root_\.Structured\.checkedText value with/);
		assert.doesNotMatch(lean, /unsafe|sorry|panic!/);
		const c = version === 8 ? generateComponentRecursiveAdapters(generated.plan.privateAbi, { exports: generated.plan.exports })
			: generateComponentStructuredCallableAdapters(generated.plan.privateAbi, generated.plan.exports);
		const start = `lean_inc(a0);\n  if (!${item.symbol}_refinement_0(a0)) {`;
		const cleanup = "lean_dec(a0); lean_dec(a1); bridge_recursive_frame_clear(frame);";
		const reject = c.indexOf(start), check = c.indexOf("if (validate_only)", reject);
		assert.ok(reject >= 0 && reject < check && check < c.indexOf(`${item.symbol}_lean(a0, a1)`));
		const branch = c.slice(reject + start.length, check).trim();
		assert.ok(branch.includes(cleanup));
		assert.match(branch, /frame->status = 5; return 5;\s*\}$/u);
		if(version === 8)
		{
			assert.match(branch, /Structured\.checkedText.*validation\.rejected/u);
			assert.ok(branch.indexOf(cleanup) < branch.indexOf("frame->result.kind = UINT32_MAX - 1u"));
		}
		assert.ok(c.slice(check).startsWith(`if (validate_only) { ${cleanup} frame->result.kind = UINT32_MAX - 2u; return 0; }`));
	}
});

test("recursive and structured packages reject dependent Fin pairs before dispatch", () => {
	for(const version of [8, 9])
	{
		const ir = structuredCallableReviewedIr({ recursive: true });
		const declaration = ir.declarations.find(item => item.name === "afterFailure");
		if(version === 8)
		{
			ir.declarations = [declaration];
			ir.types = ir.types.filter(type => type.name === "Tree");
			Object.assign(declaration.parameters[1], {
				type: { kind: "named", id: "lean:Structured.Tree" }
				, ownership: "copy", lifetime: null
			});
			declaration.effects = [];
			ir.errors = [];
			declaration.failure = {
				mode: "none", errors: [], unexpected: "poison-runtime"
			};
		}
		const forcing = structuredClone(declaration.parameters[1]);
		const scalar = name => ({
			...structuredClone(declaration.parameters[0]), name
			, type: { kind: "primitive", name: "nat" }
			, ownership: "copy", lifetime: null, default: null
			, optional: false, mutability: "immutable"
		});
		forcing.name = "forcing";
		declaration.parameters = [
			scalar("bound"), scalar("value"), forcing
		];
		declaration.source.extensions["lean-lang.org/refinements"] = {
			parameters: [null, { kind: "fin-parameter", parameter: 0 }, null]
			, result: null
		};
		const generated = plan(ir);
		const item = generated.plan.exports.find(value => value.bindingId === declaration.id);
		assert.equal(generated.plan.privateAbi.version, version);
		const lean = generated.files["LeanBridgeGenerated.lean"];
		const c = version === 8
			? generateComponentRecursiveAdapters(generated.plan.privateAbi, {
				exports: generated.plan.exports
			})
			: generateComponentStructuredCallableAdapters(
				generated.plan.privateAbi, generated.plan.exports);
		assert.match(lean, /if _bridgeFin1 : \(a1\) < a0 then/u);
		assert.doesNotMatch(lean, new RegExp(`${item.symbol}_refinement_1`, "u"));
		assert.doesNotMatch(c, new RegExp(`${item.symbol}_refinement_1`, "u"));
		// ABI8 and ABI9 recursive walkers retain one-element carriers even when
		// this site has no nominal layout refinement; the native pairwise guard
		// must compare the projected Nat values rather than the Array objects.
		assert.match(c, /lean_object \*value = lean_alloc_array\(1, 1\);/u);
		const check = "lean_nat_dec_lt(lean_array_get_core(a1, 0), lean_array_get_core(a0, 0))";
		assert.ok(c.includes(check));
		assert.ok(!c.includes(
			"lean_nat_dec_lt(lean_array_get_core(a0, 0), lean_array_get_core(a1, 0))"));
		assert.ok(c.indexOf(check)
			< c.indexOf(`${item.symbol}_lean(a0, a1, a2)`));
		assert.match(c, /lean_dec\(a0\); lean_dec\(a1\); lean_dec\(a2\); bridge_recursive_frame_clear\(frame\); frame->status = 5; return 5;/u);
		const exported = new Set([...lean.matchAll(
			/^@\[export (\S+_refinement_\d+)\]$/gmu
		)].map(match => match[1]));
		for(const match of c.matchAll(
			/^extern uint8_t (\S+_refinement_\d+)\(/gmu
		)) assert.ok(exported.has(match[1]), match[1]);
	}
});

test("structured array-only callbacks keep an explicit empty nominal table", async () => {
	const ir = structuredCallableReviewedIr();
	ir.declarations = ir.declarations.filter(item => /(?:call|twice|make)Array$/.test(item.name));
	const ids = new Set(ir.declarations.flatMap(item => [...item.parameters.map(parameter => parameter.type.id), item.result.type.id]));
	ir.types = ir.types.filter(type => ids.has(type.id));
	const generated = plan(ir);
	assert.deepEqual(generated.plan.privateAbi.types, []);
	await assertJsonSchema("compiler-adapter-plan", generated.plan);
	for(const mutate of [
		value => { delete value.privateAbi.types; }
		, value => { delete value.privateAbi.callbacks; }
		, value => { value.privateAbi.records = []; }
		, value => { value.privateAbi.version = 3; value.privateAbi.dispatch = "scalar-callable-frame-v1"; delete value.privateAbi.types; }
	]) {
		const invalid = structuredClone(generated.plan); mutate(invalid);
		assert.throws(() => validateCompilerAdapterPlan(invalid));
		await assert.rejects(() => assertJsonSchema("compiler-adapter-plan", invalid));
	}
});

const loader = async (recursive = true) => {
	let links = 0, next = 512;
	const module = {
		HEAP8: new Uint8Array(4096)
		, _malloc: size => { const pointer = next; next += (Math.max(1, size) + 7) & ~7; return pointer; }
		, _free: () => {}
		, _bridge_lean_runtime_init: () => 1
		, _bridge_scalar_frame_clear: () => {}
		, _bridge_scalar_frame_validate: () => 0
		, _bridge_lean_component_initialize: () => 1
		, _bridge_lean_component_last_error: () => 0
		, _bridge_callable_abi: () => 1
		, _bridge_callable_invoke: () => 0
		, _bridge_callable_release: () => 1
		, FS: { writeFile: () => {}, unlink: () => {} }
		, loadDynamicLibrary: async () => { links++; }
		, ...(recursive ? { _bridge_recursive_abi: () => 1
			, _bridge_recursive_frame_validate: () => 0
			, _bridge_recursive_frame_clear: () => {}
			, _bridge_recursive_receipt_count: () => 0
			, _bridge_recursive_receipt_data: () => 0 } : {})
	};
	const bytes = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0), bindingIr = structuredCallableReviewedIr({ recursive: true });
	const value = { id: "structured@1.0.0", buildHash: "1".repeat(64)
		, integrity: sha256(bytes)
		, initializer: "initialize_structured"
		, sideModule: new URL("https://example.invalid/structured.wasm")
		, bindingIr, privateAbi: createComponentPrivateAbi(bindingIr) };
	const runtime = await createComponentRuntime(async () => module, new URL("file:///main.wasm"));
	return { runtime, module, bytes, descriptor: value, links: () => links };
};

test("structured keys bind nominal layouts and copied ownership before fetching or linking", async t => {
	let fetches = 0;
	t.mock.method(globalThis, "fetch", () => { fetches++; throw new Error("Unexpected fetch"); });
	for(const mutate of [
		value => { value.privateAbi.callbacks[0].key = "f".repeat(40); }
		, value => { value.bindingIr.declarations.find(item => item.name === "callRecord").parameters[0].ownership = "borrow"; }
		, value => {
			const replacement = { kind: "primitive", name: "uint32" };
			value.privateAbi.types.find(type => type.id === "lean:Structured.Payload").fields[0].type = replacement;
			value.bindingIr.types.find(type => type.id === "lean:Structured.Payload").fields[0].type = replacement;
		}
	]) {
		const fixture = await loader(); mutate(fixture.descriptor);
		await assert.rejects(fixture.runtime.loadComponent(fixture.descriptor), /signature key mismatch|ownership/);
		assert.equal(fixture.links(), 0);
	}
	const old = await loader(false);
	await assert.rejects(old.runtime.loadComponent(old.descriptor), /lacks the component recursive callable ABI/);
	assert.equal(fetches, 0); assert.equal(old.links(), 0);
});

test("the component loader never frees its symbol after host dispatch retires the shared heap", async t => {
	const f = await loader();
	t.mock.method(globalThis, "fetch", async () => new Response(f.bytes));
	const api = await f.runtime.loadComponent(f.descriptor);
	let freed = 0, cleared = 0, hosts = 0;
	f.module._free = () => { freed++; };
	f.module._bridge_recursive_frame_clear = () => { cleared++; };
	const signature = f.descriptor.privateAbi.exports.find(item => item.bindingId === "lean:Structured.callArray");
	const callback = f.descriptor.privateAbi.callbacks.find(item => item.id === signature.parameters[1].id);
	f.module._bridge_scalar_call = (_name, frame) => {
		const token = new DataView(f.module.HEAP8.buffer).getUint32(frame + 56, true);
		// An export's two-argument frame is not a valid one-argument callback.
		assert.equal(f.module.bridgeCallableDispatch(token, callback.key, frame), 8);
		return 0;
	};
	assert.throws(() => api.call(signature.bindingId, [[], value => { hosts++; return value; }]), /Invalid structured callable frame/);
	assert.equal(freed, 0); assert.equal(cleared, 0); assert.equal(hosts, 0);
	assert.throws(() => f.runtime.loadComponent(f.descriptor), /poisoned/);
});
