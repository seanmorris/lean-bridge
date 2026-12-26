/** @file Optional diagnostics for the C callable graph, copied before the next native call. */
import { componentStructuredClosureRefusals } from "../../build/component-structured-callable-lean.mjs";
import { nativeCallableGraphCarrierAbi } from "../../build/native-callable-graph.mjs";
import { parameterNamesKey } from "../../binding-ir/public-parameters.mjs";

/**
 * Select the same native entry points as the carrier generator. Packages
 * from before binder metadata keep their original public and private ABI.
 *
 * @param ir - Authenticated binding IR.
 * @param model - C projection of the callable graph.
 * @param issue - Public type for copied diagnostic fields in this adapter.
 */
export const callableChecks = (ir, model, issue = model.prefix + "_issue") => {
	const current = ir.declarations.some(d => d.source.extensions[parameterNamesKey]);
	const recovery = current && [...model.callbacks.values()].some(cb => cb.direction === "host");
	const locations = current && Boolean(componentStructuredClosureRefusals(
		nativeCallableGraphCarrierAbi(model.descriptor, ir), { finDirections: true }));
	const p = model.prefix;
	const enabled = recovery || locations;
	return { current, recovery, locations, enabled, issue
		, declaration: `/* The caller owns this diagnostic. An empty code means no predicate rejection.
 * argument counts from zero. path is a JSON array relative to that argument. */
typedef struct { uint32_t argument; char code[48]; char path[4096]; } ${issue};`
		, location: locations ? locationReader(p, issue) : "" };
};

// This path comes from the native location accessor, never an error message.
// A path too long for the caller's buffer is a bridge failure, not a partial path.
const locationReader = (p, type) => `
static int lb_gc_location(${type} *issue, size_t arity) {
  uint32_t argument = 0;
  const char *path = ${p}_callable_graph_error_location(&argument);
  if (!path) return 1;
  if (argument >= arity) return 0;
  ${type} detail = {.argument = argument, .code = "validation.closure.argument"};
  char *at = detail.path, *end = at + sizeof(detail.path);
  *at++ = '[';
  while (*path) {
    const char *part;
    size_t length;
    int field = 0;
    if (*path == '?') {
      ++path; part = "value"; length = 5; field = 1;
    } else if (*path == '[') {
      part = ++path; length = strspn(path, "0123456789"); path += length;
      if (!length || *path++ != ']') return 0;
    } else if (*path == '.') {
      part = ++path;
      length = strspn(path, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_");
      if (!length) return 0;
      field = strspn(path, "0123456789") != length;
      path += length;
    } else return 0;
    if ((size_t)(end - at) < length + 5) return 0;
    if (at != detail.path + 1) *at++ = ',';
    if (field) *at++ = '"';
    memcpy(at, part, length); at += length;
    if (field) *at++ = '"';
  }
  *at++ = ']'; *at = 0;
  *issue = detail;
  return 1;
}`;
