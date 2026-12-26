/** @file Checked C inputs own the original wire values, never a client pointer. */
import { checkedCallSymbol } from "./fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { gmpAddress, gmpInput, gmpName, gmpOutput, renderGmpValues } from "./gmp-values.mjs";

// The tag is local to this generated library. A fresh nonce prevents a
// released ticket from referring to another object in a reused slot.
const registry = g => `
#include <errno.h>
#include <sys/random.h>
#include <unistd.h>
enum { LB_CHECK_CAPACITY = 4096 };
typedef struct { void *value; uint64_t nonce; unsigned tag; } lb_check_slot;
static lb_check_slot lb_checks[LB_CHECK_CAPACITY];
static pid_t lb_check_pid;
static int lb_check_owner(void) {
  pid_t pid = getpid();
  if (gettid() != pid || (lb_check_pid && pid != lb_check_pid)) return 0;
  lb_check_pid = pid;
  return 1;
}
static int lb_check_save(void *value, unsigned tag, uint64_t *key, uint64_t *nonce) {
  for (unsigned i = 0; i < LB_CHECK_CAPACITY; i++) {
    if (lb_checks[i].value) continue;
    uint64_t fresh;
    ssize_t count;
    do { count = getrandom(&fresh, sizeof fresh, 0); } while (count < 0 && errno == EINTR);
    if (count != (ssize_t)sizeof fresh || !fresh) return 0;
    lb_checks[i] = (lb_check_slot){value, fresh, tag};
    *key = i + 1; *nonce = fresh;
    return 1;
  }
  return 0;
}
static lb_check_slot *lb_check_lookup(uint64_t key, uint64_t nonce, unsigned tag) {
  if (!lb_check_owner() || !key || key > LB_CHECK_CAPACITY) return NULL;
  lb_check_slot *slot = &lb_checks[key - 1];
  return slot->tag == tag && slot->nonce == nonce ? slot : NULL;
}

${checkedIssueSource(g)}`;

/**
 * Decode the validator's restricted issue tuple into an owned C result.
 *
 * @param g - SDK prefix for the issue structure.
 */
export const checkedIssueSource = g => `/* Only the private adapter produces this restricted tuple. Paths contain
 * indices and identifier fields; parameters contain numeric bounds only.
 * Copy all details before returning. Never parse a free-form error message. */
static int lb_check_issue(const char *text, ${g}_issue *out) {
  if (!out || !text) return 1;
  if (*text++ != '[') return 0;
  size_t argument = 0;
  if (*text < '0' || *text > '9') return 0;
  while (*text >= '0' && *text <= '9') {
    unsigned digit = (unsigned)(*text++ - '0');
    if (argument > (SIZE_MAX - digit) / 10) return 0;
    argument = argument * 10 + digit;
  }
  if (*text++ != ',' || *text++ != '"') return 0;
  size_t code = strspn(text, "abcdefghijklmnopqrstuvwxyz0123456789_.");
  if (!code || code >= sizeof out->code || text[code] != '"' || text[code + 1] != ',') return 0;
  const char *path = text + code + 2;
  const char *end = strchr(path, ']');
  if (*path != '[' || !end || end[1] != ',' || end[2] != '{') return 0;
  size_t length = (size_t)(end - path) + 1;
  const char *params = end + 2;
  size_t n = strlen(params);
  if (length >= sizeof out->path || n < 3 || n > sizeof out->parameters ||
      params[n-2] != '}' || params[n-1] != ']') return 0;
  out->argument = argument;
  memcpy(out->code, text, code);
  memcpy(out->path, path, length);
  memcpy(out->parameters, params, n - 1);
  return 1;
}
`;

/**
 * Generate only for copied calls with a native validation-only entry.
 * The existing callback, closure and result-only APIs remain unchanged.
 *
 * @param ir - Checked compiler metadata.
 * @param surface - C projection and copied value conversions.
 * @param slotsFor - Public C binders for this package.
 */
export function checkedGmp(ir, surface, slotsFor)
{
	return checkedInputs(ir, surface, slotsFor, false);
}

const checkedInputs = (ir, surface, slotsFor, fixed) => {
	const p = surface.prefix, g = fixed ? p : p + "_gmp", m = p.toUpperCase(), gm = g.toUpperCase();
	const prototypes = [], aliases = [], definitions = [], names = new Set(), exports = [];
	const entries = new Set(surface.functions.map(fn => fn.name));
	const reserve = name => {
		if(entries.has(name) || names.has(name) || surface.copies.some(c => c.name === name)
			|| surface.aliases.some(a => a.name === name))
			throw new TypeError("Checked C name collides: " + name);
		names.add(name);
	};
	for(const [index, fn] of surface.functions.entries())
	{
		const d = fn.declaration;
		if([...d.parameters, d.result].some(x => surface.callbacks.has(x.type.id))) continue;
		const symbol = checkedCallSymbol(fn, nativeFinRefinements(d, ir.types));
		if(!symbol) continue;
		const args = d.parameters.map(x => surface.copy(x.type)), result = surface.copy(d.result.type);
		const hasResult = result.scalarName !== "unit";
		const slots = slotsFor(d, p), name = fn.name, raw = g + "_" + fn.field;
		for(const suffix of ["input", "try_new", "call", "drop"]) reserve(name + "_" + suffix);
		const tag = index + 1, type = raw + "_input", data = "lb_inputs_" + index;
		if(fixed) exports.push(name + "_try_new", name + "_call", name + "_drop");
		const inputs = args.map((copy, i) => fixed
			? copy.name + (copy.aggregate ? " const*" : "") + " arg" + i
			: gmpInput(surface, copy, "arg" + i));
		const factory = [...inputs, type + "* out", g + "_issue* issue", g + "_error* error"];
		const output = fixed ? result.name + "* out" : gmpOutput(surface, result, "out");
		const operation = [type + " input", ...hasResult ? [output] : [], g + "_error* error"];
		const header = params => params.map(param => param.replaceAll(g + "_", p + "_")).join(", ");
		const parameters = factory.map((param, i) => slots[i] ? param.replace(/arg\d+$/u, slots[i]) : param);
		const values = [...slots, "out", "issue", "error"].join(", ");
		if(fixed) prototypes.push(`typedef struct { uint64_t key, nonce; } ${type};
/**
 * Start with a zeroed input. Check and copy the arguments without running the operation.
 * A nonempty issue code identifies a rejected value. Drop the input after its last call.
 */
${p}_status ${name}_try_new(${parameters.join(", ")});
/** Use the saved copy on the main thread. Read the result only on success. */
${p}_status ${name}_call(${operation.join(", ")});
/** Release the saved copy and zero this input. All aliases become stale. */
${p}_status ${name}_drop(${type}* input);`);
		else prototypes.push(`typedef struct { uint64_t key, nonce; } ${type};
${g}_status ${raw}_try_new(${factory.join(", ")});
${g}_status ${raw}_call(${operation.join(", ")});
${g}_status ${raw}_drop(${type}* input);`);
		if(!fixed) aliases.push(`typedef ${type} ${name}_input;
/** Start with a zeroed handle. Check and copy the inputs without running the operation.
 * A nonempty issue code identifies a rejected value. Drop the handle after its last call. */
static inline ${p}_status ${name}_try_new(${header(parameters)}) { return ${raw}_try_new(${values}); }
/** Use the saved inputs on the main thread. The original arguments can change or be freed. */
static inline ${p}_status ${name}_call(${header(operation)}) { return ${raw}_call(input, ${hasResult ? "out, " : ""}error); }
/** Release the copy and zero this handle. All aliases become stale. */
static inline ${p}_status ${name}_drop(${name}_input* input) { return ${raw}_drop(input); }`);

		const wires = args.map((copy, i) => (copy.aggregate ? "&" : "") + "saved->arg" + i);
		const check = ["NULL", ...wires, ...hasResult ? ["NULL"] : [], "&failure", "1", "&detail"];
		const call = [...wires, ...hasResult ? [fixed ? "out" : "&wire"] : [], fixed ? "error" : "&failure"];
		const address = gmpAddress(result, "output");
		const invalid = ["!out", "out->key", "out->nonce"
			, ...args.flatMap((c, i) => c.aggregate ? ["!arg" + i] : [])];
		const cleanup = args.flatMap((c, i) => c.aggregate ? [`  ${c.name}_clear(&saved->arg${i});`] : []);
		definitions.push(`extern ${p}_status ${symbol}(${fn.signature}, int, const char **);
typedef struct {
  size_t remaining;
${args.map((c, i) => "  " + c.name + " arg" + i + ";").join("\n")}
} ${data};
static void ${data}_free(${data} *saved) {
${cleanup.join("\n")}
  free(saved);
}
${g}_status ${raw}_try_new(${factory.join(", ")}) {
  if (issue) *issue = (${g}_issue){0};
  if (error) *error = (${g}_error){0};
  if (${invalid.join(" || ")}) return ${gm}_STATUS_INVALID_ARGUMENT;
  if (!lb_check_owner()) return ${gm}_STATUS_RUNTIME_UNAVAILABLE;
  ${data} *saved = calloc(1, sizeof *saved);
  if (!saved) return ${gm}_STATUS_UNEXPECTED_ERROR;
  saved->remaining = 16u * 1024u * 1024u;
  ${p}_error failure = {0};
  ${p}_status status;
  const char *detail = NULL;
  int converted;
${args.map((c, i) => `  converted = lb_gmp_to${c.index}(${c.aggregate ? "" : "&"}arg${i}, &saved->arg${i}, &saved->remaining);
  if (converted != 1) { status = lb_gmp_failure(converted, &failure); goto reject; }`).join("\n")}
  status = ${symbol}(${check.join(", ")});
  if (status != ${m}_STATUS_OK) {
    if (!lb_check_issue(detail, issue)) status = ${m}_STATUS_UNEXPECTED_ERROR;
    goto reject;
  }
  if (lb_check_save(saved, ${tag}, &out->key, &out->nonce)) return ${gm}_STATUS_OK;
  status = ${m}_STATUS_UNEXPECTED_ERROR;
reject:
  ${data}_free(saved);
  return lb_gmp_finish(status, &failure, error);
}
${g}_status ${raw}_drop(${type}* input) {
  if (!input) return ${gm}_STATUS_INVALID_ARGUMENT;
  lb_check_slot *slot = lb_check_lookup(input->key, input->nonce, ${tag});
  if (!slot) return ${gm}_STATUS_INVALID_ARGUMENT;
  ${data} *saved = slot->value;
  *slot = (lb_check_slot){0};
  *input = (${type}){0};
  ${data}_free(saved);
  return ${gm}_STATUS_OK;
}
${g}_status ${raw}_call(${operation.join(", ")}) {
  if (error) *error = (${g}_error){0};
  lb_check_slot *slot = lb_check_lookup(input.key, input.nonce, ${tag});
  if (!slot${hasResult ? " || !out" : ""}) return ${gm}_STATUS_INVALID_ARGUMENT;
  ${data} *saved = slot->value;
${fixed ? `  return ${name}(${call.join(", ")});` : `  ${p}_error failure = {0};
${hasResult ? `  ${result.name} wire = {0};
  size_t budget = saved->remaining;
` : ""}  ${p}_status status = ${name}(${call.join(", ")});
${hasResult ? `  if (status == ${m}_STATUS_OK) {
    ${gmpName(surface, result)} output;
    lb_gmp_init${result.index}(${address});
    int converted = lb_gmp_from${result.index}(&wire, ${address}, &budget);
    if (converted == 1) lb_gmp_swap${result.index}(out, ${address});
    else status = lb_gmp_failure(converted, &failure);
    lb_gmp_clear${result.index}(${address});
  }
${result.aggregate ? "  " + result.name + "_clear(&wire);\n" : ""}` : ""}  return lb_gmp_finish(status, &failure, error);`}
}`);
	}
	if(!definitions.length) return null;
	reserve(p + "_issue");
	return {
		exports
		, prototypes: `typedef struct {
  size_t argument;
  char code[81], path[8192], parameters[1024];
} ${g}_issue;
${prototypes.join("\n")}`
		, aliases: `/** A rejected input has a nonempty code. Path and parameters contain JSON.
 * The strings belong to the caller and remain valid after the next call. */
typedef ${g}_issue ${p}_issue;
${aliases.join("\n")}`
		, source: registry(g) + definitions.join("\n")
	};
};

/**
 * The ordinary fixed-width ABI is already the wire format. Only the inputs
 * need to be copied; the ordinary operation writes its result on success.
 *
 * @param ir - Checked compiler metadata.
 * @param surface - Public native C surface.
 * @param describe - Names from the installed header projection.
 */
export function checkedFixedWidth(ir, surface, describe)
{
	const p = surface.prefix, m = p.toUpperCase();
	const checked = checkedInputs(ir, surface, d => describe(ir, d, p).names, true);
	if(!checked) return null;
	return {
		exports: checked.exports
		, header: `/** Code is empty unless Lean rejected a value. Path and parameters are caller-owned JSON strings. */
${checked.prototypes}`
		, source: `#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif
#define ${m}_DISABLE_DEFAULT_ARGUMENTS 1
#include "${p}.h"
#include <stdlib.h>
#include <string.h>
static inline int lb_gmp_charge(size_t *budget, size_t count, size_t width) {
  if (count > *budget / width) return 0;
  *budget -= count * width;
  return 1;
}
static ${p}_status lb_gmp_failure(int converted, ${p}_error *error) {
  const char *text = converted ? "Cannot allocate copied input" : "Invalid copied value or 16 MiB call limit exceeded";
  *error = (${p}_error){converted ? ${m}_ERROR_UNEXPECTED : ${m}_ERROR_INVALID_ARGUMENT, text, strlen(text)};
  return converted ? ${m}_STATUS_UNEXPECTED_ERROR : ${m}_STATUS_INVALID_ARGUMENT;
}
static ${p}_status lb_gmp_finish(${p}_status status, const ${p}_error *failure, ${p}_error *error) {
  if (error) *error = *failure;
  return status;
}
${renderGmpValues(surface, true).definitions}
${checked.source}
`
	};
}
