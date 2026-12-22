/**
 * Checked copied arguments for generated ESM packages.
 *
 * @file
 */
import { componentRecursiveLimits } from "../../abi/component-recursive.mjs";
import { scalarCopyLimit } from "../../abi/component-scalars.mjs";
import { editorComment } from "./editor-docs.mjs";

/**
 * Select only copied operations with an input constraint. A constraint can
 * live on a nested record definition rather than on the parameter itself.
 *
 * @param ir - A validated binding document with ordinary function exports.
 */
export const copiedCheckSites = ir => {
	if(ir.types.some(type => ["callback", "resource"].includes(type.kind))) return [];
	const definitions = new Map(ir.types.map(type => [type.id, type]));
	const constrained = (type, seen) => {
		if(type.kind === "apply") return type.arguments.some(child => constrained(child, seen));
		if(type.kind !== "named" || seen.has(type.id)) return false;
		seen.add(type.id);
		const definition = definitions.get(type.id);
		if(definition.source.extensions["lean-lang.org/nominal-refinements"]) return true;
		if(definition.kind === "alias") return constrained(definition.target, seen);
		const fields = definition.kind === "variant"
			? definition.cases.flatMap(item => item.fields) : definition.fields;
		return fields.some(field => constrained(field.type, seen));
	};
	return ir.declarations.filter(item => item.kind === "function" && item.resultMode === "value"
		&& (item.source.extensions["lean-lang.org/refinements"]?.parameters.some(Boolean)
			|| item.parameters.some(parameter => constrained(parameter.type, new Set())))
		&& !ir.declarations.some(other => other !== item && other.name === item.name));
};

// Keep the raw copy private. Reapplying a pure constructor to that original
// input is safe; applying it to its own normalized output need not be.
const operations = `import * as ordinary from "./index.mjs";
import * as validate from "./internal/validators.mjs";
import { runtime } from "./internal/runtime.mjs";

function snapshot(args) {
  let nodes = ${componentRecursiveLimits.valueNodes}, bytes = ${scalarCopyLimit};
  function copy(value, depth) {
    if (--nodes < 0 || depth > ${componentRecursiveLimits.valueDepth}) throw new RangeError("Checked input exceeds copy limits");
    if (value === null || typeof value !== "object") return value;
    if (value instanceof Uint8Array) {
      if ((bytes -= value.byteLength) < 0) throw new RangeError("Checked input exceeds copy limits");
      return new Uint8Array(value);
    }
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (!array && prototype !== Object.prototype && prototype !== null) throw new TypeError("Expected plain input data");
    const output = array ? [] : Object.create(null);
    for (const key of Reflect.ownKeys(value)) {
      const field = Object.getOwnPropertyDescriptor(value, key);
      if (!field || !Object.hasOwn(field, "value")) throw new TypeError("Expected data fields, not accessors");
      if (array && key === "length") { output.length = field.value; continue; }
      Object.defineProperty(output, key, { value: copy(field.value, depth + 1), enumerable: field.enumerable });
    }
    return output;
  }
  return args.map(value => copy(value, 0));
}

function checked(id, invoke, prepare) {
  const inputs = new WeakMap();
  function create(...supplied) {
    const args = prepare(...snapshot(supplied));
    runtime.check(id, args);
    const token = Object.freeze(Object.create(null));
    inputs.set(token, args);
    return token;
  }
  function tryCreate(...args) {
    try { return { ok: true, value: create(...args) }; }
    catch (error) { return { ok: false, error }; }
  }
  function call(value) {
    if (arguments.length !== 1 || !inputs.has(value)) throw new TypeError("Expected inputs checked for this function");
    return invoke(...inputs.get(value));
  }
  return Object.freeze(Object.assign(call, { create, tryCreate }));
}
`;

const declarations = `import type * as ordinary from "./index.js";

declare const checkedInputs: unique symbol;
export type CheckedInputs<Id extends string> = { readonly [checkedInputs]: Id };
export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: unknown };
export interface CheckedOperation<Id extends string, Args extends unknown[], Output> {
  /** Run the function with a previously checked copy of its arguments. */
  (value: CheckedInputs<Id>): Output;
  /** Copy and validate the arguments. Throw if validation fails. */
  create(...args: Args): CheckedInputs<Id>;
  /** Copy and validate the arguments without running the operation. */
  tryCreate(...args: Args): CheckResult<CheckedInputs<Id>>;
}
`;

/**
 * Generate the opt-in subpath without changing the ordinary entry point.
 *
 * @param ir - Projected public JavaScript signatures.
 * @param emit - Emit the argument checks shared with the ordinary function.
 */
export const checkedInputFiles = (ir, emit) => {
	const sites = copiedCheckSites(ir);
	if(!sites.length) return {};
	const js = [operations], ts = [declarations];
	for(const [index, item] of sites.entries())
	{
		const id = JSON.stringify(item.id), fn = `ordinary.${item.name}`;
		const args = item.parameters.map(value => value.name).join(", ");
		js.push(`const op${index} = checked(${id}, ${fn}, function (${args}) {`
			, `  if (arguments.length > ${item.parameters.length}) throw new TypeError("Too many arguments");`);
		emit(js, item);
		js.push(`  return [${args}];`, "});", `export { op${index} as ${item.name} };`, "");
		const help = editorComment(ir, item);
		if(help) ts.push(help);
		ts.push(`export declare const ${item.name}: CheckedOperation<${id}, Parameters<typeof ${fn}>, ReturnType<typeof ${fn}>>;`, "");
	}
	return { "checked.mjs": js.join("\n"), "checked.d.ts": ts.join("\n") };
};
