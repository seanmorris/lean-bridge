/**
 * Reconcile a reviewed copied-value or synchronous copied-payload callable contract
 * with fresh compiler-owned facts.
 * Review documents select declarations, never native layouts or proof evidence.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { reviewedParameterSource } from "../binding-ir/public-parameters.mjs";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { hashBindingIr, parseBindingIr } from "../binding-ir/canonical.mjs";
import { compilerExportSelection, validateExportConfiguration } from "./export-configuration.mjs";
import { createMetadataRequest } from "./elaborated-metadata.mjs";
import { assertReviewedRefinements, assertReviewedFinCallback, assertReviewedFinNominal } from "./reviewed-refinements.mjs";
import { reviewedSubtypeContracts } from "./reviewed-subtypes.mjs";
import { callbackSemanticSignature } from "./callback-signature.mjs";
import { assertReviewedInstantiation, instantiationKey } from "./reviewed-instantiation.mjs";
import { callbackSubtypeDirection } from "../abi/refinements.mjs";

export const claimSelectionKey = "lean-lang.org/claim-selection";

/**
 * A reviewed API selects named claims and pins their evidence. It cannot
 * supply a theorem statement, substitute a proof, or opt out of rechecking.
 *
 * @param document - Reviewed declarations.
 * @param contracts - Compiler decisions already selected by the review.
 */
export function reviewedClaimContracts(document, contracts)
{
	if(!document.declarations.some(item => Object.hasOwn(item.source.extensions, claimSelectionKey)))
		return contracts && Object.keys(contracts).length ? contracts : undefined;
	const entries = new Map(Object.entries(contracts ?? {}));
	for(const item of document.declarations)
	{
		const claims = item.source.extensions[claimSelectionKey];
		if(claims === undefined) continue;
		const name = exportName(item);
		if(!Array.isArray(claims) || claims.some(c => !c?.evidenceSha256))
			unsupported("Reviewed theorem selections require evidenceSha256", { name });
		entries.set(name, { ...entries.get(name), claims });
	}
	if(!entries.size) return undefined;
	const configuration = { schemaVersion: 1, contracts: Object.fromEntries(entries) };
	validateExportConfiguration(configuration);
	return compilerExportSelection(configuration).contracts;
}

const same = (left, right) => canonicalJson(left) === canonicalJson(right);
const fail = (code, message, details = {}) => { throw Object.assign(new Error(message), { code, details }); };
const unsupported = (message, details) => fail("reviewed-ir-build-unsupported", message, details);
const mismatch = (message, details) => fail("reviewed-ir-source-mismatch", message, details);
const leanName = value => typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/.test(value);
const ordered = values => values.toSorted();
const callbackFailure = { mode: "declared", errors: ["error:native-callback"], unexpected: "poison-runtime" };
const pureFailure = { mode: "none", errors: [], unexpected: "poison-runtime" };

/**
 * Modules authorize compilation roots; the review owns all export decisions.
 *
 * @param configuration - Validated shared export configuration.
 */
export const assertReviewedSourceConfiguration = configuration => {
	if(["exports", "resources", "ownedAggregates", "arities", "specializations", "contracts"].some(key => configuration[key] !== undefined))
		fail("export-configuration-reviewed-ir", "Keep export decisions in the reviewed Binding IR; modules may select its Lean source roots");
};

const specializationKey = "lean-lang.org/specialization";
const erasedProofsKey = "lean-lang.org/erased-proofs";
// The compiler's application text is compared with a fresh compilation, never executed from the review.
const applicationText = value => typeof value === "string" && value.length > 0 && value.length <= 4096 && ![...value].some(character => character.codePointAt(0) < 32 || character.codePointAt(0) === 127);

const checkErasedProofs = (item, value) => {
	if(value === null || typeof value !== "object" || Array.isArray(value)
		|| !same(Object.keys(value), ["parameters"])) return false;
	const parameters = value?.parameters;
	if(!Array.isArray(parameters) || !parameters.length || parameters.length > 1024) return false;
	const sourceArity = item.parameters.length + parameters.length;
	let previous = -1;
	for(const proof of parameters)
	{
		if(proof === null || typeof proof !== "object" || Array.isArray(proof)
			|| !same(Object.keys(proof).sort(), ["name", "proposition", "sourceIndex", "witness"])
			|| !Number.isSafeInteger(proof.sourceIndex) || proof.sourceIndex <= previous
			|| proof.sourceIndex >= sourceArity || typeof proof.name !== "string" || !proof.name.length
			|| typeof proof.proposition !== "string" || !proof.proposition.length
			|| proof.witness !== "True.intro") return false;
		previous = proof.sourceIndex;
	}
	return true;
};

/**
 * Admit one closed specialization decision on a reviewed declaration.
 *
 * @param item - Reviewed declaration carrying the decision.
 * @param value - Its lean-lang.org/specialization extension.
 */
const checkSpecialization = (item, value) => {
	const path = `${item.id}.source.extensions.${specializationKey}`;
	if(value === null || typeof value !== "object" || Array.isArray(value)
		|| !same(Object.keys(value).sort(), ["application", "declaration", "name", "types"])
		|| value.declaration !== item.source.declaration || item.id !== `lean:${value.name}` || !applicationText(value.application))
		unsupported(`Reviewed builds do not support this decision: ${path}`, { path });
};

/**
 * Reuse the export configuration's name, uniqueness, count and closed type-name rules.
 *
 * @param document - Reviewed declarations, already checked one by one.
 */
const reviewedSpecializations = document => {
	const values = document.declarations.map(item => item.source.extensions[specializationKey]).filter(Boolean)
		.map(({ name, declaration, types }) => ({ name, declaration, types }));
	if(!values.length) return [];
	try
	{ validateExportConfiguration({ schemaVersion: 1, exports: document.declarations.map(exportName), specializations: values }); }
	catch(error)
	{ unsupported(`Reviewed specialization decisions are invalid: ${error.message}`, { path: `declarations.source.extensions.${specializationKey}` }); }
	// A specialization of a reviewed export would name a declaration the compiler never elaborates generically.
	if(values.some(value => document.declarations.some(item => item.id === `lean:${value.declaration}`)))
		unsupported("Reviewed specializations must refer to generic source declarations, not other exports", { path: `declarations.source.extensions.${specializationKey}` });
	return values.toSorted((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
};
const exportName = item => item.source.extensions[specializationKey]?.name ?? item.source.declaration;

const checkReview = document => {
	const reject = (condition, path) => {
		if(condition) unsupported(`Reviewed builds do not support this decision: ${path}`, { path });
	};
	for(const field of ["capabilities", "assurance"]) reject(document[field].length, field);
	const callbacks = new Map(document.types.filter(type => type.kind === "callback").map(type => [type.id, type]));
	const definitions = new Map(document.types.map(type => [type.id, type]));
	const isCallback = type => type.kind === "named" && callbacks.has(type.id);
	const isResource = type => type.kind === "named" && definitions.get(type.id)?.kind === "resource";
	reject(!same(document.errors.map(({ documentation, ...error }) => { void documentation; return error; }), callbacks.size ? [{
		id: "error:native-callback", name: "NativeCallbackFailure"
		, category: "boundary", payload: null
	}] : []), "errors");
	for(const producer of document.producers) reject(Object.keys(producer.extensions).length, `producers.${producer.id}.extensions`);
	const source = (item, callbackName, declaration = false) => {
		// A specialized export keeps its generic source declaration and is named by its reviewed decision.
		const specialization = declaration ? item.source.extensions[specializationKey] : undefined;
		reject(callbackName ? item.id !== `bridge:${callbackName}` || item.source.declaration !== callbackName || item.name !== callbackName
			: !leanName(item.source.declaration) || item.id !== `lean:${specialization?.name ?? item.source.declaration}`, `${item.id}.source.declaration`);
		if(specialization !== undefined) checkSpecialization(item, specialization);
		// Aliases, records and variants carry their bounds on the definition, as compiled metadata does.
		const refinementKey = declaration || item.kind === "callback" ? "lean-lang.org/refinements" : ["alias", "record", "variant"].includes(item.kind) ? "lean-lang.org/nominal-refinements" : null;
		// A record may restate its compiler-owned instantiation; it never selects a compilation.
		const record = !declaration && item.kind === "record";
		const allowed = [
			refinementKey
			, declaration ? specializationKey : record ? instantiationKey : null
			, declaration ? claimSelectionKey : null
			, declaration || record ? erasedProofsKey : null
		];
		reject(Object.keys(item.source.extensions).some(key => !allowed.includes(key)), `${item.id}.source.extensions`);
		if(declaration && Object.hasOwn(item.source.extensions, erasedProofsKey))
			reject(!checkErasedProofs(item, item.source.extensions[erasedProofsKey])
				, `${item.id}.source.extensions.${erasedProofsKey}`);
		if(refinementKey !== null && Object.hasOwn(item.source.extensions, refinementKey))
		{
			try
			{
				if(declaration) assertReviewedRefinements(
					item, item.source.extensions[refinementKey], document.types
				);
				else if(item.kind === "callback")
					assertReviewedFinCallback(item, document.types);
				else assertReviewedFinNominal(
					item, item.source.extensions[refinementKey]
				);
			}
			catch
			{ unsupported("Reviewed refinement decisions must match their transport signature", { path: `${item.id}.source.extensions.${refinementKey}` }); }
		}
		reject(item.assurance.length, `${item.id}.assurance`);
	};
	const type = (value, path, copied = true) => {
		reject(copied && (isCallback(value) || isResource(value)), path);
		if(value.kind === "primitive" || value.kind === "named") return;
		const arity = { array: 1, "host-null": 1, list: 1, option: 1, result: 2, tuple: 2 }[value.constructor];
		reject(value.kind !== "apply" || !arity || value.arguments.length !== arity, path);
		value.arguments.forEach((argument, index) => type(argument, `${path}.arguments[${index}]`));
	};
	const site = (value, path, result = false) => {
		const identity = isCallback(value.type) || isResource(value.type);
		reject(value.ownership !== (identity ? result ? "lease" : "borrow" : "copy")
			|| !same(value.lifetime, identity ? { scope: result ? "explicit" : "call", anchor: null } : null), path);
		if(isCallback(value.type))
		{
			const definition = callbacks.get(value.type.id), refinement = definition.source.extensions["lean-lang.org/refinements"];
			if(refinement !== undefined)
			{
				const direction = callbackSubtypeDirection({
					parameters: definition.callable.parameters.map(parameter => parameter.type)
					, result: definition.callable.result.type
				}, refinement, document.types);
				reject(direction !== null && direction !== (result ? "closure" : "host"), `${path}.type`);
			}
		}
		type(value.type, `${path}.type`, false);
	};
	const parameter = (value, path, optional = false) => {
		reject((!optional && (value.optional || value.default !== null)) || value.mutability !== "immutable", path);
		site(value, path);
	};
	for(const definition of document.types)
	{
		if(definition.kind === "callback")
		{
			const callable = definition.callable;
			// Match compiler identity exactly: an authored bound is part of the callback, not a selection hint.
			const signature = { ...callbackSemanticSignature(callable)
				, ...(Object.hasOwn(definition.source.extensions, "lean-lang.org/refinements")
					? { refinements: definition.source.extensions["lean-lang.org/refinements"] } : {}) };
			const name = `Callback${sha256(canonicalJson(signature)).slice(0, 20)}`;
			source(definition, name);
			reject(definition.representation !== "identity" || definition.mutability !== "immutable"
				|| definition.typeParameters.length || definition.fields.length || definition.target !== null
				|| definition.resource !== null || definition.cases.length || definition.host !== null, definition.id);
			reject(callable.invocation !== "many" || callable.reentry !== "same-agent" || callable.selfDisposal !== "defer"
				|| callable.resultMode !== "value" || !same(callable.effects.toSorted(), ["fails", "host-call"])
				|| !same(callable.failure, callbackFailure) || !callable.parameters.length || callable.parameters.length > 16, `${definition.id}.callable`);
			for(const [index, value] of callable.parameters.entries())
			{
				reject(isCallback(value.type), `${definition.id}.parameters[${index}].type`);
				parameter(value, `${definition.id}.parameters[${index}]`);
			}
			reject(isCallback(callable.result.type), `${definition.id}.result.type`);
			site(callable.result, `${definition.id}.result`, true);
			continue;
		}
		source(definition);
		if(definition.kind === "resource")
		{
			const policy = { kindId: `resource:${definition.source.declaration}`
				, disposal: "required"
				, fallback: "queued-finalizer"
				, cycles: "explicit-cut" };
			reject(definition.representation !== "identity" || definition.mutability !== "read"
				|| definition.typeParameters.length || definition.target !== null || definition.fields.length || definition.cases.length
				|| definition.callable !== null || definition.host !== null || !same(definition.resource, policy), definition.id);
			continue;
		}
		if(definition.kind === "alias")
		{
			reject(definition.representation !== "copied" || definition.mutability !== "immutable"
				|| definition.typeParameters.length || definition.target === null || definition.fields.length || definition.cases.length
				|| definition.resource !== null || definition.callable !== null || definition.host !== null, definition.id);
			type(definition.target, `${definition.id}.target`);
			continue;
		}
		reject(!["record", "variant"].includes(definition.kind) || definition.representation !== "copied" || definition.mutability !== "immutable"
			|| definition.typeParameters.length || definition.target !== null || definition.resource !== null
			|| definition.callable !== null || definition.host !== null
			|| (definition.kind === "record" ? definition.cases.length : definition.fields.length), definition.id);
		const fields = definition.kind === "record" ? definition.fields : definition.cases.flatMap(item => item.fields);
		for(const field of fields)
		{
			reject(field.mutability !== "immutable", `${definition.id}.${field.name}.mutability`);
			type(field.type, `${definition.id}.${field.name}.type`);
		}
		if(Object.hasOwn(definition.source.extensions, instantiationKey))
		{
			try
			{ assertReviewedInstantiation(definition, definition.source.extensions[instantiationKey], definitions); }
			catch(error)
			{ unsupported(`Reviewed generic record instantiations are invalid: ${error.message}`, { path: error.path }); }
		}
		// A checked record names its erased proof fields once; the payload stays the record's fields.
		if(Object.hasOwn(definition.source.extensions, erasedProofsKey))
		{
			const erased = definition.source.extensions[erasedProofsKey];
			reject(!erased || typeof erased !== "object" || Array.isArray(erased) || Object.keys(erased).join() !== "fields"
				|| !Array.isArray(erased.fields) || !erased.fields.length || erased.fields.length > 1024 || new Set(erased.fields).size !== erased.fields.length
				|| erased.fields.some(name => typeof name !== "string" || !/^[A-Za-z_][A-Za-z0-9_']*$/.test(name) || definition.fields.some(field => field.name === name))
			, `${definition.id}.source.extensions.${erasedProofsKey}`);
		}
	}
	// Every checked-record input occurrence names its constructor. Results name no constructor,
	// but a nested or field-refined result retains its payload tree so generated mirrors can erase it.
	const checkedRecordCoverage = (type, tree, produced, depth = 0, seen = new Set()) => {
		if(type?.kind === "apply")
		{
			const children = tree?.arguments ?? type.arguments.map(() => null);
			if(tree !== null && tree !== undefined && (!Array.isArray(children) || children.length !== type.arguments.length)) return false;
			return type.arguments.every((child, index) => checkedRecordCoverage(child, children[index], produced, depth + 1, seen));
		}
		if(type?.kind !== "named") return true;
		if(seen.has(type.id))
		{
			const recursive = definitions.get(type.id);
			const checked = Object.hasOwn(recursive?.source.extensions ?? {}, erasedProofsKey);
			// A null recursive back-edge inherits the already reviewed checked-record
			// selection. Repeating a second selection at the back-edge would make the
			// finite review ambiguous and is deliberately rejected.
			return !checked || tree === null || tree === undefined;
		}
		const definition = definitions.get(type.id);
		if(!definition) return false;
		const inner = new Set([...seen, type.id]);
		if(definition.kind === "alias") return checkedRecordCoverage(definition.target, tree, produced, depth, inner);
		const erased = Object.hasOwn(definition.source.extensions, erasedProofsKey);
		if(erased)
		{
			const generic = Object.hasOwn(definition.source.extensions, instantiationKey);
			if(generic && depth !== 0) return false;
			if(tree === null || tree === undefined) return produced && depth === 0;
			if(tree.kind !== "checked-record" || (produced ? tree.constructor !== null : typeof tree.constructor !== "string")) return false;
			if(!Object.hasOwn(tree, "fields")) return !produced && depth === 0
				&& definition.source.extensions["lean-lang.org/nominal-refinements"] === undefined;
			if(tree.name !== definition.source.declaration || !Array.isArray(tree.fields) || tree.fields.length !== definition.fields.length) return false;
			return definition.fields.every((field, index) => tree.fields[index]?.name === field.name
				&& checkedRecordCoverage(field.type, tree.fields[index].refinement, produced, depth + 1, inner));
		}
		if(definition.kind === "record")
		{
			const fields = tree?.kind === "record" ? tree.fields : definition.fields.map(() => null);
			return definition.fields.every((field, index) => checkedRecordCoverage(field.type, fields[index]?.refinement ?? null, produced, depth + 1, inner));
		}
		if(definition.kind === "variant")
		{
			const cases = tree?.kind === "variant" ? tree.cases : definition.cases.map(branch => ({ fields: branch.fields.map(() => null) }));
			return definition.cases.every((branch, index) => branch.fields.every((field, position) =>
				checkedRecordCoverage(field.type, cases[index]?.fields[position]?.refinement ?? null, produced, depth + 1, inner)));
		}
		return true;
	};
	for(const declaration of document.declarations)
	{
		const refinements = declaration.source.extensions["lean-lang.org/refinements"];
		for(const [index, value] of declaration.parameters.entries())
			reject(!checkedRecordCoverage(value.type, refinements?.parameters?.[index] ?? null, false), `${declaration.id}.parameters[${index}]`);
		reject(!checkedRecordCoverage(declaration.result.type, refinements?.result ?? null, true), `${declaration.id}.result`);
	}
	for(const declaration of document.declarations)
	{
		source(declaration, undefined, true);
		const hasCallback = declaration.parameters.some(parameter => isCallback(parameter.type));
		reject(declaration.kind !== "function" || declaration.owner !== null || declaration.receiver !== null
			|| declaration.typeParameters.length || !same(declaration.effects.toSorted(), hasCallback ? ["fails", "host-call"] : []) || declaration.capabilities.length
			|| declaration.mutability !== "immutable" || declaration.resultMode !== "value"
			|| !same(declaration.failure, hasCallback ? callbackFailure : pureFailure), declaration.id);
		for(const [index, value] of declaration.parameters.entries()) parameter(value, `${declaration.id}.parameters[${index}]`, true);
		site(declaration.result, `${declaration.id}.result`, true);
	}
	reviewedSpecializations(document);
	try
	{ reviewedSubtypeContracts(document); }
	catch(error)
	{ unsupported(`Reviewed Subtype constructor decisions are invalid: ${error.message}`, { path: "declarations.source.extensions.lean-lang.org/refinements" }); }
	return document;
};

/**
 * Recheck the retained raw document, including its exact file identity.
 *
 * @param review - Versioned reviewed-source input retained in the receipt.
 */
export const validateReviewedSourceIdentity = review => {
	if(!review || !same(Object.keys(review).sort(), ["path", "schemaVersion", "semanticSha256", "source", "sourceSha256"])
		|| review.schemaVersion !== 1 || typeof review.source !== "string" || typeof review.path !== "string"
		|| !review.path.endsWith(".binding-ir.json") || review.path.includes("\\")
		|| review.path.split("/").some(part => ["", ".", ".."].includes(part)) || sha256(review.source) !== review.sourceSha256)
		mismatch("Invalid reviewed-source input identity");
};

/**
 * Validate a v3 review. Owned aggregates still require their separate v4 schema.
 *
 * @param review - Versioned reviewed-source input retained in the receipt.
 */
export const validateReviewedSource = review => {
	validateReviewedSourceIdentity(review);
	const document = parseBindingIr(review.source);
	if(hashBindingIr(document) !== review.semanticSha256) mismatch("Reviewed contract digest differs from its retained source");
	return checkReview(document);
};

/**
 * Derive the compiler selection from reviewed signatures. A returned callable
 * fixes the outer export's arity; the compiler still verifies both signatures.
 * A reviewed specialization selects its closed type names, never its application.
 *
 * @param review - Captured, independently reviewed contract.
 * @param options - Capabilities of the compiler/transport that will consume the selection.
 * @param options.nativeResources - Admit standalone resources in the native identity adapter.
 */
export const reviewedSourceSelection = (review, { nativeResources = false } = {}) => {
	const document = validateReviewedSource(review);
	const resources = document.types.filter(type => type.kind === "resource").map(type => type.source.declaration).sort();
	if(resources.length && !nativeResources)
		unsupported("Reviewed standalone resources require a native identity adapter", { resources });
	const callbacks = new Set(document.types.filter(type => type.kind === "callback").map(type => type.id));
	const specializations = reviewedSpecializations(document);
	const contracts = reviewedClaimContracts(document, reviewedSubtypeContracts(document));
	return { exports: document.declarations.map(exportName).sort()
		, ...(resources.length ? { resources } : {})
		, arities: document.declarations.filter(item => item.result.type.kind === "named" && callbacks.has(item.result.type.id))
			.map(item => [exportName(item), item.parameters.length]).sort(([a], [b]) => a.localeCompare(b))
		// Only the closed choice reaches Lean; fresh elaboration computes the application.
		, ...specializations.length ? { specializations } : {}
		, ...contracts ? { contracts } : {} };
};

/**
 * Capture one review before tools run. Explicit modules avoid namespace guessing.
 *
 * @param projectRoot - Original read-only Lean project.
 * @param inventory - Independently captured source and configuration inputs.
 * @param signal - Optional cancellation signal.
 */
export const readReviewedSource = async (projectRoot, inventory, signal) => {
	const inputs = inventory.inputs.filter(input => input.path.endsWith(".binding-ir.json"));
	if(!inputs.length) return null;
	const paths = inputs.map(input => input.path).sort();
	if(inputs.length !== 1) unsupported("Compilation requires exactly one reviewed Binding IR", { paths });
	const config = inventory.configurationRecord.configuration;
	assertReviewedSourceConfiguration(config);
	if(!config.modules?.length) unsupported("Set modules in lean-bridge.exports.json to authorize the reviewed contract's Lean source roots", { paths });
	signal?.throwIfAborted();
	const bytes = await readFile(join(projectRoot, inputs[0].path));
	if(bytes.length !== inputs[0].bytes || sha256(bytes) !== inputs[0].sha256) mismatch("Reviewed contract changed after source capture");
	const source = bytes.toString("utf8"), document = parseBindingIr(source);
	const review = { schemaVersion: 1, path: inputs[0].path, source
		, sourceSha256: sha256(bytes), semanticSha256: hashBindingIr(document) };
	validateReviewedSource(review);
	return review;
};

// These compiler extensions change the accepted API, unlike source locations or
// proof references. Compare the complete decisions even before reviewed builds
// admit them, so a review cannot silently lose a bound or concrete type choice.
const semanticSourceExtensions = [
	"lean-lang.org/refinements"
	, "lean-lang.org/nominal-refinements"
	, "lean-lang.org/specialization"
	, "lean-lang.org/instantiation"
	, "lean-lang.org/erased-proofs"];

const contract = document => {
	const strip = (value, key = "") => {
		if(Array.isArray(value)) return value.map(item => strip(item));
		if(value === null || typeof value !== "object") return value;
		if(key === "source") return { declaration: value.declaration
			, extensions: Object.fromEntries(semanticSourceExtensions.filter(name => Object.hasOwn(value.extensions, name))
				.map(name => [name, value.extensions[name]])) };
		return Object.fromEntries(Object.entries(value).filter(([field]) => field !== "documentation")
			.map(([field, item]) => [field, field === "parameters" ? item.map(parameter => strip({ ...parameter, name: null })) : strip(item, field)]));
	};
	return strip({ ...document, producers: []
		, declarations: document.declarations.toSorted((a, b) => a.id.localeCompare(b.id))
		, types: document.types.toSorted((a, b) => a.id.localeCompare(b.id)) });
};

const difference = (left, right, path = "bindingIr") => {
	if(same(left, right)) return null;
	if(left === null || right === null || typeof left !== "object" || typeof right !== "object") return path;
	if(Array.isArray(left) && left.length !== right.length) return `${path}.length`;
	for(const key of new Set([...Object.keys(left), ...Object.keys(right)]))
	{
		const location = `${path}${Array.isArray(left) ? `[${key}]` : `.${key}`}`;
		if(!Object.hasOwn(left, key) || !Object.hasOwn(right, key)) return location;
		const changed = difference(left[key], right[key], location);
		if(changed) return changed;
	}
	return path;
};

/**
 * Compare semantic decisions, excluding annotations and compiler-only evidence.
 * Callers must first validate both documents against their explicit schema.
 *
 * @param reviewed - Validated authored contract.
 * @param compiled - Independently validated compiler projection.
 */
export const reviewedContractDifference = (reviewed, compiled) => {
	const field = difference(contract(reviewed), contract(compiled));
	if(field) return field;
	const declarations = new Map(compiled.declarations.map(item => [item.id, item]));
	for(const item of reviewed.declarations)
	{
		const selected = item.source.extensions[claimSelectionKey] ?? [];
		const evidence = declarations.get(item.id).source.extensions["lean-lang.org/checked-claims"] ?? [];
		const path = item.id + ".source.extensions." + claimSelectionKey;
		if(!Array.isArray(evidence) || selected.length !== evidence.length) return path;
		for(const [index, pin] of selected.entries())
		{
			const { evidenceSha256, ...claim } = evidence[index] ?? {};
			if(claim.export !== exportName(item) || claim.parameter !== (pin.parameter ?? null)
				|| claim.theorem !== pin.theorem || claim.specification !== pin.specification
				|| evidenceSha256 !== pin.evidenceSha256 || sha256(canonicalJson(claim)) !== evidenceSha256)
				return path;
		}
	}
	return null;
};

/**
 * Reconcile exact source identities and contracts; retain only author annotations.
 * Compiler producers, layouts and theorem references stay compiler-owned.
 *
 * @param review - Captured reviewed-source input.
 * @param compiled - Fresh elaborated semantic document.
 * @param sourceIdentity - Independently retained compilation request.
 */
export const reconcileReviewedSource = (review, compiled, sourceIdentity) => {
	const document = validateReviewedSource(review);
	const config = JSON.parse(sourceIdentity.exportConfigurationSource ?? "null");
	validateExportConfiguration(config);
	assertReviewedSourceConfiguration(config);
	const request = sourceIdentity.request;
	const selection = reviewedSourceSelection(review, { nativeResources: request.profile === "native-library-v1" });
	const configured = compilerExportSelection(config);
	if(!config.modules?.length || sha256(canonicalJson(config)) !== sourceIdentity.exportConfigurationSha256
		|| !same(ordered(config.modules), ordered(request.exportModules))
		|| !same(ordered(request.exports), selection.exports)
		|| !same(request.resources, selection.resources ?? []) || !same(request.arities, selection.arities)
		|| !same(request.specializations ?? null, selection.specializations ?? null)
		|| !same(request.hostProjections ?? null, configured.hostProjections ?? null)
		|| !same(request.contracts ?? null, selection.contracts ?? null))
		mismatch("Reviewed contract differs from the authorized compiler selection");
	const field = reviewedContractDifference(document, compiled);
	if(field)
		mismatch("Reviewed contract does not match the freshly compiled Lean API", { path: review.path
			, field
			, reviewedSha256: review.semanticSha256
			, compiledSha256: hashBindingIr(compiled) });
	const declarations = new Map(document.declarations.map(item => [item.id, item]));
	const types = new Map(document.types.map(item => [item.id, item]));
	return { ...compiled, documentation: document.documentation
		, declarations: compiled.declarations.map(item => ({ ...item
			, source: reviewedParameterSource(item, declarations.get(item.id))
			, documentation: declarations.get(item.id).documentation
			, parameters: item.parameters.map((parameter, index) => ({ ...parameter, name: declarations.get(item.id).parameters[index].name })) }))
		, types: compiled.types.map(item => ({ ...item, documentation: types.get(item.id).documentation
			, fields: item.fields.map((field, index) => ({ ...field, documentation: types.get(item.id).fields[index].documentation })) })) };
};

/**
 * Bind the review to the same source inventory shipped with compiled artifacts.
 *
 * @param sourceIdentity - Compilation receipt's source identity.
 * @param inputs - Verified root inputs from the source-notice inventory.
 */
export const verifyReviewedSourceInputs = (sourceIdentity, inputs) => {
	const reviews = inputs.filter(input => input.path.endsWith(".binding-ir.json"));
	const review = sourceIdentity.reviewedBindingIr;
	if(review === undefined && !reviews.length) return;
	validateReviewedSource(review);
	if(reviews.length !== 1 || reviews[0].path !== review.path || reviews[0].sha256 !== review.sourceSha256
		|| reviews[0].bytes !== Buffer.byteLength(review.source)) mismatch("Reviewed contract differs from captured source inputs");
};

/**
 * Reconstruct the scalar compiler invocation before reconciling a reviewed API.
 *
 * @param inventory - Independently captured project configuration and inputs.
 * @param elaboration - Retained scalar compiler evidence and reviewed input.
 * @param compiled - Semantic document derived from that compiler's metadata.
 */
export const reconcileReviewedElaboration = (inventory, elaboration, compiled) => {
	const { reviewedBindingIr, request } = elaboration;
	verifyReviewedSourceInputs({ reviewedBindingIr }, inventory.inputs);
	if(reviewedBindingIr === undefined) return compiled;
	const { metadata, ...selection } = request;
	const expected = createMetadataRequest(selection, { toolchain: inventory.project.toolchain
		, snapshotSha256: elaboration.snapshotSha256
		, generatedSourcesSha256: elaboration.generatedSourcesSha256
		, leanCompilerSha256: elaboration.leanCompilerSha256
		, extractorSha256: elaboration.extractorSha256
		, reviewedBindingIrSha256: sha256(canonicalJson(reviewedBindingIr))
		, modules: metadata.modules });
	if(!same(request, expected)) mismatch("Reviewed scalar invocation differs from retained compiler/source evidence");
	return reconcileReviewedSource(reviewedBindingIr, compiled, {
		request
		, exportConfigurationSource: canonicalJson(inventory.configurationRecord.configuration)
		, exportConfigurationSha256: inventory.configurationRecord.sha256
	});
};
