/** @file Generate checked calls without invoking the user's callback or creating a Lean closure. */

/**
 * Preserve the two existing exception hierarchies while exposing the same rejection details.
 *
 * @param recovery - Whether the library checks replies from host callbacks.
 */
export const issues = recovery => `
    /** Both callback and closure validation errors use zero-based argument and list indexes. */
    public interface ValidationIssue {
        String code();
        int argument();
        java.util.List<Object> path();
        default java.util.Map<String,Object> parameters() { return java.util.Map.of(); }
    }
    /** Lean rejected the supplied fallback or an argument to a returned function. */
    public static final class ValidationException extends IllegalArgumentException implements ValidationIssue {
        private static final long serialVersionUID = 1L;
        private final String code;
        private final int argument;
        private final java.util.List<Object> path;
        ValidationException(String message, String code, int argument, java.util.List<Object> path) {
            super(message);
            this.code = code;
            this.argument = argument;
            this.path = java.util.List.copyOf(path);
        }
        public String code() { return code; }
        public int argument() { return argument; }
        public java.util.List<Object> path() { return path; }
    }
${recovery ? `
    /** The callback ran, but Lean rejected its reply. */
    public static final class CallbackResultException extends LeanBridgeException implements ValidationIssue {
        private static final long serialVersionUID = 1L;
        private final int argument;
        CallbackResultException(int argument) {
            super(1, "Host callback result failed its Lean constructor", null);
            this.argument = argument;
        }
        public String code() { return "validation.callback.result"; }
        public int argument() { return argument; }
        public java.util.List<Object> path() { return java.util.List.of("result"); }
    }
` : ""}`;

/** Validate the same native bytes used to snapshot the fallback. */
export const probe = `
    private static void validate(java.lang.invoke.MethodHandle validator, int argument,
                                 java.lang.foreign.MemorySegment fallback) throws Throwable {
        int status = (int)validator.invokeExact(fallback);
        if (status == 10) throw new Api.ValidationException("Lean rejected the callback fallback",
            "validation.callback.recovery", argument, java.util.List.of("recovery"));
        _GraphRuntime.status(status);
    }
`;

/** Read the native thread's path before another Lean call can replace it. */
export const refusal = String.raw`
    private static void refused(java.lang.invoke.MethodHandle location, _GraphRuntime.Scope scope, int arity) throws Throwable {
        var index = scope.allocate(4, 4);
        var raw = (java.lang.foreign.MemorySegment)location.invokeExact(index);
        if (raw.address() == 0) return;
        int argument = index.get(java.lang.foreign.ValueLayout.JAVA_INT, 0);
        var invalid = new _GraphRuntime.InvalidNative("Malformed closure rejection");
        if (argument < 0 || argument >= arity) throw invalid;
        try {
            String text = raw.reinterpret(16385).getString(0);
            var steps = java.util.regex.Pattern.compile("\\[(\\d+)\\]|(\\?)|\\.([^.?\\[\\]]+)").matcher(text);
            var path = new java.util.ArrayList<Object>();
            for (int i = 0; i < text.length(); i = steps.end()) {
                if (!steps.region(i, text.length()).lookingAt()) throw invalid;
                String value = steps.group(1) != null ? steps.group(1) : steps.group(2) != null ? "value" : steps.group(3);
                path.add(value.matches("[0-9]+") ? Integer.valueOf(value) : value);
            }
            throw new Api.ValidationException("Lean rejected a closure argument", "validation.closure.argument", argument, path);
        } catch (IndexOutOfBoundsException | NumberFormatException malformed) { throw invalid; }
    }
`;

const host = value => value.callback?.direction === "host";

/**
 * Ordinary calls only need an extra check when Lean has already refused the input.
 * Reuse the submitted bytes: do not reread a mutable array or retry the operation.
 *
 * @param parameters - Method parameters.
 */
export const diagnose = parameters => parameters.map((value, i) => host(value)
	? `                    if (status == 1 && frame.failure == null) validate(links.validators()[${value.callback.index}], ${i}, input${i}.get(java.lang.foreign.ValueLayout.ADDRESS, 16));\n` : "").join("");

/**
 * Build a private Java closure around freshly copied inputs. No native storage
 * escapes. The callback itself stays live, and only run() invokes the export.
 *
 * @param options - Projection and signature renderers from the callable generator.
 */
export const factories = options => {
	const { model, parameter, result, kotlinApiParameter, quoted, boxes, cold } = options;
	const java = [], kotlin = [], internal = [], methods = [], names = new Set();
	for(const fn of model.functions)
	{
		const name = fn.publicName[0].toUpperCase() + fn.publicName.slice(1) + "Input";
		if(names.has(name)) throw new TypeError("Duplicate JVM callable factory " + name);
		names.add(name);
		const args = fn.parameterNames;
		const action = k => {
			const t = result(fn.result, k);
			return t === "void" ? "java.lang.Runnable" : "java.util.function.Supplier<" + (boxes[t] ?? t) + ">";
		};
		const unit = result(fn.result, false) === "void";
		const invoke = unit ? "run()" : "get()";
		for(const k of [false, true])
		{
			const family = k ? "Kotlin" : "Java";
			const snapshots = fn.parameters.map((value, i) => {
				if(value.callback && !host(value)) return `                var saved${i} = arg${i};`;
				const node = value.callback?.result ?? value.node;
				const snapshot = `_GraphRuntime.read(catalog, ${node.index}, bytes${i}, scope)`;
				const copy = host(value) ? `new WithRecovery<>(arg${i}.function(), (${boxes[result({ node }, k)] ?? result({ node }, k)})${snapshot})` : `(${parameter(value, k)})${snapshot}`;
				return `                var bytes${i} = _GraphRuntime.write(catalog, ${node.index}, arg${i}${host(value) ? ".recovery()" : ""}, scope);
${host(value) ? `                validate(links.validators()[${value.callback.index}], ${i}, bytes${i});\n` : ""}                var saved${i} = ${copy};`;
			});
			const validate = fn.parameters.some(host);
			methods.push(`    @SuppressWarnings("unchecked")
    static ${action(k)} prepare${family}${fn.index}(${fn.parameters.map((p, i) => parameter(p, k) + " arg" + i).join(", ")}) {
        enterCall();
        try {
            var catalog = ${k ? "_KotlinGraphTypes" : "_GraphTypes"}.CATALOG;
${cold(fn.parameters)}
${validate ? "            var links = _CallableGraphNative.resolve(); links.lifecycle().before();\n" : ""}            try (var scope = new _GraphRuntime.Scope(false)) {
${snapshots.join("\n")}
${validate ? "                links.lifecycle().after();\n" : ""}                return () -> call${family}${fn.index}(${args.map((_, i) => "saved" + i).join(", ")});
            }
        } catch (Throwable error) { throw rethrow(error); }
        finally { leaveCall(); }
    }`);
		}
		const params = fn.parameters.map((p, i) => quoted(args[i]) + ": " + kotlinApiParameter(p)).join(", ");
		const output = fn.result.callback ? quoted(model.namespace + "." + result(fn.result, true))
			: unit ? "kotlin.Unit" : model.kotlin.publicTypes[fn.result.node.id];
		java.push(`
    /** Copy inputs and check fallback values now. Only run() calls ${fn.publicName}. */
    public static final class ${name} {
        private final ${action(false)} action;
        private ${name}(${action(false)} action) { this.action = action; }
        public static ${name} create(${fn.parameters.map((p, i) => parameter(p, false) + " " + args[i]).join(", ")}) {
            return new ${name}(_CallableGraphRuntime.prepareJava${fn.index}(${args.join(", ")}));
        }
        public ${result(fn.result, false)} run() { ${unit ? "" : "return "}action.${invoke}; }
    }`);
		internal.push(`
    @kotlin.jvm.JvmSynthetic fun prepare${fn.index}(${params}) =
        _CallableGraphRuntime.prepareKotlin${fn.index}(${args.map(quoted).join(", ")})`);
		kotlin.push(`
    /** Copy inputs and check fallback values now. Only run() calls ${fn.publicName}. */
    class ${name} private constructor(private val action: () -> ${output}) {
        companion object {
            fun create(${params}): ${name} {
                val prepared = ${quoted(model.namespace)}._KotlinCallableGraphApiCalls.prepare${fn.index}(${args.map(quoted).join(", ")})
                return ${name} { prepared.${invoke} }
            }
        }
        fun run(): ${output} = action()
    }`);
	}
	return { java: java.join(""), kotlin: kotlin.join(""), internal: internal.join(""), methods };
};
