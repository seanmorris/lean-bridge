/**
 * Transactional XS calls over private native copied-graph adapters.
 * Package admission and the authenticated loader remain separate.
 *
 * @file
 */
import { generateCopiedPerlGraphConversions } from "./copied-graph-conversions.mjs";
import { perlGraphPath } from "./copied-graph-runtime.mjs";
import { perlSlots } from "./copied-graph-values.mjs";

const graphIssue = model => `static SV *lpg_issue(pTHX_ lpg_scope *scope, const char *const *names, uint32_t count) {
  uint32_t argument = 0, dependency = UINT32_MAX;
  const char *bound = NULL;
  const char *path = ${model.layout.prefix}_graph_error_location(&argument, &bound, &dependency);
  if (!path) return NULL;
  if (argument >= count || (dependency != UINT32_MAX && (bound || dependency >= argument)))
    lpg_invalid(aTHX_ scope, "refinement argument");
  HV *issue = lpg_hash(aTHX_ scope), *parameters = lpg_hash(aTHX_ scope);
  AV *parts = lpg_array(aTHX_ scope, 1);
  lpg_append(aTHX_ parts, 0, lpg_text(aTHX_ scope, names[argument], strlen(names[argument]), 0));
  size_t depth = 1;
${perlGraphPath}
  const char *code = bound || dependency != UINT32_MAX ? "validation.fin" : "validation.rejected";
  if (bound) lpg_store(aTHX_ scope, parameters, "bound", lpg_text(aTHX_ scope, bound, strlen(bound), 0));
  if (dependency != UINT32_MAX)
    lpg_store(aTHX_ scope, parameters, "boundParameter", lpg_text(aTHX_ scope, names[dependency], strlen(names[dependency]), 0));
  lpg_store(aTHX_ scope, issue, "code", lpg_text(aTHX_ scope, code, strlen(code), 0));
  lpg_store(aTHX_ scope, issue, "path", lpg_reference(aTHX_ scope, (SV *)parts, NULL));
  lpg_store(aTHX_ scope, issue, "parameters", lpg_reference(aTHX_ scope, (SV *)parameters, NULL));
  return lpg_reference(aTHX_ scope, (SV *)issue, "${model.moduleName}::Checked::Error");
}`;

/**
 * Emit public calls against a pre-bound component lifecycle and context guard.
 * The containing translation unit supplies lpg_check_context, lpg_initialize,
 * lpg_ready and lpg_retire. None of these hooks may call arbitrary Perl code.
 *
 * @param ir - Checked copied graph contract.
 * @param moduleName - Validated public Perl namespace.
 * @param validators - Roots with an emitted check-only native entry point.
 */
export const generateCopiedPerlGraphXs = (ir, moduleName, validators = new Set()) => {
	const model = generateCopiedPerlGraphConversions(ir, moduleName);
	const nodes = new Map(model.types.map(node => [node.id, node]));
	const declarations = [`#include "${model.layout.prefix}-graph.h"`
		, model.source
		, "static void lpg_check_context(pTHX);"
		, "static uint32_t lpg_initialize(void);"
		, "static int lpg_ready(void);"
		, "static void lpg_retire(void);"
		, `static void lpg_status(pTHX_ lpg_scope *scope, uint32_t status) {
  if (!status) return;
  if (status == 4) lpg_invalid(aTHX_ scope, "carrier or result");
${model.refinementDiagnostics ? `  if (status == 1) {
    const char *specific = ${model.layout.prefix}_graph_error();
    if (specific) croak("%s\\n", specific);
  }
` : ""}
  const char *message = status == 1 ? "invalid argument" : status == 2 ? "conversion limit exceeded" :
    status == 3 ? "native allocation failed" : status == 5 ? "shared runtime unavailable" : "unknown status";
  croak("Lean Bridge graph call failed (status=%u): %s", (unsigned)status, message);
}`];
	const xs = [`MODULE = ${moduleName} PACKAGE = ${moduleName}`, "PROTOTYPES: DISABLE", ""];
	const checked = [], prepare = [];
	for(const root of model.layout.roots)
	{
		const item = model.functions.find(fn => fn.id === root.bindingId);
		const name = item.publicName, names = perlSlots(item);
		const result = nodes.get(root.result), parameters = root.parameters.map(id => nodes.get(id));
		if(result.aggregate) declarations.push(`static void lpg_clear_${root.name}(void *value) { ${result.name}_clear(value); }`);
		const start = fn => `void
${fn}(...)
  PPCODE:
    if (items != ${parameters.length}) croak("${name} expects ${parameters.length} arguments");
    lpg_check_context(aTHX);
    ENTER;
    lpg_scope *scope = lpg_begin(aTHX_ lpg_retire);
    ${parameters.map((_, index) => `SV *argument${index} = lpg_pin(aTHX_ ST(${index}));`).join("\n    ")}
    ${parameters.map((node, index) => `${node.name} *input${index} = lpg_allocate(aTHX_ scope, 1, sizeof(*input${index}));
    lpg_read${node.index}(aTHX_ scope, argument${index}, input${index}, 0, 1);`).join("\n    ")}`;
		xs.push(`${start(name)}
    ${result.name} *output = lpg_allocate(aTHX_ scope, 1, sizeof(*output));
    ${result.aggregate ? `scope->output = output; scope->clear = lpg_clear_${root.name};` : ""}
    lpg_check_context(aTHX);
    lpg_status(aTHX_ scope, lpg_initialize());
    lpg_status(aTHX_ scope, ${root.name}_graph(${parameters.map((_, index) => `input${index}, `).join("")}output));
    lpg_status(aTHX_ scope, lpg_ready() ? 0 : 5);
    SV *out = lpg_write${result.index}(aTHX_ scope, output, 0, 1);
    lpg_check_context(aTHX);
    lpg_status(aTHX_ scope, lpg_ready() ? 0 : 5);
    lpg_close(scope);
    LEAVE;
    /* call_method can grow the Perl stack while converting Math::BigInt. */
    SPAGAIN; SP -= items; EXTEND(SP, 1); XPUSHs(out);
`);
		if(!parameters.length || !names) continue;
		const validate = validators.has(root.name);
		if(!validate && model.refinementDiagnostics) continue;
		checked.push({ item, names, validate });
		prepare.push(`${start("_prepare_" + name)}
    lpg_check_context(aTHX);
    lpg_status(aTHX_ scope, lpg_initialize());
    SV *out = NULL;${validate ? `
    static const char *const names[] = {${names.map(n => JSON.stringify(n)).join(", ")}};
    uint32_t status = ${root.name}_graph_validate(${parameters.map((_, i) => "input" + i).join(", ")});
    if (status == 1) out = lpg_issue(aTHX_ scope, names, ${names.length});
    if (!out) lpg_status(aTHX_ scope, status);` : ""}
    if (!out) {
      AV *copy = lpg_array(aTHX_ scope, ${parameters.length});
      ${parameters.map((node, i) => `lpg_append(aTHX_ copy, ${i}, lpg_write${node.index}(aTHX_ scope, input${i}, 0, 1));`).join("\n      ")}
      out = lpg_reference(aTHX_ scope, (SV *)copy, NULL);
    }
    lpg_check_context(aTHX);
    lpg_status(aTHX_ scope, lpg_ready() ? 0 : 5);
    lpg_close(scope);
    LEAVE;
    SPAGAIN; SP -= items; EXTEND(SP, 1); XPUSHs(out);
`);
	}
	if(checked.some(entry => entry.validate)) declarations.push(graphIssue(model));
	if(checked.length)
	{
		if(ir.types.some(t => t.name === "Checked")) throw new TypeError("Reserved Perl graph type: Checked");
		xs.push(`MODULE = ${moduleName} PACKAGE = ${moduleName}::Checked`, ...prepare);
	}
	return { ...model, checked, source: declarations.join("\n"), xs: xs.join("\n") };
};
