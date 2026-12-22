/**
 * Typed structured callback trampolines over the recursive copied-value wire.
 * Callback arguments belong to a native allocation ledger. Host replies remain
 * borrowed from the enclosing JavaScript call until Lean has copied them.
 *
 * @file
 */
import { assertComponentStructuredCallableAbi, componentStructuredCallableRecoveryStatus, componentStructuredCallbackDirection } from "../abi/component-structured-callables.mjs";
import { componentRecursiveLimits } from "../abi/component-recursive.mjs";
import { componentRecursiveWalker, generateComponentRecursiveAdapters } from "./component-recursive-adapters.mjs";
import {
	componentStructuredCallableMirrors, componentStructuredCallablePrefix
	, componentStructuredCopiedView, componentStructuredRuntimeRefinements
} from "./component-structured-callable-lean.mjs";
import { componentDependentFinGuard } from "./component-dependent-fin.mjs";
import { checkFrameStart, checkFrameFinish } from "./component-scalar-adapters.mjs";
import { componentRecursiveAbi } from "../abi/component-recursive-abi.mjs";

const budget = `  recursive_budget budget = { .bytes = 16u * 1024u * 1024u, .nodes = ${componentRecursiveLimits.valueNodes}, .owner = NULL, .path = {0} };`;
const parameters = count => Array(Math.max(1, count)).fill("lean_object *").join(", ");

/**
 * Generate native adapters without inspecting Lean constructor or closure layout.
 * All decoded values and closures use one-element Array carriers from Lean.
 *
 * @param abi - Authenticated copied-payload callable descriptor.
 * @param exports - Compiler-owned source exports carrying refinements.
 */
export const generateComponentStructuredCallableAdapters = (abi, exports = []) => {
	assertComponentStructuredCallableAbi(abi);
	const copied = componentStructuredCopiedView(abi);
	const nominalRefinements = abi.nominalRefinements ?? [];
	const runtimeRefinements = componentStructuredRuntimeRefinements(abi);
	const callbackDirections = new Map(abi.callbacks.map(type => [type.id
		, componentStructuredCallbackDirection(abi, type)]));
	// The Lean wrappers and native callback trampolines must validate the same
	// normalized mirror. In particular, shared nominal Fin bounds are not part of
	// the structural copied-graph codec: the mirror validator owns those bounds.
	const conversion = componentStructuredCallableMirrors(
		abi, exports, callbackDirections, nominalRefinements);
	const callbackRefinements = new Map(abi.callbacks.map(type => [
		type.id
		, conversion ? conversion.refinementsFor(type.id)
			: runtimeRefinements(type, type.refinements)
	]));
	const constrained = nominalRefinements.length > 0 || [...callbackRefinements.values()].some(Boolean);
	const walker = type => componentRecursiveWalker(copied, type, nominalRefinements);
	const callbacks = new Map(abi.callbacks.map(signature => [signature.id, signature]));
	const identity = type => type.kind === "named" && callbacks.has(type.id);
	const prefix = signature => componentStructuredCallablePrefix(abi, signature);
	const lines = [generateComponentRecursiveAdapters(copied, { exportFrames: false, nominalRefinements })];
	for(const signature of abi.callbacks)
	{
		const direction = callbackDirections.get(signature.id);
		if(direction !== "closure") lines.push(`extern lean_object *${prefix(signature)}_wrap(size_t);`);
		if(direction === "host") lines.push(`extern uint8_t ${prefix(signature)}_check_recovery(size_t);`);
		if(direction !== "host") lines.push(`extern lean_object *${prefix(signature)}_apply(lean_object *, ${parameters(signature.parameters.length)});`
			, `static uint32_t ${prefix(signature)}_frame(lean_object *, bridge_scalar_frame *);`);
	}
	const frame = (signature, name, target, closure = false) => {
		const names = signature.parameters.map((_, index) => `a${index}`);
		const direction = closure ? callbackDirections.get(signature.id) : null;
		const refinements = closure && direction === null ? callbackRefinements.get(signature.id)?.parameters ?? []
			: runtimeRefinements(signature, exports.find(value => value.bindingId === signature.bindingId)?.refinements)?.parameters ?? [];
		const cleanup = [...(closure ? ["lean_dec(closure);"] : []), ...names.map(name => `lean_dec(${name});`)].join(" ");
		for(const [index, refinement] of refinements.entries()) if(refinement && refinement.kind !== "fin-parameter" && (constrained || refinement.kind !== "fin"))
			lines.push(`extern uint8_t ${name}_refinement_${index}(lean_object *);`);
		lines.push(closure ? `static uint32_t ${name}(lean_object *closure, bridge_scalar_frame *frame) {`
			: `LEAN_EXPORT uint32_t ${name}(bridge_scalar_frame *frame) {`
		, ...closure ? [] : checkFrameStart(componentRecursiveAbi)
		, `  uint32_t status = bridge_recursive_frame_validate(frame, ${names.length});`
		, `  if (status) { ${closure ? "lean_dec(closure); " : ""}return status; }`
		, "  if (bridge_recursive_abi() != 1 || bridge_callable_abi() != 1) status = 6;", budget);
		for(const [index, type] of signature.parameters.entries())
		{
			if(identity(type)) lines.push("  if (!status) {"
				, "    if (!budget.nodes) status = 4;"
				, `    else { --budget.nodes; status = bridge_copied_validate(&frame->args[${index}], 4, 0, &budget.bytes); }`
				, `    if (!status && !frame->args[${index}].bits) status = 3;`, "  }");
			else lines.push(`  if (!status) status = ${walker(type)}_validate(&frame->args[${index}], 0, &budget);`);
		}
		lines.push("  if (!status && (budget.bytes < 16 || !budget.nodes)) status = 4;"
			, "  if (!status) { budget.bytes -= 16; status = bridge_recursive_arena_open(frame, &budget.owner); }"
			, `  if (status) { ${closure ? "lean_dec(closure); " : ""}frame->status = status; return status; }`);
		for(const [index, type] of signature.parameters.entries())
			lines.push(`  lean_object *a${index} = ${identity(type)
				? `${prefix(callbacks.get(type.id))}_wrap((size_t)frame->args[${index}].bits)`
				: `${walker(type)}_decode(&frame->args[${index}])`};`);
		if(constrained) for(const name of names) lines.push(`  if (!lean_is_array(${name}) || lean_array_size(${name}) != 1) { ${cleanup} bridge_recursive_frame_clear(frame); frame->status = 5; return 5; }`);
		for(const [index, refinement] of refinements.entries())
		{
			// Structured callables reuse recursive walkers, whose decoded leaves are
			// always one-element Array carriers, independently of `constrained`.
			const dependent = componentDependentFinGuard(
				refinement, index, signature.parameters
				, `${cleanup} bridge_recursive_frame_clear(frame); frame->status = 5;`
				, 5, position => `lean_array_get_core(a${position}, 0)`);
			if(dependent) lines.push(dependent);
		}
		for(const [index, refinement] of refinements.entries()) if(refinement && refinement.kind !== "fin-parameter" && (constrained || refinement.kind !== "fin"))
			lines.push(`  lean_inc(a${index});`
				, `  if (!${name}_refinement_${index}(a${index})) { ${cleanup} bridge_recursive_frame_clear(frame); frame->status = 5; return 5; }`);
		if(!closure)
		{
			for(const [index, type] of signature.parameters.entries())
				if(identity(type) && callbackDirections.get(type.id) === "host")
					lines.push(`  if (validate_only && !${prefix(callbacks.get(type.id))}_check_recovery((size_t)frame->args[${index}].bits)) { ${cleanup} bridge_recursive_frame_clear(frame); frame->status = 5; return 5; }`);
			lines.push(checkFrameFinish(cleanup + " bridge_recursive_frame_clear(frame);"));
		}
		lines.push(`  lean_object *result = ${target}(${[...(closure ? ["closure"] : []), ...names].join(", ") || "lean_box(0)"});`);
		if(identity(signature.result))
		{
			const callback = callbacks.get(signature.result.id);
			lines.push("  if (!lean_is_array(result) || lean_array_size(result) != 1) { lean_dec(result); status = 6; }"
				, "  else {", "    --budget.nodes;"
				, `    uint32_t token = bridge_callable_store(result, "${callback.key}", ${prefix(callback)}_frame);`
				, "    if (!token) status = 9;", "    else { frame->result.kind = 4; frame->result.bits = token; }", "  }");
		}
		else if(constrained) lines.push("  if (!lean_is_array(result) || lean_array_size(result) != 1) { lean_dec(result); status = 5; }"
			, `  else status = ${walker(signature.result)}_encode(&frame->result, result, 0, &budget);`);
		else lines.push(`  status = ${walker(signature.result)}_encode(&frame->result, result, 0, &budget);`);
		lines.push("  if (status) bridge_recursive_frame_clear(frame);", "  frame->status = status;", "  return status;", "}", "");
	};
	for(const signature of abi.callbacks)
	{
		const symbol = prefix(signature), refinements = callbackRefinements.get(signature.id);
		const direction = callbackDirections.get(signature.id);
		if(direction !== "host") frame(signature, `${symbol}_frame`, `${symbol}_apply`, true);
		if(direction === "closure") continue;
		if(direction === null && refinements?.result) lines.push(`extern uint8_t ${symbol}_result_refinement_0(lean_object *);`);
		lines.push(`lean_object *${symbol}_invoke(size_t token, ${signature.parameters.map((_, index) => `lean_object *a${index}`).join(", ")}) {`
			, `  struct { uint32_t version, bytes, status, argc; bridge_scalar_slot result, args[${signature.parameters.length}]; } storage = {0};`
			, "  bridge_scalar_frame *frame = (bridge_scalar_frame *)&storage;"
			, `  frame->version = 8; frame->bytes = sizeof(storage); frame->argc = ${signature.parameters.length};`
			, budget, "  uint32_t status = bridge_recursive_arena_open(frame, &budget.owner);");
		for(const [index, type] of signature.parameters.entries())
			lines.push("  if (!status && (budget.bytes < 16 || !budget.nodes)) status = 4;"
				, `  if (status) lean_dec(a${index});`
				, `  else { budget.bytes -= 16; status = ${walker(type)}_encode(&frame->args[${index}], a${index}, 0, &budget); }`);
		lines.push("  frame->status = status;"
			, `  uint32_t dispatched = bridge_callable_dispatch((uint32_t)token, "${signature.key}", frame);`
			, "  if (!status) status = dispatched ? dispatched : frame->status;"
			, "  if (!status) {"
			, `    status = ${walker(signature.result)}_validate(&frame->result, 0, &budget);`
			, "    if (status) {"
			, "      /* Report invalid replies without invoking the host callback again. */"
			, "      frame->status = status;"
			, `      bridge_callable_dispatch((uint32_t)token, "${signature.key}", frame);`, "    }", "  }"
			, `  lean_object *result = status ? lean_alloc_array(0, 0) : ${walker(signature.result)}_decode(&frame->result);`);
		if(constrained)
		{
			lines.push("  if (!status && (!lean_is_array(result) || lean_array_size(result) != 1)) status = 5;");
			if(direction === null && refinements?.result) lines.push("  if (!status) {", "    lean_inc(result);"
				, `    if (!${symbol}_result_refinement_0(result)) status = 5;`, "  }");
			lines.push("  if (status == 5) {", "    lean_dec(result); result = lean_alloc_array(0, 0);"
				, "    frame->status = 5;"
				, `    bridge_callable_dispatch((uint32_t)token, "${signature.key}", frame);`, "  }");
		}
		lines.push("  bridge_recursive_frame_clear(frame);", "  return result;", "}", "");
		if(direction === "host")
		{
			lines.push(`lean_object *${symbol}_recovery(size_t token) {`
				, `  struct { uint32_t version, bytes, status, argc; bridge_scalar_slot result, args[${signature.parameters.length}]; } storage = {0};`
				, "  bridge_scalar_frame *frame = (bridge_scalar_frame *)&storage;"
				, `  frame->version = 8; frame->bytes = sizeof(storage); frame->argc = ${signature.parameters.length};`
				, budget, "  uint32_t status = bridge_recursive_arena_open(frame, &budget.owner);"
				, `  frame->status = status ? status : ${componentStructuredCallableRecoveryStatus};`
				, `  uint32_t dispatched = bridge_callable_dispatch((uint32_t)token, "${signature.key}", frame);`
				, "  if (!status) status = dispatched ? dispatched : frame->status;"
				, "  if (!status) status = " + walker(signature.result) + "_validate(&frame->result, 0, &budget);"
				, `  lean_object *result = status ? lean_alloc_array(0, 0) : ${walker(signature.result)}_decode(&frame->result);`);
			if(constrained) lines.push("  if (!status && (!lean_is_array(result) || lean_array_size(result) != 1)) { lean_dec(result); result = lean_alloc_array(0, 0); status = 5; }");
			lines.push("  bridge_recursive_frame_clear(frame);", "  return result;", "}", "");
		}
		if(direction === "host") lines.push(`lean_object *${symbol}_reject(size_t token, lean_object *recovery) {`
			, `  struct { uint32_t version, bytes, status, argc; bridge_scalar_slot result, args[${signature.parameters.length}]; } storage = {0};`
			, "  bridge_scalar_frame *frame = (bridge_scalar_frame *)&storage;"
			, `  frame->version = 8; frame->bytes = sizeof(storage); frame->status = 5; frame->argc = ${signature.parameters.length};`
			, `  bridge_callable_dispatch((uint32_t)token, "${signature.key}", frame);`
			, "  bridge_recursive_frame_clear(frame);", "  return recovery;", "}", "");
	}
	for(const item of abi.exports)
	{
		lines.push(`extern lean_object *${item.symbol}_lean(${parameters(item.parameters.length)});`);
		frame(item, item.symbol, `${item.symbol}_lean`);
	}
	return lines.join("\n");
};
