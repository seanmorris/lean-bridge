/** @file Validation-only calls and failure locations for managed callbacks. */
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { diagnostics, factory } from "./checked.mjs";

const host = p => p.callback?.direction === "host";

/**
 * Copy the location before the next call can change the thread-local bytes.
 *
 * @param copied - Read the bound fields available on copied record checks.
 */
const renderLocation = copied => `
    private static void Refused(nint location, int arity)
    {
        uint argument = 0;
${copied ? `        byte* bound = null;
        uint dependency = uint.MaxValue;
        var data = ((delegate* unmanaged[Cdecl]<uint*, byte**, uint*, byte*>)location)(&argument, &bound, &dependency);`
	: "        var data = ((delegate* unmanaged[Cdecl]<uint*, byte*>)location)(&argument);"}
        if (data == null) return;
        var invalid = new GraphInvalidNative("Malformed ${copied ? "input" : "closure"} rejection");
        if (argument >= arity) throw invalid;
        int size = 0;
        while (size <= 16384 && data[size] != 0) size++;
        if (size > 16384) throw invalid;
        var path = new global::System.Collections.Generic.List<object>();
        for (int pos = 0; pos < size;)
        {
            char marker = (char)data[pos++];
            if (marker == '?') { path.Add("value"); continue; }
            if (marker != '[' && marker != '.') throw invalid;
            int start = pos;
            bool digits = true;
            while (pos < size)
            {
                char c = (char)data[pos];
                if (!char.IsAsciiLetterOrDigit(c) && c != '_') break;
                if (!char.IsAsciiDigit(c)) digits = false;
                pos++;
            }
            if (start == pos) throw invalid;
            string token = global::System.Text.Encoding.ASCII.GetString(data + start, pos - start);
            if (marker == '[' && (!digits || pos >= size || data[pos++] != ']')) throw invalid;
            if (!digits) path.Add(token);
            else if (int.TryParse(token, out var index)) path.Add(index);
            else throw invalid;
        }
${copied ? `        string? maximum = null;
        int? source = null;
        if (bound != null)
        {
            int length = 0;
            while (length <= 16384 && bound[length] != 0)
                if (!char.IsAsciiDigit((char)bound[length++])) throw invalid;
            if (length == 0 || length > 16384 || (length > 1 && bound[0] == '0')) throw invalid;
            maximum = global::System.Text.Encoding.ASCII.GetString(bound, length);
        }
        if (dependency != uint.MaxValue)
        {
            if (dependency >= argument || maximum != null) throw invalid;
            source = (int)dependency;
        }
        string code = maximum != null || source.HasValue ? "validation.fin" : "validation.rejected";
` : ""}        throw new _V.Checked.ValidationException(new(_V.Checked.IssueKind.Rejected, (int)argument,
            ${copied ? "code, path.AsReadOnly(), maximum, source" : '"validation.closure.argument", path.AsReadOnly()'}));
    }
`;

/** Returned closures and direct copied values use separate native signatures. */
export const closureLocation = renderLocation(false);
/** Copied records carry fixed and dependent bounds in addition to the path. */
export const copiedLocation = renderLocation(true);

/** Only check the native copy, never run a callback to determine its validity. */
export const probe = `
    private static void ValidateRecovery(nint validator, int index, void* data)
    {
        var status = ((delegate* unmanaged[Cdecl]<void*, uint>)validator)(data);
        if (status == 10)
            throw new _V.Checked.ValidationException(new(_V.Checked.IssueKind.Rejected,
                index, "validation.callback.recovery", global::System.Array.AsReadOnly<object>(new object[] { "recovery" })));
        GraphRuntime.Status(status);
    }
`;

/**
 * Retry only the fallback predicate after a failed call. The operation and
 * delegate must not run a second time to produce a better error.
 *
 * @param parameters - Public argument sites.
 * @param validator - Index into the authenticated symbol array.
 */
export const diagnose = (parameters, validator) => parameters.map((p, i) => host(p)
	? `            if (status == 1 && frame.Failure == null) ValidateRecovery(${validator(p.callback)}, ${i}, input${i}.Recovery);\n` : "").join("");

/**
 * Present callback requirements independently of author-supplied claims.
 *
 * @param model - Callable graph projection.
 * @param fn - Public method with managed names.
 */
export function graphDocs(model, fn)
{
	const d = fn.definition;
	const notes = editorOverview(model.ir, d, fn.parameterNames).filter(Boolean);
	const summary = d.documentation.summary || d.documentation.details ? notes.shift() : "Call " + fn.publicName + ".";
	const lines = [`<summary>${summary}</summary>`];
	for(const [i, p] of fn.parameters.entries())
	{
		const text = host(p) ? "Supply a synchronous callback and a fallback. Lean checks the fallback before calling the delegate, then checks each reply."
			: p.callback ? "Called synchronously. The delegate is not kept after the call."
				: "Copied into Lean when you call the function.";
		lines.push(`<param name="${fn.parameterNames[i]}">${text}</param>`);
	}
	if(fn.result.callback) lines.push("<returns>A function to call on this thread. Dispose it when you finish.</returns>");
	else if(fn.result.node.publicType !== "_V.Unit") lines.push("<returns>An independent copy of the result.</returns>");
	if(notes.length) lines.push("<remarks>" + notes.map(note => "<para>" + note + "</para>").join("") + "</remarks>");
	return lines.map(line => "    /// " + line + "\n").join("");
}

/**
 * Use a fresh accounting scope for reading the snapshot. The original managed
 * graph and pointers into scratch storage must not escape the factory.
 *
 * @param model - Compiled C# projection.
 * @param publicType - Render a public parameter type.
 * @param resultType - Render a public return type.
 * @param validator - Resolve the fallback entry for a callback.
 */
export function graphFactories(model, publicType, resultType, validator = null)
{
	const methods = [], classes = [];
	for(const fn of model.functions)
	{
		const types = fn.parameters.map(publicType), result = resultType(fn.result);
		const invoke = result === "void" ? "global::System.Action" : `global::System.Func<${result}>`;
		const named = { publicName: fn.publicName, parameters: fn.parameterNames.map(name => ({ name })) };
		classes.push(factory(named, fn.index, types, result, invoke, "GraphCalls", fn.parameters.some(p => p.callback)));
		const signature = types.map((type, i) => type + " arg" + i);
		signature.push("out _V.Checked.Issue? issue");
		const writes = [], reads = [], checks = [];
		for(const [i, p] of fn.parameters.entries())
		{
			if(i) writes.push(`argument = ${i}; trace.Reset();`);
			if(p.callback)
			{
				if(!validator) throw new TypeError("Missing C# callback validator");
				writes.push(`global::System.ArgumentNullException.ThrowIfNull(arg${i});`);
				writes.push(`CallbackFrame.Validate(arg${i}${host(p) ? ".Function" : ""});`);
				if(!host(p))
				{
					reads.push(`var saved${i} = arg${i};`);
					continue;
				}
				checks.push(`ValidateRecovery(${validator(p.callback)}, ${i}, &bytes${i});`);
			}
			const node = p.callback?.result ?? p.node;
			writes.push(`var bytes${i} = GraphRuntime.Write${node.index}(arg${i}${host(p) ? ".Recovery" : ""}, scope);`);
			const copy = `GraphRuntime.Read${node.index}(&bytes${i}, copies)`;
			reads.push(`argument = ${i}; var saved${i} = ${host(p) ? `new ${types[i]}(arg${i}.Function, ${copy})` : copy};`);
		}
		if(fn.probe) checks.push(...fn.probe);
		if(checks.length) checks.unshift("var symbols = GraphNative.Resolve();");
		const lines = [...writes, ...checks, "trace.Reset();", ...reads];
		methods.push(`    internal static ${invoke}? Prepare${fn.index}(${signature.join(", ")})
    {
${validator ? "        ProcessGuard.Ensure();\n" : ""}        int argument = 0;
        var trace = new GraphScope.InputPath();
        using var scope = new GraphScope { Trace = trace };
        using var copies = new GraphScope();
        try
        {
            ${lines.join("\n            ")}
            issue = null;
            return () => Call${fn.index}(${types.map((_, i) => "saved" + i).join(", ")});
        }
        catch (_V.Checked.ValidationException rejected) { issue = rejected.Issue; }
        catch (GraphLimit) { issue = new(_V.Checked.IssueKind.Budget, argument, Path: trace.Copy()); }
        catch (global::System.ArgumentException) { issue = new(_V.Checked.IssueKind.Conversion, argument, Path: trace.Copy()); }
        return null;
    }`);
	}
	return {
		methods
		, source: `using _V = global::${model.namespace};\nnamespace ${model.namespace}.Checked;\n${diagnostics(true)}${classes.join("")}`
	};
}
