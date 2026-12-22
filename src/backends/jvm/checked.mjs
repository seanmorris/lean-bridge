/** @file JVM factories backed by the validation-only entry of the native copied ABI. */
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";

/**
 * A closure or effect cannot be copied and checked in advance.
 *
 * @param model - JVM package projection.
 * @param fn - C call with its original binding.
 */
export function jvmCheckedSymbol(model, fn)
{
	const declaration = fn.declaration;
	if([...declaration.parameters, declaration.result].some(site => model.surface.callbacks.has(site.type.id))) return null;
	return checkedCallSymbol(fn, nativeFinRefinements(declaration, model.ir.types));
}

/**
 * Labels are restricted by the C generator. Never infer a code from an error message.
 *
 * @param fn - Operation with authenticated rejection metadata.
 */
export const jvmLabels = fn => {
	const labels = fn.declaration.source.extensions["lean-lang.org/rejections"] ?? [];
	return "java.util.List.of(" + labels.map(item => JSON.stringify(item.code + ":" + item.field)).join(", ") + ")";
};

/** Fall back to ordinary argument errors for failures without a diagnostic. */
export const validationException = String.raw`
    /** Lean rejected a supplied value. The argument number and list indexes start at zero. */
    public static final class ValidationException extends IllegalArgumentException {
        private static final long serialVersionUID = 1L;
        private final String code;
        private final int argument;
        private final java.util.List<Object> path;
        private final java.util.Map<String,Object> parameters;

        private ValidationException(String message, String code, int argument, java.util.List<Object> path,
                                    java.util.Map<String,Object> parameters) {
            super(message);
            this.code = code;
            this.argument = argument;
            this.path = java.util.List.copyOf(path);
            this.parameters = parameters;
        }
        /** Stable reason selected by the package author or the bridge. */
        public String code() { return code; }
        /** Position of the rejected argument in the method signature. */
        public int argument() { return argument; }
        /** Field names and integer indexes, from the argument to the rejected value. */
        public java.util.List<Object> path() { return path; }
        /** A fixed bound as a decimal string, or the position of a bound argument. */
        public java.util.Map<String,Object> parameters() { return parameters; }

        // The private ABI emits a compact tuple with a restricted alphabet.
        static ValidationException decode(String message, String detail, int count, java.util.List<String> labels) {
            var invalid = new IllegalStateException("Invalid Lean input diagnostic");
            var parts = java.util.regex.Pattern.compile(
                "\\[([0-9]+),\"([a-z0-9_.]+)\",\\[([^\\]]*)\\],\\{([^}]*)\\}\\]").matcher(detail);
            if (detail.length() > 65536 || !parts.matches()) throw invalid;
            try {
                int argument = Integer.parseInt(parts.group(1));
                if (argument >= count) throw invalid;
                String code = parts.group(2);
                var path = new java.util.ArrayList<Object>();
                if (!parts.group(3).isEmpty()) for (String field : parts.group(3).split(",", -1)) {
                    if (field.matches("[0-9]+")) path.add(Integer.valueOf(field));
                    else if (field.matches("\"[A-Za-z_]\\w*\"")) path.add(field.substring(1, field.length() - 1));
                    else throw invalid;
                }
                String params = parts.group(4);
                java.util.Map<String,Object> values = java.util.Map.of();
                if (code.equals("validation.fin")) {
                    if (params.matches("\"bound\":\"(0|[1-9][0-9]*)\""))
                        values = java.util.Map.of("bound", params.substring(9, params.length() - 1));
                    else if (params.matches("\"boundArgument\":[0-9]+")) {
                        int bound = Integer.parseInt(params.substring(16));
                        if (bound >= argument) throw invalid;
                        values = java.util.Map.of("boundArgument", bound);
                    } else throw invalid;
                } else if (!params.isEmpty() || (!code.equals("validation.rejected")
                        && (path.isEmpty() || !labels.contains(code + ":" + path.getLast())))) throw invalid;
                return new ValidationException(message, code, argument, path, values);
            } catch (NumberFormatException malformed) { throw invalid; }
        }
    }
`;
