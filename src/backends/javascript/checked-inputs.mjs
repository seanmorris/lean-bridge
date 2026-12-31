/**
 * Checked arguments for generated ESM packages.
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
	if(ir.types.some(type => type.kind === "resource" || type.kind === "callback"
		&& (type.callable.resultMode !== "value" || type.callable.invocation !== "many"
			|| type.callable.reentry !== "same-agent" || type.callable.selfDisposal !== "defer"))) return [];
	const definitions = new Map(ir.types.map(type => [type.id, type]));
	const constrained = (type, seen) => {
		if(type.kind === "apply") return type.arguments.some(child => constrained(child, seen));
		if(type.kind !== "named" || seen.has(type.id)) return false;
		seen.add(type.id);
		const definition = definitions.get(type.id);
		if(definition.kind === "callback") return true;
		if(definition.source.extensions["lean-lang.org/nominal-refinements"]) return true;
		if(definition.kind === "alias") return constrained(definition.target, seen);
		const fields = definition.kind === "variant"
			? definition.cases.flatMap(item => item.fields) : definition.fields;
		return fields.some(field => constrained(field.type, seen));
	};
	return ir.declarations.filter(item => item.kind === "function" && item.resultMode === "value"
		&& (item.parameters.length && definitions.get(item.result.type.id)?.kind === "callback"
			|| item.source.extensions["lean-lang.org/refinements"]?.parameters.some(Boolean)
			|| item.parameters.some(parameter => constrained(parameter.type, new Set())))
		&& !ir.declarations.some(other => other !== item && other.name === item.name));
};

// Registering a host callback validates its shape and recovery value. Its
// body runs only when Lean calls it during the actual operation.
const ownedCheckSites = ir => ir.declarations.filter(item => item.receiver || item.parameters.length);

// Keep the raw copy private. Reapplying a pure constructor to that original
// input is safe; applying it to its own normalized output need not be.
const operations = owned => `import * as ordinary from "./index.mjs";
${owned ? "" : 'import * as validate from "./internal/validators.mjs";\n'}\
import { runtime } from "./internal/runtime.mjs";

function snapshot(args) {
  let nodes = ${componentRecursiveLimits.valueNodes} - args.length, bytes = ${scalarCopyLimit};
  // This pass protects the token's private copy. The runtime separately enforces
  // the installed ABI's value limits and all type-specific constraints.
  const path = new Set(), stack = [];
  function capture(value, depth) {
    if (nodes < 0 || depth > 1024) throw new RangeError("Checked input exceeds copy limits");
    if (value === null || typeof value !== "object") return value;
${owned ? "    if (runtime.isIdentity(value)) return value;\n" : ""}\
    if (value instanceof Uint8Array) {
      if ((bytes -= value.byteLength) < 0) throw new RangeError("Checked input exceeds copy limits");
      return new Uint8Array(value);
    }
    if (path.has(value)) throw new RangeError("Cyclic checked input");
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (!array && prototype !== Object.prototype && prototype !== null) throw new TypeError("Expected plain input data");
    if (array && Object.getOwnPropertyDescriptor(value, "length").value > nodes) throw new RangeError("Checked input exceeds copy limits");
    const keys = Reflect.ownKeys(value);
    nodes -= keys.length - Number(array);
    if (nodes < 0) throw new RangeError("Checked input exceeds copy limits");
    const output = array ? [] : Object.create(null);
    path.add(value);
    stack.push({ value, output, array, keys, next: 0 });
    return output;
  }
  return args.map(input => {
    const root = capture(input, 0);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (frame.next === frame.keys.length) {
        path.delete(frame.value);
        stack.pop();
        continue;
      }
      const key = frame.keys[frame.next++];
      const field = Object.getOwnPropertyDescriptor(frame.value, key);
      if (!field || !Object.hasOwn(field, "value")) throw new TypeError("Expected data fields, not accessors");
      if (frame.array && key === "length") { frame.output.length = field.value; continue; }
      const value = capture(field.value, stack.length);
      Object.defineProperty(frame.output, key, { value, enumerable: field.enumerable });
    }
    return root;
  });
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

const declarations = owned => `import type * as ordinary from "./index.js";

declare const checkedInputs: unique symbol;
export type CheckedInputs<Id extends string> = { readonly [checkedInputs]: Id };
export type CheckResult<T> = { ok: true; value: T } | { ok: false; error: unknown };
export interface CheckedOperation<Id extends string, Args extends unknown[], Output> {
  /** ${owned ? "Run the function. Borrowed resources must still be valid." : "Run the function with a previously checked copy of its arguments."} */
  (value: CheckedInputs<Id>): Output;
  /** ${owned ? "Check the arguments without transferring resources. Throw on failure." : "Copy and validate the arguments. Throw if validation fails."} */
  create(...args: Args): CheckedInputs<Id>;
  /** ${owned ? "Check the arguments without running the operation or extending a borrow." : "Copy and validate the arguments without running the operation."} */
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
	const owned = ir.schemaVersion === 4;
	const sites = owned ? ownedCheckSites(ir) : copiedCheckSites(ir);
	if(!sites.length) return {};
	const js = [operations(owned)], ts = [declarations(owned)];
	for(const [index, item] of sites.entries())
	{
		const id = JSON.stringify(item.id), fn = `ordinary.${item.name}`;
		if(owned) js.push(`const op${index} = checked(${id}, ${fn}, (...args) => args);`);
		else
		{
			const args = item.parameters.map(value => value.name).join(", ");
			js.push(`const op${index} = checked(${id}, ${fn}, function (${args}) {`
				, `  if (arguments.length > ${item.parameters.length}) throw new TypeError("Too many arguments");`);
			emit(js, item);
			js.push(`  return [${args}];`, "});");
		}
		js.push(`export { op${index} as ${item.name} };`, "");
		const help = editorComment(ir, item);
		if(help) ts.push(help);
		ts.push(`export declare const ${item.name}: CheckedOperation<${id}, Parameters<typeof ${fn}>, ReturnType<typeof ${fn}>>;`, "");
	}
	return { "checked.mjs": js.join("\n"), "checked.d.ts": ts.join("\n") };
};
