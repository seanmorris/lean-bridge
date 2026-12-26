/** @file Public Ruby parameter names, help, and signatures for copied values. */
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { editorOverview, constraints } from "../../binding-ir/editor-docs.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { isReservedRubyName } from "./copied-model.mjs";
import { ownedCallbackRecovery } from "../../build/owned-callback-carriers.mjs";

const rubySlot = raw => {
	const s = raw.replace(/([A-Z]+)([A-Z][a-z])/gu, "$1_$2").replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
		.replace(/[^a-zA-Z0-9_]/gu, "_").replace(/^_+/u, "").toLowerCase();
	if(!/^[a-z]/u.test(s)) return "arg_" + s;
	return isReservedRubyName(s) || ["block", "it", "raise", "throw", "fail"].includes(s) ? s + "_" : s;
};

/**
 * Name visible Ruby slots, leaving native argument order unchanged.
 *
 * @param declaration - Compiled or reviewed function.
 */
export const rubyParameters = declaration => publicParameterNames(declaration, rubySlot);

/**
 * Match an exported IO operation to its checked wire slots. Low-level
 * generators without a public API keep their positional names.
 *
 * @param api - Compiler-checked host declarations.
 * @param method - Admitted synchronous or deferred operation.
 */
export function rubyWireHelp(api, method)
{
	const d = api?.declarations.find(candidate => candidate.source.declaration === method.declaration);
	if(!api) return { names: method.args.map((_, i) => "v" + i), help: "" };
	if(!d || d.parameters.length !== method.args.length)
		throw new TypeError("Ruby IO argument count disagrees with " + method.declaration);
	const names = publicParameterNames(d, rubySlot)
		?? publicParameterNames({ ...d, source: { extensions: {
			"lean-lang.org/parameter-names": d.parameters.map(p => p.name)
		} } }, rubySlot);
	const lines = editorOverview(api, d, names);
	if(method.delivery === "task") lines.push("Call await to get the result. Call cancel to stop waiting for it.");
	if(method.delivery === "iterator" || method.delivery === "async-iterator")
		lines.push("Use each to read the items. If you use next instead, call close when you stop early.");
	if(method.callbacks)
		lines.push("Keep the callback available until the task finishes or you cancel it.");
	if(method.once) lines.push("A second callback invocation raises CallbackAlreadyInvoked.");
	if(method.effect === "EIO") lines.push("A declared error raises DeclaredError. Read payload for the Lean error value.");
	if(method.effect === "IO") lines.push("A Lean IO failure raises IOError.");
	return { names, help: lines.map(line => "    #" + (line ? " " + line : "") + "\n").join("") };
}

/**
 * Render the same description above the Ruby method and the RBS signature.
 *
 * @param model - Admitted projection.
 * @param fn - Exported declaration and Ruby field.
 * @param names - Public positional names.
 */
export function rubyHelp(model, fn, names)
{
	const d = fn.declaration;
	if(!names && !d.source.extensions["lean-lang.org/source-position"]) return "";
	const slots = names ?? d.parameters.map((_, i) => "arg" + i);
	const lines = editorOverview(model.ir, d, slots);
	const rules = nativeFinRefinements(d, model.ir.types);
	for(const [i, name] of slots.entries()) lines.push(...constraints(rules?.parameters[i], slots, name));
	lines.push(...constraints(rules?.result, slots, "The result"));
	if(rules?.parameters.some(Boolean)) lines.push("An input outside its Lean constraint raises RangeError.");
	for(const [i, p] of d.parameters.entries())
	{
		if(!model.surface.callbacks.has(p.type.id)) continue;
		lines.push(i === slots.length - 1 ? "Pass " + slots[i] + " as a callable or a block, but not both."
			: "Pass a callable for " + slots[i] + ".");
		lines.push("Lean can use this callback only until the call returns.");
	}
	if(model.surface.callbacks.has(d.result.type.id))
		lines.push("Call the returned function on this thread. Use with to close it when the block ends.");
	return lines.map(line => "    #" + (line ? " " + line : "") + "\n").join("");
}

const describe = (model, copy) => {
	if(copy.publicName) return copy.publicName;
	if(copy.element) return "::Array[" + describe(model, copy.element) + "]";
	if(copy.compound)
	{
		const items = copy.fields.map(f => describe(model, f.type));
		switch(copy.compound)
		{
			case "host-null": return "(" + items[0] + " | nil)";
			case "option": return "(Some[" + items[0] + "] | " + (model.taggedOptions ? "None" : "nil") + ")";
			case "result": return "(Ok[" + items[0] + "] | Err[" + items[1] + "])";
			case "tuple": return "[" + items.join(", ") + "]";
			default: throw new TypeError("Unsupported Ruby signature: " + copy.compound);
		}
	}
	return {
		bool: "bool", unit: "::Object", char: "::String", string: "::String"
		, bytes: "::String", float32: "::Float", float64: "::Float"
	}[copy.scalarName] ?? "::Integer";
};

/**
 * Declare the actual installed classes, including keyword record fields.
 *
 * @param model - Admitted projection.
 * @param factories - Map from function index to checked input class.
 */
export function rubySignatures(model, factories)
{
	const { surface } = model;
	if(!surface.functions.some(fn => rubyParameters(fn.declaration)
		|| fn.declaration.source.extensions["lean-lang.org/source-position"])) return "";
	const lines = ["module LeanBridge", "  module " + model.componentName
		, "    UNIT: ::Object"
		, "    class LeanBridgeError < ::StandardError", "    end"];
	const tagged = [];
	if(surface.copies.some(c => c.compound === "option")) tagged.push("Some");
	if(surface.copies.some(c => c.compound === "result")) tagged.push("Ok", "Err");
	for(const name of tagged)
		lines.push("    class " + name + "[T]", "      def self.new: [A] (A value) -> " + name + "[A]"
			, "      attr_reader value: T", "    end");
	if(model.taggedOptions) lines.push("    class None", "    end");
	const record = (name, fields) => {
		const inputs = fields.map(f => f.rubyName + ": " + describe(model, f.type));
		lines.push("    class " + name, "      def initialize: (" + inputs.join(", ") + ") -> void");
		for(const field of inputs) lines.push("      attr_reader " + field);
		lines.push("    end");
	};
	for(const c of surface.copies)
	{
		if(c.record) record(c.publicName, c.fields);
		if(c.variant)
		{
			lines.push("    class " + c.publicName, "    end");
			for(const branch of c.cases) record(branch.publicName + " < " + c.publicName, branch.fields);
		}
	}
	const value = site => describe(model, surface.copy(site.type));
	const callback = site => surface.callbacks.get(site.type.id)?.type.callable;
	const callable = cb => "(" + cb.parameters.map(value).join(", ") + ") -> " + value(cb.result);
	const checked = [];
	for(const [i, fn] of surface.functions.entries())
	{
		const d = fn.declaration, names = rubyParameters(d);
		const type = site => callback(site) ? "^" + callable(callback(site)) : value(site);
		const params = d.parameters.map((p, j) => (p.optional ? "?" : "") + type(p) + " " + (names?.[j] ?? "arg" + j));
		const args = params.join(", ");
		const cb = callback(d.result);
		const result = cb ? "_" + fn.field.split("_").map(s => s.charAt(0).toUpperCase() + s.slice(1)).join("") + "Closure"
			: value(d.result);
		if(cb) lines.push(closureSignature(result, callable(cb)));
		lines.push(rubyHelp(model, fn, names) + "    def self." + fn.field + ": (" + args + ") -> " + result);
		const block = d.parameters.length && callback(d.parameters.at(-1));
		if(block) lines.push(`      | (${params.slice(0, -1).join(", ")}) { ${callable(block)} } -> ${result}`);
		const name = factories.get(i);
		if(name) checked.push(`      class ${name}
        def self.create: (${args}) -> ${name}
        def self.try_create: (${args}) -> (${name} | Issue)
        def call: () -> ${result}
      end`);
	}
	if(checked.length) lines.push(`    module Checked
      class Issue
        attr_reader kind: ::Symbol
        attr_reader argument: ::Integer
        attr_reader code: ::String?
        attr_reader path: ::Array[::Integer | ::String]
        attr_reader bound: ::String?
        attr_reader bound_argument: ::Integer?
      end
      class ValidationError < ::RangeError
        attr_reader issue: Issue
      end`, ...checked, "    end");
	return [...lines, "  end", "end", ""].join("\n");
}

const wireOwner = `      def with: [A] () { (self) -> A } -> A
      def close: () -> bool`;

const hostKey = name => name.replace(/([a-z0-9])([A-Z])/gu, "$1_$2").toLowerCase();
const hostType = name => "_Host_" + name;
const hostClass = name => "_Class_" + name;

/**
 * Describe a Ruby application's classes, not generated stand-ins. The
 * extension still enforces the class selected at bind_hosts time.
 *
 * @param api - Elaborated package declarations.
 * @param ir - Imported Ruby class contract.
 * @param entries - Immediate native operations (not worker methods).
 * @param ns - Component module constant.
 */
export function rubyHostEditor(api, ir, entries, ns)
{
	const lines = [], wrappers = [], records = new Map();
	const type = t => {
		if(t.kind === "primitive") return wireScalar(t.name);
		if(t.kind === "named") return hostType(ir.types.find(r => r.id === t.id).name);
		if(t.kind === "host-record")
		{
			const name = t.declaration.split(".").at(-1);
			records.set(name, t.fields);
			return name;
		}
		if(t.kind === "io-closure") return "LeanClosure[" + type(t.argument) + ", " + type(t.reply) + "]";
		if(t.kind === "apply" && t.constructor === "result")
			return "(Ok[" + type(t.arguments[0]) + "] | Err[" + type(t.arguments[1]) + "])";
		throw new TypeError("Unknown Ruby host type " + t.kind);
	};
	const bind = [];
	for(const r of ir.types)
	{
		bind.push(hostKey(r.name) + ": " + hostClass(r.name));
		for(const instance of [true, false])
		{
			lines.push("    interface " + (instance ? hostType : hostClass)(r.name));
			for(const d of ir.declarations)
			{
				if(d.owner !== r.id || Boolean(d.receiver) !== instance) continue;
				const setter = d.kind === "property" && d.parameters.length;
				const field = d.kind === "constructor" ? "new" : hostKey(d.name) + (setter ? "=" : "");
				const args = d.parameters.map(p => type(p.type));
				lines.push(`      def ${field}: (${args.join(", ")}) -> ${setter ? "void" : type(d.result.type)}`);
			}
			lines.push("    end");
		}
	}
	lines.push("    # Call the component on this fiber inside the block."
		, `    def self.bind_hosts: [T] (${bind.join(", ")}) { () -> T } -> T`);
	if(entries.some(e => e.result.kind === "io-closure"))
		lines.push(`    class LeanClosure[A, R]
      def call: (A) -> R
      def to_proc: () -> ^(A) -> R
      def close: () -> nil
      def closed?: () -> bool
    end`);
	for(const [i, e] of entries.entries())
	{
		const { names, help } = rubyWireHelp(api, { ...e, args: e.parameters });
		const args = e.parameters.map((p, j) => type(p.type) + " " + names[j]);
		const notes = help + (e.result.kind === "io-closure"
			? "    # Call the returned function on this fiber. It closes when bind_hosts ends.\n"
			: "    # Call this method inside bind_hosts on the fiber that entered the block.\n");
		lines.push(notes + `    def self.${e.name}: (${args.join(", ")}) -> ${type(e.result)}`);
		const params = names.join(", ");
		wrappers.push(`    alias __lean_call_${i} ${e.name}
    private :__lean_call_${i}
${notes}    def ${e.name}(${params})
      __lean_call_${i}(${params})
    end`);
	}
	for(const [name, fields] of records)
	{
		const args = fields.map(f => ({
			name: hostKey(f.name.replace(/([A-Z]+)([A-Z][a-z])/gu, "$1_$2"))
			, type: type(f.type)
		}));
		lines.push("    class " + name
			, "      def initialize: (" + args.map(f => f.type + " " + f.name).join(", ") + ") -> void"
			, ...args.map(f => "      attr_reader " + f.name + ": " + f.type)
			, "      def closed?: () -> bool", wireOwner, "    end");
	}
	return { lines
		, wrappers: wrappers.length ? `class << LeanBridge::${ns}
${wrappers.join("\n")}
end
` : "" };
}

const wireScalar = name => ({
	bool: "bool", unit: "::Object", char: "::String", string: "::String"
	, bytes: "::String", float32: "::Float", float64: "::Float"
}[name] ?? "::Integer");

const iteratorRbs = name => `    class ${name}[T]
      include ::Enumerable[T]
      def next: () -> T
      def each: () -> ::Enumerator[T, self]
              | () { (T) -> void } -> self
${name === "Cursor" ? "      def close: () -> void" : wireOwner}
    end`;

/**
 * Match the Ruby wrappers that deliver immediate values, tasks, and items.
 *
 * @param ns - Component constant.
 * @param methods - Named public wire operations.
 * @param leases - Resource classes exposed by this component.
 * @param provider - Optional host signatures and matching object kinds.
 */
export function rubyWireSignatures(ns, methods, leases, provider = null)
{
	const lines = [`module LeanBridge
  module ${ns}
    UNIT: ::Object
    class Ok[T]
      attr_reader value: T
    end
    class Err[E]
      attr_reader value: E
    end
${provider && !methods.length ? "" : `    class BoundaryError < ::StandardError
    end
    class WrongContext < BoundaryError
    end
    class Unavailable < BoundaryError
    end
`}    class IOError < ::IOError
      attr_reader declaration: ::String
    end
    class DeclaredError < ::StandardError
      attr_reader declaration: ::String
      attr_reader payload: ::Object
    end`];
	if(provider) lines.push(...provider.lines);
	if(methods.some(m => m.delivery === "iterator")) lines.push(iteratorRbs("Cursor"));
	if(methods.some(m => m.delivery === "task" || m.delivery === "async-iterator"))
		lines.push(`    class Busy < BoundaryError
    end
    class Cancelled < BoundaryError
    end
    class TaskIOError < IOError
    end
    class StepError < DeclaredError
    end
    class Task[T]
      def await: () -> T
      def cancel: () -> bool
${wireOwner}
    end`, iteratorRbs("PullStream"));
	if(methods.some(m => m.once)) lines.push(`    class CallbackAlreadyInvoked < BoundaryError
      attr_reader declaration: ::String
    end`);
	if(methods.some(m => m.callbacks)) lines.push(`    class CallbackClosed < BoundaryError
    end
    interface _Callback[A, R]
      def call: (A) -> R
    end
    class RetainedCallback[A, R]
      def initialize: (_Callback[A, R] callable) -> void
                    | () { (A) -> R } -> void
      def call: (A value) -> R
      def close: () -> bool
      def closed?: () -> bool
    end`);
	if(leases.length) lines.push("    class ClosedResource < BoundaryError", "    end");
	for(const r of leases) lines.push(`    class ${r.name}
      def retain: () -> self
      def closed?: () -> bool
      def same_resource?: (::Object other) -> bool
${wireOwner}
    end`);
	const type = t => {
		if(Array.isArray(t)) return "(Ok[" + type(t[0]) + "] | Err[" + type(t[1]) + "])";
		if(t.startsWith("lease:")) return leases.find(l => l.type === t).name;
		if(t.startsWith("host:")) return hostType(provider.workerKinds.find(r => "host:" + r.hash === t).name);
		return wireScalar(t);
	};
	for(const m of methods)
	{
		const owner = { task: "Task", iterator: "Cursor", "async-iterator": "PullStream" }[m.delivery];
		const output = owner ? owner + "[" + type(m.result) + "]" : type(m.result);
		const params = m.args.map((t, i) => {
			const name = m.slots[i];
			if(t !== "callback") return type(t) + " " + name;
			const [, arg, reply] = m.callbacks.find(([j]) => j === i);
			return "_Callback[" + type(arg) + ", " + type(reply) + "] " + name;
		});
		lines.push(m.help + `    def self.${m.field}: (${params.join(", ")}) -> ${output}`);
		if(m.callbacks && m.args.at(-1) === "callback")
		{
			const [, arg, reply] = m.callbacks.at(-1);
			lines.push(`      | (${params.slice(0, -1).join(", ")}) { (${type(arg)}) -> ${type(reply)} } -> ${output}`);
		}
	}
	return [...lines, "  end", "end", ""].join("\n");
}

const closureSignature = (result, signature) => `    interface ${result}
      def call: ${signature}
      def closed?: () -> bool
      def close: () -> nil
      def with: [A] () { (self) -> A } -> A
    end`;

const lease = `      def retain: () -> self
      def closed?: () -> bool
      def close: () -> nil
      def with: [A] () { (self) -> A } -> A`;

/**
 * Help for a synchronous callback or closure factory.
 *
 * @param ir - Authenticated declarations.
 * @param fn - Public Ruby operation.
 */
export function rubyGraphHelp(ir, fn)
{
	if(!fn.slots && !fn.declaration.source.extensions["lean-lang.org/source-position"]) return "";
	const lines = editorOverview(ir, fn.declaration, fn.slots ?? []);
	if(fn.validate) lines.push("Use Checked::" + fn.inputClass + ".try_create to find which value failed its Lean check.");
	else if(fn.trackPath && fn.inputClass) lines.push("Use Checked::" + fn.inputClass + ".create to save a copy before editing the input.");
	for(const [i, p] of fn.parameters.entries())
	{
		if(!p.callback) continue;
		const name = fn.slots?.[i] ?? "arg" + i;
		if(p.callback.direction === "host")
			lines.push("Use with_recovery for " + name + ". Lean checks the recovery value before calling your function.",
				"A failed callback raises an error. The recovery value never becomes the answer.");
		else lines.push("Pass a synchronous callable for " + name + ". It is used only during this call.");
	}
	if(fn.result.callback) lines.push("Call the returned function on this thread. Use with to close it when the block ends.");
	return lines.map(line => "    #" + (line ? " " + line : "") + "\n").join("");
}

/**
 * Ruby signatures for recursive copied data and synchronous callback boundaries.
 *
 * @param model - Projected public operations and payloads.
 */
export function rubyGraphSignatures(model)
{
	if(!model.checks.current) return "";
	const nodes = new Map(model.types.map(n => [n.id, n]));
	const describe = node => {
		if(node.kind === "primitive") return {
			unit: "::Object", bool: "bool", string: "::String", char: "::String"
			, bytes: "::String", float32: "::Float", float64: "::Float"
		}[node.ref.name] ?? "::Integer";
		if(node.element) return "::Array[" + describe(nodes.get(node.element)) + "]";
		const child = f => describe(nodes.get(f.type));
		if(node.kind === "tuple") return "[" + node.fields.map(child).join(", ") + "]";
		if(node.kind === "option") return "(Some[" + child(node.fields[0]) + "] | nil)";
		if(node.kind === "result") return "(Ok[" + child(node.fields[0]) + "] | Err[" + child(node.fields[1]) + "])";
		return node.publicType;
	};
	const lines = ["module LeanBridge", "  module " + model.componentName
		, "    UNIT: ::Object", "    class LeanBridgeError < ::StandardError"
		, "      attr_reader status: ::Integer", "    end"];
	for(const name of ["Some", "Ok", "Err"].filter(k => model.exports.includes(k)))
		lines.push("    class " + name + "[T]", "      def self.new: [A] (A value) -> " + name + "[A]"
			, "      attr_reader value: T", "    end");
	const record = (name, fields) => {
		const inputs = fields.map(f => f.publicName + ": " + describe(nodes.get(f.type)));
		lines.push("    class " + name, "      def initialize: (" + inputs.join(", ") + ") -> void");
		for(const field of inputs) lines.push("      attr_reader " + field);
		lines.push("    end");
	};
	for(const node of model.types)
	{
		if(node.kind === "record") record(node.publicType, node.fields);
		if(node.kind === "variant")
		{
			lines.push("    class " + node.publicType, "    end");
			for(const branch of node.cases) record(branch.publicName + " < " + node.publicType, branch.fields);
		}
	}
	const callable = cb => "(" + cb.parameters.map(describe).join(", ") + ") -> " + describe(cb.result);
	const input = ({ callback, node }) => {
		if(!callback) return describe(node);
		const type = "^" + callable(callback);
		return callback.direction === "host" ? "WithRecovery[" + type + ", " + describe(callback.result) + "]" : type;
	};
	if([...model.callbacks.values()].some(cb => cb.direction === "host"))
		lines.push(`    class WithRecovery[F, R]
      attr_reader function: F
      attr_reader recovery: R
    end
    def self.with_recovery: [F, R] (F function, R recovery) -> WithRecovery[F, R]`);
	const checked = [];
	for(const fn of model.functions)
	{
		const cb = fn.result.callback;
		const result = cb ? "_" + fn.publicName.split("_").map(s => s.charAt(0).toUpperCase() + s.slice(1)).join("") + "Closure"
			: describe(fn.result.node);
		if(cb) lines.push(closureSignature(result, callable(cb)));
		const args = fn.parameters.map((site, i) => input(site) + " " + (fn.slots?.[i] ?? "arg" + i));
		lines.push(rubyGraphHelp(model.ir, fn) + `    def self.${fn.publicName}: (${args.join(", ")}) -> ${result}`);
		const block = fn.parameters.at(-1)?.callback;
		if(block && block.direction !== "host")
			lines.push(`      | (${args.slice(0, -1).join(", ")}) { ${callable(block)} } -> ${result}`);
		if(fn.inputClass) checked.push(`      class ${fn.inputClass}
        def self.create: (${args.join(", ")}) -> ${fn.inputClass}
        def self.try_create: (${args.join(", ")}) -> (${fn.inputClass} | Issue)
        def call: () -> ${result}
      end`);
	}
	if(model.checks.enabled) lines.push(`    module Checked
      class Issue
        attr_reader kind: ::Symbol
        attr_reader argument: ::Integer
        attr_reader code: ::String?
        attr_reader path: ::Array[::Integer | ::String]
        attr_reader bound: ::String?
        attr_reader bound_argument: ::Integer?
      end
      class ValidationError < LeanBridgeError
        attr_reader issue: Issue
      end`, ...checked, "    end");
	return [...lines, "  end", "end", ""].join("\n");
}

/**
 * Distinguish a whole result owner from the value returned by its get method.
 *
 * @param model - Generated Ruby ownership and callback layouts.
 */
export function ownedRubySignatures(model)
{
	const { functions, types, c } = model;
	if(!functions.some(fn => fn.slots || fn.help)) return "";
	const whole = model.exports.includes("Value");
	const nodes = new Map(types.map(n => [n.id, n]));
	const callbacks = new Map(c.callbacks.map(fn => [fn.id, fn]));
	const describe = id => {
		const node = nodes.get(id);
		if(node.element) return "::Array[" + describe(node.element) + "]";
		if(node.kind === "primitive")
			return {
				unit: "::Object", bool: "bool", string: "::String", char: "::String"
				, bytes: "::String", float32: "::Float", float64: "::Float"
			}[node.name] ?? "::Integer";
		if(node.kind === "tuple") return "[" + node.fields.map(f => describe(f.type)).join(", ") + "]";
		if(node.kind === "option") return "(Some[" + describe(node.fields[0].type) + "] | nil)";
		if(node.kind === "result") return "(Ok[" + describe(node.fields[0].type) + "] | Err[" + describe(node.fields[1].type) + "])";
		return node.publicType;
	};
	const owner = id => "Value[" + describe(id) + "]";
	const result = id => whole && nodes.get(id).representation !== "copied" ? owner(id) : describe(id);
	const host = id => {
		const callback = callbacks.get(id);
		const args = callback.parameters.slice(1).map(describe).join(", ");
		const reply = describe(callback.result);
		const output = callback.anchor !== undefined ? "(" + reply + " | " + owner(callback.result) + ")" : reply;
		const callable = "^(" + args + ") -> " + output;
		const choices = [describe(id), "WithRecovery[" + callable + ", " + output + "]"];
		if(whole) choices.push(owner(id));
		if(ownedCallbackRecovery(c.native.model, nodes.get(id), key => key) !== null) choices.push(callable);
		return "(" + choices.join(" | ") + ")";
	};
	const lines = ["module LeanBridge", "  module " + model.componentName
		, "    UNIT: ::Object", "    class LeanBridgeError < ::RuntimeError"
		, "      attr_reader status: ::Integer", "    end"];
	for(const name of ["Some", "Ok", "Err"].filter(k => model.exports.includes(k)))
		lines.push("    class " + name + "[T]", "      def self.new: [A] (A value) -> " + name + "[A]"
			, "      attr_reader value: T", "    end");
	if(model.exports.includes("WithRecovery"))
		lines.push(`    class WithRecovery[F, R]
      attr_reader function: F
      attr_reader recovery: R
    end
    def self.with_recovery: [F, R] (F function, R recovery) -> WithRecovery[F, R]`);
	const slots = fn => fn.parameters.map((id, i) => {
		const field = fn.hostRecordSlots?.find(s => s.index === i);
		const type = field ? "(" + describe(id) + " | " + nodes.get(id).hostInput.publicType + ")"
			: c.hostArgument?.(fn, i) ? host(id)
				: whole && (fn.anchor === i || fn.transfers?.includes(i)) ? owner(id) : describe(id);
		return type + " " + (fn.slots?.[i] ?? "arg" + i);
	});
	const members = id => functions.filter(fn => fn.receiver === 0 && (id === null
		|| (fn.parameters[0] === id && fn.anchor !== 0 && !fn.transfers?.includes(0))))
		.map(fn => "      def " + fn.publicName + ": (" + slots(fn).slice(1).join(", ") + ") -> " + result(fn.result));
	if(whole)
		lines.push("    class Value[T]", "      def get: () -> T", lease, ...members(null), "    end"
			, "    def self.copy_value: [A] (A value, ?result_of: ::Symbol, ?parameter_of: [::Symbol, ::Symbol]) -> Value[A]");
	const record = (node, name, base = "") => {
		const fields = node.fields.map(f => f.publicName + ": " + (f.host ? host(f.type) : describe(f.type)));
		lines.push("    class " + name + base, "      def initialize: (" + fields.join(", ") + ") -> void");
		for(const field of fields) lines.push("      attr_reader " + field);
		lines.push("    end");
	};
	for(const node of types)
	{
		if(node.identity)
		{
			lines.push("    class " + node.publicType, lease, ...members(node.id));
			const callback = callbacks.get(node.id);
			if(callback)
			{
				const params = callback.parameters.slice(1).map((id, i) => callback.anchor === i + 1 ? owner(id) : describe(id));
				lines.push("      def call: (" + params.join(", ") + ") -> " + result(callback.result));
			}
			lines.push("    end");
		}
		if(node.kind === "record") record(node, node.publicType);
		if(node.hostInput) record(node.hostInput, node.hostInput.publicType);
		if(node.kind === "variant")
		{
			lines.push("    class " + node.publicType, "    end");
			for(const branch of node.cases) record(branch, branch.publicName, " < " + node.publicType);
		}
	}
	for(const fn of functions)
		lines.push((fn.help ?? "") + "    def self." + fn.publicName + ": (" + slots(fn).join(", ") + ") -> " + result(fn.result));
	if(functions.some(fn => fn.inputCheck))
	{
		lines.push("    module InputChecks");
		for(const fn of functions.filter(f => f.inputCheck))
			lines.push("      def self." + fn.publicName + ": (" + slots(fn).join(", ") + ") -> nil");
		lines.push("    end");
	}
	return [...lines, "  end", "end", ""].join("\n");
}
