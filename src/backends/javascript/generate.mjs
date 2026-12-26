/**
 * Implements the generate module in the javascript backend.
 *
 * @file
 */

import {
	canonicalizeJsonValue,
	hashBindingIr,
} from "../../binding-ir/canonical.mjs";
import { validateBindingIr } from "../../binding-ir/contract.mjs";
import { compileOverloadV1 } from "../../abi/overload.mjs";
import { compileGenericSpecializationV1 } from "../../abi/generic-specialization.mjs";
import { declarationRefinements as assertDeclarationRefinements, nominalRefinementEntries, callbackDefinitionRefinement, callbackSubtypeDirection } from "../../abi/refinements.mjs";
import { JavaScriptProjectionError } from "./projection.mjs";
import { auditJavaScriptPackage } from "./package-audit.mjs";
import { analyzeJavaScriptCoverage } from "./coverage.mjs";
import { javaScriptIOAbi } from "../../abi/component-sync-io.mjs";
import { sha256 } from "../../capsule/node.mjs";
import { emitCopiedValidators } from "./copied-validators.mjs";
import { checkedInputFiles } from "./checked-inputs.mjs";
import { compileOwnedJavaScriptPackageModel, renderOwnedJavaScriptPackageLayout } from "./owned-package.mjs";
import { emitJavaScriptDefaults } from "./default-value.mjs";
import { javascriptSignatures } from "./parameter-names.mjs";
import { editorComment, editorText } from "./editor-docs.mjs";
import { javaScriptTaskAbi } from "../../abi/javascript-wasm-tasks.mjs";

const fail = (code, message, details = {}) => {
	throw new JavaScriptProjectionError(code, message, details);
};

const quote = value => JSON.stringify(value);
const namedTypeId = typeRef => (typeRef.kind === "named" ? typeRef.id : undefined);

const declarationRefinements = (declaration, types) => {
	const value = declaration.source.extensions["lean-lang.org/refinements"];
	if(value === undefined) return { parameters: declaration.parameters.map(() => null), result: null };
	if(value === null || typeof value !== "object" || Array.isArray(value)
		|| JSON.stringify(Object.keys(value).sort()) !== JSON.stringify(["parameters", "result"])
		|| !Array.isArray(value.parameters) || value.parameters.length !== declaration.parameters.length)
		fail("invalid-refinement", `${declaration.id} has malformed refinement metadata`);
	try
	{
		assertDeclarationRefinements(declaration, value, types);
	}
	catch(error)
	{ fail("invalid-refinement", `${declaration.id}: ${error.message}`); }
	return value;
};

/**
 * Callback identities whose host-produced result needs a caller-supplied lawful fallback.
 *
 * @param ir - Validated public Binding IR.
 * @param typeMap - Public definitions indexed by identity.
 */
const hostSubtypeCallbacks = (ir, typeMap = new Map(ir.types.map(type => [type.id, type]))) => new Set(ir.types
	.filter(type => {
		if(type.kind !== "callback") return false;
		const refinement = callbackDefinitionRefinement(type, ir.types);
		return refinement !== null && callbackSubtypeDirection({
			parameters: type.callable.parameters.map(parameter => parameter.type)
			, result: type.callable.result.type
		}, refinement, ir.types) === "host";
	})
	.map(type => type.id)
	.filter(id => ir.declarations.some(declaration => declaration.parameters.some(parameter => parameter.type.kind === "named"
		&& parameter.type.id === id && typeMap.has(id)))));

const emitFinCheck = (output, refinement, expression, path, indent, parameterExpressions = []) => {
	if(refinement?.kind === "fin") output.push(`${indent}validate.assertFin(${expression}, ${quote(refinement.bound)}, ${quote(path)});`);
	else if(refinement?.kind === "fin-parameter")
	{
		const bound = parameterExpressions[refinement.parameter];
		if(typeof bound !== "string") fail("invalid-refinement", `${path} has no live dependent Fin bound`);
		output.push(`${indent}validate.assertFin(${expression}, ${bound}, ${quote(path)});`);
	}
	// Lean runs a Subtype or checked-record constructor itself; the host has no bound to check.
	else if(refinement && !["subtype", "checked-record"].includes(refinement.kind)) output.push(`${indent}validate.assertNestedFin(${expression}, ${quote(refinement)}, ${quote(path)});`);
};

const typeScriptType = (typeRef, typeMap) => {
	if(typeRef.kind === "primitive")
	{
		if(typeRef.name === "unit") return "void";
		if(typeRef.name === "bool") return "boolean";
		if(new Set(["uint64", "int64", "nat", "int"]).has(typeRef.name)) return "bigint";
		if(typeRef.name === "string" || typeRef.name === "char") return "string";
		if(typeRef.name === "bytes") return "Uint8Array";
		return "number";
	}
	if(typeRef.kind === "named") return typeMap.get(typeRef.id)?.name ?? "never";
	if(typeRef.kind === "parameter") return typeRef.id;
	if(["array", "list"].includes(typeRef.constructor))
	{
		return `ReadonlyArray<${typeScriptType(typeRef.arguments[0], typeMap)}>`;
	}
	if(typeRef.constructor === "host-null")
	{
		return `(null | ${typeScriptType(typeRef.arguments[0], typeMap)})`;
	}
	if(typeRef.constructor === "option")
	{
		return `Readonly<{ tag: "none" }> | Readonly<{ tag: "some"; value: ${typeScriptType(typeRef.arguments[0], typeMap)} }>`;
	}
	if(typeRef.constructor === "result")
	{
		return `Readonly<{ ok: ${typeScriptType(typeRef.arguments[0], typeMap)} }> | Readonly<{ error: ${typeScriptType(typeRef.arguments[1], typeMap)} }>`;
	}
	return `readonly [${typeRef.arguments.map(argument => typeScriptType(argument, typeMap)).join(", ")}]`;
};

const deliveredType = (declaration, typeMap, threaded = false, immediate = false) => {
	const resultType = declaration.result.type.kind === "named" ? typeMap.get(declaration.result.type.id) : undefined;
	const projected = typeScriptType(declaration.result.type, typeMap);
	const result = resultType?.kind === "callback" && declaration.result.ownership === "lease" ? `${projected} & LeanOwnedCallable` : projected;
	if(declaration.resultMode === "promise") return `Promise<${result}>` + (threaded ? " & { cancel(): boolean }" : "");
	if(declaration.resultMode === "iterator") return immediate ? `IterableIterator<${result}> & { return(): IteratorResult<${result}> }` : `Iterable<${result}>`;
	if(declaration.resultMode === "async-iterator") return threaded ? `AsyncIterableIterator<${result}> & { return(): Promise<IteratorResult<${result}>> }` : `AsyncIterable<${result}>`;
	return result;
};

const docComment = (documentation, extra = []) => {
	const lines = [documentation.summary, documentation.details, ...extra].filter(Boolean).map(editorText);
	return ["/**", ...lines.map(line => ` * ${line}`), " */"].join("\n");
};

const parameterType = (parameter, typeMap) =>
	`${parameter.name}${parameter.optional ? "?" : ""}: ${typeScriptType(parameter.type, typeMap)}`;

const projectedErrors = ir => ir.errors.filter(error => error.category !== "boundary");

const declarationErrors = (ir, declaration) => {
	const errors = new Map(ir.errors.map(error => [error.id, error]));
	return declaration.failure.errors
    .map(errorId => errors.get(errorId))
    .filter(error => error?.category !== "boundary");
};

const emitTypeDeclarations = (ir, typeMap) => {
	const output = [];
	for(const type of ir.types)
	{
		if(type.kind === "record")
		{
			output.push(docComment(type.documentation));
			const parameters = type.typeParameters.length
				? `<${type.typeParameters.map(parameter => parameter.id).join(", ")}>`
				: "";
			if(type.fields.length === 0)
			{
				output.push(`export type ${type.name}${parameters} = Readonly<Record<PropertyKey, never>>;`, "");
				continue;
			}
			output.push(`export interface ${type.name}${parameters} {`);
			for(const field of type.fields)
			{
				output.push(`  ${field.mutability === "write" ? "" : "readonly "}${field.name}: ${typeScriptType(field.type, typeMap)};`);
			}
			output.push("}", "");
		} else if(type.kind === "alias")
		{
			output.push(docComment(type.documentation));
			const parameters = type.typeParameters.length
				? `<${type.typeParameters.map(parameter => parameter.id).join(", ")}>`
				: "";
			output.push(
				`export type ${type.name}${parameters} = ${typeScriptType(type.target, typeMap)};`,
				"",
			);
		} else if(type.kind === "callback")
		{
			output.push(docComment(type.documentation));
			const parameters = type.callable.parameters
        .map(parameter => parameterType(parameter, typeMap))
        .join(", ");
			const result = typeScriptType(type.callable.result.type, typeMap);
			const delivered
        = type.source?.extensions?.["lean-bridge.dev/callback-scheduler"]==="javascript-owner-agent" && type.callable.resultMode==="promise" ? `${result} | PromiseLike<${result}>` : type.callable.resultMode === "promise" ? `Promise<${result}>` : result;
			output.push(
				`export type ${type.name} = (${parameters}) => ${delivered};`,
				"",
			);
		} else if(type.kind === "variant")
		{
			output.push(docComment(type.documentation));
			const parameters = type.typeParameters.length
				? `<${type.typeParameters.map(parameter => parameter.id).join(", ")}>`
				: "";
			const cases = type.cases.map(variantCase => {
        const fields = variantCase.fields.map(field =>
          `readonly ${field.name}: ${typeScriptType(field.type, typeMap)}`,
        );
        return `Readonly<{ readonly kind: ${quote(variantCase.name)}${fields.length ? `; ${fields.join("; ")}` : ""} }>`;
			});
			output.push(`export type ${type.name}${parameters} = ${cases.join(" | ")};`, "");
		}
	}
	return output;
};

const declarationsForResource = (ir, typeId) => ({
	constructors: ir.declarations.filter(
		declaration =>
			declaration.kind === "constructor" && namedTypeId(declaration.result.type) === typeId,
	)
	, methods: ir.declarations.filter(
		declaration =>
			declaration.kind === "method" && namedTypeId(declaration.receiver?.type) === typeId,
	)
	, properties: ir.declarations.filter(
		declaration =>
			declaration.kind === "property" && namedTypeId(declaration.receiver?.type) === typeId,
	)
	, staticMethods: ir.declarations.filter(
		declaration => declaration.kind === "static-method" && declaration.owner === typeId,
	)
});

const groupFunctions = declarations => {
	const groups = new Map();
	for(const declaration of declarations)
	{
		const group = groups.get(declaration.name) ?? [];
		group.push(declaration);
		groups.set(declaration.name, group);
	}
	return groups;
};

const propertyGroups = properties => {
	const groups = new Map();
	for(const property of properties)
	{
		const group = groups.get(property.name) ?? { name: property.name };
		const role = property.parameters.length === 0 ? "getter" : "setter";
		if(group[role])
		{
			fail("duplicate-property-accessor", `${property.name} has two ${role}s`, {
				property: property.name
				, declarations: [group[role].id, property.id]
			});
		}
		group[role] = property;
		groups.set(property.name, group);
	}
	for(const group of groups.values())
	{
		if(
			group.getter
      && group.setter
      && canonicalizeJsonValue(group.getter.result.type, "property.getter.type")
        !== canonicalizeJsonValue(group.setter.parameters[0].type, "property.setter.type")
		) {
			fail("property-type-mismatch", `${group.name} getter and setter disagree`, {
				property: group.name
			});
		}
	}
	return [...groups.values()];
};

const ensureSupportedGenerics = declaration => {
	if(declaration.typeParameters.length > 0)
	{
		fail("unsupported-generic", `${declaration.id} requires target monomorphization metadata`, {
			declaration: declaration.id
		});
	}
};

const ensureUniqueSurface = ir => {
	const exports = new Map();
	const addExport = (name, id) => {
		if(exports.has(name))
		{
			fail("duplicate-public-name", `${name} is exported by both ${exports.get(name)} and ${id}`, {
				name
				, declarations: [exports.get(name), id]
			});
		}
		exports.set(name, id);
	};
	for(const error of projectedErrors(ir)) addExport(error.name, error.id);
	for(const type of ir.types.filter(item => item.kind === "resource"))
	{
		addExport(type.name, type.id);
		const members = ir.declarations.filter(
			declaration =>
				(new Set(["method", "property"]).has(declaration.kind)
          && namedTypeId(declaration.receiver?.type) === type.id)
        || (declaration.kind === "static-method" && declaration.owner === type.id),
		);
		const methodNames = new Map([["dispose", "generated lifecycle method"]]);
		for(const member of members)
		{
			if(
				methodNames.has(member.name)
        && !(member.kind === "property" && methodNames.get(member.name) === "property")
			) {
				fail(
					"duplicate-public-name",
					`${type.name}.${member.name} conflicts with ${methodNames.get(member.name)}`,
					{ name: member.name, declaration: member.id },
				);
			}
			methodNames.set(member.name, member.kind === "property" ? "property" : member.id);
		}
		propertyGroups(members.filter(member => member.kind === "property"));
	}
	for(const [name, declarations] of groupFunctions(
		ir.declarations.filter(item => item.kind === "function"),
	)) {
		if(declarations.length > 1) compileOverloadV1(ir, name);
		addExport(name, declarations.map(declaration => declaration.id).join(","));
	}
	if(hostSubtypeCallbacks(ir).size) addExport("withRecovery", "generated checked-callback recovery helper");
};

const emitDeclarations = (original, typeMap, threaded = false, immediate) => {
	const ir = javascriptSignatures(original);
	const output = [
		`// Generated from Binding IR SHA-256 ${hashBindingIr(original)}.`
		, `import { runtime } from "./internal/runtime.mjs";`
		, `import * as validate from "./internal/validators.mjs";`
		, ""
	];
	const exports = [];
	const consumed = new Set();
	const errors = projectedErrors(ir);
	const recoveryCallbacks = hostSubtypeCallbacks(ir, typeMap);

	if(errors.length > 0)
	{
		output.push(
			"const translateDeclaredError = error => {",
			'  if (error?.code !== "declared-error") throw error;',
			"  switch (error.details?.errorId) {",
		);
		for(const error of errors)
		{
			const construction = threaded && error.id==="error:JavaScriptCallbackError" ? `Object.assign(new ${error.name}({cause:error.details.payload}),{phase:error.details.phase})` : error.payload === null ? `new ${error.name}({ cause: error })` : `new ${error.name}(error.details.payload, { cause: error })`;
			output.push(`    case ${quote(error.id)}: return ${construction};`);
		}
		output.push("    default: throw error;", "  }", "};", "");
	}

	for(const error of errors)
	{
		output.push(docComment(error.documentation));
		output.push(`export class ${error.name} extends Error {`);
		if(error.payload === null)
		{
			const message = error.id === "error:IO.Error" || (threaded && error.id === "error:TaskIO.Error") || immediate?.some(m=>m.stepIO && m.stepId===error.id) ? `options?.cause?.message ?? ${quote(error.documentation.summary)}` : quote(error.documentation.summary);
			output.push(`  constructor(options) {`, `    super(${message}, options);`);
		} else
		{
			output.push(
				"  constructor(payload, options) {",
				`    super(${quote(error.documentation.summary)}, options);`,
				"    this.payload = payload;",
			);
		}
		output.push(
			`    this.name = ${quote(error.name)};`,
			`    this.code = ${quote(error.id)};`,
			"  }",
			"}",
			"",
		);
		exports.push(error.name);
	}

	for(const type of ir.types.filter(item => item.kind === "resource"))
	{
		const { constructors, methods, properties, staticMethods } = declarationsForResource(ir, type.id);
		if(threaded)
		{
			const kind="lease:"+type.source.extensions["lean-bridge.dev/resource-identity"];
			output.push(docComment(type.documentation),`export const ${type.name} = runtime.resourceClass(${quote(kind)});`,"");
			exports.push(type.name); continue;
		}
		if(constructors.length !== 1)
		{
			fail("resource-constructor-count", `${type.id} requires exactly one constructor`, {
				resource: type.id
				, actual: constructors.length
			});
		}
		const constructor = constructors[0];
		ensureSupportedGenerics(constructor);
		methods.forEach(ensureSupportedGenerics);
		properties.forEach(ensureSupportedGenerics);
		staticMethods.forEach(ensureSupportedGenerics);
		consumed.add(constructor.id);
		methods.forEach(method => consumed.add(method.id));
		properties.forEach(property => consumed.add(property.id));
		staticMethods.forEach(method => consumed.add(method.id));
		output.push(docComment(type.documentation));
		output.push(`export class ${type.name} {`);
		output.push(`  constructor(${constructor.parameters.map(parameter => parameter.name).join(", ")}) {`);
		emitJavaScriptDefaults(output, constructor.parameters, typeMap, "    ");
		constructor.parameters.forEach(parameter => {
      output.push(
        `    validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(`${constructor.name}.${parameter.name}`)});`,
      );
		});
		output.push(
			`    runtime.construct(${quote(constructor.id)}, this, [${constructor.parameters.map(parameter => parameter.name).join(", ")}]);`,
			"  }",
			"",
		);
		for(const method of staticMethods)
		{
			const asyncPrefix = method.resultMode === "promise" ? "async " : "";
			output.push(`  static ${asyncPrefix}${method.name}(${method.parameters.map(parameter => parameter.name).join(", ")}) {`);
			emitJavaScriptDefaults(output, method.parameters, typeMap, "    ");
			method.parameters.forEach(parameter => {
        output.push(
          `    validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(`${method.name}.${parameter.name}`)});`,
        );
			});
			const operation = new Set(["iterator", "async-iterator"]).has(method.resultMode)
				? method.resultMode === "iterator" ? "iterate" : "iterateAsync"
				: "call";
			const awaitPrefix = method.resultMode === "promise" ? "await " : "";
			output.push(
				`    const result = ${awaitPrefix}runtime.${operation}(${quote(method.id)}, [${method.parameters.map(parameter => parameter.name).join(", ")}]);`,
			);
			if(new Set(["value", "promise"]).has(method.resultMode))
			{
				output.push(
					`    validate.${validatorName(method.result.type, typeMap)}(result, ${quote(`${method.name}.result`)});`,
				);
			}
			output.push("    return result;", "  }", "");
		}
		for(const method of methods)
		{
			const asyncPrefix = method.resultMode === "promise" ? "async " : "";
			output.push(`  ${asyncPrefix}${method.name}(${method.parameters.map(parameter => parameter.name).join(", ")}) {`);
			emitJavaScriptDefaults(output, method.parameters, typeMap, "    ");
			method.parameters.forEach(parameter => {
        output.push(
          `    validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(`${method.name}.${parameter.name}`)});`,
        );
			});
			const awaitPrefix = method.resultMode === "promise" ? "await " : "";
			output.push(
				`    const result = ${awaitPrefix}runtime.method(${quote(method.id)}, this, [${method.parameters.map(parameter => parameter.name).join(", ")}]);`,
			);
			if(new Set(["iterator", "async-iterator"]).has(method.resultMode))
			{
				output.push("    return result;");
			} else if(method.result.type.kind === "named" && typeMap.get(method.result.type.id)?.kind === "resource")
			{
				output.push("    return result;");
			} else
			{
				output.push(
					`    validate.${validatorName(method.result.type, typeMap)}(result, ${quote(`${method.name}.result`)});`,
					"    return result;",
				);
			}
			output.push("  }", "");
		}
		for(const property of propertyGroups(properties))
		{
			if(property.getter)
			{
				output.push(`  get ${property.name}() {`);
				output.push(
					`    const result = runtime.method(${quote(property.getter.id)}, this, []);`,
					`    validate.${validatorName(property.getter.result.type, typeMap)}(result, ${quote(`${property.name}.result`)});`,
					"    return result;",
					"  }",
					"",
				);
			}
			if(property.setter)
			{
				const parameter = property.setter.parameters[0];
				output.push(`  set ${property.name}(${parameter.name}) {`);
				output.push(
					`    validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(`${property.name}.${parameter.name}`)});`,
					`    runtime.method(${quote(property.setter.id)}, this, [${parameter.name}]);`,
					"  }",
					"",
				);
			}
		}
		output.push(
			"  dispose() {",
			"    return runtime.dispose(this);",
			"  }",
			"}",
			`if (Symbol.dispose) Object.defineProperty(${type.name}.prototype, Symbol.dispose, { value: ${type.name}.prototype.dispose });`,
			"",
		);
		exports.push(type.name);
	}

	const functionsByName = groupFunctions(
		ir.declarations.filter(declaration => declaration.kind === "function"),
	);
	for(const declaration of ir.declarations)
	{
		if(consumed.has(declaration.id)) continue;
		if(declaration.kind !== "function")
		{
			fail("unsupported-declaration-kind", `${declaration.id} uses ${declaration.kind}`, {
				declaration: declaration.id
				, kind: declaration.kind
			});
		}
		const overloads = functionsByName.get(declaration.name);
		if(overloads.length > 1)
		{
			const dispatch = compileOverloadV1(ir, declaration.name);
			for(const branch of overloads)
			{
				ensureSupportedGenerics(branch);
				consumed.add(branch.id);
			}
			output.push(
				docComment(declaration.documentation, [
					`Generated overloads: ${dispatch.branches.map(branch => branch.overloadKey).join(", ")}.`
				]),
				`export function ${declaration.name}(...args) {`,
				"  switch (args.length) {",
			);
			for(const branch of dispatch.branches)
			{
				const target = overloads.find(item => item.id === branch.declarationId);
				const refinements = declarationRefinements(target, ir.types);
				const parameterExpressions = target.parameters.map(parameter => parameter.name);
				output.push(`    case ${branch.arity}: {`);
				if(target.parameters.length > 0)
				{
					output.push(
						`      const [${target.parameters.map(parameter => parameter.name).join(", ")}] = args;`,
					);
				}
				for(const [index, parameter] of target.parameters.entries())
				{
					output.push(
						`      validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(`${target.name}.${parameter.name}`)});`,
					);
					emitFinCheck(output, refinements.parameters[index], parameter.name, `${target.name}.${parameter.name}`, "      ", parameterExpressions);
				}
				const mappedErrors = declarationErrors(ir, target);
				const indent = mappedErrors.length > 0 ? "        " : "      ";
				if(mappedErrors.length > 0) output.push("      try {");
				output.push(
					`${indent}const result = runtime.call(${quote(target.id)}, [${target.parameters.map(parameter => parameter.name).join(", ")}]);`,
					`${indent}validate.${validatorName(target.result.type, typeMap)}(result, ${quote(`${target.name}.result`)});`,
				);
				emitFinCheck(output, refinements.result, "result", `${target.name}.result`, indent);
				output.push(`${indent}return result;`);
				if(mappedErrors.length > 0)
				{
					output.push(
						"      } catch (error) {",
						"        throw translateDeclaredError(error);",
						"      }",
					);
				}
				output.push("    }");
			}
			const accepted = dispatch.branches.map(branch => branch.arity).join(" or ");
			output.push(
				`    default: throw new TypeError(${quote(`${declaration.name} expects ${accepted} arguments`)});`,
				"  }",
				"}",
				"",
			);
			exports.push(declaration.name);
			continue;
		}
		if(declaration.typeParameters.length > 0)
		{
			const plan = compileGenericSpecializationV1(ir, declaration.id);
			const parameter = declaration.parameters[0];
			output.push(editorComment(ir, declaration) ?? docComment(declaration.documentation));
			output.push(`export function ${declaration.name}(${parameter.name}) {`);
			for(const branch of plan.branches)
			{
				const condition = branch.guard === "bytes" ? `${parameter.name} instanceof Uint8Array` : `typeof ${parameter.name} === ${quote(branch.guard)}`;
				output.push(`  if (${condition}) {`);
				output.push(
					`    validate.${validatorName(branch.type, typeMap)}(${parameter.name}, ${quote(`${declaration.name}.${parameter.name}`)});`,
					`    const result = runtime.call(${quote(declaration.id)}, [${parameter.name}]);`,
					`    validate.${validatorName(branch.type, typeMap)}(result, ${quote(`${declaration.name}.result`)});`,
					"    return result;",
					"  }",
				);
			}
			output.push(
				`  throw new TypeError(${quote(`${declaration.name} does not support this value type`)});`,
				"}",
				"",
			);
			exports.push(declaration.name);
			continue;
		}
		ensureSupportedGenerics(declaration);
		if(threaded)
		{
			// Do not add "async": it would wrap and lose the native Promise's
			// cancellation method. Iterator failures occur at next(), not open().
			const translate = declarationErrors(ir,declaration).length ? ", translateDeclaredError" : "";
			output.push(editorComment(ir, declaration) ?? docComment(declaration.documentation)
				, `export function ${declaration.name}(${declaration.parameters.map(p => p.name).join(", ")}) {`
				, `  return runtime.invoke(${quote(declaration.id)}, Array.from(arguments)${translate});`, "}", "");
			exports.push(declaration.name); continue;
		}
		const refinements = declarationRefinements(declaration, ir.types);
		const asyncPrefix = declaration.resultMode === "promise" ? "async " : "";
		output.push(editorComment(ir, declaration) ?? docComment(declaration.documentation));
		output.push(
			`export ${asyncPrefix}function ${declaration.name}(${declaration.parameters.map(parameter => parameter.name).join(", ")}) {`,
		);
		emitInputChecks(output, declaration, typeMap, refinements);
		const operation = declaration.resultMode === "iterator" ? "iterate" : declaration.resultMode === "async-iterator" ? "iterateAsync" : "call";
		const callbackWrapper = (type, value, path, position = null) => {
			const definition = typeMap.get(type.id);
			if(definition?.kind !== "callback" || !(nominalRefinementEntries(ir.types).length || callbackDefinitionRefinement(definition, ir.types))) return value;
			const wrapped = `validate.wrap${definition.name}(${value}, ${quote(path)}, ${position})`;
			return recoveryCallbacks.has(type.id) ? `runtime.prepareCallback(${value}, ${wrapped})` : wrapped;
		};
		const awaitPrefix = declaration.resultMode === "promise" ? "await " : "";
		const mappedErrors = declarationErrors(ir, declaration);
		const indent = mappedErrors.length > 0 ? "    " : "  ";
		if(mappedErrors.length > 0) output.push("  try {");
		output.push(
			`${indent}const result = ${awaitPrefix}runtime.${operation}(${quote(declaration.id)}, [${declaration.parameters.map((parameter, index) => callbackWrapper(parameter.type, parameter.name, `${declaration.name}.${parameter.name}`, index)).join(", ")}]${mappedErrors.length && immediate?.some(m=>m.cursor && m.id===declaration.id)?", translateDeclaredError":""});`,
		);
		if(new Set(["value", "promise"]).has(declaration.resultMode))
		{
			output.push(
				`${indent}validate.${validatorName(declaration.result.type, typeMap)}(result, ${quote(`${declaration.name}.result`)});`,
			);
			emitFinCheck(output, refinements.result, "result", `${declaration.name}.result`, indent);
		}
		output.push(`${indent}return ${callbackWrapper(declaration.result.type, "result", `${declaration.name}.result`)};`);
		if(mappedErrors.length > 0)
		{
			output.push(
				"  } catch (error) {",
				"    throw translateDeclaredError(error);",
				"  }",
			);
		}
		output.push("}", "");
		exports.push(declaration.name);
	}

	if(recoveryCallbacks.size)
	{
		output.push("export function withRecovery(operation, recovery) { return runtime.withRecovery(operation, recovery); }", "");
		exports.push("withRecovery");
	}
	output.push(`export default Object.freeze({ ${exports.join(", ")} });`, "");
	return { source: output.join("\n"), exports };
};

const validatorName = (typeRef, typeMap) => {
	if(typeRef.kind === "named") return `assert${typeMap.get(typeRef.id)?.name}`;
	if(typeRef.kind === "primitive")
	{
		return `assert${typeRef.name[0].toUpperCase()}${typeRef.name.slice(1)}`;
	}
	if(typeRef.kind === "apply" && typeRef.constructor === "array")
	{
		return `assertArrayOf${validatorName(typeRef.arguments[0], typeMap).slice("assert".length)}`;
	}
	if(typeRef.kind === "apply" && ["host-null", "list", "option", "result", "tuple"].includes(typeRef.constructor))
		return `assertApplied$${sha256(canonicalizeJsonValue(typeRef, "validator")).slice(0, 20)}`;
	fail("unsupported-validator", "The JavaScript POC cannot emit this validator", { typeRef });
};

const emitValidators = (ir, typeMap) => {
	const subtype = tree => tree?.kind === "subtype" || (tree?.arguments ?? []).some(subtype)
		|| (tree?.fields ?? []).some(field => subtype(field.refinement))
		|| (tree?.cases ?? []).some(branch => branch.fields.some(field => subtype(field.refinement)));
	const nominal = tree => ["record", "variant", "checked-record"].includes(tree?.kind)
		|| (tree?.arguments ?? []).some(nominal);
	const nominalSites = ir.declarations.some(item => {
		const value = declarationRefinements(item, ir.types);
		return [...value.parameters, value.result].some(nominal);
	}) || ir.types.some(type => {
		const value = type.kind === "callback" ? callbackDefinitionRefinement(type, ir.types) : null;
		return value && [...value.parameters, value.result].some(nominal);
	});
	// A Subtype leaf below a structural or nominal tree is a Lean-side check; callback
	// trees carry the same leaves inside their directional records.
	const structuralSubtype = ir.declarations.some(item => {
		const value = declarationRefinements(item, ir.types);
		return [...value.parameters, value.result].some(tree => (tree?.arguments || nominal(tree)) && subtype(tree));
	}) || ir.types.some(type => {
		const value = type.kind === "callback" ? callbackDefinitionRefinement(type, ir.types) : null;
		return value && [...value.parameters, value.result].some(tree => (tree?.arguments || nominal(tree)) && subtype(tree));
	});
	const lines = [
		"// Generated copied-value validators. This file is package-internal."
		, ...ir.types.some(type => type.kind === "callback") ? [
			"const invalidPaths = new WeakMap();"
			, "const invalid = (path, expected) => { const error = new TypeError(`${path} must be ${expected}`); invalidPaths.set(error, path); throw error; };"
		] : ["const invalid = (path, expected) => { throw new TypeError(`${path} must be ${expected}`); };"]
		, "export const assertUnit = (value, path) => { if (value !== undefined) invalid(path, \"undefined\"); return value; };"
		, "export const assertBool = (value, path) => { if (typeof value !== \"boolean\") invalid(path, \"boolean\"); return value; };"
		, "export const assertUint8 = (value, path) => { if (!Number.isInteger(value) || value < 0 || value > 0xff) invalid(path, \"uint8\"); return value; };"
		, "export const assertUint16 = (value, path) => { if (!Number.isInteger(value) || value < 0 || value > 0xffff) invalid(path, \"uint16\"); return value; };"
		, "export const assertUint32 = (value, path) => { if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) invalid(path, \"uint32\"); return value; };"
		, "export const assertInt8 = (value, path) => { if (!Number.isInteger(value) || value < -0x80 || value > 0x7f) invalid(path, \"int8\"); return value; };"
		, "export const assertInt16 = (value, path) => { if (!Number.isInteger(value) || value < -0x8000 || value > 0x7fff) invalid(path, \"int16\"); return value; };"
		, "export const assertInt32 = (value, path) => { if (!Number.isInteger(value) || value < -0x80000000 || value > 0x7fffffff) invalid(path, \"int32\"); return value; };"
		, "export const assertUsize = assertUint32;"
		, "export const assertIsize = assertInt32;"
		, "const assertBigInt = (value, path) => { if (typeof value !== \"bigint\") invalid(path, \"bigint\"); return value; };"
		, "export const assertUint64 = (value, path) => { assertBigInt(value, path); if (value < 0n || value > 0xffffffffffffffffn) invalid(path, \"uint64\"); return value; };"
		, "export const assertInt64 = (value, path) => { assertBigInt(value, path); if (value < -0x8000000000000000n || value > 0x7fffffffffffffffn) invalid(path, \"int64\"); return value; };"
		, "export const assertInt = assertBigInt;"
		, "export const assertNat = (value, path) => { assertBigInt(value, path); if (value < 0n) invalid(path, \"non-negative bigint\"); return value; };"
		, "export const assertFin = (value, bound, path) => { assertNat(value, path); if (value >= BigInt(bound)) invalid(path, `bigint below ${bound}`); return value; };"
		, ...(nominalRefinementEntries(ir.types).length || ir.types.some(type => type.kind === "callback" && callbackDefinitionRefinement(type, ir.types)) || ir.declarations.some(item => {
			const value = declarationRefinements(item, ir.types);
			return [...value.parameters, value.result].some(refinement => refinement && !["fin", "fin-parameter", "subtype", "checked-record"].includes(refinement.kind));
		})) ? [
				"export const assertNestedFin = (value, refinement, path) => {"
				, structuralSubtype ? "  if (refinement === null || refinement.kind === 'subtype') return;" : "  if (refinement === null) return;"
				, "  if (refinement.kind === 'fin') { assertFin(value, refinement.bound, path); return; }"
				, ...nominalSites ? [
					"  if (refinement.kind === 'record' || refinement.kind === 'checked-record' || refinement.kind === 'variant') {"
					, "    const fields = refinement.kind === 'variant' ? refinement.cases.find(branch => branch.name === value.kind).fields : refinement.fields;"
					, "    for (const field of fields) {"
					, "      const fieldPath = path + '.' + field.name, fieldRefinement = field.refinement;"
					, "      if (fieldRefinement?.kind === 'fin-field') {"
					, "        const boundPath = path + '.' + fieldRefinement.field, bound = value[fieldRefinement.field];"
					, "        assertNat(bound, boundPath); assertFin(value[field.name], bound, fieldPath);"
					, "      } else assertNestedFin(value[field.name], fieldRefinement, fieldPath);"
					, "    }"
					, "    return;"
					, "  }"
				] : []
				, "  const child = (index, value, suffix) => assertNestedFin(value, refinement.arguments[index], path + suffix);"
				, "  if (refinement.kind === 'array' || refinement.kind === 'list') { value.forEach((item, index) => child(0, item, '[' + index + ']')); return; }"
				, "  if (refinement.kind === 'host-null') { if (value !== null) child(0, value, ''); return; }"
				, "  if (refinement.kind === 'option') { if (value.tag === 'some') child(0, value.value, '.value'); return; }"
				, "  if (refinement.kind === 'tuple') { child(0, value[0], '[0]'); child(1, value[1], '[1]'); return; }"
				, "  if (Object.hasOwn(value, 'ok')) child(0, value.ok, '.ok'); else child(1, value.error, '.error');"
				, "};"
		] : []
		, "const assertNumber = (value, path) => { if (typeof value !== \"number\") invalid(path, \"number\"); return value; };"
		, "export const assertFloat32 = assertNumber;"
		, "export const assertFloat64 = assertNumber;"
		, "export const assertString = (value, path) => { if (typeof value !== \"string\") invalid(path, \"string\"); return value; };"
		, "export const assertChar = (value, path) => { if (typeof value !== \"string\" || value.length === 0 || value.length > 2) invalid(path, \"one Unicode scalar\"); const point = value.codePointAt(0); if ((point >= 0xd800 && point <= 0xdfff) || value.length !== (point > 0xffff ? 2 : 1)) invalid(path, \"one Unicode scalar\"); return value; };"
		, "export const assertBytes = (value, path) => { if (!(value instanceof Uint8Array)) invalid(path, \"Uint8Array\"); return value; };"
		, ""
	];
	return `${lines.join("\n")}\n${emitCopiedValidators(ir, typeMap, validatorName)}`;
};

const emitTypeScript = (original, typeMap, threaded = false, immediate) => {
	const ir = javascriptSignatures(original);
	const ownedCallable = ir.declarations.some(declaration =>
		declaration.result.type.kind === "named"
		&& typeMap.get(declaration.result.type.id)?.kind === "callback"
		&& declaration.result.ownership === "lease");
	const disposable = ownedCallable || ir.types.some(type => type.kind === "resource");
	const lines = [
		`// Generated from Binding IR SHA-256 ${hashBindingIr(original)}.`
		, ...disposable ? ['/// <reference lib="esnext.disposable" />'] : []
		, ...emitTypeDeclarations(ir, typeMap)
	];
	if(ownedCallable)
	{
		lines.push(
			"export interface LeanOwnedCallable {",
			"  readonly disposed: boolean;",
			"  dispose(): boolean;",
			"  [Symbol.dispose](): void;",
			"}",
			"",
		);
	}
	const exports = [];
	const consumed = new Set();
	const recoveryCallbacks = hostSubtypeCallbacks(ir, typeMap);
	for(const error of projectedErrors(ir))
	{
		lines.push(docComment(error.documentation), `export declare class ${error.name} extends Error {`);
		lines.push(`  readonly code: ${quote(error.id)};`);
		if(threaded && error.id==="error:JavaScriptCallbackError") lines.push('  readonly phase: "factory" | "task";');
		if(error.payload !== null)
		{
			lines.push(`  readonly payload: ${typeScriptType(error.payload, typeMap)};`);
			lines.push(
				`  constructor(payload: ${typeScriptType(error.payload, typeMap)}, options?: ErrorOptions);`,
			);
		} else
		{
			lines.push("  constructor(options?: ErrorOptions);");
		}
		lines.push("}", "");
		exports.push(error.name);
	}
	for(const type of ir.types.filter(item => item.kind === "resource"))
	{
		const { constructors, methods, properties, staticMethods } = declarationsForResource(ir, type.id);
		if(threaded)
		{
			const hash=type.source.extensions["lean-bridge.dev/resource-identity"];
			lines.push(docComment(type.documentation)
				, `export type ${type.name} = import("@lean-bridge/runtime").LeanTaskLease<${quote(hash)}>;`
				, `export declare const ${type.name}: { readonly prototype: ${type.name}; [Symbol.hasInstance](value: unknown): value is ${type.name} };`,"");
			continue;
		}
		const constructor = constructors[0];
		lines.push(docComment(type.documentation), `export declare class ${type.name} {`);
		lines.push(`  constructor(${constructor.parameters.map(parameter => parameterType(parameter, typeMap)).join(", ")});`);
		consumed.add(constructor.id);
		for(const method of staticMethods)
		{
			consumed.add(method.id);
			lines.push(
				`  static ${method.name}(${method.parameters.map(parameter => parameterType(parameter, typeMap)).join(", ")}): ${deliveredType(method, typeMap)};`,
			);
		}
		for(const method of methods)
		{
			consumed.add(method.id);
			lines.push(
				`  ${method.name}(${method.parameters.map(parameter => parameterType(parameter, typeMap)).join(", ")}): ${deliveredType(method, typeMap)};`,
			);
		}
		for(const property of propertyGroups(properties))
		{
			if(property.getter) consumed.add(property.getter.id);
			if(property.setter) consumed.add(property.setter.id);
			const propertyType = property.getter
				? property.getter.result.type
				: property.setter.parameters[0].type;
			lines.push(
				`  ${property.setter ? "" : "readonly "}${property.name}: ${typeScriptType(propertyType, typeMap)};`,
			);
		}
		lines.push("  dispose(): void;", "  [Symbol.dispose](): void;", "}", "");
		exports.push(type.name);
	}
	for(const declaration of ir.declarations)
	{
		if(consumed.has(declaration.id)) continue;
		lines.push(editorComment(ir, declaration) ?? docComment(declaration.documentation));
		if(declaration.typeParameters.length > 0)
		{
			const plan = compileGenericSpecializationV1(ir, declaration.id);
			for(const branch of plan.branches)
			{
				lines.push(
					`export declare function ${declaration.name}(${plan.parameter}: ${typeScriptType(branch.type, typeMap)}): ${typeScriptType(branch.type, typeMap)};`,
				);
			}
			lines.push("");
		} else
		{
			lines.push(
				`export declare function ${declaration.name}(${declaration.parameters.map(parameter => parameterType(parameter, typeMap)).join(", ")}): ${deliveredType(declaration, typeMap, threaded, immediate?.some(m=>m.cursor && m.id===declaration.id))};`,
				"",
			);
		}
		exports.push(declaration.name);
	}
	if(recoveryCallbacks.size)
	{
		lines.push("export declare function withRecovery<Args extends readonly unknown[], Result>(operation: (...args: Args) => Result, recovery: Result): (...args: Args) => Result;", "");
		exports.push("withRecovery");
	}
	const uniqueExports = [...new Set(exports)];
	lines.push("declare const bindings: Readonly<{", ...uniqueExports.map(name => `  readonly ${name}: typeof ${name};`), "}>;", "export default bindings;", "");
	return lines.join("\n");
};

const emitDocumentation = ir => {
	const lines = [
		`# ${ir.component.name}`
		, ""
		, ir.documentation.summary
		, ""
		, `Binding IR SHA-256: \`${hashBindingIr(ir)}\``
		, ""
		, "## Exports"
		, ""
	];
	for(const type of ir.types.filter(item => item.kind === "resource"))
	{
		lines.push(`### ${type.name}`, "", type.documentation.summary, "");
	}
	for(const declaration of ir.declarations.filter(item => item.kind === "function"))
	{
		lines.push(`### ${declaration.name}`, "", declaration.documentation.summary, "");
	}
	for(const error of projectedErrors(ir))
	{
		lines.push(`### ${error.name}`, "", error.documentation.summary, "");
	}
	lines.push("## Assurance", "");
	for(const claim of ir.assurance)
	{
		lines.push(`- \`${claim.state}\` ${claim.claim}`);
	}
	lines.push("");
	return lines.join("\n");
};

/**
 * Compiles Binding IR into the validated JavaScript projection model.
 *
 * @param ir - Binding IR document that defines the source types and operations.
 * @param threadedTaskIdentity - Compiled copied-task identity, only for the pthread profile.
 * @param immediateIdentity - Compiled synchronous cursor identity, only for the direct-pull profile.
 */
export const compileJavaScriptPackageModel = (ir, threadedTaskIdentity, immediateIdentity) => {
	if(immediateIdentity!==undefined && threadedTaskIdentity!==undefined) throw new TypeError("Conflicting JavaScript delivery modes");
	if(ir.schemaVersion === 4 && threadedTaskIdentity === undefined && immediateIdentity === undefined) return compileOwnedJavaScriptPackageModel(ir);
	validateBindingIr(ir);
	const taskAbi = threadedTaskIdentity === undefined ? null : javaScriptTaskAbi(ir,threadedTaskIdentity);
	const immediate = immediateIdentity===undefined ? undefined : javaScriptIOAbi(ir,immediateIdentity).methods;
	if(immediate && !immediate.some(m=>m.cursor)) throw new TypeError("Immediate JavaScript delivery requires a checked pull protocol");
	const coverage = analyzeJavaScriptCoverage(ir,taskAbi?.methods,immediate);
	if(!coverage.supported)
	{
		const first = coverage.gaps[0];
		fail(first.code, first.message, first.details);
	}
	ensureUniqueSurface(ir);
	const typeMap = new Map(ir.types.map(type => [type.id, type]));
	return Object.freeze({ ir, typeMap, ...(taskAbi ? {threaded: true} : {}), ...immediate?{immediate}:{} });
};

const emitInputChecks = (output, declaration, typeMap, refinements) => {
	const expressions = declaration.parameters.map(parameter => parameter.name);
	emitJavaScriptDefaults(output, declaration.parameters, typeMap, "  ");
	declaration.parameters.forEach((parameter, index) => {
		const path = `${declaration.name}.${parameter.name}`;
		output.push(`  validate.${validatorName(parameter.type, typeMap)}(${parameter.name}, ${quote(path)});`);
		emitFinCheck(output, refinements.parameters[index], parameter.name, path, "  ", expressions);
	});
};

/**
 * Renders and lays out deterministic JavaScript package files from one model.
 *
 * @param model - Validated JavaScript package projection model.
 */
export const renderJavaScriptPackageLayout = model => {
	if(model.kind === "owned-javascript-package") return renderOwnedJavaScriptPackageLayout(model);
	const { ir, typeMap } = model;
	const generated = emitDeclarations(ir, typeMap, model.threaded, model.immediate);
	const checked = checkedInputFiles(javascriptSignatures(ir), (output, item) =>
		emitInputChecks(output, item, typeMap, declarationRefinements(item, ir.types)));
	const packageManifest = {
		version: ir.component.version
		, type: "module"
		, sideEffects: false
		, types: "./index.d.ts"
		, exports: {
			".": {
				types: "./index.d.ts"
				, import: "./index.mjs"
				, default: "./index.mjs"
			}
			, ...checked["checked.mjs"] ? { "./checked": {
				types: "./checked.d.ts", import: "./checked.mjs", default: "./checked.mjs"
			} } : {}
		}
		, files: [
			"index.mjs"
			, "index.d.ts"
			, "README.md"
			, "binding-manifest.json"
			, "internal"
			, ...Object.keys(checked)
		]
	};
	const generatedFiles = [
		"index.mjs"
		, "index.d.ts"
		, "internal/validators.mjs"
		, "README.md"
		, "binding-manifest.json"
		, "package.json"
		, ...Object.keys(checked)
	];
	const manifest = {
		schemaVersion: 1
		, component: ir.component.id
		, bindingIrSha256: hashBindingIr(ir)
		, generator: {
			id: "lean-wasm/javascript"
			, version: 1
		}
		, exports: generated.exports
		, files: generatedFiles
		, requiredInternalFiles: ["internal/runtime.mjs"]
	};
	const files = {
		"index.mjs": generated.source
		, "index.d.ts": emitTypeScript(ir, typeMap, model.threaded, model.immediate)
		, "internal/validators.mjs": emitValidators(ir, typeMap)
		, "README.md": emitDocumentation(ir)
		, "binding-manifest.json": `${JSON.stringify(manifest, null, 2)}\n`
		, "package.json": `${JSON.stringify(packageManifest, null, 2)}\n`
		, ...checked
	};
	return Object.freeze(files);
};

/**
 * Generates and audits a JavaScript package through explicit model and rendering stages.
 *
 * @param ir - Binding IR document that defines the source types and operations.
 * @param threadedTaskIdentity - Optional compiled pthread profile identity.
 * @param immediateIdentity - Optional compiled identity of a direct-pull component.
 */
export const generateJavaScriptPackage = (ir, threadedTaskIdentity, immediateIdentity) => {
	const model = compileJavaScriptPackageModel(ir, threadedTaskIdentity, immediateIdentity);
	const files = renderJavaScriptPackageLayout(model);
	auditJavaScriptPackage(ir, files);
	return files;
};
