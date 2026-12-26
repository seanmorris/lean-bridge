/**
 * Reconstruct native graph adapter sources from verified compiler evidence.
 *
 * @file
 */
import { generateNativeCopiedGraphAdapters } from "../backends/c/native-graph-adapters.mjs";
import { nativeGraphCarrierAbi } from "./native-graph-model.mjs";
import { generateNativeCallableGraphCalls } from "../backends/c/native-callable-graph-calls.mjs";
import { nominalRefinementEntries } from "../abi/refinements.mjs";

/**
 * Whether the copied graph adapters export exact checked-refinement diagnostics.
 * Host wrappers must read them exactly when the adapter provides them.
 *
 * @param model - Verified native component model.
 */
export const nativeGraphRefinementDiagnostics = model => Boolean(model.copiedGraph)
	&& !model.copiedGraph.callbacks
	&& model.exports.some(item => item.refinements?.parameters?.some(Boolean));

/**
 * Return exact private headers and implementation for a checked graph component.
 *
 * @param model - Verified native component model.
 * @param receipt - Verified component compilation receipt.
 */
export const nativeGraphProjectionSources = (model, receipt) => {
	const abi = nativeGraphCarrierAbi(model);
	const refinementExports = abi.callbacks ? [] : model.exports.map((item, index) => ({
		bindingId: item.bindingId
		, symbol: abi.exports.find(value => value.bindingId === item.bindingId).symbol
		, wrapper: `export${index}`, sourceDeclaration: item.name
		, parameters: item.parameters
		, ...(item.refinements ? { refinements: item.refinements } : {})
	}));
	const native = abi.callbacks
		? generateNativeCallableGraphCalls(model.bindingIr, model.copiedGraph, {
			initializer: receipt.initializer, finDirections: true, nativeRecovery: true
		})
		: generateNativeCopiedGraphAdapters(model.bindingIr, abi, {
			initializer: receipt.initializer, refinementExports
			, nominalRefinements: nominalRefinementEntries(model.bindingIr.types)
		});
	const p = native.layout.prefix;
	return {
		[`include/detail/${p}-graph-types.h`]: native.typesHeader
		, ...abi.callbacks ? { [`include/detail/${p}-callable-borrows.h`]: native.borrowsHeader } : {}
		, [`include/detail/${p}-graph.h`]: `${native.header}\n#ifdef __cplusplus\nextern "C" {\n#endif\nuint32_t ${p}_graph_initialize(void);\nint ${p}_graph_ready(void);\nvoid ${p}_graph_retire(void);\n#ifdef __cplusplus\n}\n#endif\n`
		, "src/native.c": `#include "component.h"\n${native.source}
uint32_t ${p}_graph_initialize(void) { return lean_bridge_native_component_initialize(${JSON.stringify(model.component.id)}, ng_initialize) ? 0 : 5; }
int ${p}_graph_ready(void) { return ng_ready(); }
void ${p}_graph_retire(void) { lean_bridge_native_runtime_retire(); }
__attribute__((destructor)) static void lb_graph_detach(void) { lean_bridge_native_component_detach(${JSON.stringify(model.component.id)}); }
` };
};
