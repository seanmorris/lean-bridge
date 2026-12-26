/**
 * Typed C adapters for the scalar ABI; allocation helpers live in the shared runtime.
 *
 * @file
 */
import { assertComponentSignature, componentScalarTypes } from "../abi/component-scalars.mjs";
import { componentDependentFinGuard } from "./component-dependent-fin.mjs";

const objectType = type => new Set(["unit", "nat", "int", "string", "bytes"]).has(type);
const cType = type => objectType(type) ? "lean_object *"
	: type === "usize" || type === "isize" ? "size_t"
		: type === "char" ? "uint32_t"
			: type === "bool" ? "uint8_t"
				: type === "float32" ? "float"
					: type === "float64" ? "double"
						: `${type.replace(/^int/, "uint")}_t`;

// The high bit marks a validation-only frame. Older adapters reject this
// version before invoking Lean. Never steal a parameter or result bit: those
// slots include ownership flags. The dispatcher checks header bounds first.
/**
 * Recognize the check-only version before validating the ordinary frame.
 *
 * @param version - Expected private frame ABI.
 */
export const checkFrameStart = version => [
	"  if (!frame || (uintptr_t)frame % 8) return 1;"
	, "#ifdef __wasm__"
	, "  if ((uint64_t)(uintptr_t)frame + 32u > (uint64_t)__builtin_wasm_memory_size(0) * 65536u) return 1;"
	, "#endif"
	, `  int validate_only = frame->version == (0x80000000u | ${version}u);`
	, `  if (validate_only) frame->version = ${version}u;`
];

/**
 * Acknowledge validation before dispatch to the operation.
 *
 * @param cleanup - Release every decoded argument before returning the acknowledgment.
 */
export const checkFrameFinish = cleanup =>
	`  if (validate_only) { ${cleanup} frame->result.kind = UINT32_MAX - 2u; return 0; }`;

/**
 * Generates direct typed calls to Lean's exported, owned-argument wrappers.
 *
 * @param abi - Validated private scalar ABI containing one typed export per declaration.
 * @param exports - Compiler-owned source exports carrying checked refinement metadata.
 */
export const generateComponentScalarAdapters = (abi, exports = []) => {
	const lines = ['#include "component_scalar.h"', "#include <string.h>", '_Static_assert(sizeof(size_t) == 4, "scalar-frame-v2 requires wasm32 Lean");', ""];
	for(const item of abi.exports)
	{
		assertComponentSignature(item);
		const source = exports.find(value => value.bindingId === item.bindingId);
		const refinements = source?.refinements?.parameters ?? item.parameters.map(() => null);
		const types = item.parameters.map(type => type.name);
		const result = item.result.name;
		const arguments_ = types.map((type, index) => `a${index}`);
		const rejectionCleanup = types.flatMap((type, index) => objectType(type) ? [`lean_dec(a${index});`] : []).join(" ");
		lines.push(`extern ${cType(result)} ${item.symbol}_lean(${types.length ? types.map(cType).join(", ") : "lean_object *"});`);
		for(const [index, refinement] of refinements.entries())
			if(refinement && refinement.kind !== "fin-parameter")
			lines.push(`extern uint8_t ${item.symbol}_refinement_${index}(${cType(types[index])});`);
		lines.push(`LEAN_EXPORT uint32_t ${item.symbol}(bridge_scalar_frame *frame) {`);
		if(refinements.some(Boolean)) lines.push(...checkFrameStart(abi.version));
		lines.push(`  uint32_t status = bridge_scalar_frame_validate(frame, ${types.length});`, "  if (status) return status;");
		// This import also makes packaging reject prepared runtimes predating word slots.
		if([...types, result].some(type => type === "usize" || type === "isize")) lines.push("  if (bridge_scalar_word_bits() != 32) return 6;");
		for(const [index, type] of types.entries()) lines.push(`  if ((status = bridge_scalar_slot_validate(&frame->args[${index}], ${componentScalarTypes.indexOf(type)}))) return status;`);
		for(const [index, type] of types.entries())
		{
			const source = `frame->args[${index}]`;
			if(objectType(type)) lines.push(`  ${cType(type)} a${index} = bridge_scalar_decode_object(&${source});`);
			else if(type.startsWith("float")) lines.push(`  ${cType(type)} a${index}; memcpy(&a${index}, &${source}.bits, sizeof(a${index}));`);
			else lines.push(`  ${cType(type)} a${index} = (${cType(type)})${source}.bits;`);
		}
		for(const [index, refinement] of refinements.entries())
		{
			const dependent = componentDependentFinGuard(
				refinement, index, item.parameters, rejectionCleanup, 6);
			if(dependent) lines.push(dependent);
			else if(refinement)
			{
				if(objectType(types[index])) lines.push(`  lean_inc(a${index});`);
				lines.push(`  if (!${item.symbol}_refinement_${index}(a${index})) { ${rejectionCleanup} return 6; }`);
			}
		}
		if(refinements.some(Boolean)) lines.push(checkFrameFinish(rejectionCleanup));
		lines.push(`  ${cType(result)} result = ${item.symbol}_lean(${types.length ? arguments_.join(", ") : "lean_box(0)"});`);
		if(objectType(result)) lines.push(`  return bridge_scalar_encode_object(&frame->result, ${componentScalarTypes.indexOf(result)}, result);`);
		else
		{
			lines.push(`  frame->result.kind = ${componentScalarTypes.indexOf(result)};`);
			if(result.startsWith("float")) lines.push("  memcpy(&frame->result.bits, &result, sizeof(result));");
			else if(result === "isize") lines.push("  int32_t signed_result; memcpy(&signed_result, &result, sizeof(result));", "  frame->result.bits = (uint64_t)(int64_t)signed_result;");
			else lines.push(`  frame->result.bits = ${result.startsWith("int") ? `(uint64_t)(int64_t)(${result}_t)` : "(uint64_t)"}result;`);
			if(result === "char") lines.push("  if (result > 0x10ffff || (result >= 0xd800 && result <= 0xdfff)) return 6;");
			lines.push("  return 0;");
		}
		lines.push("}", "");
	}
	return `${lines.join("\n")}\n`;
};
