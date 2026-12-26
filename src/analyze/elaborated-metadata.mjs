/**
 * Bind compiler-owned API reports to fresh source and complete interface identities.
 *
 * @file
 */
import { lstat, readFile, realpath } from "node:fs/promises";
import { canonicalJson, sha256 } from "../capsule/node.mjs";
import { componentScalarTypes, isClosedValueIndex } from "../abi/component-scalars.mjs";
import { validateNativeType, validateOwnedNativeType } from "./native-types.mjs";
import { validateCopiedMetadataGraph } from "./copied-metadata-graph.mjs";
import { exportContractFor, exportContractProblem, validateExportConfiguration } from "./export-configuration.mjs";
import { defaultValueTypeProblem } from "../binding-ir/default-value.mjs";
import { assertRejectionLabels } from "../abi/refinements.mjs";

const fail = message => { throw Object.assign(new Error(message), { code: "invalid-elaborated-metadata" }); };
const checkedRecordDefinition = (value, references) => {
	const seen = new Set();
	for(let depth = 0; depth <= 1024; depth++)
	{
		if(value?.kind === "reference")
		{
			if(typeof value.name !== "string" || seen.has(value.name) || !references?.has(value.name)) fail("Invalid checked record alias");
			seen.add(value.name); value = references.get(value.name); continue;
		}
		if(value?.kind === "alias")
		{
			if(typeof value.name !== "string") fail("Invalid checked record alias");
			seen.add(value.name); value = value.target; continue;
		}
		return value;
	}
	fail("Checked record alias chain exceeds its bound");
};
const closed = (value, keys) => {
	if(!value || typeof value !== "object" || Array.isArray(value)
		|| canonicalJson(Object.keys(value).sort()) !== canonicalJson([...keys].sort())) fail("Elaborated metadata fields must be closed");
};
const text = value => typeof value === "string" && value.length > 0;
const same = (left, right) => canonicalJson(left) === canonicalJson(right);
const ordered = values => Array.isArray(values) && values.every(text) && same(values, [...new Set(values)].sort());
const validateRejections = declaration => {
	if(!declaration.selected || declaration.projection?.status !== "supported")
		fail("Only selected constructors can label a rejection");
	try
	{ assertRejectionLabels(declaration.rejections); }
	catch
	{ fail("Invalid checked constructor rejection label"); }
	const unmatched = new Map(declaration.rejections.map(item => [item.constructor, item.field]));
	const visit = (value, references = new Map()) => {
		if(!value || typeof value !== "object") return;
		if(["graph", "owned-graph"].includes(value.kind))
			references = new Map(value.types.map(type => [type.name, type]));
		if(value.kind === "refinement" && value.predicate?.kind === "checked-record")
		{
			const name = value.predicate.constructor;
			const record = checkedRecordDefinition(value.base, references);
			if(unmatched.has(name) && record?.fields?.some(field => field.name === unmatched.get(name)))
				unmatched.delete(name);
		}
		for(const child of Object.values(value)) visit(child, references);
	};
	visit(declaration.projection);
	if(unmatched.size) fail("Rejection label requires a public checked record field");
};

/**
 * Check the correspondence with the original request before a claim can
 * reach any package. Only a fresh Lean run establishes the propositions.
 *
 * @param item - Compiler declaration, before host renaming.
 * @param request - Authorized module and claim selections.
 */
export function claimEvidence(item, request)
{
	const selections = exportContractFor(request.contracts, item.identity)?.claims;
	if(!selections) return [];
	if(!item.selected || item.projection.status !== "supported" || !Array.isArray(item.claims)
		|| item.claims.length !== selections.length) fail("Missing or unselected theorem evidence");
	return selections.map((selection, index) => {
		const claim = item.claims[index];
		const notation = claim.notation !== undefined ? ["notation"] : [];
		closed(claim, ["subject", "specification", "theorem", "statement", "axioms", "subjectSource", "specificationSource", "theoremSource", ...notation]);
		if(claim.notation !== undefined && !text(claim.notation)) fail("Missing theorem notation");
		const parameter = selection.parameter ?? null;
		const subject = parameter === null ? item.specialization?.declaration ?? item.identity
			: item.projection.parameters[parameter]?.type?.predicate?.constructor;
		if(typeof subject !== "string" || claim.subject !== subject || claim.theorem !== selection.theorem
			|| claim.specification !== selection.specification || !text(claim.statement)
			|| !ordered(claim.axioms) || claim.axioms.some(name => !["propext", "Quot.sound", "Classical.choice"].includes(name)))
			fail("Theorem evidence differs from its authorized subject or assumptions");
		for(const origin of [claim.theoremSource, claim.subjectSource, claim.specificationSource])
		{
			closed(origin, ["path", "line", "sha256"]);
			if(!Number.isSafeInteger(origin.line) || origin.line < 1
				|| !request.metadata.modules.some(m => m.sourcePath === origin.path && m.sourceSha256 === origin.sha256))
				fail("Theorem evidence refers to an uncaptured source");
		}
		const evidence = { schemaVersion: 1, export: item.identity, parameter
			, specialization: item.specialization ?? null
			, toolchain: request.metadata.toolchain
			, ...claim };
		const evidenceSha256 = sha256(canonicalJson(evidence));
		if(selection.evidenceSha256 && selection.evidenceSha256 !== evidenceSha256)
			fail("Selected theorem evidence has changed: " + selection.theorem);
		return { ...evidence, evidenceSha256 };
	});
}

const reasons = ["implicit-parameter", "instance-parameter", "dependent-type", "unsupported-effect", "unsupported-parameter-type", "unsupported-result-type", "unsupported-native-type", "unsupported-proof-obligation", "visibility", "specialization-required", "invalid-specialization", "type-declaration", "proof-only", "admitted-implementation", "unreviewed-implementation", "arity-limit", "export-contract-mismatch"];

/**
 * Hash every interface artifact that Lean may import, including server/private data.
 *
 * @param path - Fresh absolute .olean path.
 * @param signal - Optional cancellation signal.
 */
export const identifyLeanInterface = async (path, signal) => {
	const files = [];
	for(const suffix of ["", ".private", ".server"])
	{
		signal?.throwIfAborted();
		const file = `${path}${suffix}`;
		let before;
		try
		{ before = await lstat(file); }
		catch(error)
		{ if(error.code === "ENOENT" && suffix) continue; throw error; }
		if(!before.isFile() || await realpath(file) !== file) fail("Lean interfaces must be regular files without symlinks");
		const bytes = await readFile(file), after = await lstat(file);
		if(before.ino !== after.ino || before.dev !== after.dev || before.size !== bytes.length
			|| before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) fail("Lean interface changed while reading it");
		files.push({ suffix, bytes: bytes.length, sha256: sha256(bytes) });
	}
	return { oleanSha256: files[0].sha256, interfaceSha256: sha256(canonicalJson(files)) };
};

/**
 * Attach independently measured compiler/source identities to an extraction request.
 *
 * @param request - Selected modules and exact exports, without host type claims.
 * @param context - Verified source, interface, compiler and extractor identities.
 */
export const createMetadataRequest = (request, context) => ({ ...request, metadata: {
	toolchain: context.toolchain
	, modules: context.modules
	, invocationIdentitySha256: sha256(canonicalJson({ request, ...context }))
} });

// Whether a copied type, or any table definition it references, has a node of one of these kinds.
const containsKind = (value, kinds, references, seen = new Set()) => {
	if(!value || typeof value !== "object") return false;
	if(Array.isArray(value)) return value.some(item => containsKind(item, kinds, references, seen));
	if(kinds.includes(value.kind)) return true;
	if(value.kind === "reference")
	{
		if(seen.has(value.name) || !references?.has(value.name)) return false;
		seen.add(value.name);
		return containsKind(references.get(value.name), kinds, references, seen);
	}
	return Object.entries(value).some(([key, child]) => key !== "abi" && key !== "predicate" && containsKind(child, kinds, references, seen));
};
/**
 * Validate the closed shared report and its binding to this exact compiler invocation.
 *
 * @param report - Fresh Lean-produced metadata, never source-scanned signatures.
 * @param request - Engine-owned request with the measured metadata context.
 */
export const validateElaboratedMetadata = (report, request) => {
	closed(report, ["schemaVersion", "kind", "profile", "producer", "modules", "diagnostics"]);
	const profile = request.profile ?? "component-scalars-v1", native = profile === "native-library-v1";
	const specializations = request.specializations ?? [];
	try
	{ validateExportConfiguration({ schemaVersion: 1, specializations
		, ...(request.hostProjections === undefined ? {} : { hostProjections: request.hostProjections })
		, ...(request.ownedAggregates === undefined ? {} : { ownedAggregates: request.ownedAggregates })
		, ...(request.contracts === undefined ? {} : { contracts: request.contracts }), ...(request.exports.length ? { exports: request.exports } : {}) }); }
	catch
	{ fail("Invalid specialization, host projection, aggregate ownership or export contract selection"); }
	const selections = new Map(specializations.map(item => [item.name, item]));
	const hostProjectionKey = value => `${value.nullConstructor}\0${value.valueConstructor}`;
	const hostProjections = new Map((request.hostProjections ?? []).map(value => [hostProjectionKey(value), value]));
	const authorizeHostNull = value => {
		if(!hostProjections.has(hostProjectionKey(value))) fail("Host-null metadata differs from the authorized projection");
	};
	if(report.schemaVersion !== 2 || report.kind !== "lean-bridge-elaborated-exports" || report.profile !== profile
		|| !["component-scalars-v1", "native-library-v1"].includes(profile)) fail("Unsupported elaborated metadata profile");
	closed(report.producer, ["adapter", "adapterVersion", "tool", "toolVersion", "toolchain", "invocationIdentitySha256"]);
	if(report.producer.adapter !== "lean-bridge-elaborator" || report.producer.adapterVersion !== 2 || report.producer.tool !== "Lean"
		|| report.producer.toolchain !== request.metadata.toolchain || `leanprover/lean4:v${report.producer.toolVersion}` !== request.metadata.toolchain
		|| report.producer.invocationIdentitySha256 !== request.metadata.invocationIdentitySha256) fail("Metadata producer differs from the authorized invocation");
	if(!Array.isArray(report.modules) || !ordered(report.modules.map(module => module?.name))
		|| !same(report.modules.map(module => module.name), request.modules.toSorted())) fail("Metadata module closure differs from the request");
	const identities = new Set();
	for(const module of report.modules)
	{
		closed(module, ["name", "sourcePath", "sourceSha256", "interfaceSha256", "directImports", "declarations"]);
		const expected = request.metadata.modules.find(item => item.name === module.name);
		if(!expected || ["sourcePath", "sourceSha256", "interfaceSha256"].some(key => module[key] !== expected[key])) fail("Metadata source or interface identity differs from the request");
		if(!ordered(module.directImports) || !Array.isArray(module.declarations) || module.declarations.length > 10000
			|| !ordered(module.declarations.map(item => item?.identity))) fail("Metadata declarations or imports are not canonical");
		for(const declaration of module.declarations)
		{
			const selection = selections.get(declaration.identity);
			closed(declaration, ["identity", "kind", "visibility", "selected", "source", "documentation", "typeExpression", "parameters", "resultExpression", "effects", "theoremReferences", "projection", ...(declaration.rejections === undefined ? [] : ["rejections"]), ...(exportContractFor(request.contracts, declaration.identity)?.claims ? ["claims"] : []), ...(selection ? ["specialization"] : [])]);
			if(declaration.claims !== undefined) claimEvidence(declaration, request);
			if(declaration.rejections !== undefined) validateRejections(declaration);
			if(selection)
			{
				const specialization = declaration.specialization;
				closed(specialization, ["declaration", "types", "application"]);
				const original = module.declarations.find(item => item.identity === selection.declaration);
				if(!original || selections.has(original.identity) || specialization.declaration !== selection.declaration
					|| !same(specialization.types, selection.types) || (specialization.application !== null && !text(specialization.application))
					|| ["kind", "visibility", "source", "documentation", "theoremReferences"].some(key => !same(declaration[key], original[key])))
					fail("Specialization differs from its configured source declaration");
				if(declaration.projection?.status === "supported" && (!text(specialization.application) || declaration.visibility !== "public" || declaration.kind === "theorem"))
					fail("Supported specialization lacks a compiler application");
			}
			if(identities.has(declaration.identity)) fail("Metadata repeats a declaration identity");
			identities.add(declaration.identity);
			if(!["definition", "opaque", "abbreviation", "theorem"].includes(declaration.kind) || !["public", "protected", "private"].includes(declaration.visibility)
				|| typeof declaration.selected !== "boolean" || (declaration.selected && !request.exportModules.includes(module.name))) fail("Invalid declaration kind, visibility or selection");
			if(declaration.documentation !== null && typeof declaration.documentation !== "string") fail("Invalid declaration documentation");
			if(!text(declaration.typeExpression) || !text(declaration.resultExpression) || !ordered(declaration.effects) || !ordered(declaration.theoremReferences)) fail("Invalid elaborated expressions or relationships");
			if(declaration.source !== null)
			{
				const span = declaration.source;
				closed(span, ["path", "startLine", "startColumn", "endLine", "endColumn"]);
				if(span.path !== module.sourcePath || ![span.startLine, span.endLine].every(value => Number.isSafeInteger(value) && value > 0)
					|| ![span.startColumn, span.endColumn].every(value => Number.isSafeInteger(value) && value >= 0)
					|| span.endLine < span.startLine || (span.endLine === span.startLine && span.endColumn < span.startColumn)) fail("Invalid compiler source position");
			}
			if(!Array.isArray(declaration.parameters) || declaration.parameters.length > 1024) fail("Invalid elaborated parameters");
			for(const parameter of declaration.parameters)
			{
				// Older producer reports predate the compiler's anonymous-binder flag.
				const annotated = Object.hasOwn(declaration.parameters[0], "anonymous");
				closed(parameter, ["name", "binderInfo", "typeExpression", ...annotated ? ["anonymous"] : []]);
				if(annotated && typeof parameter.anonymous !== "boolean") fail("Invalid anonymous binder flag");
				if(!text(parameter.name) || !text(parameter.typeExpression) || !["explicit", "implicit", "strict-implicit", "instance-implicit"].includes(parameter.binderInfo)) fail("Invalid elaborated binder");
			}
			const projection = declaration.projection;
			const expectedSelection = request.exportModules.includes(module.name) && (Boolean(selection) || (request.exports.length
				? request.exports.includes(declaration.identity)
				: declaration.visibility === "public" && declaration.kind !== "theorem" && !["proof-only", "type-declaration"].includes(projection?.reason)
					&& !specializations.some(item => item.declaration === declaration.identity)));
			if(declaration.selected !== expectedSelection) fail("Metadata selection differs from the authorized public API");
			if(projection?.status === "unsupported")
			{
				closed(projection, ["status", "reason", "expression"]);
				if(!reasons.includes(projection.reason) || !text(projection.expression)) fail("Invalid unsupported projection");
			}
			else
			{
				const erasedProofs = projection.erasedProofs ?? [];
				closed(projection, ["status", "bindingShape", "parameters", "result"
					, ...(erasedProofs.length ? ["erasedProofs"] : [])]);
				const arity = new Map(request.arities).get(declaration.identity) ?? (native ? 1024 : 32);
				if(!Array.isArray(erasedProofs) || erasedProofs.length > 1024) fail("Invalid erased proof parameters");
				let previousProof = -1;
				for(const proof of erasedProofs)
				{
					closed(proof, ["sourceIndex", "name", "proposition", "witness"]);
					const source = declaration.parameters[proof.sourceIndex];
					if(!Number.isSafeInteger(proof.sourceIndex) || proof.sourceIndex <= previousProof || !source
						|| source.binderInfo !== "explicit" || proof.name !== source.name
						|| proof.proposition !== source.typeExpression || proof.witness !== "True.intro")
						fail("Invalid erased proof parameter");
					previousProof = proof.sourceIndex;
				}
				const proofIndexes = new Set(erasedProofs.map(proof => proof.sourceIndex));
				const runtimeSources = declaration.parameters.map((_, index) => index).filter(index => !proofIndexes.has(index));
				if(projection.status !== "supported" || projection.bindingShape !== (native ? "native-function" : "pure-function") || !Array.isArray(projection.parameters)
					|| projection.parameters.length > (native ? 1024 : 32)
					|| (erasedProofs.length ? projection.parameters.length !== runtimeSources.length || projection.parameters.length > arity
						: projection.parameters.length !== Math.min(arity, declaration.parameters.length))
					|| declaration.parameters.some(parameter => parameter.binderInfo !== "explicit") || declaration.effects.length) fail("Invalid supported projection");
				const scalar = type => { closed(type, ["kind", "name"]); if(type.kind !== "primitive" || !componentScalarTypes.includes(type.name)) fail("Unsupported runtime projection type"); };
				const copied = (type, depth = 0, references, refinements = true, subtypeStructural = depth === 0 && !references && refinements === true, produced = false, checkedRecord = false) => {
					if(depth > 32) fail("Component copied type nesting exceeds 32");
					const recurse = child => copied(child, depth + 1, references, refinements, subtypeStructural, produced);
					if(type?.kind === "graph")
					{
						if(references) fail("Nested component copied graph");
						validateCopiedMetadataGraph(type, (value, table, context) => copied(value, 0, table
							, refinements, true, produced, context.definition && value.kind === "record" && Object.hasOwn(value, "erased"))); return;
					}
					if(type?.kind === "reference")
					{
						closed(type, ["kind", "name"]);
						if(!references?.has(type.name)) fail("Component reference requires a matching nominal definition in its graph");
						return;
					}
					if(type?.kind === "alias")
					{
						closed(type, ["kind", "name", "target"]);
						if(typeof type.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(type.name)) fail("Invalid component alias");
						copied(type.target, depth + 1, references, refinements
							, subtypeStructural, produced, checkedRecord); return;
					}
					if(type?.kind === "refinement")
					{
						if(!refinements || (type.predicate?.kind === "subtype" && !subtypeStructural)
							|| (type.predicate?.kind === "checked-record" && (refinements === "fin-only" || !subtypeStructural || produced))) fail("Unsupported nested refinement position");
						closed(type, ["kind", "base", "predicate"]);
						// A checked record is built only by its site's constructor; its base is the record itself.
						if(type.predicate?.kind === "checked-record")
						{
							closed(type.predicate, ["kind", "constructor"]);
							const base = checkedRecordDefinition(type.base, references);
							if(typeof type.predicate.constructor !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(type.predicate.constructor)
								|| base?.kind !== "record" || !Object.hasOwn(base, "erased")) fail("Invalid checked record refinement");
							copied(type.base, depth, references, refinements, true, false, true);
							return;
						}
						scalar(type.base);
						if(type.predicate?.kind === "fin")
						{
							closed(type.predicate, ["kind", "bound"]);
							if(type.base.name !== "nat" || typeof type.predicate.bound !== "string" || !/^(?:0|[1-9][0-9]*)$/.test(type.predicate.bound))
								fail("Invalid Fin refinement");
						}
						else if(type.predicate?.kind === "fin-parameter")
						{
							closed(type.predicate, ["kind", "parameter"]);
							if(type.base.name !== "nat" || !Number.isSafeInteger(type.predicate.parameter)
								|| type.predicate.parameter < 0 || type.predicate.parameter > 1023)
								fail("Invalid dependent Fin refinement");
						}
						else
						{
							closed(type.predicate, ["kind", "constructor"]);
							const projected = produced && type.predicate.constructor === null;
							if(type.predicate?.kind !== "subtype" || (!projected && (typeof type.predicate.constructor !== "string"
								|| !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(type.predicate.constructor))))
								fail("Invalid Subtype refinement");
						}
						return;
					}
					if(type?.kind === "variant")
					{
						closed(type, ["kind", "name", "cases"]);
						if(typeof type.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)*$/.test(type.name)
							|| !Array.isArray(type.cases) || !type.cases.length || type.cases.length > 1024) fail("Invalid component variant");
						const names = new Set();
						for(const item of type.cases)
						{
							closed(item, ["name", "fields"]);
							if(typeof item.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(item.name) || names.has(item.name)
								|| !Array.isArray(item.fields) || item.fields.length > 1024) fail("Invalid variant constructor");
							names.add(item.name);
							const fields = new Set();
							for(const field of item.fields)
							{
								closed(field, ["name", "type"]);
								if(typeof field.name !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(field.name) || fields.has(field.name)
									|| ["kind", "new", "DESTROY", "CLONE", "CLONE_SKIP"].includes(field.name)) fail("Invalid variant field");
								fields.add(field.name); copied(field.type, depth + 1, references, refinements, subtypeStructural, produced);
							}
						}
						return;
					}
					if(["result", "tuple"].includes(type?.kind))
					{
						closed(type, ["kind", "arguments"]);
						if(!Array.isArray(type.arguments) || type.arguments.length !== 2) fail("Component product/result requires two types");
						type.arguments.forEach(recurse);
						return;
					}
					if(type?.kind === "record")
					{
						closed(type, ["kind", "name", "fields", ...["provenance", "erased"].filter(key => Object.hasOwn(type, key))]);
						if(Object.hasOwn(type, "erased") && !checkedRecord && !produced
							&& type.fields.some(field => containsKind(field?.type, ["refinement"], references)))
							fail("Unsupported nested refinement position");
						// Erased proof fields are named once and never cross. Inputs need the enclosing
						// checked-record constructor; result paths are already proof-backed by Lean.
						if(Object.hasOwn(type, "erased") && ((!checkedRecord && !produced)
								|| (Object.hasOwn(type, "provenance") && depth !== 0)
								|| !Array.isArray(type.erased) || !type.erased.length || type.erased.length > 1024
								|| new Set(type.erased).size !== type.erased.length || type.erased.some(name => !text(name) || !/^[A-Za-z_][A-Za-z0-9_']*$/.test(name))
							|| !Array.isArray(type.fields) || type.fields.some(field => type.erased.includes(field?.name)))) fail("Invalid checked record");
						if(!text(type.name) || !/^[A-Za-z_][A-Za-z0-9_']*(\.[A-Za-z_][A-Za-z0-9_']*)*$/.test(type.name)
							|| !Array.isArray(type.fields) || type.fields.length > 1024) fail("Invalid component record");
						// An instantiated generic record names its structure and the resolved type arguments.
						if(Object.hasOwn(type, "provenance"))
						{
							closed(type.provenance, ["structure", "arguments"]);
							if(!text(type.provenance.structure) || !/^[A-Za-z_][A-Za-z0-9_']*(\.[A-Za-z_][A-Za-z0-9_']*)*$/.test(type.provenance.structure)
								|| type.provenance.structure === type.name || !Array.isArray(type.provenance.arguments)
								|| !type.provenance.arguments.length || type.provenance.arguments.length > 16) fail("Invalid component record provenance");
							// Arguments are copied types validated like field types; nothing inside one is an
							// identity, a callback or a refinement, so no bound is lowered away with the argument.
							for(const argument of type.provenance.arguments)
							{
								// A value index is closed instantiation provenance, never a host type.
								if(argument?.kind === "value")
								{
									closed(argument, ["kind", "type", "value"]);
									closed(argument.type, ["kind", "name"]);
									if(argument.type.kind !== "primitive" || !isClosedValueIndex(argument.type.name, argument.value))
										fail("Invalid component record value argument");
									continue;
								}
								if(containsKind(argument, ["resource", "callback", "refinement"], references)) fail("Component record provenance arguments cannot carry resource, callback or refinement types");
								copied(argument, depth + 1, references, refinements, false);
							}
						}
						const names = new Set();
						for(const [index, field] of type.fields.entries())
						{
							closed(field, ["name", "type"]);
							if(!text(field.name) || names.has(field.name)) fail("Invalid record field");
							names.add(field.name);
							if(field.type?.kind === "refinement" && field.type.predicate?.kind === "fin-field")
							{
								closed(field.type, ["kind", "base", "predicate"]);
								closed(field.type.predicate, ["kind", "field"]);
								const dependency = type.fields.findIndex((candidate, position) => position < index && candidate.name === field.type.predicate.field);
								if(!Object.hasOwn(type, "erased") || (!checkedRecord && !produced)
									|| typeof field.type.predicate.field !== "string" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(field.type.predicate.field)
									|| dependency < 0 || type.fields[dependency].type?.kind !== "primitive" || type.fields[dependency].type.name !== "nat")
									fail("Invalid dependent Fin field");
								scalar(field.type.base);
								if(field.type.base.name !== "nat") fail("Invalid dependent Fin transport");
							}
							else copied(field.type, depth + 1, references, refinements,
								subtypeStructural && (!Object.hasOwn(type, "erased") || checkedRecord || produced), produced);
						}
						return;
					}
					if(type?.kind === "host-null")
					{
						closed(type, ["kind", "element", "nullConstructor", "valueConstructor"]);
						authorizeHostNull(type);
						recurse(type.element);
						return;
					}
					if(!["array", "list", "option"].includes(type?.kind)) return scalar(type);
					closed(type, ["kind", "element"]);
					recurse(type.element);
				};
				const dependentFinParameter = (type, site, index) => {
					let count = 0;
					const visit = (value, depth = 0) => {
						if(!value || typeof value !== "object") return;
						if(depth > 32) fail("Component copied type nesting exceeds 32");
						if(value.kind === "refinement" && value.predicate?.kind === "fin-parameter") count++;
						for(const child of Object.values(value))
							if(child && typeof child === "object") Array.isArray(child)
								? child.forEach(item => visit(item, depth + 1)) : visit(child, depth + 1);
					};
					visit(type);
					if(count === 0) return;
					const dependency = type?.predicate?.parameter;
					if(count !== 1 || type?.kind !== "refinement" || type.predicate?.kind !== "fin-parameter"
						|| site !== "parameter" || !Number.isSafeInteger(index) || !Number.isSafeInteger(dependency)
						|| dependency < 0 || dependency >= index
						|| projection.parameters[dependency]?.type?.kind !== "primitive"
						|| projection.parameters[dependency].type.name !== "nat")
						fail("Dependent Fin requires the exact value of an earlier explicit Nat parameter");
				};
				const component = (type, site, index) => {
					dependentFinParameter(type, site, index);
					if(type?.kind !== "callback") return copied(type, 0, undefined, true, true, site === "result");
					closed(type, ["kind", "parameters", "result"]);
					if(!Array.isArray(type.parameters) || !type.parameters.length || type.parameters.length > 16) fail("Invalid component callback arity");
					// Checked records follow the callback direction: Lean-produced arguments and
					// closure results cross bare, host-produced replies and closure arguments
					// wrap their selected constructor.
					const host = site === "parameter";
					for(const parameter of type.parameters) copied(parameter, 0, undefined, true, true, host);
					copied(type.result, 0, undefined, true, true, !host);
				};
				const nativeType = (type, site, index) => {
					dependentFinParameter(type, site, index);
					if(request.ownedAggregates === undefined) validateNativeType(type, 0, false, site);
					else validateOwnedNativeType(type, request.ownedAggregates, site);
					const check = value => {
						if(["graph", "owned-graph"].includes(value.kind))
						{ value.types.forEach(check); check(value.root); }
						if(value.kind === "alias") check(value.target);
						if(value.kind === "resource" && (!request.resources.includes(value.name) || !request.modules.includes(value.module))) fail("Native resource lacks its configured source identity");
						if(value.kind === "host-null") authorizeHostNull(value);
						if(["array", "host-null", "list", "option"].includes(value.kind)) check(value.element);
						if(["result", "tuple"].includes(value.kind)) value.arguments.forEach(check);
						if(value.kind === "record") value.fields.forEach(field => check(field.type));
						if(value.kind === "variant") value.cases.forEach(item => item.fields.forEach(field => check(field.type)));
						if(value.kind === "callback")
						{ value.parameters.forEach(check); check(value.result); }
					};
					check(type);
				};
				const validateType = native ? nativeType : component;
				projection.parameters.forEach((parameter, index) => {
					const optional = parameter.optional === true;
					closed(parameter, ["name", "type", ...optional ? ["optional", "default"] : []]);
					if(parameter.name !== declaration.parameters[runtimeSources[index]].name) fail("Runtime binder differs from the elaborated binder");
					validateType(parameter.type, "parameter", index);
					if(optional)
					{
						const problem = defaultValueTypeProblem(parameter.default, parameter.type);
						if(problem) fail(`Invalid optional parameter default: ${problem}`);
					}
				});
				validateType(projection.result, "result");
				// Every record provenance reference must name a nominal definition this declaration carries:
				// an inline definition, including one only a provenance argument carries, or a table entry.
				const defined = new Set(), provenance = [];
				const survey = value => {
					if(!value || typeof value !== "object") return;
					if(["graph", "owned-graph"].includes(value.kind))
					{
						value.types.forEach(survey);
						return survey(value.root);
					}
					if(["alias", "record", "variant"].includes(value.kind) && typeof value.name === "string") defined.add(value.name);
					if(value.kind === "record" && value.provenance)
					{
						provenance.push(...value.provenance.arguments);
						value.provenance.arguments.forEach(survey);
					}
					if(value.kind === "alias") survey(value.target);
					if(value.kind === "refinement") survey(value.base);
					if(["array", "host-null", "list", "option"].includes(value.kind)) survey(value.element);
					if(["result", "tuple"].includes(value.kind)) value.arguments.forEach(survey);
					if(value.kind === "record") value.fields.forEach(field => survey(field.type));
					if(value.kind === "variant") value.cases.forEach(item => item.fields.forEach(field => survey(field.type)));
					if(value.kind === "callback")
					{
						value.parameters.forEach(survey);
						survey(value.result);
					}
				};
				[...projection.parameters.map(parameter => parameter.type), projection.result].forEach(survey);
				const resolve = argument => {
					if(argument.kind === "reference" && !defined.has(argument.name)) fail(`Record provenance references an undefined nominal type: ${argument.name}`);
					if(["array", "host-null", "list", "option"].includes(argument.kind)) resolve(argument.element);
					if(["result", "tuple"].includes(argument.kind)) argument.arguments.forEach(resolve);
				};
				provenance.forEach(resolve);
				if(declaration.selected && exportContractProblem(exportContractFor(request.contracts, declaration.identity), projection, request.ownedAggregates !== undefined))
					fail("Supported projection violates its configured export contract");
			}
		}
	}
	if(!Array.isArray(report.diagnostics)) fail("Invalid metadata diagnostics");
	for(const item of report.diagnostics)
	{
		closed(item, ["category", "code", "severity", "message", "module", "declaration"]);
		if(!["unsupported-meaning", "extractor-failure", "stale-metadata"].includes(item.category) || !/^[a-z][a-z0-9-]*$/.test(item.code)
			|| !["error", "warning"].includes(item.severity) || !text(item.message) || (item.module !== null && typeof item.module !== "string")
			|| (item.declaration !== null && !text(item.declaration))) fail("Invalid metadata diagnostic");
	}
	const key = item => [item.category, item.code, item.module ?? "", item.declaration ?? ""].join("|");
	if(!ordered(report.diagnostics.map(key))) fail("Metadata diagnostics are not canonical");
	for(const module of report.modules)
		for(const declaration of module.declarations.filter(item => item.selected))
		{
			const hasDiagnostic = (category, code) => report.diagnostics.some(item => item.category === category && item.code === code && item.severity === "error" && item.module === module.name && item.declaration === declaration.identity);
			if(declaration.projection.status === "unsupported" && !hasDiagnostic("unsupported-meaning", declaration.projection.reason)) fail("Unsupported export lacks its compiler diagnostic");
			if(declaration.source === null && !hasDiagnostic("extractor-failure", "missing-source-position")) fail("Absent source position lacks an extractor diagnostic");
		}
	for(const name of [...request.exports, ...selections.keys()])
		if(!identities.has(name) && !report.diagnostics.some(item => item.category === "unsupported-meaning" && item.code === "missing-declaration" && item.severity === "error" && item.declaration === name)) fail("Selected export is missing without a compiler diagnostic");
	for(const name of Object.keys(request.contracts ?? {}))
		if(!report.modules.some(module => module.declarations.some(item => item.identity === name && item.selected))
			&& !report.diagnostics.some(item => item.category === "unsupported-meaning" && item.code === "unused-export-contract" && item.severity === "error" && item.declaration === name))
			fail("Configured export contract is unused without a compiler diagnostic");
	return true;
};
