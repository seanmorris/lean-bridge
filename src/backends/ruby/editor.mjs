/** @file Public Ruby parameter names, help, and signatures for copied values. */
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { editorOverview, constraints } from "../../binding-ir/editor-docs.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { isReservedRubyName } from "./copied-model.mjs";

/**
 * Name visible Ruby slots, leaving native argument order unchanged.
 *
 * @param declaration - Compiled or reviewed function.
 */
export const rubyParameters = declaration => publicParameterNames(declaration, raw => {
	const s = raw.replace(/([A-Z]+)([A-Z][a-z])/gu, "$1_$2").replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
		.replace(/[^a-zA-Z0-9_]/gu, "_").replace(/^_+/u, "").toLowerCase();
	if(!/^[a-z]/u.test(s)) return "arg_" + s;
	return isReservedRubyName(s) || ["block", "it", "raise", "throw", "fail"].includes(s) ? s + "_" : s;
});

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
	if(surface.callbacks.size || !surface.functions.some(fn => rubyParameters(fn.declaration)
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
	const checked = [];
	for(const [i, fn] of surface.functions.entries())
	{
		const d = fn.declaration, names = rubyParameters(d);
		const type = site => describe(model, surface.copy(site.type));
		const args = d.parameters.map((p, j) => (p.optional ? "?" : "") + type(p) + " " + (names?.[j] ?? "arg" + j)).join(", ");
		const result = type(d.result);
		lines.push(rubyHelp(model, fn, names) + "    def self." + fn.field + ": (" + args + ") -> " + result);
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
