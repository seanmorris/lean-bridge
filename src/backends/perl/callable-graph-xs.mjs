/**
 * Generate synchronous Perl callback trampolines and scoped native invocation.
 *
 * @file
 */
import { compileCallablePerlGraphPackageModel } from "./callable-graph-model.mjs";
import { perlCallableGraphRuntime, perlCallableRejection } from "./callable-graph-runtime.mjs";

const callbackClass = name => `package ${name};
sub new {
  CORE::die "${name}->new expects code and recovery\\n"
    unless @_ == 5 && CORE::defined($_[0]) && !CORE::ref($_[0]) && $_[0] eq '${name}';
  CORE::shift; my %fields = @_;
  CORE::die "expected code and recovery fields\\n"
    unless CORE::keys(%fields) == 2 && CORE::exists($fields{code}) && CORE::exists($fields{recovery});
  CORE::die "expected a Perl code reference\\n" unless CORE::ref($fields{code}) eq 'CODE';
  return CORE::bless \\%fields, '${name}';
}
`;

/**
 * Emit Perl converters that preserve replies until native copying completes.
 *
 * @param ir - Compiler-checked copied and synchronous callable contract.
 * @param moduleName - Selected CPAN module namespace.
 */
export const generateCallablePerlGraphXs = (ir, moduleName) => {
	const model = compileCallablePerlGraphPackageModel(ir, moduleName);
	const callbacks = [...model.callbacks.values()];
	const hostClass = `${moduleName}::Runtime::Callback`;
	const declarations = [`#include "${model.layout.prefix}-graph.h"`, model.source
		, "static void lpg_retire(void);", "static int lpg_ready(void);"
		, perlCallableGraphRuntime(model.checked)];
	if(model.checked) declarations.push(perlCallableRejection(moduleName));
	const xs = [`MODULE = ${moduleName} PACKAGE = ${moduleName}`, "PROTOTYPES: DISABLE", ""];
	for(const callback of callbacks)
	{
		declarations.push(`static uint32_t lpc_callback_${callback.index}(void *context, ${callback.parameters.map((node, index) => `const ${node.name} *a${index}`).join(", ")}, ${callback.result.name} *out) {
  lpc_callback *callback = context;
  if (callback->frame->error) return 6;
  ${callback.direction === "host" ? "" : `if (callback->lease) return ${callback.call}(callback->lease->token, ${callback.parameters.map((_, index) => `a${index}`).join(", ")}, out);`}
  const void *arguments[] = { ${callback.parameters.map((_, index) => `a${index}`).join(", ")} };
  return lpc_invoke(context, arguments, out);
}`);
		xs.push(`void
_callback_${callback.key}(...)
  PPCODE:
    lbp_check_interpreter(aTHX);
    if (!lpc_active || lpc_active->callback->invoker != cv) croak("Callback converter requires its active native invocation");
    lpc_invocation *invocation = lpc_active;
    lpg_scope *scope = invocation->callback->frame->scope;
    ENTER; SAVETMPS;
    if (!lpg_ready()) croak("Shared Lean runtime is unavailable");
    ${callback.parameters.map((node, index) => `SV *argument${index} = lpg_write${node.index}(aTHX_ scope, invocation->arguments[${index}], 0, 1);`).join("\n    ")}
    SPAGAIN; PUSHMARK(SP); EXTEND(SP, ${callback.parameters.length});
    ${callback.parameters.map((_, index) => `PUSHs(argument${index});`).join(" ")} PUTBACK;
    int count = call_sv(invocation->callback->code, G_SCALAR);
    SPAGAIN;
    if (count != 1) { SP -= count; PUTBACK; croak("Host callback must return one value"); }
    SV *returned = POPs; PUTBACK; lpg_pin(aTHX_ returned);
    lbp_check_interpreter(aTHX);
    if (!lpg_ready()) croak("Shared Lean runtime is unavailable");
    /* Allocate replies in the initiating scope. The native caller copies them
       only after this converter and its eval have returned. */
    lpg_read${callback.result.index}(aTHX_ scope, returned, invocation->output, 0, 1);
    FREETMPS; LEAVE;
    invocation->returned = 1;
    XSRETURN_EMPTY;
`);
	}
	for(const node of model.types.filter(node => node.aggregate)) declarations.push(`static void lpc_clear${node.index}(void *value) { ${node.name}_clear(value); }`);
	const render = (name, parameters, result, native, lease = null, mode = "ordinary") => {
		const offset = lease ? 1 : 0, count = parameters.length + offset;
		const callback = result.callback, node = result.node;
		const checks = [], diagnostics = [];
		if(mode !== "ordinary") parameters.forEach(({ callback: host }, index) => {
			if(host?.direction !== "host") return;
			checks.push(`
    uint32_t check${index} = ${model.layout.prefix}_callback_${host.key}_validate_recovery(recovery${index});
    if (check${index} == NG_CALLBACK_RESULT)
      lpc_reject(aTHX_ frame, ${index}, "validation.callback.recovery", ".recovery");
    lpc_finish(aTHX_ frame, check${index});`);
			diagnostics.push(`
    if (!frame->error && status == NG_CALLBACK_RESULT && frame->last_callback == input${index}.context)
      lpc_reject(aTHX_ frame, ${index}, "validation.callback.result", ".result");`);
		});
		if(mode === "checked" && lease?.refuses) diagnostics.push(`
    if (!frame->error && status == NG_INVALID) {
      uint32_t index = 0;
      const char *path = ${model.layout.prefix}_callable_graph_error_location(&index);
      if (path) {
        if (index >= ${parameters.length}) lpg_invalid(aTHX_ scope, "closure argument");
        lpc_reject(aTHX_ frame, index, "validation.closure.argument", path);
      }
    }`);
		const callbackInput = (parameter, index) => {
			if(parameter.callback.direction !== "host")
				return `${model.layout.prefix}_callback_${parameter.callback.key} input${index} = {lpc_callback_${parameter.callback.index}, lpc_callback_new(aTHX_ frame, argument${index + offset}, ${parameter.callback.index}, "${moduleName}::_callback_${parameter.callback.key}")};`;
			const callbackResult = parameter.callback.result;
			return `static const char *const callback${index}_fields[] = {"code", "recovery"};
    SV **callback${index}_slots = lpg_fields(aTHX_ scope, argument${index + offset}, "${hostClass}", callback${index}_fields, 2);
    ${callbackResult.name} *recovery${index} = lpg_allocate(aTHX_ scope, 1, sizeof(*recovery${index}));
    lpg_read${callbackResult.index}(aTHX_ scope, callback${index}_slots[1], recovery${index}, 0, 1);
    ${model.layout.prefix}_callback_${parameter.callback.key} input${index} = {lpc_callback_${parameter.callback.index}, lpc_callback_new(aTHX_ frame, callback${index}_slots[0], ${parameter.callback.index}, "${moduleName}::_callback_${parameter.callback.key}"), recovery${index}};`;
		};
		const start = `void
${name}(...)
  PPCODE:
    if (items != ${count}) croak("${name} expects ${count} arguments");
    lbp_check_interpreter(aTHX);
    ENTER;
    lpg_scope *scope = lpg_begin(aTHX_ lpg_retire);
    lpc_frame *frame = lpc_begin(aTHX_ scope);
    ${Array.from({ length: count }, (_, index) => `SV *argument${index} = lpg_pin(aTHX_ ST(${index}));`).join("\n    ")}
    ${lease ? `lpc_lease *self = lpc_lease_enter(aTHX_ scope, argument0, ${lease.index});` : ""}
    ${parameters.map((parameter, index) => parameter.callback
		? callbackInput(parameter, index)
		: `${parameter.node.name} *input${index} = lpg_allocate(aTHX_ scope, 1, sizeof(*input${index}));
    lpg_read${parameter.node.index}(aTHX_ scope, argument${index + offset}, input${index}, 0, 1);`).join("\n    ")}${checks.length ? "\n    lbp_check_interpreter(aTHX);" + checks.join("") : ""}`;
		if(mode === "preflight") return start + `
    LEAVE;
    XSRETURN_EMPTY;
`;
		return start + `
    ${callback ? `lpc_lease *created;
    SV *out = lpc_lease_new(aTHX_ scope, ${callback.index}, ${callback.dispose}, "${callback.publicType}", &created);` : `${node.name} *output = lpg_allocate(aTHX_ scope, 1, sizeof(*output));
    ${node.aggregate ? `scope->output = output; scope->clear = lpc_clear${node.index};` : ""}`}
    lbp_check_interpreter(aTHX);
    uint32_t status = ${native}(${[...lease ? ["self->token"] : [], ...parameters.map((parameter, index) => `${parameter.callback ? "&" : ""}input${index}`), callback ? "&created->token" : "output"].join(", ")});
    ${diagnostics.length ? diagnostics.join("") + "\n    " : ""}lpc_finish(aTHX_ frame, status);
    if (!lpg_ready()) croak("Shared Lean runtime is unavailable");
    ${callback ? "" : `SV *out = lpg_write${node.index}(aTHX_ scope, output, 0, 1);`}
    lbp_check_interpreter(aTHX);
    if (!lpg_ready()) croak("Shared Lean runtime is unavailable");
    /* Guards and errors refer to scope storage, so LEAVE must run them before
       lpg_end frees that storage. */
    LEAVE;
    SPAGAIN; SP -= items; EXTEND(SP, 1); XPUSHs(out);
`;
	};
	for(const fn of model.functions) xs.push(render(fn.publicName, fn.parameters, fn.result, fn.native));
	if(model.checked) for(const fn of model.functions)
		if(fn.parameters.some(p => p.callback?.direction === "host"))
			xs.push(`MODULE = ${moduleName} PACKAGE = ${moduleName}::InputChecks`
				, render(fn.publicName, fn.parameters, fn.result, fn.native, null, "preflight")
				, `MODULE = ${moduleName} PACKAGE = ${moduleName}::Checked`
				, render(fn.publicName, fn.parameters, fn.result, fn.native, null, "checked"));
	for(const callback of callbacks.filter(item => item.direction !== "host"))
	{
		const parameters = callback.parameters.map(node => ({ node }));
		xs.push(`MODULE = ${moduleName} PACKAGE = ${callback.publicType}`
			, render("call", parameters, { node: callback.result }, callback.call, callback));
		if(model.checked && callback.refuses)
			xs.push(render("call_checked", parameters, { node: callback.result }, callback.call, callback, "checked"));
	}
	xs.push(`MODULE = ${moduleName} PACKAGE = ${moduleName}::LeanClosure

void
close(value)
    SV *value
  PPCODE:
    lpc_lease *lease = lpc_get_lease(aTHX_ value);
    lease->closed = 1; lpc_lease_drop(lease);
    XSRETURN_EMPTY;

void
closed(value)
    SV *value
  PPCODE:
    XPUSHs(boolSV(lpc_get_lease(aTHX_ value)->closed));
`);
	const valuesSource = `${model.valuesSource}${model.checked ? `
package ${moduleName}::Checked::Error;
sub code { $_[0]->{code} }
sub path { $_[0]->{path} }
sub argument { $_[0]->{argument} }
` : ""}
${callbacks.some(callback => callback.direction === "host") ? callbackClass(hostClass) : ""}
package ${moduleName}::LeanClosure;
sub new { CORE::die "Use a generated Lean closure factory\\n" }
sub CLONE_SKIP { 1 }
sub STORABLE_freeze { CORE::die "Lean closures cannot be serialized\\n" }
sub STORABLE_thaw { CORE::die "Lean closures cannot be deserialized\\n" }
${callbacks.filter(callback => callback.direction !== "host").map(callback => `package ${callback.publicType};
our @ISA = ('${moduleName}::LeanClosure');
sub CLONE_SKIP { 1 }
`).join("\n")}
1;
`;
	return { ...model, source: declarations.join("\n"), xs: xs.join("\n"), valuesSource };
};
