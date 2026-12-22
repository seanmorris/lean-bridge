/**
 * Scoped Python conversions and leases over the native recursive value interface.
 *
 * @file
 */
import { generateCopiedPythonGraphConversions } from "./copied-graph-conversions.mjs";
import { compileCallablePythonGraphPackageModel } from "./callable-graph-model.mjs";

const support = `import inspect as _inspect
import os as _os
import threading as _threading

class _GraphCallableFrame:
    def __init__(self):
        self.scope = _GraphScope()
        self.failure = None
        self.thread = _threading.current_thread()
        self.alive = True

    def close(self):
        self.alive = False
        self.scope.close()

def _graph_require_callback(value):
    if (not callable(value) or _inspect.iscoroutinefunction(value)
            or _inspect.isasyncgenfunction(value)
            or _inspect.iscoroutinefunction(getattr(value, "__call__", None))
            or _inspect.isasyncgenfunction(getattr(value, "__call__", None))):
        raise TypeError("Expected a synchronous callable")

def _graph_synchronous(value):
    if _inspect.isawaitable(value):
        if _inspect.iscoroutine(value):
            value.close()
        raise TypeError("Callbacks must return synchronously")
    return value

def _graph_callable_status(status, frame):
    if frame.failure is not None:
        raise frame.failure
    if status == 6:
        raise LeanBridgeError(6, "Host callback failed")
    if status == 10:
        raise LeanBridgeError(1, "Host callback result failed its Lean constructor")
    _graph_status(status)

class _GraphLease:
    def __init__(self, invoke, dispose):
        self.pointer = _c.c_uint64()
        self.invoke = invoke
        self.dispose = dispose
        self.thread = _threading.current_thread()
        self.lock = _threading.RLock()
        self.active = 0
        self.closed = False

    def ensure_open(self):
        _GraphAssets._ensure_process()
        if self.closed:
            raise RuntimeError("Lean closure is closed")
        if _threading.current_thread() is not self.thread:
            raise RuntimeError("Lean closure must be called on its creating thread")

    def _release(self):
        token, self.pointer.value = self.pointer.value, 0
        if token:
            self.dispose(token)

    def __call__(self, *args, **kwargs):
        _GraphAssets._ensure_process()
        with self.lock:
            self.ensure_open()
            self.active += 1
            try:
                return self.invoke(self.pointer.value, *args, **kwargs)
            finally:
                self.active -= 1
                if self.closed and not self.active:
                    self._release()

    def close(self):
        _GraphAssets._ensure_process()
        with self.lock:
            self.closed = True
            if not self.active:
                self._release()

    def __del__(self):
        # A forked child must not enter an inherited native or Python lock.
        try:
            if _os.getpid() == _GraphAssets._PID:
                self.close()
        except BaseException:
            pass

def _graph_own(output, invoke, dispose):
    if not output.value:
        raise _GraphInvalidNative("Native result has a missing Lean closure")
    _graph_checkpoint()
    lease = _GraphLease(invoke, dispose)
    _graph_checkpoint()
    result = object.__new__(LeanClosure)
    result._lease = lease
    # Share one token box until the outer caller commits the transfer. Any
    # failure clears that same box, including the partially wrapped result.
    lease.pointer = output
    return result
`;

// Round-trip only copied data. Native input storage belongs to this scope, so
// no ctypes pointer (or callback trampoline) survives the preparation step.
const snapshot = (fn, raw) => {
	const args = fn.parameters.map((_, i) => "arg" + i);
	const lines = [`_inputs${fn.index} = _WeakKeyDictionary()`, ""
		, `def _prepare${fn.index}(throw, ${args.join(", ")}):`
		, "    _GraphAssets._ensure_process()"
		, "    scope = _GraphScope()"
		, "    saved = _GraphScope()"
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
		if(host)
		{
			const pointer = node.aggregate ? "value" : `scope.value(${raw.get(node.id)}, value)`;
			lines.push(`            _validate_recovery(_validate${p.callback.index}, _c.byref(${pointer}), ${i})`);
		}
		const copy = `_graph_output${node.index}(value, saved)`;
		lines.push(`            copy${i} = ${host ? `WithRecovery(arg${i}.function, ${copy})` : copy}`);
	}
	lines.push("        except _Checked.ValidationError as failure:", "            issue = failure.issue"
		, "        except _GraphLimit:", '            issue = _Checked.Issue("budget", position)'
		, "        except (TypeError, ValueError, AttributeError, OverflowError):"
		, '            issue = _Checked.Issue("conversion", position)'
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

const closureChecks = prefix => String.raw`
import re as _re
_location = _GraphAssets._LIBRARY["${prefix}_callable_graph_error_location"]
_location.argtypes = [_c.POINTER(_c.c_uint32)]
_location.restype = _c.c_char_p

def _closure_failure(arity):
    argument = _c.c_uint32()
    data = _location(_c.byref(argument))
    if data is None:
        return
    invalid = _GraphInvalidNative("Malformed closure rejection")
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
    raise _Checked.ValidationError(_Checked.Issue(
        "rejected", argument.value, "validation.closure.argument", tuple(path)))
`;

const recoveryChecks = `
def _validate_recovery(validate, value, argument):
    status = validate(value)
    if status == 10:
        raise _Checked.ValidationError(_Checked.Issue(
            "rejected", argument, "validation.callback.recovery", ("recovery",)))
    _graph_status(status)
`;

/**
 * Emit argument/result conversions, retained borrowed callbacks and owned leases.
 *
 * @param ir - Authenticated public copied and callable signatures.
 */
export const generateCallablePythonGraphConversions = ir => {
	const model = compileCallablePythonGraphPackageModel(ir);
	const generated = generateCopiedPythonGraphConversions(model.payloads.ir);
	const raw = new Map(generated.rawTypes.map(node => [node.id, node.name]));
	const callbacks = [...model.callbacks.values()];
	const imports = [...new Set(["LeanBridgeError", "LeanClosure"
		, ...callbacks.some(callback => callback.direction === "host") ? ["WithRecovery"] : []
		, ...model.types.flatMap(node => node.kind === "record" ? [node.publicType]
			: node.kind === "variant" ? node.cases.map(branch => branch.publicName)
				: node.kind === "option" ? ["Some"] : node.kind === "result" ? ["Ok", "Err"] : [])])];
	const source = [`from . import ${imports.join(", ")}`
		, "from . import _assets as _GraphAssets", ""
		, generated.source, support];
	const { checks } = model;
	if(checks.enabled) source.push("from . import checked as _Checked", "from weakref import WeakKeyDictionary as _WeakKeyDictionary");
	if(checks.locations) source.push(closureChecks(model.prefix));
	if(checks.recovery) source.push(recoveryChecks);
	for(const [name, result] of [["initialize", "_c.c_uint32"], ["ready", "_c.c_int"], ["retire", "None"]])
		source.push(`_graph_${name} = _GraphAssets._LIBRARY["${model.prefix}_graph_${name}"]`
			, `_graph_${name}.argtypes = []`, `_graph_${name}.restype = ${result}`, "");
	const pointer = node => `_c.POINTER(${raw.get(node.id)})`;
	for(const callback of callbacks)
	{
		const { index, parameters, result } = callback, host = callback.direction === "host";
		const types = [...parameters, result].map(pointer);
		if(host && checks.recovery)
			source.push(`_validate${index} = _GraphAssets._LIBRARY["${model.prefix}_callback_${callback.key}_validate_recovery"]`
				, `_validate${index}.argtypes = [${pointer(result)}]`, `_validate${index}.restype = _c.c_uint32`, "");
		source.push(`${callback.function} = _c.CFUNCTYPE(_c.c_uint32, _c.c_void_p, ${types.join(", ")})`
			, `class ${callback.raw}(_c.Structure):`
			, `    _fields_ = [("call", ${callback.function}), ("context", _c.c_void_p)${host ? `, ("recovery", ${pointer(result)})` : ""}]`, ""
			, ...host ? [] : [`_owned${index} = _GraphAssets._LIBRARY["${callback.call}"]`
				, `_owned${index}.argtypes = [_c.c_uint64, ${types.join(", ")}]`
				, `_owned${index}.restype = _c.c_uint32`
				, `_dispose${index} = _GraphAssets._LIBRARY["${callback.dispose}"]`
				, `_dispose${index}.argtypes = [_c.c_uint64]`
				, `_dispose${index}.restype = None`, ""]
			, `def _check_callback${index}(value, scope):`
			, ...host ? ["    if type(value) is not WithRecovery:"
				, '        raise TypeError("This callback requires with_recovery(function, value)")'
				, "    _graph_require_callback(value.function)"
				, `    _graph_input${result.index}(value.recovery, scope)`] : ["    _graph_require_callback(value)"]
			, ""
			, `def _callback${index}(value, frame${host && checks.recovery ? ", argument" : ""}):`
			, ...host ? ["    if type(value) is not WithRecovery:"
				, '        raise TypeError("This callback requires with_recovery(function, value)")'
				, "    function, recovery_value = value.function, value.recovery"] : ["    function = value"]
			, "    _graph_require_callback(function)"
			, "    callback = function"
			, `    def invoke(${["_context", ...parameters.map((_, i) => `arg${i}`), "output"].join(", ")}):`
			, "        try:"
			, "            if not frame.alive or frame.failure is not None or _threading.current_thread() is not frame.thread:"
			, "                return 6"
			, ...host && checks.recovery ? ["            frame.argument = argument"] : []
			, ...parameters.map((node, i) => `            value${i} = _graph_output${node.index}(arg${i}${node.aggregate ? ".contents" : "[0]"}, frame.scope)`)
			, `            result = _graph_synchronous(callback(${parameters.map((_, i) => `value${i}`).join(", ")}))`
			, `            converted = _graph_input${result.index}(result, frame.scope)`
			, "            output[0] = converted", "            return 0"
			, "        except BaseException as failure:"
			, "            if isinstance(failure, _GraphInvalidNative): _graph_retire()"
			, "            if frame.failure is None: frame.failure = failure"
			, "            return 6"
			, `    trampoline = ${callback.function}(invoke)`
			, "    frame.scope.owners.append(trampoline)"
			, ...host ? [`    recovery = _graph_input${result.index}(recovery_value, frame.scope)`
				, ...result.aggregate ? [] : [`    recovery = frame.scope.value(${raw.get(result.id)}, recovery)`]
				, `    return ${callback.raw}(trampoline, None, _c.pointer(recovery))`] : [`    return ${callback.raw}(trampoline, None)`]
			, "");
	}
	const call = (name, symbol, parameters, result, leading = false) => {
		const outputType = result.callback ? "_c.c_uint64" : raw.get(result.node.id);
		const args = parameters.map((_, i) => `arg${i}`);
		const input = (parameter, i, checking) => parameter.callback
			? checking ? `_check_callback${parameter.callback.index}(arg${i}, checked)`
				: `_callback${parameter.callback.index}(arg${i}, frame${checks.recovery && parameter.callback.direction === "host" ? ", " + i : ""})`
			: `_graph_input${parameter.node.index}(arg${i}, ${checking ? "checked" : "frame.scope"})`;
		source.push(`def ${name}(${[...leading ? ["_self"] : [], ...args].join(", ")}):`
			, "    _GraphAssets._ensure_process()", "    checked = _GraphScope(True)", "    try:"
			, ...parameters.length ? parameters.map((parameter, i) => `        ${input(parameter, i, true)}`) : ["        pass"]
			, "    finally:", "        checked.close()", "    frame = _GraphCallableFrame()"
			, "    output = None", "    try:"
			, ...parameters.map((parameter, i) => `        input${i} = ${!parameter.callback && !parameter.node.aggregate ? `frame.scope.value(${raw.get(parameter.node.id)}, ${input(parameter, i, false)})` : input(parameter, i, false)}`)
			, `        output = frame.scope.value(${outputType})`
			, ...result.node?.kind === "variant" ? ["        output.kind = (1 << 32) - 1"] : []
			, "        _graph_status(_graph_initialize())"
			, `        status = ${symbol}(${[...leading ? ["_self"] : [], ...args.map((_, i) => `_c.byref(input${i})`), "_c.byref(output)"].join(", ")})`
			, ...leading && checks.locations ? [`        if status == 1: _closure_failure(${args.length})`] : []
			, ...checks.recovery ? parameters.flatMap((p, i) => p.callback?.direction === "host"
				? ["        if status == 1 and frame.failure is None:"
					, `            _validate_recovery(_validate${p.callback.index}, input${i}.recovery, ${i})`] : []) : []
			, ...checks.recovery && parameters.some(p => p.callback?.direction === "host")
				? ["        if status == 10 and frame.failure is None:"
					, "            raise _Checked.ValidationError(_Checked.Issue("
					, '                "rejected", frame.argument, "validation.callback.result", ("result",)))'] : []
			, "        _graph_callable_status(status, frame)"
			, '        if not _graph_ready(): raise LeanBridgeError(5, "Lean runtime is unavailable")'
			, ...result.callback ? [`        result = _graph_own(output, _invoke${result.callback.index}, _dispose${result.callback.index})`, "        output = None", "        return result"]
				: [`        return _graph_output${result.node.index}(${result.node.aggregate ? "output" : "output.value"}, frame.scope)`]
			, "    except _GraphInvalidNative:", "        _graph_retire()", "        raise"
			, "    finally:", "        try:"
			, ...result.callback ? ["            if output is not None and output.value:", "                token, output.value = output.value, 0", `                _dispose${result.callback.index}(token)`]
				: ["            _graph_clear(output)"]
			, "        finally:", "            frame.close()", "");
	};
	for(const callback of callbacks.filter(item => item.direction !== "host"))
		call(`_invoke${callback.index}`, `_owned${callback.index}`, callback.parameters.map(node => ({ node })), { node: callback.result }, true);
	for(const fn of model.functions)
	{
		source.push(`_fn${fn.index} = _GraphAssets._LIBRARY["${fn.native}"]`
			, `_fn${fn.index}.argtypes = [${[...fn.parameters.map(parameter => parameter.callback ? `_c.POINTER(${parameter.callback.raw})` : pointer(parameter.node)), fn.result.callback ? "_c.POINTER(_c.c_uint64)" : pointer(fn.result.node)].join(", ")}]`
			, `_fn${fn.index}.restype = _c.c_uint32`, "");
		call(`_call${fn.index}`, `_fn${fn.index}`, fn.parameters, fn.result);
		if(fn.inputClass) source.push(...snapshot(fn, raw));
	}
	return { model, source: source.join("\n"), rawTypes: generated.rawTypes };
};
