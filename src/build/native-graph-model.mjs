/**
 * Compiler-authenticated native graph carriers, independent of Wasm framing.
 *
 * @file
 */
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { projectNativeMetadata } from "../analyze/native-metadata.mjs";
import { createElaboratedSemanticModel } from "../analyze/semantic-model.mjs";
import { reconcileReviewedSource } from "../analyze/reviewed-source.mjs";
import { hashBindingIr } from "../binding-ir/canonical.mjs";
import { componentRecordDefinitions } from "../abi/component-records.mjs";
import { nominalRefinementEntries } from "../abi/refinements.mjs";
import { assertComponentRecursiveBindings, componentRecursiveAbi, componentRecursiveDispatch } from "../abi/component-recursive-abi.mjs";
import { componentRecursiveHelper, componentRecursiveLeanSource, componentRecursiveTypes } from "./component-recursive-lean.mjs";
import { createNativeModel, generateNativeLeanAdapters } from "./native-model.mjs";
import { projectPerlNames } from "../backends/perl/naming.mjs";
import { createNativeCallableGraphDescriptor, nativeCallableGraphCarrierAbi, nativeCallableGraphHeader } from "./native-callable-graph.mjs";
import { componentStructuredCopiedView, componentStructuredCallableLeanSource } from "./component-structured-callable-lean.mjs";
import { createOwnedCompiledNativeModel, generateOwnedNativeLeanAdapters } from "./owned-native-model.mjs";

const primitives = {
	unit: "Unit", bool: "Bool", uint8: "UInt8", uint16: "UInt16"
	, uint32: "UInt32", uint64: "UInt64", int8: "Int8", int16: "Int16"
	, int32: "Int32", int64: "Int64", nat: "Nat", int: "Int"
	, float32: "Float32", float64: "Float", string: "String", bytes: "ByteArray"
	, char: "Char", usize: "USize", isize: "ISize"
};
const leanType = type => {
	if(type.kind === "primitive") return `_root_.${primitives[type.name]}`;
	if(type.kind === "named") return `_root_.${type.id.slice(5)}`;
	const args = type.arguments.map(leanType);
	if(type.constructor === "result") return `(_root_.Except ${args[1]} ${args[0]})`;
	return `(_root_.${{ array: "Array", list: "List", option: "Option", tuple: "Prod" }[type.constructor]} ${args.join(" ")})`;
};
const containsGraph = value => value && typeof value === "object"
	&& (value.kind === "graph" || Object.values(value).some(containsGraph));

/**
 * Select the callable-graph carrier when an erased Subtype or a checked record
 * sits inside a callback signature. PHP-Wasm may additionally opt Fin-only
 * callbacks into this carrier because it can recover their role from exports.
 *
 * @param value - One compiler-projected declaration or nested type node.
 * @param options - Backend-specific refinement routing controls.
 * @param options.fin - Include Fin-only callbacks in graph routing.
 */
export const containsCallbackSubtype = (value, { fin = false } = {}) => {
	const visit = (node, callback) => {
		if(node === null || typeof node !== "object") return false;
		const inside = callback || node.kind === "callback";
		if(inside && node.kind === "refinement"
			&& (fin || ["subtype", "checked-record"].includes(node.predicate?.kind))) return true;
		if(inside && node.kind === "record" && Array.isArray(node.erased)) return true;
		return Object.values(node).some(child => visit(child, inside));
	};
	return visit(value, false);
};

const descriptor = ir => ir.types.some(type => type.kind === "callback")
	? createNativeCallableGraphDescriptor(ir) : ({ schemaVersion: 1
		, types: componentRecordDefinitions(ir, true)
		, exports: ir.declarations.map(item => ({ bindingId: item.id
			, symbol: `lean_bridge_${sha256(`${ir.component.id}\0${item.id}`).slice(0, 24)}`
			, parameters: item.parameters.map(site => site.type)
			, result: item.result.type, resultMode: item.resultMode })) });

/**
 * Adapt the semantic descriptor for the shared total-carrier generators only.
 * Native artifacts retain neither a Wasm dispatch name nor a wasm32 wire ABI.
 *
 * @param model - Reconstructed native copied-graph component model.
 */
export const nativeGraphCarrierAbi = model => {
	if(model.profile !== "native-library-v1" || model.pointerBits !== 64 || model.byteOrder !== "little"
		|| ![4, 5].includes(model.schemaVersion) || canonicalJson(model.copiedGraph) !== canonicalJson(descriptor(model.bindingIr)))
		throw new TypeError("Native graph carriers differ from the compiled profile or public types");
	if(model.copiedGraph.callbacks)
		return nativeCallableGraphCarrierAbi(model.copiedGraph, model.bindingIr);
	const abi = { version: componentRecursiveAbi
		, dispatch: componentRecursiveDispatch
		, types: model.copiedGraph.types
		, exports: model.copiedGraph.exports };
	assertComponentRecursiveBindings(abi, model.bindingIr);
	return abi;
};

/**
 * Preserve the existing model for non-graph exports. Graph components retain
 * finite compiler metadata and lower every copied export through total carriers.
 * Host-specific package admission is separate from component compilation.
 *
 * @param options - Measured metadata, source identity and component coordinates.
 * @param root0 - Explicit transport capabilities selected by the caller.
 * @param root0.ownedGraphs - Admit compiler-checked resource-containing aggregates.
 * @param root0.ownedHostCallbacks - Admit typed host callbacks for owned values.
 * @param root0.ownedInputTransfers - Admit consumption of explicitly supplied input owners.
 * @param root0.ownedAnchoredResults - Admit results that expire with an input owner.
 * @param root0.ownedReceiverExports - Admit methods and properties with typed receivers.
 * @param root0.ownedCallbackResultAnchors - Admit callback-local result ownership anchors.
 * @param root0.nativeRefinements - Admit checked top-level Fin sites for C-family adapters.
 * @param root0.nativeCallbackRefinements - Admit Fin in a leased closure's arguments and in values Lean gives the host.
 */
export const createCompiledNativeModel = (options, { ownedGraphs = false, ownedHostCallbacks = false, ownedInputTransfers = false, ownedAnchoredResults = false, ownedReceiverExports = false, ownedCallbackResultAnchors = false, nativeRefinements = false, nativeCallbackRefinements = false } = {}) => {
	const { metadata, component, moduleName, sourceIdentity } = options;
	if(ownedHostCallbacks && !ownedGraphs) throw new TypeError("Owned callbacks require an ownership-aware transport");
	if(ownedInputTransfers && !ownedGraphs) throw new TypeError("Owned input transfers require an ownership-aware transport");
	if(ownedAnchoredResults && !ownedGraphs) throw new TypeError("Owned anchored results require an ownership-aware transport");
	if(ownedReceiverExports && !ownedGraphs) throw new TypeError("Owned receivers require an ownership-aware transport");
	if(typeof ownedCallbackResultAnchors !== "boolean") throw new TypeError("Owned callback result anchor capability must be explicit");
	if(ownedCallbackResultAnchors && !ownedGraphs) throw new TypeError("Owned callback result anchors require an ownership-aware transport");
	if(ownedGraphs && sourceIdentity.request.ownedAggregates !== undefined)
		return createOwnedCompiledNativeModel({ ...options, hostCallbacks: ownedHostCallbacks, transferredInputs: ownedInputTransfers, anchoredResults: ownedAnchoredResults, receiverExports: ownedReceiverExports, callbackResultAnchors: ownedCallbackResultAnchors });
	if(typeof nativeRefinements !== "boolean" || typeof nativeCallbackRefinements !== "boolean") throw new TypeError("Native refinement capability must be explicit");
	const elaborated = projectNativeMetadata(metadata, sourceIdentity, { copiedGraphs: true, refinements: nativeRefinements });
	if(!elaborated.declarations.some(containsGraph) && !elaborated.declarations.some(containsCallbackSubtype))
		return createNativeModel(options, { refinements: nativeRefinements, callbackRefinements: nativeCallbackRefinements });
	const semantic = createElaboratedSemanticModel({ metadata
		, request: sourceIdentity.request
		, component, elaborationSha256: elaborated.sha256 });
	const bindingIr = sourceIdentity.reviewedBindingIr === undefined ? semantic.document
		: reconcileReviewedSource(sourceIdentity.reviewedBindingIr, semantic.document, sourceIdentity);
	const copiedGraph = descriptor(bindingIr), sources = new Map(elaborated.declarations.map(item => [item.name, item]));
	const exports = bindingIr.declarations.map(item => {
		const source = sources.get(item.source.declaration), entry = copiedGraph.exports.find(value => value.bindingId === item.id);
		if(!source) throw new TypeError("Native graph export lacks a compiler-selected source declaration");
		const refinements = item.source.extensions["lean-lang.org/refinements"];
		return { ...source, bindingId: item.id, symbol: `${entry.symbol}_lean`, ...(refinements ? { refinements } : {}) };
	});
	const model = { schemaVersion: sourceIdentity.reviewedBindingIr === undefined ? 4 : 5
		, profile: "native-library-v1", pointerBits: 64, byteOrder: "little"
		, component, bindingIr, bindingIrSha256: hashBindingIr(bindingIr)
		, sourceIdentity
		, ...(moduleName === undefined ? {} : { moduleName })
		, exports: moduleName === undefined ? exports : projectPerlNames(moduleName, exports)
		, types: [], copiedGraph };
	nativeGraphCarrierAbi(model);
	return Object.freeze(model);
};

const carrierHeader = (abi, exportCarriers = true) => {
	const definitions = new Map(abi.types.map(type => [type.id, type]));
	const lines = ["#include <lean/lean.h>", "#include <stdint.h>", "LEAN_CASSERT(sizeof(size_t) * 8 == 64);"];
	const declare = (symbol, count = 1, result = "lean_object *") => lines.push(`${result} ${symbol}(${Array(Math.max(1, count)).fill("lean_object *").join(", ")});`);
	for(const type of componentRecursiveTypes(abi).filter(type => type.kind !== "primitive"))
	{
		const symbol = componentRecursiveHelper(abi, type), definition = definitions.get(type.id);
		const fields = (values, make = "make", field = "field") => {
			declare(`${symbol}_${make}`, values.length);
			values.forEach((_, index) => declare(`${symbol}_${field}${index}`));
		};
		if(definition?.kind === "alias") fields([definition.target]);
		else if(definition?.kind === "record") fields(definition.fields);
		else if(definition?.kind === "variant")
		{
			declare(`${symbol}_branch`, 1, "uint32_t");
			definition.cases.forEach((branch, index) => fields(branch.fields, `make${index}`, `case${index}_field`));
		}
		else if(["array", "list"].includes(type.constructor))
		{ declare(`${symbol}_make`); declare(`${symbol}_items`); }
		else if(type.constructor === "tuple") fields(type.arguments);
		else
		{
			declare(`${symbol}_branch`, 1, "uint32_t");
			if(type.constructor === "option") declare(`${symbol}_none`);
			type.arguments.forEach((_, index) => { declare(`${symbol}_make${index}`); declare(`${symbol}_field${index}`); });
		}
	}
	if(exportCarriers) for(const item of abi.exports) declare(`${item.symbol}_lean`, item.parameters.length);
	return `${lines.join("\n")}\n`;
};

/**
 * Emit the selected native transport and ABI-check all carrier definitions with
 * the actual C compiler. Lean itself checks construction and field projection.
 *
 * @param model - Compiler-authenticated native model.
 */
export const generateCompiledNativeLeanAdapters = model => {
	if(model.ownedGraph) return generateOwnedNativeLeanAdapters(model);
	if(!model.copiedGraph) return generateNativeLeanAdapters(model);
	const abi = nativeGraphCarrierAbi(model), module = `LeanBridgeNative${sha256(model.component.id).slice(0, 16)}`;
	const exports = model.exports.map((item, index) => ({ bindingId: item.bindingId
		, symbol: abi.exports.find(value => value.bindingId === item.bindingId).symbol
		, wrapper: `export${index}`, sourceDeclaration: item.name
		, parameters: item.parameters
		, ...(item.refinements ? { refinements: item.refinements } : {})
		, ...(item.specialization ? { sourceApplication: item.specialization.application } : {}) }));
	const lines = [...new Set(model.exports.map(item => `import ${item.module}`))
		, "set_option maxRecDepth 10000", `namespace ${module}`
		, ...(abi.callbacks ? componentStructuredCallableLeanSource(abi, exports, { finDirections: true, nativeRecovery: true })
			: componentRecursiveLeanSource(abi, exports, leanType, nominalRefinementEntries(model.bindingIr.types)))
		, `end ${module}`, ""];
	const header = abi.callbacks
		? carrierHeader(componentStructuredCopiedView(abi), false) + nativeCallableGraphHeader(abi, { finDirections: true, nativeRecovery: true })
		: carrierHeader(abi);
	return { module, leanSource: lines.join("\n"), header };
};
