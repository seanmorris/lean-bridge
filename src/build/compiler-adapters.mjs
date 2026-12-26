/**
 * Implements the compiler adapters module in the build subsystem.
 *
 * @file
 */

import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { assertComponentSignature } from "../abi/component-scalars.mjs";
import { assertRejectionLabels, declarationRefinements, nominalRefinement, nominalRefinementEntries } from "../abi/refinements.mjs";
import { assertComponentCallableAbi } from "../abi/component-callables.mjs";
import { assertComponentCopiedAbi, componentCopiedAbi } from "../abi/component-copied.mjs";
import { componentCallableLeanPrelude, createComponentPrivateAbi } from "./component-callable-adapters.mjs";
import { assertComponentRecordAbi, componentRecordAbi, componentCompoundAbi, componentNominalAbi } from "../abi/component-records.mjs";
import { componentRecordLeanSource } from "./component-record-adapters.mjs";
import { assertComponentRecursiveAbi, componentRecursiveAbi } from "../abi/component-recursive-abi.mjs";
import { componentRecursiveLeanSource } from "./component-recursive-lean.mjs";
import { assertComponentStructuredCallableAbi, componentStructuredCallableAbi } from "../abi/component-structured-callables.mjs";
import { componentStructuredCallableLeanSource, componentStructuredLeanType, componentStructuredRuntimeRefinements } from "./component-structured-callable-lean.mjs";
import { componentRefinedCall, componentRefinementGuards, componentRefinementConversion } from "./component-refinements.mjs";
import { componentRefinementDefinitions, hasComponentNominalRefinements } from "./component-refinement-mirrors.mjs";

const primitiveLeanTypes = new Map([
	["unit", "Unit"], ["bool", "Bool"], ["uint8", "UInt8"], ["uint16", "UInt16"]
	, ["uint32", "UInt32"]
	, ["uint64", "UInt64"]
	, ["int8", "Int8"]
	, ["int16", "Int16"]
	, ["int32", "Int32"], ["int64", "Int64"], ["nat", "Nat"], ["int", "Int"]
	, ["float32", "Float32"]
	, ["float64", "Float"]
	, ["string", "String"]
	, ["bytes", "ByteArray"]
	, ["char", "Char"]
	, ["usize", "USize"], ["isize", "ISize"]
]);

/**
 * Reports compiler adapter failures with stable machine-readable codes and structured diagnostic context.
 */
export class CompilerAdapterError extends Error
{
	/**
   * Initializes the error used to report compiler adapter failures, preserving its code, message, and diagnostic context.
   *
   * @param code - Stable machine-readable code that identifies the failure category.
   * @param message - Human-readable explanation of the failure.
   * @param details - Structured diagnostic fields associated with the failure.
   */
	constructor(code, message, details = {})
	{
		super(message);
		this.name = "CompilerAdapterError";
		this.code = code;
		this.details = details;
	}
}

const fail = (code, message, details = {}) => {
	throw new CompilerAdapterError(code, message, details);
};

const exactKeys = (value, expected, label) => {
	if(value === null || typeof value !== "object" || Array.isArray(value)) fail("invalid-compiler-adapter-plan", `${label} must be an object`);
	const actual = Object.keys(value).sort();
	const wanted = [...expected].sort();
	if(JSON.stringify(actual) !== JSON.stringify(wanted)) fail("invalid-compiler-adapter-plan", `${label} fields must be closed`, { actual, expected: wanted });
};

const leanType = (type, callbacks = new Map(), hostProjection = null) => {
	if(type.kind === "primitive")
	{
		const result = primitiveLeanTypes.get(type.name);
		if(result === undefined) fail("unsupported-compiler-type", `No Lean compiler adapter type exists for ${type.name}`);
		return `_root_.${result}`;
	}
	if(type.kind === "named")
	{
		const callback = callbacks.get(type.id);
		if(callback?.refinements) return componentStructuredLeanType(type, callbacks, null, hostProjection);
		if(callback) return `(${[...callback.parameters, callback.result].map(type => leanType(type, new Map(), hostProjection)).join(" → ")})`;
		const separator = type.id.indexOf(":");
		if(separator === -1 || type.id.slice(0, separator) !== "lean") fail("unsupported-compiler-type", `Named compiler type must come from Lean: ${type.id}`);
		return type.id.slice(separator + 1);
	}
	if(type.kind === "apply")
	{
		const arguments_ = type.arguments.map(type => leanType(type, callbacks, hostProjection));
		if(type.constructor === "array" && arguments_.length === 1) return `(_root_.Array ${arguments_[0]})`;
		if(type.constructor === "list" && arguments_.length === 1) return `(_root_.List ${arguments_[0]})`;
		if(type.constructor === "host-null" && arguments_.length === 1 && hostProjection) return `(_root_.${hostProjection.name} ${arguments_[0]})`;
		if(type.constructor === "option" && arguments_.length === 1) return `(_root_.Option ${arguments_[0]})`;
		if(type.constructor === "result" && arguments_.length === 2) return `(_root_.Except ${arguments_[1]} ${arguments_[0]})`;
		if(type.constructor === "tuple" && arguments_.length >= 2) return `(${arguments_.join(" × ")})`;
	}
	fail("unsupported-compiler-type", `Compiler adapters cannot project ${JSON.stringify(type)}`);
};

const compilerHostProjection = (analysis, document) => {
	const contains = (value, predicate) => value && typeof value === "object"
		&& (predicate(value) || Object.values(value).some(child => Array.isArray(child)
			? child.some(item => contains(item, predicate)) : contains(child, predicate)));
	const publicHostNull = value => contains(value, item => item.kind === "apply" && item.constructor === "host-null");
	const metadataHostNull = value => contains(value, item => item.kind === "host-null");
	const required = publicHostNull({ types: document.types, declarations: document.declarations });
	const metadata = analysis.elaboration?.metadata;
	const selected = metadata?.modules.flatMap(module => module.declarations)
		.filter(item => item.selected && item.projection.status === "supported") ?? [];
	if(!required)
	{
		if(metadataHostNull(selected)) fail("compiler-host-null-drift", "Selected compiler metadata contains HostNull absent from the public contract");
		return null;
	}
	if(analysis.bindingIr.origin !== "lean-elaborated" || !metadata)
		fail("compiler-host-null-origin", "HostNull compiler adapters require fresh Lean elaboration");
	const found = new Map();
	const visit = (type, references = new Map(), seen = new Set()) => {
		if(!type || typeof type !== "object") return;
		if(["graph", "owned-graph"].includes(type.kind))
		{
			const graph = new Map(references);
			for(const definition of type.types) graph.set(definition.name, definition);
			visit(type.root, graph, new Set()); return;
		}
		if(type.kind === "reference")
		{
			if(seen.has(type.name)) return;
			const target = references.get(type.name);
			if(!target) fail("compiler-host-null-evidence", `HostNull metadata reference is missing: ${type.name}`);
			visit(target, references, new Set([...seen, type.name])); return;
		}
		if(type.kind === "refinement")
		{ visit(type.base, references, seen); return; }
		if(type.kind === "host-null")
		{
			const key = `${type.nullConstructor}\0${type.valueConstructor}`;
			found.set(key, { nullConstructor: type.nullConstructor, valueConstructor: type.valueConstructor });
			visit(type.element, references, seen); return;
		}
		if(["array", "list", "option"].includes(type.kind))
		{ visit(type.element, references, seen); return; }
		if(["result", "tuple"].includes(type.kind))
		{ type.arguments.forEach(child => visit(child, references, seen)); return; }
		if(type.kind === "alias")
		{ visit(type.target, references, seen); return; }
		if(type.kind === "record")
		{ type.fields.forEach(field => visit(field.type, references, seen)); return; }
		if(type.kind === "variant")
		{ type.cases.forEach(branch => branch.fields.forEach(field => visit(field.type, references, seen))); return; }
		if(type.kind === "callback")
		{ type.parameters.forEach(child => visit(child, references, seen)); visit(type.result, references, seen); }
	};
	for(const item of selected)
	{
		item.projection.parameters.forEach(parameter => visit(parameter.type));
		visit(item.projection.result);
	}
	if(found.size !== 1)
		fail("compiler-host-null-ambiguity", found.size
			? "Distinct Lean HostNull wrappers collapse to one public host-null type"
			: "Public HostNull lacks its compiler-authenticated Lean wrapper");
	const [fact] = found.values();
	const projection = analysis.elaboration.request.hostProjections?.find(item =>
		item.nullConstructor === fact.nullConstructor && item.valueConstructor === fact.valueConstructor);
	if(!projection) fail("compiler-host-null-evidence", "HostNull constructors differ from the authenticated request");
	return Object.freeze(structuredClone(projection));
};

const sourceModule = path => path.replace(/\.lean$/, "").replaceAll("/", ".");
const wrapperIdentifier = id => `export_${sha256(id).slice(0, 20)}`;
const exportSymbol = (component, id) => `lean_bridge_${sha256(`${component}\0${id}`).slice(0, 24)}`;

const validateParameter = (parameter, path) => {
	exactKeys(parameter, ["name", "leanType"], path);
	if(typeof parameter.name !== "string" || !/^[A-Za-z_][A-Za-z0-9_']*$/.test(parameter.name)) fail("invalid-compiler-adapter-plan", `${path} has an invalid name`);
	if(typeof parameter.leanType !== "string" || parameter.leanType === "") fail("invalid-compiler-adapter-plan", `${path} has no Lean type`);
};

const validateErasedProofs = (value, runtimeArity) => {
	if(!Array.isArray(value) || !value.length || value.length > 1024)
		fail("invalid-compiler-adapter-plan", "Compiler erased proofs must be a nonempty bounded array");
	const sourceArity = runtimeArity + value.length;
	let previous = -1;
	for(const proof of value)
	{
		exactKeys(proof, ["sourceIndex", "name", "proposition", "witness"], "compiler erased proof");
		if(!Number.isSafeInteger(proof.sourceIndex) || proof.sourceIndex <= previous
			|| proof.sourceIndex >= sourceArity
			|| typeof proof.name !== "string" || !proof.name.length
			|| typeof proof.proposition !== "string" || !proof.proposition.length
			|| proof.witness !== "True.intro")
			fail("invalid-compiler-adapter-plan", "Compiler erased proof metadata is invalid");
		previous = proof.sourceIndex;
	}
};

const validateRefinement = (value, path, leanType, depth = 0, produced = false, budget = { nodes: 0 }, dependent = false) => {
	if(++budget.nodes > 4096) fail("invalid-compiler-adapter-plan", `${path} exceeds the refinement node budget`);
	if(value === null) return;
	if(!value || typeof value !== "object" || depth > 32) fail("invalid-compiler-adapter-plan", `${path} has an invalid refinement tree`);
	if(["array", "list", "option", "tuple", "result"].includes(value.kind))
	{
		exactKeys(value, ["kind", "arguments"], path);
		if(!Array.isArray(value.arguments) || value.arguments.length !== (["tuple", "result"].includes(value.kind) ? 2 : 1))
			fail("invalid-compiler-adapter-plan", `${path} has invalid refinement arguments`);
		value.arguments.forEach(child => validateRefinement(child, path, undefined, depth + 1, produced, budget));
		return;
	}
	if(["record", "variant"].includes(value.kind))
	{
		const variant = value.kind === "variant";
		exactKeys(value, ["kind", "name", variant ? "cases" : "fields"], path);
		if(typeof value.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(value.name))
			fail("invalid-compiler-adapter-plan", `${path} must name its copied definition`);
		const fields = members => {
			if(!Array.isArray(members) || members.length > 1024) fail("invalid-compiler-adapter-plan", `${path} has invalid fields`);
			for(const member of members)
			{
				exactKeys(member, ["name", "refinement"], path);
				if(typeof member.name !== "string" || !member.name.length) fail("invalid-compiler-adapter-plan", `${path} has an invalid field name`);
				validateRefinement(member.refinement, path, undefined, depth + 1, produced, budget);
			}
		};
		if(!variant) fields(value.fields);
		else
		{
			if(!Array.isArray(value.cases) || !value.cases.length || value.cases.length > 1024) fail("invalid-compiler-adapter-plan", `${path} has invalid cases`);
			for(const branch of value.cases)
			{
				exactKeys(branch, ["name", "fields"], path);
				if(typeof branch.name !== "string" || !branch.name.length) fail("invalid-compiler-adapter-plan", `${path} has an invalid case name`);
				fields(branch.fields);
			}
		}
		return;
	}
	if(value.kind === "fin")
	{
		exactKeys(value, ["kind", "bound"], path);
		if(typeof value.bound !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(value.bound) || (leanType !== undefined && leanType !== "_root_.Nat"))
			fail("invalid-compiler-adapter-plan", `${path} must be a canonical Fin bound over Nat`);
		return;
	}
	if(value.kind === "fin-field")
	{
		exactKeys(value, ["kind", "field"], path);
		if(!(dependent instanceof Set) || typeof value.field !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(value.field)
			|| !dependent.has(value.field))
			fail("invalid-compiler-adapter-plan", `${path} must name an earlier checked-record Nat field`);
		return;
	}
	if(value.kind === "fin-parameter")
	{
		exactKeys(value, ["kind", "parameter"], path);
		const parameters = dependent?.parameters, dependency = value.parameter;
		if(!Array.isArray(parameters) || !Number.isSafeInteger(dependent?.index)
			|| !Number.isSafeInteger(dependency) || dependency < 0 || dependency >= dependent.index
			|| leanType !== "_root_.Nat" || parameters[dependency]?.leanType !== "_root_.Nat")
			fail("invalid-compiler-adapter-plan", `${path} must name an earlier direct Nat parameter`);
		return;
	}
	if(value.kind === "checked-record" && Object.hasOwn(value, "fields"))
	{
		exactKeys(value, ["kind", "name", "constructor", "fields"], path);
		const invalidConstructor = produced ? value.constructor !== null
			: typeof value.constructor !== "string"
				|| !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(value.constructor);
		if(typeof value.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(value.name)
			|| !Array.isArray(value.fields) || value.fields.length > 1024
			|| invalidConstructor)
			fail("invalid-compiler-adapter-plan", `${path} has an invalid checked-record refinement`);
		const names = new Set();
		for(const field of value.fields)
		{
			exactKeys(field, ["name", "refinement"], path);
			if(typeof field.name !== "string" || !/^[A-Za-z_][A-Za-z0-9_']*$/.test(field.name) || names.has(field.name))
				fail("invalid-compiler-adapter-plan", `${path} has an invalid checked-record field`);
			validateRefinement(field.refinement, `${path}.${field.name}`, undefined, depth + 1, produced, budget, new Set(names));
			names.add(field.name);
		}
		return;
	}
	exactKeys(value, ["kind", "constructor"], path);
	const projected = value.kind === "subtype" && produced && value.constructor === null;
	if(!["subtype", "checked-record"].includes(value.kind) || (value.kind === "checked-record" && produced) || (!projected && (typeof value.constructor !== "string"
		|| !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(value.constructor))))
		fail("invalid-compiler-adapter-plan", `${path} must name a checked Subtype constructor`);
};

const validateRefinements = (value, item) => {
	exactKeys(value, ["parameters", "result"], "compiler export refinements");
	if(!Array.isArray(value.parameters) || value.parameters.length !== item.parameters.length)
		fail("invalid-compiler-adapter-plan", "Compiler refinements must cover the exact runtime signature");
	value.parameters.forEach((refinement, index) => {
		validateRefinement(refinement, `parameter ${index} refinement`
			, item.parameters[index].leanType, 0, false, { nodes: 0 }
			, { parameters: item.parameters, index });
	});
	validateRefinement(value.result, "result refinement", item.leanResultType, 0, true);
};

// An isolated compiler must also refuse labels for unrelated constructors
// and fields that the caller cannot supply. Rich trees already carry the
// selected fields; a direct check uses the matching private record layout.
const validateLabelSites = (labels, refinements, signature, types) => {
	const pending = new Map(labels.map(label => [label.constructor, label.field]));
	const visit = (tree, type) => {
		if(!tree || typeof tree !== "object") return;
		if(tree.kind === "checked-record" && pending.has(tree.constructor))
		{
			const fields = tree.fields ?? types.find(record => record.id === type?.id)?.fields;
			if(!fields?.some(field => field.name === pending.get(tree.constructor)))
				fail("invalid-compiler-adapter-plan", "Rejection must name a public constructor field");
			pending.delete(tree.constructor);
		}
		for(const child of Object.values(tree)) visit(child);
	};
	refinements?.parameters.forEach((tree, index) => visit(tree, signature.parameters[index]));
	if(pending.size) fail("invalid-compiler-adapter-plan", "Rejection requires a selected constructor");
};

/**
 * Validates compiler adapter plan against its closed contract before it enters the isolated component build pipeline.
 *
 * @param plan - Validated plan that defines the allowed operation and targets.
 */
export const validateCompilerAdapterPlan = plan => {
	exactKeys(plan, ["schemaVersion", "component", "componentPlanSha256", "module", "imports", "exports", "privateAbi", "leanSourceSha256", ...(plan.nominalRefinements === undefined ? [] : ["nominalRefinements"])], "compiler adapter plan");
	if(plan.schemaVersion !== 1) fail("invalid-compiler-adapter-plan", "compiler adapter plan version must be 1");
	if(typeof plan.component !== "string" || plan.component === "") fail("invalid-compiler-adapter-plan", "component must be a string");
	for(const value of [plan.componentPlanSha256, plan.leanSourceSha256]) if(typeof value !== "string" || !/^[0-9a-f]{64}$/.test(value)) fail("invalid-compiler-adapter-plan", "compiler adapter hashes must be SHA-256 values");
	if(plan.module !== `LeanBridgeGenerated${sha256(plan.component).slice(0, 16)}`) fail("invalid-compiler-adapter-plan", "generated compiler module name is unsupported");
	if(!Array.isArray(plan.imports) || plan.imports.length === 0 || new Set(plan.imports).size !== plan.imports.length) fail("invalid-compiler-adapter-plan", "imports must be a unique non-empty array");
	if(!Array.isArray(plan.exports) || plan.exports.length === 0) fail("invalid-compiler-adapter-plan", "compiler adapter plan must export declarations");
	const symbols = new Set();
	for(const item of plan.exports)
	{
		exactKeys(item, ["bindingId", "sourceDeclaration", "sourceModule", "wrapper", "symbol", "parameters", "leanResultType", "resultMode", "leanEffect", ...(item.rejections === undefined ? [] : ["rejections"]), ...(item.sourceApplication === undefined ? [] : ["sourceApplication"]), ...(item.refinements === undefined ? [] : ["refinements"]), ...(item.erasedProofs === undefined ? [] : ["erasedProofs"])], "compiler export");
		if(item.sourceApplication !== undefined && (typeof item.sourceApplication !== "string" || !item.sourceApplication.length)) fail("invalid-compiler-adapter-plan", "Specialized exports require a compiler application");
		for(const key of ["bindingId", "sourceDeclaration", "sourceModule", "wrapper", "symbol", "leanResultType"]) if(typeof item[key] !== "string" || item[key] === "") fail("invalid-compiler-adapter-plan", `compiler export ${key} must be a string`);
		if(!/^lean_bridge_[0-9a-f]{24}$/.test(item.symbol) || symbols.has(item.symbol)) fail("invalid-compiler-adapter-plan", "compiler export symbols must be unique generated names");
		symbols.add(item.symbol);
		if(!Array.isArray(item.parameters)) fail("invalid-compiler-adapter-plan", "compiler export parameters must be an array");
		item.parameters.forEach((parameter, index) => validateParameter(parameter, `parameter ${index}`));
		if(item.refinements !== undefined) validateRefinements(item.refinements, item);
		if(item.erasedProofs !== undefined)
			validateErasedProofs(item.erasedProofs, item.parameters.length);
		if(item.rejections !== undefined) assertRejectionLabels(item.rejections);
		if(!new Set(["value", "promise"]).has(item.resultMode)) fail("invalid-compiler-adapter-plan", "compiler adapters currently support value and promise results");
		if(item.leanEffect !== null && !new Set(["IO", "Task"]).has(item.leanEffect)) fail("invalid-compiler-adapter-plan", "compiler adapter effect is unsupported");
		if((item.resultMode === "promise") !== (item.leanEffect !== null)) fail("invalid-compiler-adapter-plan", "promise adapters require IO or Task");
	}
	const callable = [3, componentStructuredCallableAbi].includes(plan.privateAbi.version), copied = [componentCopiedAbi, componentRecordAbi, componentCompoundAbi, componentNominalAbi, componentRecursiveAbi].includes(plan.privateAbi.version);
	if(plan.privateAbi.version === componentStructuredCallableAbi) assertComponentStructuredCallableAbi(plan.privateAbi);
	else if(callable) assertComponentCallableAbi(plan.privateAbi);
	else if(plan.privateAbi.version === componentRecursiveAbi) assertComponentRecursiveAbi(plan.privateAbi);
	else if([componentRecordAbi, componentCompoundAbi, componentNominalAbi].includes(plan.privateAbi.version)) assertComponentRecordAbi(plan.privateAbi);
	else if(copied) assertComponentCopiedAbi(plan.privateAbi);
	else
	{
		exactKeys(plan.privateAbi, ["version", "dispatch", "exports"], "private ABI");
		if(plan.privateAbi.version !== 2 || plan.privateAbi.dispatch !== "scalar-frame-v2") fail("invalid-compiler-adapter-plan", "private ABI must use scalar frame 2, callable frame 3 or copied frame 4");
	}
	if(plan.nominalRefinements !== undefined)
	{
		if(![componentRecursiveAbi, componentStructuredCallableAbi].includes(plan.privateAbi.version) || !Array.isArray(plan.nominalRefinements) || !plan.nominalRefinements.length)
			fail("invalid-compiler-adapter-plan", "Nominal refinements require copied graph carriers");
		let previous = "";
		for(const entry of plan.nominalRefinements)
		{
			exactKeys(entry, ["id", "refinement"], "nominal refinement");
			const definition = plan.privateAbi.types.find(type => type.id === entry.id);
			if(!definition || entry.id <= previous) fail("invalid-compiler-adapter-plan", "Nominal refinement identities must be declared, unique and sorted");
			try
			{ if(nominalRefinement(definition, entry.refinement) === null) throw new TypeError("Missing nominal refinement"); }
			catch(error)
			{ fail("invalid-compiler-adapter-plan", error.message); }
			previous = entry.id;
		}
	}
	if(plan.privateAbi.version === componentStructuredCallableAbi && canonicalJson(plan.nominalRefinements ?? []) !== canonicalJson(plan.privateAbi.nominalRefinements ?? []))
		fail("invalid-compiler-adapter-plan", "Callable nominal refinements must match their private descriptor");
	if(!Array.isArray(plan.privateAbi.exports) || plan.privateAbi.exports.length !== plan.exports.length) fail("invalid-compiler-adapter-plan", "private ABI must cover every generated export");
	const types = componentRefinementDefinitions(plan.privateAbi.types ?? plan.privateAbi.records ?? []);
	const structuredRefinements = plan.privateAbi.version === componentStructuredCallableAbi
		? componentStructuredRuntimeRefinements(plan.privateAbi) : null;
	for(const [index, item] of plan.privateAbi.exports.entries())
	{
		exactKeys(item, ["bindingId", "symbol", "parameters", "result", "resultMode"], `private ABI export ${index}`);
		if(item.bindingId !== plan.exports[index].bindingId || item.symbol !== plan.exports[index].symbol || item.resultMode !== plan.exports[index].resultMode)
		{
			fail("invalid-compiler-adapter-plan", "private ABI export order and identities must match generated exports");
		}
		if(!Array.isArray(item.parameters) || item.result === null || typeof item.result !== "object") fail("invalid-compiler-adapter-plan", "private ABI type shapes are incomplete");
		const refinements = plan.exports[index].refinements;
		if(refinements)
		{
			const runtime = structuredRefinements ? structuredRefinements(item, refinements) : refinements;
			if(runtime && [...runtime.parameters, runtime.result].some(tree => hasComponentNominalRefinements(tree))
				&& plan.privateAbi.version !== componentRecursiveAbi)
				fail("invalid-compiler-adapter-plan", "Per-use nominal refinements require copied graph carriers");
			try
			{
				declarationRefinements({
					parameters: item.parameters.map(type => ({ type }))
					, result: { type: item.result }
				}, refinements, types);
			}
			catch(error)
			{ fail("invalid-compiler-adapter-plan", error.message); }
		}
		const labels = plan.exports[index].rejections;
		if(labels) validateLabelSites(labels, refinements, item, types);
		if(!callable && !copied) assertComponentSignature(item);
	}
	return true;
};

const renderLeanSource = ({ imports, exports, module, privateAbi, nominalRefinements, hostProjection }) => {
	const renderType = (type, callbacks = new Map()) => leanType(type, callbacks, hostProjection);
	const lines = [
		...imports.map(module => `import ${module}`)
		, ""
		, `namespace ${module}`
		, ""
	];
	if(privateAbi.version === componentStructuredCallableAbi)
	{
		lines.push(...componentStructuredCallableLeanSource(privateAbi, exports, { hostProjection }), `end ${module}`, "");
		return lines.join("\n");
	}
	if([componentRecordAbi, componentCompoundAbi, componentNominalAbi, componentRecursiveAbi].includes(privateAbi.version))
	{
		const generate = privateAbi.version === componentRecursiveAbi ? componentRecursiveLeanSource : componentRecordLeanSource;
		lines.push(...generate(privateAbi, exports, renderType, nominalRefinements, { hostProjection }), `end ${module}`, "");
		return lines.join("\n");
	}
	if(privateAbi.version === 3) lines.push(...componentCallableLeanPrelude(privateAbi, renderType));
	for(const item of exports)
	{
		const signature = privateAbi.exports.find(signature => signature.bindingId === item.bindingId);
		const callback = privateAbi.callbacks?.find(type => type.id === signature.result.id);
		const parameters = item.parameters.map(parameter => `(${parameter.name} : ${parameter.leanType})`).join(" ");
		// A dependent Fin is checked by the complete declaration wrapper because its
		// bound is another live argument; it cannot have a truthful unary validator.
		for(const [index, refinement] of (item.refinements?.parameters ?? []).entries())
			if(refinement && refinement.kind !== "fin-parameter")
			{
				lines.push(`@[export ${item.symbol}_refinement_${index}]`);
				lines.push(`def ${item.wrapper}_refinement_${index} (value : ${item.parameters[index].leanType}) : _root_.UInt8 :=`);
				lines.push(`  match ${componentRefinementConversion(refinement, "value")} with`);
				lines.push("  | .some _ => 1", "  | .none => 0", "");
			}
		const refined = componentRefinedCall(item, item.parameters.map(parameter => parameter.name));
		const body = componentRefinementGuards(refined.guards, refined.call, `panic! "Lean Bridge rejected an invalid refined value"`);
		lines.push(`@[export ${item.symbol}_lean]`);
		lines.push(`def ${item.wrapper} ${parameters === "" ? "(_bridgeUnit : _root_.Unit)" : parameters} : ${callback ? `ClosureCarry${callback.key}` : item.leanEffect === null ? item.leanResultType : `_root_.${item.leanEffect} ${item.leanResultType}`} :=`);
		lines.push(`  ${callback ? "⟨" : ""}${body}${callback ? "⟩" : ""}`);
		lines.push("");
	}
	lines.push(`end ${module}`, "");
	return lines.join("\n");
};

/**
 * Generates compiler adapters from validated semantic input without introducing behavior outside the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to generate compiler adapters.
 * @param root0.analysis - Completed project analysis containing source identities, diagnostics, export evidence, and proposed Binding IR.
 * @param root0.componentPlan - Validated component plan defining exports, targets, and generated adapter requirements.
 */
export const generateCompilerAdapters = ({ analysis, componentPlan }) => {
	if(!["statically-inferred", "lean-elaborated"].includes(analysis.bindingIr?.origin)) fail("compiler-adapter-ir-origin", "Generated compiler adapters require source or freshly elaborated Binding IR");
	if(componentPlan?.document?.bindingIr?.semanticSha256 !== analysis.bindingIr.semanticSha256) fail("compiler-adapter-plan-drift", "Component plan and Binding IR identities differ");
	const candidates = new Map(analysis.exportCandidates.map(item => [item.declaration, item]));
	const document = analysis.bindingIr.document;
	const hostProjection = compilerHostProjection(analysis, document);
	const privateAbi = createComponentPrivateAbi(document), callbacks = privateAbi.callbacks ?? [];
	const nominalRefinements = nominalRefinementEntries(document.types);
	const subtypeRefinements = document.declarations.flatMap(declaration => {
		const value = declaration.source.extensions["lean-lang.org/refinements"];
		return value === undefined ? [] : [...value.parameters, value.result].filter(refinement => refinement?.kind === "subtype");
	});
	if(document.declarations.some(declaration => [...declaration.source.extensions["lean-lang.org/refinements"]?.parameters ?? []].some(refinement => refinement?.kind === "checked-record")) && privateAbi.version !== componentRecursiveAbi)
		fail("unsupported-checked-record", `Checked records require the recursive copied graph ABI, not private ABI ${privateAbi.version}`);
	if(subtypeRefinements.length && ![2, 3, componentCopiedAbi, componentRecordAbi, componentCompoundAbi, componentNominalAbi, componentRecursiveAbi, componentStructuredCallableAbi].includes(privateAbi.version))
		fail("unsupported-subtype-refinement", `Checked Subtype constructors do not support private ABI ${privateAbi.version}`);
	if(callbacks.length && analysis.bindingIr.origin !== "lean-elaborated") fail("compiler-adapter-ir-origin", "Callable adapters require freshly elaborated Binding IR");
	if([componentCopiedAbi, componentRecordAbi, componentCompoundAbi, componentNominalAbi, componentRecursiveAbi].includes(privateAbi.version) && analysis.bindingIr.origin !== "lean-elaborated") fail("compiler-adapter-ir-origin", "Copied adapters require freshly elaborated Binding IR");
	const callbackTypes = new Map(callbacks.map(type => [type.id, type]));
	const exports = analysis.bindingIr.document.declarations.map(declaration => {
    if(privateAbi.version === 2) assertComponentSignature(declaration);
    if(declaration.kind !== "function" || declaration.owner !== null || declaration.receiver !== null) fail("unsupported-compiler-declaration", `Compiler adapter cannot emit ${declaration.id}`);
    const sourceDeclaration = declaration.source.declaration;
    const specialization = declaration.source.extensions["lean-lang.org/specialization"];
    const candidate = candidates.get(specialization?.name ?? sourceDeclaration);
    if(candidate?.status !== "exportable") fail("compiler-source-declaration-missing", `No exportable Lean source declaration matches ${sourceDeclaration}`);
    if(specialization)
    {
      const checked = analysis.elaboration?.metadata.modules.flatMap(module => module.declarations).find(item => item.identity === specialization.name);
      if(analysis.bindingIr.origin !== "lean-elaborated" || !checked?.specialization
        || checked.projection.status !== "supported" || !checked.selected
        || specialization.declaration !== sourceDeclaration
        || canonicalJson(specialization) !== canonicalJson({ name: checked.identity, ...checked.specialization }))
        fail("compiler-specialization-drift", "Specialization lacks its matching compiler-owned application");
    }
    const effect = declaration.source.extensions["lean-lang.org/effect"] ?? null;
    const refinements = declaration.source.extensions["lean-lang.org/refinements"];
    const rejections = declaration.source.extensions["lean-lang.org/rejections"];
    const erasedProofs = declaration.source.extensions["lean-lang.org/erased-proofs"]?.parameters;
    const item = Object.freeze({
      bindingId: declaration.id
      , sourceDeclaration
      , ...(specialization ? { sourceApplication: specialization.application } : {})
      , sourceModule: candidate.sourceModule ?? sourceModule(candidate.path)
      , wrapper: wrapperIdentifier(declaration.id)
      , symbol: exportSymbol(analysis.bindingIr.document.component.id, declaration.id)
      , parameters: Object.freeze(declaration.parameters.map(parameter => Object.freeze({ name: parameter.name, leanType: leanType(parameter.type, callbackTypes, hostProjection) })))
      , leanResultType: leanType(declaration.result.type, callbackTypes, hostProjection)
      , ...(refinements === undefined ? {} : { refinements: structuredClone(refinements) })
      , ...(rejections === undefined ? {} : { rejections: structuredClone(rejections) })
      , ...(erasedProofs === undefined ? {} : { erasedProofs: structuredClone(erasedProofs) })
      , resultMode: declaration.resultMode
      , leanEffect: effect
    });
    return item;
	});
	const imports = Object.freeze([...new Set(exports.map(item => item.sourceModule))].sort());
	const module = `LeanBridgeGenerated${sha256(analysis.bindingIr.document.component.id).slice(0, 16)}`;
	const leanSource = renderLeanSource({ imports, exports, module, privateAbi, nominalRefinements, hostProjection });
	const plan = Object.freeze({
		schemaVersion: 1
		, component: analysis.bindingIr.document.component.id
		, componentPlanSha256: componentPlan.sha256
		, module
		, imports
		, exports: Object.freeze(exports)
		, privateAbi
		, ...(nominalRefinements.length ? { nominalRefinements } : {})
		, leanSourceSha256: sha256(leanSource)
	});
	validateCompilerAdapterPlan(plan);
	return Object.freeze({
		plan
		, files: Object.freeze({
			"LeanBridgeGenerated.lean": leanSource
			, "compiler-adapters.json": canonicalJson(plan)
			, "private-abi.json": canonicalJson(privateAbi)
		})
	});
};

/**
 * Loads compiler adapter plan, verifies its structure and identity, and returns it to the isolated component build pipeline.
 *
 * @param path - Logical or filesystem path used to locate the input and anchor precise validation diagnostics.
 */
export const readCompilerAdapterPlan = async path => {
	const plan = JSON.parse(await readFile(path, "utf8"));
	validateCompilerAdapterPlan(plan);
	return plan;
};

/**
 * Writes compiler adapters in deterministic form with the metadata required by the isolated component build pipeline.
 *
 * @param root0 - Named inputs and dependency overrides used to write compiler adapters.
 * @param root0.outputRoot - Filesystem root containing the output.
 * @param root0.analysis - Completed project analysis containing source identities, diagnostics, export evidence, and proposed Binding IR.
 * @param root0.componentPlan - Validated component plan defining exports, targets, and generated adapter requirements.
 */
export const writeCompilerAdapters = async ({ outputRoot, analysis, componentPlan }) => {
	const output = resolve(outputRoot);
	try
	{
		await stat(output);
		fail("compiler-adapter-output-exists", `Compiler adapter output already exists: ${output}`);
	} catch(error)
	{
		if(error instanceof CompilerAdapterError) throw error;
		if(error.code !== "ENOENT") throw error;
	}
	await mkdir(dirname(output), { recursive: true });
	const staging = await mkdtemp(join(dirname(output), ".lean-bridge-adapters-"));
	try
	{
		const generated = generateCompilerAdapters({ analysis, componentPlan });
		for(const [path, contents] of Object.entries(generated.files).sort(([left], [right]) => left.localeCompare(right)))
		{
			await writeFile(join(staging, path), contents);
		}
		await rename(staging, output);
		return Object.freeze({
			output
			, component: generated.plan.component
			, componentPlanSha256: generated.plan.componentPlanSha256
			, leanSourceSha256: generated.plan.leanSourceSha256
			, files: Object.freeze(Object.keys(generated.files).sort())
		});
	} catch(error)
	{
		await rm(staging, { recursive: true, force: true });
		throw error;
	}
};
