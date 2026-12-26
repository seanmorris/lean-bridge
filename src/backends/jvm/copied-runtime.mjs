/**
 * Render private FFM calls for Java or Kotlin copied-value projections.
 *
 * @file
 */
import { copiedJvmConversions, copiedJvmHelpers } from "./copied-conversions.mjs";
import { jvmValue, jvmNativeCall, jvmCallableState, jvmCallableRuntime } from "./callables.mjs";
import { jvmCheckedSymbol, jvmLabels } from "./checked.mjs";

const handle = (model, fn, index) => {
	const checked = jvmCheckedSymbol(model, fn);
	const layout = fn.declaration.parameters.map(site => jvmValue(model, site.type).layout);
	if(fn.resultType !== "void") layout.push("ADDRESS");
	layout.push("ADDRESS");
	if(checked)
	{
		layout.unshift("ADDRESS");
		layout.push("JAVA_INT", "ADDRESS");
	}
	return `    private static final MethodHandle CALL${index} = downcall("${checked ?? fn.name}", FunctionDescriptor.of(JAVA_INT, ${layout.join(", ")}));`;
};

const methods = (model, fn, index) => {
	const labels = jvmCheckedSymbol(model, fn) ? jvmLabels(fn) : "";
	const call = { native: "CALL" + index, parameters: fn.declaration.parameters, result: fn.declaration.result, labels };
	const invoke = jvmNativeCall(model, { ...call, name: "call" + index });
	return !labels ? invoke : invoke + "\n" + jvmNativeCall(model, { ...call, name: "probe" + index, probe: true });
};

const checkedError = `
    private static void check(int status, MemorySegment error, MemorySegment issue, int count, java.util.List<String> labels) {
        if (status == 0) return;
        var detail = issue.get(ADDRESS, 0);
        try { check(status, error); }
        catch (IllegalArgumentException failure) {
            if (detail.equals(MemorySegment.NULL)) throw failure;
            throw Api.ValidationException.decode(failure.getMessage(), detail.reinterpret(65537).getString(0), count, labels);
        }
    }`;

/**
 * Share native assets and optionally the original Java callable ownership state.
 *
 * @param model - Closed JVM projection with optional private runtime names.
 */
export const renderCopiedJvmRuntime = model => `package ${model.namespace};
import static java.lang.foreign.ValueLayout.*;
import java.lang.foreign.*;
import java.lang.invoke.MethodHandle;
import java.math.BigInteger;
import java.nio.CharBuffer;
import java.nio.charset.*;
import java.util.Objects;
${model.callableStateRuntime ? `import ${model.namespace}.${model.callableStateRuntime}.ProcessGuard;
import ${model.namespace}.${model.callableStateRuntime}.CallbackFrame;
import ${model.namespace}.${model.callableStateRuntime}.ClosureLease;
import static ${model.namespace}.${model.callableStateRuntime}.rethrow;
` : ""}
final class ${model.runtimeName ?? "Runtime"} {
    private ${model.runtimeName ?? "Runtime"}() { }
    private static final SymbolLookup LOOKUP = NativeAssets.lookup();
    private static MethodHandle downcall(String name, FunctionDescriptor descriptor) {
        return Linker.nativeLinker().downcallHandle(LOOKUP.find(name).orElseThrow(), descriptor);
    }
${model.surface.functions.map((fn, index) => handle(model, fn, index)).join("\n")}
${model.surface.copies.filter(copy => copy.aggregate).map(copy => `    private static final MethodHandle CLEAR${copy.index} = downcall("${copy.name}_clear", FunctionDescriptor.ofVoid(ADDRESS));`).join("\n")}
${copiedJvmHelpers}${model.surface.functions.some(fn => jvmCheckedSymbol(model, fn)) ? checkedError : ""}
${copiedJvmConversions(model)}
${model.surface.callbacks.size && !model.callableRuntime && !model.callableStateRuntime ? jvmCallableState : ""}
${model.callableRuntime ? "" : jvmCallableRuntime(model)}
${model.surface.functions.map((fn, index) => methods(model, fn, index)).join("\n")}
}
`;
