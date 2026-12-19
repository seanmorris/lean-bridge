/**
 * Reconstructible sources and descriptor for one owned JavaScript side module.
 *
 * @file
 */
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { generateOwnedNativeValueAdapters } from "../backends/native/owned-value-adapters.mjs";
import { ownedAggregateLeaseRuntime } from "../backends/native/owned-aggregate-leases.mjs";
import { ownedAggregateTransferRuntime } from "../backends/native/owned-aggregate-transfers.mjs";
import { generateOwnedWasmComponent } from "../backends/javascript/owned-wasm-component.mjs";
import { generateOwnedWasmBroker } from "../backends/javascript/owned-wasm-broker.mjs";
import { nativeAllocationGuardHeader } from "./native-allocation-guard.mjs";
import { createOwnedJavaScriptWasmModel, generateOwnedJavaScriptWasmLeanAdapters } from "./javascript-wasm-owned-model.mjs";

// Side-module calls into the main Wasm runtime cannot be inlined by the linker.
// Keep the common preallocated, exclusive append local. The runtime still owns
// copy-on-write, resizing and overflow checks, including zero-capacity arrays.
export const wasmArrayAppendHeader = `
static inline lean_obj_res lb_wasm_array_push(lean_obj_arg a, lean_obj_arg v) {
  size_t i = lean_array_size(a);
  if (!lean_is_exclusive(a) || i >= lean_array_capacity(a)) return lean_array_push(a, v);
  lean_array_cptr(a)[i] = v;
  lean_array_set_size(a, i + 1);
  return a;
}
static inline lean_obj_res lb_wasm_byte_push(lean_obj_arg a, uint8_t v) {
  size_t i = lean_sarray_size(a);
  if (!lean_is_exclusive(a) || i >= lean_sarray_capacity(a)) return lean_byte_array_push(a, v);
  lean_sarray_cptr(a)[i] = v;
  lean_sarray_set_size(a, i + 1);
  return a;
}
#define lean_array_push lb_wasm_array_push
#define lean_byte_array_push lb_wasm_byte_push
`;

/**
 * Bind the control descriptor and every compiled adapter to fresh Lean metadata.
 * The shared runtime supplies the broker. Components never compile a second one.
 *
 * @param model - Authenticated wasm32 model.
 * @param metadata - Captured Lean compiler report.
 * @param adapters - Typed Lean code and C declarations selected for compilation.
 */
export const generateCompiledJavaScriptWasmOwned = (model, metadata, adapters) => {
	const anchoredResults = Boolean(model.ownedGraph?.resultAnchors);
	const callbackResultAnchors = Boolean(model.ownedGraph?.callbackResultAnchors);
	const receiverExports = Boolean(model.ownedGraph?.receiverExports), wholeOwners = anchoredResults || receiverExports || callbackResultAnchors;
	const hostCallbacks = Boolean(model.ownedGraph?.hostCallbacks), transferredInputs = Boolean(model.ownedGraph?.inputTransfers);
	const inputs = { metadata, sourceIdentity: model.sourceIdentity
		, component: model.component
		, anchoredResults, receiverExports, hostCallbacks, transferredInputs
		, callbackResultAnchors };
	if(canonicalJson(createOwnedJavaScriptWasmModel(inputs)) !== canonicalJson(model)
		|| canonicalJson(generateOwnedJavaScriptWasmLeanAdapters(model)) !== canonicalJson(adapters))
		throw new TypeError("JavaScript ownership sources differ from compiler inputs");
	const native = generateOwnedNativeValueAdapters({ ...inputs, wordBits: 32 });
	const component = generateOwnedWasmComponent(native);
	if(native.carriers.leanSource !== adapters.leanSource || native.carriers.module !== adapters.module)
		throw new TypeError("JavaScript ownership carrier source drift");
	const files = { "owned/carriers.h": adapters.header
		, "owned/owned-values.h": native.typesHeader
		, "owned/owned-values-codec.h": native.source
		, "owned/owned-leases.h": transferredInputs ? ownedAggregateTransferRuntime({ anchoredResults: wholeOwners }) : ownedAggregateLeaseRuntime({ anchoredResults: wholeOwners })
		, "owned/owned-js-layout.h": component.layout.assertions
		, "owned/lean_bridge_native_runtime.h": generateOwnedWasmBroker().header
		, ...hostCallbacks ? { "owned/callbacks.c": adapters.callbackSource } : {}
		, "owned/allocation-guard.h": nativeAllocationGuardHeader + wasmArrayAppendHeader
		, "owned/component.c": component.source
		, "private-abi.json": canonicalJson(component.privateAbi) };
	return { files, privateAbi: component.privateAbi
		, metadataHash: component.metadataHash
		, sources: [...hostCallbacks ? ["owned/callbacks.c"] : [], "owned/component.c"]
		, allocationGuard: "owned/allocation-guard.h"
		, receipt: { schemaVersion: callbackResultAnchors ? 5 : receiverExports ? 4 : anchoredResults ? 3 : transferredInputs ? 2 : 1
			, transport: "owned-wasm32-control-v1"
			, ...transferredInputs ? { inputTransfers: model.ownedGraph.inputTransfers } : {}
			, ...anchoredResults ? { resultAnchors: model.ownedGraph.resultAnchors } : {}
			, ...receiverExports ? { receiverExports: model.ownedGraph.receiverExports } : {}
			, ...callbackResultAnchors ? { callbackResultAnchors: model.ownedGraph.callbackResultAnchors } : {}
			, layoutSha256: model.ownedGraph.layoutSha256
			, metadataHash: component.metadataHash
			, files: Object.fromEntries(Object.entries(files).map(([path, source]) => [path, sha256(source)])) } };
};
