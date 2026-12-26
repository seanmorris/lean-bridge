/** @file Python keyword names, editor documentation, and checked copies. */
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { editorOverview, constraints } from "../../binding-ir/editor-docs.mjs";
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";

/**
 * Keep the C parameter slots unchanged. Escape keywords after snake casing.
 *
 * @param declaration - Operation with compiler-owned names.
 * @param reserved - Names already used by the generated Python module.
 */
export function pythonKeywords(declaration, reserved)
{
	return publicParameterNames(declaration, raw => {
		const text = raw.replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
			.replace(/[^a-zA-Z0-9_]/gu, "_").replace(/^_+(?=[a-zA-Z])/u, "").toLowerCase();
		if(!/^[a-z]/u.test(text)) return "arg_" + text;
		return reserved.has(text) ? text + "_" : text;
	});
}

/**
 * Quote prose as a single literal. Stub audits also reject machinery names
 * and untyped annotations, even if they occur in an author's prose.
 *
 * @param model - Compiled Python model.
 * @param fn - Copied function with its keyword names.
 */
export function pythonEditorDocs(model, fn)
{
	const d = fn.declaration;
	const names = fn.parameters.map(p => p.name);
	if(!fn.keywords && (names.length || !d.source.extensions["lean-lang.org/source-position"])) return "";
	const rules = nativeFinRefinements(d, model.ir.types);
	const lines = editorOverview(model.ir, d, names);
	if(!d.documentation.summary && !d.documentation.details) lines.unshift("Call " + fn.field + ".");
	for(const [i, name] of names.entries())
		lines.push(...constraints(rules?.parameters[i], names, name));
	lines.push(...constraints(rules?.result, names, "The result"));
	if(rules?.parameters.some(Boolean)) lines.push("An input outside its Lean constraint raises LeanBridgeError.");
	const literal = JSON.stringify(lines.join("\n")).replace(/\b(?:Any|ccall|cwrap|WebAssembly|_bridge_)\b/giu,
		word => "\\x" + word.charCodeAt(0).toString(16) + word.slice(1));
	return "    " + literal + "\n";
}

/**
 * Emit a separate namespace only for functions with a validation entry point.
 * Snapshots live outside the instances so uninitialized copies cannot call Lean.
 *
 * @param model - Compiled Python package.
 * @param result - Result type formatter.
 */
export function pythonChecks(model, result)
{
	const factories = [], adapters = [], seen = new Set(["Issue", "ValidationError"]);
	for(const [index, fn] of model.surface.functions.entries())
	{
		const d = fn.declaration;
		if([...d.parameters, d.result].some(site => model.surface.callbacks.has(site.type.id))) continue;
		const symbol = checkedCallSymbol(fn, nativeFinRefinements(d, model.ir.types));
		if(!symbol) continue;
		const type = fn.field.split("_").map(word => word.slice(0, 1).toUpperCase() + word.slice(1)).join("") + "Input";
		if(seen.has(type)) throw new TypeError("Duplicate Python checked input name: " + type);
		seen.add(type);
		const inputs = d.parameters.map(p => model.surface.copy(p.type));
		const labels = (d.source.extensions["lean-lang.org/rejections"] ?? []).map(r => [r.code, r.field]);
		const args = fn.parameters.map(p => p.name).join(", ");
		factories.push(pythonFactory({ type, field: fn.field, index, ...model.signatures[index], args, output: result(model, d.result.type) }));
		const unit = fn.resultType === "void";
		const nativeArgs = inputs.map((v, i) => v.aggregate ? `_c.byref(input${i})` : `input${i}`);
		adapters.push(`
_validate${index} = _LIBRARY["${symbol}"]
_validate${index}.argtypes = [_c.c_void_p, *_fn${index}.argtypes, _c.c_int, _c.POINTER(_c.c_char_p)]
_validate${index}.restype = _c.c_int
_inputs${index} = _WeakKeyDictionary()

def _prepare${index}(throw, ${inputs.map((_, i) => "arg" + i).join(", ")}):
    _ensure_process()
    scope = _InputScope()
    saved = _InputScope()
    try:
        try:
${inputs.map((v, i) => `            position = ${i}
            input${i} = _to${v.index}(arg${i}, scope)`).join("\n")}
            error = _Error()
            detail = _c.c_char_p()
            status = _validate${index}(None, ${nativeArgs.join(", ")}, ${unit ? "" : "None, "}_c.byref(error), 1, _c.byref(detail))
            if status == 1 and detail.value is not None:
                return _reject(throw, _decode(detail.value, ${inputs.length}, ${JSON.stringify(labels)}))
            _check(status, error)
${inputs.map((v, i) => `            position = ${i}
            copy${i} = _from${v.index}(input${i}, saved)`).join("\n")}
        except _InputBudget:
            return _reject(throw, checked.Issue("budget", position))
        except (TypeError, ValueError, AttributeError, OverflowError):
            return _reject(throw, checked.Issue("conversion", position))
        item = object.__new__(checked.${type})
        _inputs${index}[item] = (${inputs.map((_, i) => "copy" + i).join(", ")},)
        return item
    finally:
        scope.close()
        saved.close()

def _saved_call${index}(item):
    if type(item) is not checked.${type} or item not in _inputs${index}:
        raise TypeError("Expected a checked ${type}")
    return _call${index}(*_inputs${index}[item])
`);
	}
	if(!factories.length) return null;
	return {
		source: pythonCheckedSurface(factories)
		, native: diagnostics + adapters.join("")
	};
}

/**
 * Share the public validation types across copied and callable packages.
 *
 * @param factories - Renderers for the individual public input classes.
 */
export const pythonCheckedSurface = factories => stub => `
from typing import Literal as _Reason, Never as _Never, final as _final

class checked:
    """Optional validation. Ordinary functions accept their original inputs."""

    @_dataclass(frozen=True, slots=True)
    class Issue:
        """Argument and path indices start at zero. Only Lean rejections have codes."""
        kind: _Reason["rejected", "conversion", "budget"]
        argument: int
        code: str | None = None
        path: tuple[str | int, ...] = ()
        bound: str | None = None
        bound_argument: int | None = None

    class ValidationError(LeanBridgeError):
        issue: checked.Issue
        def __init__(self, issue: checked.Issue) -> None:
            ${stub ? "..." : 'super().__init__(1, issue.code or issue.kind)\n            self.issue = issue'}
${factories.map(make => make(stub)).join("")}`;

/**
 * Keep one typed create/try_create/call interface for checked input snapshots.
 *
 * @param options - Public names, private call index, and return annotation.
 * @param options.type - Generated class name.
 * @param options.field - Public operation.
 * @param options.index - Native dispatch slot.
 * @param options.signature - Typed parameters.
 * @param options.rowOverload - Optional compact signature for mixed array literals.
 * @param options.args - Positional forwarding list.
 * @param options.output - Return annotation.
 * @param options.callback - Whether the snapshot retains a host function.
 */
export const pythonFactory = ({ type, field, index, signature, rowOverload = null, args, output, callback = false }) => stub => {
	const method = (name, result, description) => {
		const render = (params, overload) => `${overload ? "        @_overload\n" : ""}        @staticmethod
        def ${name}(${params}) -> ${result}:
            """${description}"""`;
		return stub && rowOverload ? `${render(rowOverload, true)}\n            ...\n\n${render(signature, true)}` : render(signature, false);
	};
	return `
    @_final
    class ${type}:
        """${callback ? "Keep the callable and copy its fallback without calling it." : `A checked copy of the inputs to ${field}.`} Use create or try_create."""
        __slots__ = ("__weakref__",)

        def __new__(cls, _private: _Never) -> checked.${type}:
            ${stub ? "..." : 'raise TypeError("Use create or try_create")'}

${method("try_create", `checked.${type} | checked.Issue`, "Return a snapshot or a description of the rejected input.")}
            ${stub ? "..." : `return _native._prepare${index}(False, ${args})`}

${method("create", `checked.${type}`, "Save a copy or raise checked.ValidationError.")}
            ${stub ? "..." : `return _native._prepare${index}(True, ${args})`}

        def call(self) -> ${output}:
            """Run ${field} on the saved inputs, checking them again."""
            ${stub ? "..." : `return _native._saved_call${index}(self)`}
`;
};

const diagnostics = `
from . import checked
from weakref import WeakKeyDictionary as _WeakKeyDictionary
import json as _json

class _InputBudget(Exception):
    pass

class _InputScope(_Scope):
    def charge(self, count, width=1):
        try:
            super().charge(count, width)
        except ValueError:
            raise _InputBudget from None

def _reject(throw, issue):
    if throw:
        raise checked.ValidationError(issue) from None
    return issue

def _decode(raw, count, labels):
    invalid = LeanBridgeError(5, "Malformed Lean validation detail")
    try:
        data = _json.loads(raw)
    except (ValueError, RecursionError):
        raise invalid from None
    if type(data) is not list or len(data) != 4:
        raise invalid
    arg, code, path, params = data
    if (type(arg) is not int or not 0 <= arg < count or type(code) is not str
            or type(path) is not list or type(params) is not dict):
        raise invalid
    for part in path:
        if type(part) is int and part >= 0:
            continue
        if type(part) is not str or not part.isascii() or not part.isidentifier():
            raise invalid
    bound, source = params.get("bound"), params.get("boundArgument")
    if code == "validation.fin":
        if set(params) == {"bound"}:
            if type(bound) is not str or not bound.isascii() or not bound.isdecimal():
                raise invalid
        elif set(params) != {"boundArgument"} or type(source) is not int or not 0 <= source < arg:
            raise invalid
    elif params or (code != "validation.rejected" and (not path or [code, path[-1]] not in labels)):
        raise invalid
    return checked.Issue("rejected", arg, code, tuple(path), bound, source)
`;

/**
 * Only copied data makes a round trip. Input storage is temporary, so no
 * ctypes pointer or callback trampoline survives preparation.
 *
 * @param fn - Public factory and verified parameter nodes.
 * @param raw - Native ctypes name for each node.
 */
export const pythonGraphSnapshot = (fn, raw) => {
	const args = fn.parameters.map((_, i) => "arg" + i);
	const path = fn.trackPath ? ", path=tuple(scope.path)" : "";
	const lines = [`_inputs${fn.index} = _WeakKeyDictionary()`, ""
		, `def _prepare${fn.index}(throw, ${args.join(", ")}):`
		, "    _GraphAssets._ensure_process()"
		, "    scope = _GraphScope()"
		, "    saved = _GraphScope()"
		, ...fn.trackPath ? ["    scope.path = []"] : []
		, "    try:", "        try:"];
	for(const [i, p] of fn.parameters.entries())
	{
		const host = p.callback?.direction === "host";
		const node = p.callback?.result ?? p.node;
		lines.push(`            position = ${i}`);
		if(p.callback && !host)
		{
			lines.push(`            _graph_require_callback(arg${i})`, `            copy${i} = arg${i}`);
			continue;
		}
		if(host) lines.push(`            if type(arg${i}) is not WithRecovery: raise TypeError("Expected with_recovery")`
			, `            _graph_require_callback(arg${i}.function)`);
		lines.push(`            value = _graph_input${node.index}(arg${i}${host ? ".recovery" : ""}, scope)`);
		if(fn.validate)
			lines.push(`            input${i} = ${node.aggregate ? "value" : `scope.value(${raw.get(node.id)}, value)`}`);
		if(host)
		{
			const pointer = node.aggregate ? "value" : `scope.value(${raw.get(node.id)}, value)`;
			lines.push(`            _validate_recovery(_validate${p.callback.index}, _c.byref(${pointer}), ${i})`);
		}
		const copy = `_graph_output${node.index}(value, saved)`;
		lines.push(`            copy${i} = ${host ? `WithRecovery(arg${i}.function, ${copy})` : copy}`);
	}
	if(fn.validate)
	{
		const params = args.map((_, i) => `_c.byref(input${i})`);
		lines.push(`            status = _validate${fn.index}(${params.join(", ")})`
			, `            if status == 1: _input_failure(${args.length})`, "            _graph_status(status)");
	}
	lines.push("        except _Checked.ValidationError as failure:", "            issue = failure.issue"
		, "        except _GraphLimit:", `            issue = _Checked.Issue("budget", position${path})`
		, "        except (TypeError, ValueError, AttributeError, OverflowError):"
		, `            issue = _Checked.Issue("conversion", position${path})`
		, "        else:", `            item = object.__new__(_Checked.${fn.inputClass})`
		, `            _inputs${fn.index}[item] = (${args.map((_, i) => "copy" + i).join(", ")},)`
		, "            return item", "        if throw:", "            raise _Checked.ValidationError(issue)"
		, "        return issue", "    finally:", "        scope.close()", "        saved.close()", ""
		, `def _saved_call${fn.index}(item):`
		, `    if type(item) is not _Checked.${fn.inputClass} or item not in _inputs${fn.index}:`
		, `        raise TypeError("Expected a checked ${fn.inputClass}")`
		, `    return _call${fn.index}(*_inputs${fn.index}[item])`, "");
	return lines;
};

/**
 * Decode the one-shot path before another call replaces it.
 *
 * @param prefix - Native graph symbol prefix.
 * @param copied - Read the bound or earlier argument for a checked record.
 */
export const pythonGraphLocation = (prefix, copied = false) => String.raw`
import re as _re
_location = _GraphAssets._LIBRARY["${prefix}_${copied ? "" : "callable_"}graph_error_location"]
_location.argtypes = [_c.POINTER(_c.c_uint32)${copied ? ", _c.POINTER(_c.c_char_p), _c.POINTER(_c.c_uint32)" : ""}]
_location.restype = _c.c_char_p

def _${copied ? "input" : "closure"}_failure(arity):
    argument = _c.c_uint32()
${copied ? `    bound = _c.c_char_p()
    dependency = _c.c_uint32(0xffffffff)
    data = _location(_c.byref(argument), _c.byref(bound), _c.byref(dependency))` : "    data = _location(_c.byref(argument))"}
    if data is None:
        return
    invalid = _GraphInvalidNative("Malformed ${copied ? "input" : "closure"} rejection")
    if argument.value >= arity or len(data) > 16384:
        raise invalid
    path = []
    at = 0
    for part in _re.finditer(rb"\?|\[([0-9]+)\]|\.([a-zA-Z0-9_]+)", data):
        if part.start() != at:
            raise invalid
        at = part.end()
        name = part[1] or part[2] or b"value"
        if name.isdigit():
            if len(name) > 10 or int(name) > 2147483647:
                raise invalid
            path.append(int(name))
        else:
            path.append(name.decode("ascii"))
    if at != len(data):
        raise invalid
${copied ? `    maximum = bound.value
    if maximum is not None:
        if len(maximum) > 16384 or not _re.fullmatch(rb"0|[1-9][0-9]*", maximum):
            raise invalid
        maximum = maximum.decode("ascii")
    source = None if dependency.value == 0xffffffff else dependency.value
    if source is not None and (maximum is not None or source >= argument.value):
        raise invalid
    code = "validation.rejected" if maximum is None and source is None else "validation.fin"
    raise _Checked.ValidationError(_Checked.Issue(
        "rejected", argument.value, code, tuple(path), maximum, source))`
	: `    raise _Checked.ValidationError(_Checked.Issue(
        "rejected", argument.value, "validation.closure.argument", tuple(path)))`}
`;
