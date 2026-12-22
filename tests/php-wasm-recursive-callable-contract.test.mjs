/**
 * Bind recursive callback carriers to the real PHP-Wasm machine width.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import "./helpers/callback-subtype-php-wasm-source-history-tests.mjs";
import { canonicalJson, sha256 } from "../src/capsule/node.mjs";
import { parameterNamesKey } from "../src/binding-ir/public-parameters.mjs";
import { createCompiledPhpWasmModel, generateCompiledPhpWasmLeanAdapters, phpWasmGraphCarrierAbi } from "../src/build/php-wasm-graph-model.mjs";
import { createNativeCallableGraphDescriptor } from "../src/build/native-callable-graph.mjs";
import { generateNativeCallableGraphCalls } from "../src/backends/c/native-callable-graph-calls.mjs";
import { compileCopiedPhpGraphZendModel } from "../src/backends/php/copied-graph-zend.mjs";
import { compileCallablePhpGraphZendModel } from "../src/backends/php/callable-graph-zend-model.mjs";
import { generateCallablePhpGraphZendAdapter } from "../src/backends/php/callable-graph-zend.mjs";
import { generateCompiledPhpWasmGraph } from "../src/build/php-wasm-graph-component.mjs";
import { nativeRecursiveReviewedIr } from "./helpers/native-recursive-reviewed.mjs";
import { nativeMetadataFixture } from "./helpers/native-metadata.mjs";
import { structuredCallableDirectionalSubtypeIr, structuredCallableReviewedIr } from "./helpers/structured-callable-fixture.mjs";
import { finCallback, finCallbackBound, finCallbackCompilerInput, finCallbackNat } from "./helpers/fin-callback-model.mjs";
import { componentStructuredCallbackDirection } from "../src/abi/component-structured-callables.mjs";
import { reviewedCallbackFinReview } from "./helpers/reviewed-callback-fin-fixture.mjs";

const fixture = () => {
	const input = nativeMetadataFixture(), declaration = input.metadata.modules[0].declarations[0];
	const projection = declaration.projection;
	const abi = { cType: "lean_object*", box: "lean_box", unbox: "lean_unbox", heap: true };
	const reference = { kind: "reference", name: "Sample.Tree", lean: "Sample.Tree", abi };
	const tree = { kind: "variant", name: "Sample.Tree", lean: "Sample.Tree", abi
		, cases: [{ name: "next", constructor: "Sample.Tree.next", fields: [{ name: "child", type: reference }] }
			, { name: "leaf", constructor: "Sample.Tree.leaf", fields: [{ name: "value", type: projection.result }] }] };
	const graph = { kind: "graph", root: reference, types: [tree], abi };
	projection.parameters[0].type = graph; projection.result = graph;
	projection.parameters.push({ name: "callback", type: { kind: "callback", parameters: [graph], result: graph, abi } });
	declaration.parameters.push({ name: "callback", binderInfo: "explicit", typeExpression: "Sample.Tree → Sample.Tree" });
	return { ...input, component: { id: "sample@1.0.0", name: "sample", version: "1.0.0" } };
};

test("recursive PHP-Wasm callback models authenticate width and every signature", () => {
	const options = fixture(), before = canonicalJson(options), model = createCompiledPhpWasmModel(options);
	assert.equal(canonicalJson(options), before);
	assert.equal(model.profile, "php-wasm-copied-v1"); assert.equal(model.pointerBits, 32);
	const abi = phpWasmGraphCarrierAbi(model);
	assert.equal(abi.callbacks.length, 1); assert.equal(abi.types.length, 1);
	assert.deepEqual(abi.callbacks[0].parameters, [{ kind: "named", id: "lean:Sample.Tree" }]);
	for(const mutate of [
		value => { value.pointerBits = 64; }
		, value => { value.profile = "native-library-v1"; }
		, value => { value.byteOrder = "big"; }
		, value => { value.copiedGraph.callbacks[0].key = "f".repeat(40); }
		, value => { value.copiedGraph.callbacks[0].parameters = []; }
		, value => { value.copiedGraph.callbacks[0].result = { kind: "primitive", name: "unit" }; }
		, value => { value.copiedGraph.types[0].cases.reverse(); }
	]) {
		const changed = structuredClone(model); mutate(changed);
		assert.throws(() => phpWasmGraphCarrierAbi(changed), /differ/);
	}
});

test("PHP-Wasm callback wrappers keep total Lean recovery and 32-bit C assertions", () => {
	const model = createCompiledPhpWasmModel(fixture()), adapters = generateCompiledPhpWasmLeanAdapters(model);
	assert.match(adapters.header, /sizeof\(size_t\) \* 8 == 32/);
	assert.doesNotMatch(adapters.header, /sizeof\(size_t\) \* 8 == 64/);
	assert.match(adapters.header, /_wrap\(size_t\);/);
	assert.match(adapters.header, /_apply\(lean_object \*, lean_object \*\);/);
	assert.match(adapters.header, /_invoke\(size_t, lean_object \*\);/);
	assert.match(adapters.leanSource, /_root_\.Sample\.Tree\.\u00ableaf\u00bb/);
	assert.doesNotMatch(adapters.leanSource, /\b(?:unsafe|partial|sorry|axiom|unsafeCast|Inhabited)\b/);
	assert.deepEqual(generateCompiledPhpWasmLeanAdapters(model), adapters);
});

test("recursive PHP-Wasm callback payloads share the Zend layout without copied identities", () => {
	const ir = structuredCallableReviewedIr({ recursive: true }), descriptor = createNativeCallableGraphDescriptor(ir);
	const generated = generateNativeCallableGraphCalls(ir, descriptor, { wordBits: 32, initializer: "initialize_LeanBridgeNative0123456789abcdef" });
	const zend = compileCopiedPhpGraphZendModel(generated.payloads.ir);
	assert.equal(generated.layout.wordBits, 32);
	assert.deepEqual(generated.layout, zend.layout); assert.equal(generated.typesHeader, zend.typesHeader);
	assert.equal(generated.calls.length, 29); assert.equal(generated.closures.length, 16);
	for(const signature of descriptor.callbacks)
		assert.throws(() => generated.payloads.copy({ kind: "named", id: signature.id }), /not a copied/);
	assert.match(generated.source, /sizeof\(size_t\) == 4 && sizeof\(void \*\) == 4/);
	assert.match(generated.source, /__builtin_wasm_memory_size/);
});

test("recursive Zend callable names and integer mappings come from the original public contract", () => {
	const ir = structuredCallableReviewedIr({ recursive: true }), before = canonicalJson(ir);
	const model = compileCallablePhpGraphZendModel(ir);
	assert.equal(canonicalJson(ir), before); assert.equal(model.layout.wordBits, 32);
	assert.equal(model.functions.length, 29); assert.equal(model.callbacks.size, 16);
	assert.deepEqual(model.functions.map(fn => fn.declaration.id), ir.declarations.map(fn => fn.id));
	assert.equal(model.functions.find(fn => fn.declaration.name === "callRecursive").publicName, "call_recursive");
	assert.equal(model.functions.find(fn => fn.declaration.name === "makeRecursive").result.callback.parameters.length, 2);
	for(const name of ["uint32", "uint64", "nat", "int"])
		assert.equal(model.types.find(type => type.ref.name === name).publicType, "\\Brick\\Math\\BigInteger");
	assert.match(model.transport, /^LeanStructured\\Internal\\GraphZend[a-f0-9]{16}$/);
	assert.match(model.library, /^php8\.4-lb_structured_graph_[a-f0-9]{16}\.so$/);
	assert.notEqual(model.identity, compileCopiedPhpGraphZendModel(model.payloads.ir).identity);
});

test("directional PHP-Wasm callbacks carry typed recovery and expose only closure leases", () => {
	const { ir, host, closure } = structuredCallableDirectionalSubtypeIr();
	const model = compileCallablePhpGraphZendModel(ir);
	const hostModel = model.callbacks.get(host.id), closureModel = model.callbacks.get(closure.id);
	assert.equal(hostModel.direction, "host"); assert.equal(hostModel.call, undefined);
	assert.equal(hostModel.dispose, undefined); assert.equal(closureModel.direction, "closure");
	assert.equal(typeof closureModel.call, "string"); assert.equal(typeof closureModel.dispose, "string");
	const files = generateCallablePhpGraphZendAdapter(ir);
	const extension = files[`extension/${model.stem}.c`];
	assert.doesNotMatch(extension, new RegExp(`${hostModel.borrowedType}_lease_(?:call|dispose)`, "u"));
	assert.match(extension, new RegExp(closureModel.call, "u"));
	assert.match(extension, new RegExp(closureModel.dispose, "u"));
	assert.match(extension, new RegExp(`lgc_callback${hostModel.index}\\(`, "u"));
	assert.doesNotMatch(extension, new RegExp(`lgc_callback${closureModel.index}\\(`, "u"));
	assert.match(extension, /Malformed checked callback/u);
	assert.match(extension, /\.recovery = &ctx->recovery/u);
	assert.match(extension, /call->status == 10\) call->status = 1/u);
	assert.match(files["src/Api.php"], /final readonly class WithRecovery/u);
	assert.match(files["src/Api.php"], /function with_recovery\(/u);
	assert.match(files["src/Internal/Native.php"], /'direction' => 'host'/u);
	assert.match(files["src/Internal/Native.php"], /requires with_recovery\(function, value\)/u);
});

test("PHP-Wasm pairs checked callback factories with the matching Lean fallback validator", () => {
	const { ir, host } = structuredCallableDirectionalSubtypeIr();
	const declaration = ir.declarations.find(fn => fn.name === "callArray");
	const legacy = generateCallablePhpGraphZendAdapter(ir);
	assert.doesNotMatch(legacy["src/Api.php"], /class CallArrayInput/u);
	declaration.source.extensions[parameterNamesKey] = ["values", "handler"];
	const model = compileCallablePhpGraphZendModel(ir);
	const files = generateCallablePhpGraphZendAdapter(ir);
	const callback = model.callbacks.get(host.id);
	assert.match(files["src/Api.php"], /function call_array\(mixed \$values, mixed \$handler\)/u);
	assert.match(files["src/Api.php"], /final class CallArrayInput/u);
	assert.match(files["src/Internal/Native.php"], /self::validateFallback\(\$site\['callback'\]/u);
	const symbol = model.layout.prefix + "_callback_" + callback.key + "_validate_recovery";
	assert.ok(files["include/structured-graph.h"].includes(symbol));
	assert.ok(files["extension/" + model.stem + ".c"].includes(symbol));
	assert.ok(!legacy["include/structured-graph.h"].includes("_validate_recovery"));
});

test("Fin-only PHP-Wasm callbacks derive host and closure roles from authenticated export sites", () => {
	const hostReply = finCallback([finCallbackNat], finCallbackBound("5"));
	const closureResult = finCallback([finCallbackNat], finCallbackBound("7"));
	const closureInput = finCallback([finCallbackBound("3")], finCallbackNat);
	const model = createCompiledPhpWasmModel(finCallbackCompilerInput({
		reply: [hostReply, finCallbackNat]
		, make: [finCallbackNat, closureResult]
		, consume: [finCallbackNat, closureInput]
	}));
	assert.ok(model.copiedGraph?.callbacks);
	const abi = phpWasmGraphCarrierAbi(model);
	const declaration = name => model.bindingIr.declarations.find(item => item.name === name);
	const callback = (name, result = false) => {
		const item = declaration(name);
		const reference = result ? item.result.type : item.parameters[0].type;
		return abi.callbacks.find(entry => entry.id === reference.id);
	};
	assert.equal(componentStructuredCallbackDirection(abi, callback("reply"), true), "host");
	assert.equal(componentStructuredCallbackDirection(abi, callback("make", true), true), "closure");
	assert.equal(componentStructuredCallbackDirection(abi, callback("consume", true), true), "closure");
	const php = compileCallablePhpGraphZendModel(model.bindingIr, { finDirections: true });
	assert.equal(php.callbacks.get(callback("reply").id).direction, "host");
	assert.equal(php.callbacks.get(callback("make", true).id).direction, "closure");
	const adapters = generateCompiledPhpWasmLeanAdapters(model);
	assert.match(adapters.leanSource, /opaque recovery_[a-f0-9]+/u);
	assert.match(adapters.leanSource, /opaque reject_[a-f0-9]+/u);
	assert.match(adapters.leanSource, /def apply_[a-f0-9]+/u);
	assert.doesNotMatch(adapters.leanSource, /\b(?:sorry|axiom|unsafeCast)\b/u);
	const generated = generateCompiledPhpWasmGraph(model, adapters);
	assert.match(generated.files["src/Api.php"], /function with_recovery\(/u);
	assert.match(generated.files["src/Internal/Native.php"], /'direction' => 'host'/u);
	assert.ok(generated.sources.includes("graph/callbacks.c"));
});

const callableValidatorCarriers = source => {
	const wrappers = new Map();
	for(const match of source.matchAll(/^def (\w+) (\(a0 : .*) : .* :=$/gmu))
	{
		const groups = [];
		let depth = 0, start = 0;
		for(const [index, character] of [...match[2]].entries())
		{
			if(character === "(" && depth++ === 0) start = index;
			if(character === ")" && --depth === 0) groups.push(match[2].slice(start + 1, index));
		}
		wrappers.set(match[1], groups.map(group => /^a\d+ : \((_root_\.Array .*)\)$/u.exec(group)[1]));
	}
	return [...source.matchAll(/^def (\w+)_refinement_(\d+) \(carrier : (_root_\.Array .*)\) : _root_\.UInt8 :=$/gmu)]
		.filter(match => wrappers.has(match[1]))
		.map(match => ({ wrapper: match[1], index: Number(match[2])
			, carrier: match[3], expected: wrappers.get(match[1])[Number(match[2])] }));
};

test("reviewed PHP-Wasm Fin callbacks validate export arguments over their exact wrapper carriers", () => {
	const ir = reviewedCallbackFinReview({ hostReply: true });
	const copiedGraph = createNativeCallableGraphDescriptor(ir);
	const model = {
		schemaVersion: 5, profile: "php-wasm-copied-v1"
		, pointerBits: 32, byteOrder: "little"
		, component: ir.component, bindingIr: ir, copiedGraph
		, exports: ir.declarations.map(declaration => {
			const entry = copiedGraph.exports.find(item => item.bindingId === declaration.id);
			const refinements = declaration.source.extensions["lean-lang.org/refinements"];
			return {
				module: "ReviewedCallbacks", name: declaration.source.declaration
				, bindingId: declaration.id, symbol: `${entry.symbol}_lean`
				, parameters: declaration.parameters.map(parameter => ({ name: parameter.name }))
				, ...refinements ? { refinements } : {}
			};
		})
	};
	const source = generateCompiledPhpWasmLeanAdapters(model).leanSource;
	assert.doesNotMatch(source, /\bundefined\b/u);
	assert.match(source, /opaque recovery_[a-f0-9]+/u);
	assert.match(source, /opaque reject_[a-f0-9]+/u);
	const carriers = callableValidatorCarriers(source);
	assert.ok(carriers.length > 0);
	assert.ok(carriers.some(entry => entry.index === 1
		&& entry.carrier === "_root_.Array _root_.Nat"));
	for(const entry of carriers)
		assert.equal(entry.carrier, entry.expected
			, `${entry.wrapper}_refinement_${entry.index}`);
});

test("recursive PHP-Wasm source manifests bind callable descriptors and all generated bytes", () => {
	const model = createCompiledPhpWasmModel(fixture());
	const generated = generateCompiledPhpWasmGraph(model, generateCompiledPhpWasmLeanAdapters(model));
	assert.deepEqual(generated, generateCompiledPhpWasmGraph(model, generateCompiledPhpWasmLeanAdapters(model)));
	for(const [path, entry] of Object.entries(generated.manifest.files))
	{ assert.equal(entry.sha256, sha256(generated.files[path]), path); assert.equal(entry.bytes, Buffer.byteLength(generated.files[path]), path); }
	assert.equal(generated.receipt.callbacksSha256, sha256(generated.files["graph/callbacks.c"]));
	assert.ok(generated.sources.includes("graph/callbacks.c"));
	const source = generated.files[`extension/${generated.manifest.extension}.c`];
	assert.match(source, /uint64_t token; unsigned signature/);
	assert.match(source, /lgc_lookup\(context, 0\)/);
	assert.match(source, /zend_catch \{ call->bailout = 1; \}/);
	assert.match(source, /lgc_next_identity == UINTPTR_MAX/);
	assert.match(source, /lgc_unregister\(call\)/);
	assert.match(source, /zend_throw_exception_internal\(failure\)/);
	assert.doesNotMatch(source, /zend_throw_exception_object/);
	assert.match(source, /if \(!lb_readable\(s, frame->data, frame->count, child->size, child->alignment\)\n {8}\|\| !lg_children\(walk, frame->count\)/);
	assert.doesNotMatch(source, /lgc_borrow \*borrow = context/);
});

test("exporting the shared Zend descriptors leaves copied-only source bytes unchanged", async () => {
	const { preOwnedPhpWasmGenerators } = await import("./helpers/pre-owned-php-wasm-generators.mjs");
	const { generateCopiedPhpGraphZendAdapter } = await preOwnedPhpWasmGenerators();
	const files = generateCopiedPhpGraphZendAdapter(nativeRecursiveReviewedIr());
	assert.equal(sha256(canonicalJson(files)), "968638820af650131303cd90d6d3495086b970faa4f32200cf8b610106bd11e9");
});

test("PHP-Wasm CI runs recursive callback probes and retains all installed-package evidence", async () => {
	const workflow = await readFile(".github/workflows/consumer-matrix.yml", "utf8");
	for(const name of ["generated", "packages"])
	{
		const command = "npm run test:php-wasm-recursive-" + name;
		assert.ok(workflow.includes("          " + command + "\n"));
		assert.equal(workflow.split(command).length, 3, "Execution and recorded CI command");
	}
	for(const name of ["generated", "packages", "mixed-packages"])
	{
		const path = "build/recursive-callables/php-wasm-" + name + ".json";
		assert.ok(workflow.includes("          test -s " + path + "\n"));
		assert.ok(workflow.includes("            " + path + "\n"));
	}
});
