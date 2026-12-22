/**
 * Render typed C# callback thunks and exception-safe native graph calls.
 *
 * @file
 */
import { callableChecks } from "../c/checked-callable.mjs";
import { callableFactories, callbackDocs, closureLocation, diagnose, probe } from "./callable-checked.mjs";
import { state, publicClosure } from "./callable-graph-runtime.mjs";
import { dotnetGraphAssets } from "./copied-graph-assets.mjs";

/**
 * Keep callbacks typed and retain borrowed replies until native copying ends.
 *
 * @param model - Checked copied payloads, public declarations and callable signatures.
 * @param evidence - Verified native asset identities, or null for inspection.
 */
export const generateCallableDotnetGraphSources = (model, evidence) => {
	const callbacks = [...model.callbacks.values()];
	const checks = callableChecks(model.ir, model);
	const location = model.prefix + "_callable_graph_error_location";
	const recovery = cb => model.prefix + "_callback_" + cb.key + "_validate_recovery";
	const ready = model.prefix + "_graph_ready", retire = model.prefix + "_graph_retire";
	const symbols = [...model.functions.map(fn => fn.native)
		, ...callbacks.filter(cb => cb.direction !== "host").flatMap(cb => [cb.call, cb.dispose])
		, ready, retire
		, ...checks.recovery ? callbacks.filter(cb => cb.direction === "host").map(recovery) : []
		, ...checks.locations ? [location] : []];
	const symbol = name => `symbols[${symbols.indexOf(name)}]`;
	const validator = cb => symbol(recovery(cb));
	const raw = value => value.callback ? `GraphCallback${value.callback.index}` : value.node.raw;
	const publicType = value => value.callback ? value.callback.inputType : value.node.publicType;
	const unit = value => !value.callback && value.node.ref.kind === "primitive" && value.node.ref.name === "unit";
	const resultType = value => value.callback ? `_V.LeanClosure<${value.callback.publicType}>` : unit(value) ? "void" : value.node.publicType;
	const factories = checks.enabled ? callableFactories(model, publicType, resultType, validator) : null;
	const render = (name, parameters, result, native, lease = null) => {
		const args = parameters.map((p, index) => `${publicType(p)} arg${index}`);
		const output = result.callback ? "ulong" : result.node.raw;
		const signature = `delegate* unmanaged[Cdecl]<${[...lease ? ["ulong"] : [], ...parameters.map(p => raw(p) + "*"), output + "*", "uint"].join(", ")}>`;
		return `    internal static ${resultType(result)} ${name}(${[...lease ? ["ClosureLease lease"] : [], ...args].join(", ")})
    {
        ProcessGuard.Ensure();
        ${lease?'using var active = lease.Enter();':''}
		using (var check = new GraphScope(true))
		{
${parameters.map((p,index)=>p.callback ? p.callback.direction === "host"
	? `${checks.recovery ? `            global::System.ArgumentNullException.ThrowIfNull(arg${index});\n` : ""}            CallbackFrame.Validate(arg${index}.Function);\n            GraphRuntime.Write${p.callback.result.index}(arg${index}.Recovery, check);`
	: `            CallbackFrame.Validate(arg${index});`
	: `            GraphRuntime.Write${p.node.index}(arg${index}, check);`).join('\n')}
        }
        using var scope = new GraphScope();
        using var frame = new CallbackFrame(scope);
${parameters.map((p,index)=>`        var input${index} = ${p.callback?`Borrow${p.callback.index}(arg${index}, frame${checks.recovery && p.callback.direction === "host" ? ", " + index : ""})`:`GraphRuntime.Write${p.node.index}(arg${index}, scope)`};`).join('\n')}
        var symbols = GraphNative.Resolve();
        var lifecycle = new GraphLifecycle(null, (delegate* unmanaged[Cdecl]<int>)${symbol(ready)}, (delegate* unmanaged[Cdecl]<void>)${symbol(retire)});
        var output = default(${output});
        ${result.callback?`var created = new ClosureLease((delegate* unmanaged[Cdecl]<ulong, void>)${symbol(result.callback.dispose)});
        var published = new _V.LeanClosure<${result.callback.publicType}>((${result.callback.parameters.map((_,i)=>`p${i}`).join(', ')}) => Invoke${result.callback.index}(created, ${result.callback.parameters.map((_,i)=>`p${i}`).join(', ')}), created);`:''}
        try
        {
            var status = ((${signature})${symbol(native)})(${[...lease?['active.Token']:[],...parameters.map((_,i)=>'&input'+i),'&output'].join(', ')});
${lease && checks.locations ? `            if (status == 1) Refused(${symbol(location)}, ${parameters.length});\n` : checks.recovery ? diagnose(parameters, validator) : ""}            frame.Finish(status);
            lifecycle.After();
            ${result.callback?'created.Adopt(ref output); return published;':`var copied = GraphRuntime.Read${result.node.index}(&output, scope);
            GraphRuntime.Checkpoint(); lifecycle.After();
            ${unit(result)?'return;':'return copied;'}`}
        }
        catch (GraphInvalidNative error)
        {
            lifecycle.Poison(); throw new _V.LeanBridgeException(4, error.Message, error);
        }
        finally
        {
            ${result.callback?`if (output != 0) ((delegate* unmanaged[Cdecl]<ulong, void>)${symbol(result.callback.dispose)})(output);`:result.node.aggregate?'GraphRuntime.Clear(ref output.Owner, ref output.Release);':''}
        }
    }`;
	};
	const declarations = [], methods = [];
	for(const cb of callbacks)
	{
		const host = cb.direction === "host";
		const arguments_ = ["nint context", ...cb.parameters.map((node, i) => `${node.raw}* p${i}`), `${cb.result.raw}* output`];
		declarations.push(`[global::System.Runtime.InteropServices.StructLayout(global::System.Runtime.InteropServices.LayoutKind.Sequential)]
internal unsafe struct GraphCallback${cb.index} { internal nint Call; internal nint Context;${host ? ` internal ${cb.result.raw}* Recovery;` : ""} }
[global::System.Runtime.InteropServices.UnmanagedFunctionPointer(global::System.Runtime.InteropServices.CallingConvention.Cdecl)]
internal unsafe delegate uint GraphDelegate${cb.index}(${arguments_.join(', ')});`);
		methods.push(`    private static GraphCallback${cb.index} Borrow${cb.index}(${cb.inputType} value, CallbackFrame frame${host && checks.recovery ? ", int argument" : ""})
	{
		${host ? "var callback = value.Function;" : "var callback = value;"}
		CallbackFrame.Validate(callback);
		GraphDelegate${cb.index} invoke = (${arguments_.join(', ')}) =>
        {
            if (frame.Failure is not null) return 6;
            try
            {
                frame.Before();${host && checks.recovery ? "\n                frame.Argument = argument;" : ""}
                var symbols = GraphNative.Resolve();
                var lifecycle = new GraphLifecycle(null, (delegate* unmanaged[Cdecl]<int>)${symbol(ready)}, (delegate* unmanaged[Cdecl]<void>)${symbol(retire)});
                lifecycle.After();
                ${cb.parameters.map((node,i)=>`var arg${i} = GraphRuntime.Read${node.index}(p${i}, frame.Replies);`).join('\n                ')}
                ${cb.unit?'':'var result = '}callback(${cb.parameters.map((_,i)=>`arg${i}`).join(', ')});
                lifecycle.After();
                *output = GraphRuntime.Write${cb.result.index}(${cb.unit?'default(_V.Unit)':'result'}, frame.Replies);
                return 0;
            }
            catch (global::System.Exception error) { frame.Fail(error); return 6; }
		};
		frame.Keep(invoke);
		${host ? `var recovery = GraphRuntime.Write${cb.result.index}(value.Recovery, frame.Replies);
		return new GraphCallback${cb.index} { Call = global::System.Runtime.InteropServices.Marshal.GetFunctionPointerForDelegate(invoke), Context = 0, Recovery = (${cb.result.raw}*)frame.Replies.Store(recovery) };`
			: `return new GraphCallback${cb.index} { Call = global::System.Runtime.InteropServices.Marshal.GetFunctionPointerForDelegate(invoke), Context = 0 };`}
	}`);
		if(!host) methods.push(render("Invoke" + cb.index, cb.parameters.map(node => ({ node })), { node: cb.result }, cb.call, cb));
	}
	methods.push(...model.functions.map(fn => render("Call" + fn.index, fn.parameters, fn.result, fn.native)));
	if(checks.recovery) methods.push(probe);
	if(checks.locations) methods.push(closureLocation);
	if(factories) methods.push(...factories.methods);
	const api = `using _V = global::${model.namespace};
namespace ${model.namespace};
${publicClosure(callbacks.some(callback => callback.direction === "host"))}
public static class Api
{
${model.functions.map(fn=>`${checks.current ? callbackDocs(model, fn) : ""}    public static ${resultType(fn.result)} ${fn.publicName}(${fn.parameters.map((p,i)=>`${publicType(p)} @${fn.parameterNames[i]}`).join(', ')}) => Interop.GraphCalls.Call${fn.index}(${fn.parameterNames.map(name=>'@'+name).join(', ')});`).join('\n')}
}
`;
	const loading = dotnetGraphAssets(model, evidence, symbols);
	return { ...model, files: {
		"Values.cs": !checks.enabled ? model.valuesSource : model.valuesSource.replace(
			"public int Status { get; }",
			"public int Status { get; }\n    /// <summary>Why Lean rejected a callback reply, or null for other failures.</summary>\n    public Checked.Issue? Issue { get; internal init; }")
		, "Runtime.cs": model.source, "Api.cs": api
		, ...factories ? { "Checked.cs": factories.source } : {}
		, "Calls.cs": `using _V = global::${model.namespace};\nusing ${model.namespace};\nnamespace ${model.namespace}.Interop;\n${loading}\n${state(checks.recovery)}\n${declarations.join('\n')}\ninternal static unsafe class GraphCalls\n{\n${methods.join('\n')}\n}\n`
	} };
};
