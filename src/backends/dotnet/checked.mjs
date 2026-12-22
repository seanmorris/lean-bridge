/** @file Editor documentation and validated copies for the C# copied-value ABI. */
import { constraints, editorOverview } from "../../binding-ir/editor-docs.mjs";
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { dotnetValue } from "./callables.mjs";

/**
 * Escape a Lean binder before adding C#'s verbatim identifier prefix.
 *
 * @param raw - Source parameter name.
 */
export const dotnetParameter = raw => {
	const name = raw.replace(/[^a-zA-Z0-9_]/gu, "_");
	return /^(?:[0-9]|__|Interop$|Checked$|TryCreate$)/u.test(name) ? "arg_" + name : name;
};

const xml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * Use public names only in managed signatures. Keep the native slots positional.
 *
 * @param fn - Original function descriptor.
 */
export function namedDotnetCall(fn)
{
	const names = publicParameterNames(fn.declaration, dotnetParameter);
	if(!names) return fn;
	return { ...fn, parameters: fn.parameters.map((p, i) => ({ ...p, name: names[i] })) };
}

/**
 * Document the public signature, including checks in nested records.
 *
 * @param model - Copied package.
 * @param fn - Renamed function.
 */
export function dotnetEditorDocs(model, fn)
{
	const d = fn.declaration;
	const names = fn.parameters.map(p => p.name);
	if(!publicParameterNames(d, dotnetParameter) && (names.length || !d.source.extensions["lean-lang.org/source-position"])) return null;
	const rules = nativeFinRefinements(d, model.ir.types);
	const overview = editorOverview(model.ir, d, names).filter(Boolean);
	const summary = d.documentation.summary || d.documentation.details ? overview.shift() : "Call " + fn.publicName + ".";
	const lines = [`<summary>${xml(summary)}</summary>`];
	for(const [i, name] of names.entries())
	{
		const facts = constraints(rules?.parameters[i], names, name);
		if(model.surface.aliases.length) overview.push(...facts);
		else
		{
			const copy = dotnetValue(model, d.parameters[i].type);
			const note = copy.scalarName === "nat" ? "A nonnegative integer" : model.publicType(copy).replaceAll("global::", "");
			lines.push(`<param name="${name}">${xml(facts.join("; ") || note)}.</param>`);
		}
	}
	overview.push(...constraints(rules?.result, names, "The result"));
	if(overview.length) lines.push("<remarks>" + overview.map(line => "<para>" + xml(line) + "</para>").join("") + "</remarks>");
	return lines.map(line => "    /// " + line + "\n").join("");
}

/**
 * Shared managed issue and argument exception types. Preserve the original
 * message on graph errors; existing callers use it to identify bad inputs.
 *
 * @param graph - Generate for the callable graph.
 */
export const diagnostics = (graph = false) => `
/// <summary>Distinguish a Lean rejection from a conversion error or the per-call copy limit.</summary>
public enum IssueKind { Rejected, Conversion, Budget }

/// <summary>A failed input check. Argument and array positions start at zero.</summary>
/// <param name="Kind">Which stage refused the input.</param>
/// <param name="Argument">The argument position.</param>
/// <param name="Code">The Lean rejection code, if the data reached Lean.</param>
/// <param name="Path">Field names and integer positions from the argument to the rejected value.</param>
/// <param name="Bound">An exclusive fixed limit as a decimal string, if applicable.</param>
/// <param name="BoundArgument">The position of a previous argument that supplies the limit, if applicable.</param>
public sealed record Issue(IssueKind Kind, int Argument, string? Code = null,
    global::System.Collections.Generic.IReadOnlyList<object>? Path = null, string? Bound = null, int? BoundArgument = null);

/// <summary>The input factory rejected a value. Inspect Issue for the reason.</summary>
public sealed class ValidationException : global::System.ArgumentException
{
    public Issue Issue { get; }
    internal ValidationException(Issue issue) : base(${graph ? '"Invalid native copied input"' : '$"Argument {issue.Argument}: {issue.Code ?? issue.Kind.ToString()}"'}) => Issue = issue;
}
`;

const decoder = `
    private static Checked.Issue Decode(nint pointer, int count, string[] labels)
    {
        var invalid = new InvalidOperationException("Invalid Lean input diagnostic");
        var data = (byte*)pointer;
        int length = 0;
        while (length < 65536 && data[length] != 0) length++;
        if (length == 65536) throw invalid;
        try
        {
            using var document = global::System.Text.Json.JsonDocument.Parse(new ReadOnlySpan<byte>(data, length).ToArray());
            var parts = document.RootElement;
            if (parts.GetArrayLength() != 4) throw invalid;
            int argument = parts[0].GetInt32();
            if (argument < 0 || argument >= count) throw invalid;
            string code = parts[1].GetString() ?? throw invalid;
            var path = new global::System.Collections.Generic.List<object>();
            foreach (var segment in parts[2].EnumerateArray())
            {
                if (segment.ValueKind == global::System.Text.Json.JsonValueKind.Number)
                {
                    int index = segment.GetInt32();
                    if (index < 0) throw invalid;
                    path.Add(index);
                }
                else
                {
                    string name = segment.GetString() ?? throw invalid;
                    if (name.Length == 0 || char.IsAsciiDigit(name[0])) throw invalid;
                    foreach (char c in name) if (!char.IsAsciiLetterOrDigit(c) && c != '_') throw invalid;
                    path.Add(name);
                }
            }
            string? bound = null;
            int? source = null;
            foreach (var field in parts[3].EnumerateObject())
            {
                if (code != "validation.fin" || bound != null || source != null) throw invalid;
                if (field.NameEquals("bound"))
                {
                    bound = field.Value.GetString() ?? throw invalid;
                    if (bound.Length == 0 || (bound.Length > 1 && bound[0] == '0')) throw invalid;
                    foreach (char c in bound) if (!char.IsAsciiDigit(c)) throw invalid;
                }
                else if (field.NameEquals("boundArgument"))
                {
                    source = field.Value.GetInt32();
                    if (source < 0 || source >= argument) throw invalid;
                }
                else throw invalid;
            }
            if (code == "validation.fin")
            {
                if (source == null && bound == null) throw invalid;
            }
            else if (code != "validation.rejected" && (path.Count == 0 || path[^1] is not string last
                || global::System.Array.IndexOf(labels, code + ":" + last) < 0)) throw invalid;
            return new(Checked.IssueKind.Rejected, argument, code, path.AsReadOnly(), bound, source);
        }
        catch (global::System.Exception ex) when (ex is global::System.Text.Json.JsonException
            or global::System.FormatException or InvalidOperationException) { throw invalid; }
    }
`;

/**
 * A checked input holds a managed delegate, never the pointers from validation.
 *
 * @param fn - Public function and parameter names.
 * @param index - Internal method number.
 * @param types - Public input types.
 * @param result - Public result type.
 * @param invoke - Managed delegate signature.
 * @param runtime - Class implementing the snapshot.
 * @param live - The input includes live callable references.
 */
export const factory = (fn, index, types, result, invoke, runtime = "Runtime", live = runtime === "GraphCalls") => {
	const name = fn.publicName + "Input";
	const signature = types.map((type, i) => type + " @" + fn.parameters[i].name).join(", ");
	const args = fn.parameters.map(p => "@" + p.name).join(", ");
	return `
/// <summary>${!live ? `A checked copy of the arguments to Api.${fn.publicName}. Later edits to the originals do not change it.` : `Inputs for Api.${fn.publicName}. Data is copied. Callbacks stay live and run only on Call.`}</summary>
public sealed class ${name}
{
    private readonly ${invoke} invoke;
    private ${name}(${invoke} invoke) => this.invoke = invoke;

    /// <summary>Check the inputs without calling the operation. A failure supplies a reason instead of an input.</summary>
    public static bool TryCreate(${signature}${signature ? "," : ""}
        [global::System.Diagnostics.CodeAnalysis.NotNullWhen(true)] out ${name}? __input,
        [global::System.Diagnostics.CodeAnalysis.NotNullWhen(false)] out Issue? __issue)
    {
        var __call = Interop.${runtime}.Prepare${index}(${args}${args ? ", " : ""}out __issue);
        if (__call == null)
        {
            __input = null;
            if (__issue == null) throw new global::System.InvalidOperationException("Missing rejection reason");
            return false;
        }
        __input = new ${name}(__call);
        return true;
    }

    /// <summary>Check and copy the arguments or throw ValidationException.</summary>
    public static ${name} Create(${signature})
    {
        if (TryCreate(${args}${args ? ", " : ""}out var __input, out var __issue)) return __input;
        throw new ValidationException(__issue);
    }

    /// <summary>Run Api.${fn.publicName} on the saved copy. The operation still performs its normal checks.</summary>
    public ${result} Call() => (invoke ?? throw new global::System.InvalidOperationException("Uninitialized input"))();
}
`;
};

/**
 * Only expose a preflight where the native generator emits an input check.
 * Keep the decoder and native signatures out of the public file.
 *
 * @param model - Closed copied package.
 */
export function checkedDotnet(model)
{
	const factories = [], imports = [], methods = [];
	const names = new Set(["Checked", "Issue", "IssueKind", "ValidationException"]);
	for(const [index, original] of model.surface.functions.entries())
	{
		const d = original.declaration;
		if([...d.parameters, d.result].some(site => model.surface.callbacks.has(site.type.id))) continue;
		const symbol = checkedCallSymbol(original, nativeFinRefinements(d, model.ir.types));
		if(!symbol) continue;
		const fn = namedDotnetCall(original);
		const inputs = d.parameters.map(site => model.surface.copy(site.type));
		const types = inputs.map(input => model.publicType(input));
		const unit = fn.resultType === "void";
		const result = unit ? "void" : model.publicType(model.surface.copy(d.result.type));
		const invoke = unit ? "global::System.Action" : "global::System.Func<" + result + ">";
		names.add(fn.publicName + "Input");
		factories.push(factory(fn, index, types, result, invoke));
		const labels = (d.source.extensions["lean-lang.org/rejections"] ?? []).map(row => JSON.stringify(row.code + ":" + row.field));
		const native = inputs.map((v, i) => `${v.aggregate ? "in " : ""}${model.nativeType(v)} input${i}`);
		imports.push(`    [DllImport(Library, EntryPoint = "${symbol}", CallingConvention = CallingConvention.Cdecl, ExactSpelling = true)]
    internal static extern int Validate${index}(nint context, ${native.join(", ")}, ${unit ? "" : "nint output, "}out NativeError error, int only, out nint detail);`);
		const args = inputs.map((v, i) => (v.aggregate ? "in " : "") + "input" + i);
		methods.push(`    internal static ${invoke}? Prepare${index}(${types.map((t, i) => t + " arg" + i).join(", ")}, out Checked.Issue? issue)
    {
        Native.EnsureProcess();
        using var scope = new Scope();
        int argument = 0;
${inputs.map((v, i) => `        ${model.nativeType(v)} input${i};`).join("\n")}
        try
        {
${inputs.map((v, i) => `            ${i ? "argument = " + i + ";\n            " : ""}input${i} = To${v.index}(arg${i}${v.aggregate ? ", scope" : ""});`).join("\n")}
        }
        catch (ArgumentException)
        {
            issue = new(scope.OverBudget ? Checked.IssueKind.Budget : Checked.IssueKind.Conversion, argument);
            return null;
        }
        var status = Native.Validate${index}(0, ${args.join(", ")}, ${unit ? "" : "0, "}out var error, 1, out var detail);
        if (status == 1 && detail != 0)
        {
            issue = Decode(detail, ${inputs.length}, new string[] { ${labels.join(", ")} });
            return null;
        }
        Check(status, error);
        issue = null;
${inputs.map((v, i) => `        var saved${i} = From${v.index}(input${i});`).join("\n")}
        return () => Call${index}(${inputs.map((_, i) => "saved" + i).join(", ")});
    }`);
	}
	if(!factories.length) return null;
	for(const copy of model.surface.copies)
		if(names.has(copy.publicName) || copy.cases?.some(c => names.has(c.publicName)))
			throw new TypeError("C# type collides with a generated checked input name: " + copy.publicName);
	return {
		source: `namespace ${model.namespace}.Checked;\n${diagnostics()}${factories.join("")}`
		, imports: "\n" + imports.join("\n")
		, methods: decoder + methods.join("\n")
	};
}
