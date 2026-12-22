/**
 * Generate ordinary Ruby functions and private copied-value native calls.
 *
 * @file
 */
import { hashBindingIr } from "../../binding-ir/canonical.mjs";
import { compileCopiedRubyModel } from "./copied-model.mjs";
import { copiedRubyAssets, copiedRubyRuntime } from "./copied-assets.mjs";
import { copiedRubyConversions, copiedRubyHelpers, readRubyValue } from "./copied-conversions.mjs";
import { rubyCopiedAliases, rubyAliasCatalogDocs, rubyAliasSiteDocs, rubyAliasReadme } from "./copied-aliases.mjs";
import { rubyValue, rubyClosurePublic, rubyNativeCall, rubyCallableTypes, rubyCallableSupport } from "./callables.mjs";
import { nativeFinSummary, nativeFinContainerNote, nativeFinRefinements, nativeRefinementReadme } from "../native/fin-refinements.mjs";
import { renderRubyDefault } from "./default-value.mjs";
import { rubyChecks } from "./checked.mjs";
import { rubyHelp, rubyParameters, rubySignatures } from "./editor.mjs";

const args = fn => fn.declaration.parameters.map((_, index) => `arg${index}`);
const names = fn => rubyParameters(fn.declaration) ?? args(fn);
const publicArgs = (model, fn) => fn.declaration.parameters.map((parameter, index) =>
	`${names(fn)[index]}${parameter.optional ? ` = ${renderRubyDefault(parameter.default
		, parameter.type, id => model.ir.types.find(type => type.id === id))}` : ""}`);
const finBounds = (fn, types) => nativeFinSummary(fn.declaration, names(fn), types);
// A dependent Fin bound is an earlier Nat argument of the same call, not a constant.
const dependentFin = (functions, types) => functions.some(fn =>
	nativeFinRefinements(fn.declaration, types)?.parameters.some(site => site?.kind === "fin-parameter"));
const finComment = (fn, types) => {
	const bounds = finBounds(fn, types);
	return bounds ? `    # Checked Lean Fin bounds: ${bounds}.\n` : "";
};
const valueMethods = fields => `      def ==(other)
        Native.exact?(other, self.class)${fields.map(field => ` && @${field.rubyName} == Native::STORED_FIELD.bind_call(other, :@${field.rubyName})`).join("")}
      end
      def eql?(other)
        Native.exact?(other, self.class)${fields.map(field => ` && @${field.rubyName}.eql?(Native::STORED_FIELD.bind_call(other, :@${field.rubyName}))`).join("")}
      end
      def hash
        [self.class${fields.map(field => `, @${field.rubyName}`).join("")}].hash
      end
      def deconstruct_keys(_keys)
        { ${fields.map(field => `${field.rubyName}: @${field.rubyName}`).join(", ")} }
      end`;
const variants = model => model.surface.copies.filter(copy => copy.variant).map(copy => `
    class ${copy.publicName}
      private_class_method :new
    end
${copy.cases.map((branch, index) => `    class ${branch.publicName} < ${copy.publicName}
      public_class_method :new
${rubyAliasSiteDocs(model, copy.variant.cases[index].fields.map((field, i) => ({ name: branch.fields[i].name, type: field.type })), null, "      ")}\
      ${branch.fields.length ? `attr_reader ${branch.fields.map(field => `:${field.rubyName}`).join(", ")}` : ""}
      def initialize(${branch.fields.map(field => `${field.rubyName}:`).join(", ")})
${branch.fields.map(field => `        @${field.rubyName} = ${field.rubyName}`).join("\n")}
        freeze
      end
${valueMethods(branch.fields)}
    end`).join("\n")}`).join("");
const publicSource = (model, checks) => `# frozen_string_literal: true
module LeanBridge
  module ${model.componentName}
${rubyAliasCatalogDocs(model)}\
    UNIT = ::Object.new.freeze
    class LeanBridgeError < ::StandardError; end
${model.taggedOptions ? "    None = ::Data.define\n" : ""}\
${model.surface.copies.some(copy => copy.compound === "option") ? "    Some = ::Data.define(:value)\n" : ""}\
${model.surface.copies.some(copy => copy.compound === "result") ? "    Ok = ::Data.define(:value)\n    Err = ::Data.define(:value)\n" : ""}\
${model.surface.callbacks.size ? rubyClosurePublic : ""}\
${model.surface.copies.filter(copy => copy.record).map(copy => `    class ${copy.publicName}
${rubyAliasSiteDocs(model, copy.record.fields, null, "      ")}\
      ${copy.fields.length ? `attr_reader ${copy.fields.map(field => `:${field.rubyName}`).join(", ")}` : ""}
      def initialize(${copy.fields.map(field => `${field.rubyName}:`).join(", ")})
${copy.fields.map(field => `        @${field.rubyName} = ${field.rubyName}`).join("\n")}
        freeze
      end
${valueMethods(copy.fields)}
    end`).join("\n")}${variants(model)}
${checks.source}    module_function
${model.surface.functions.map((fn, index) => {
	const parameters = names(fn), signature = publicArgs(model, fn);
	const last = parameters.at(-1);
	const block = fn.declaration.parameters.length && model.surface.callbacks.has(fn.declaration.parameters.at(-1).type.id);
	return `${rubyAliasSiteDocs(model, fn.declaration.parameters.map((site, n) => ({ name: parameters[n], type: site.type })), fn.declaration.result.type)}${rubyHelp(model, fn, rubyParameters(fn.declaration))}${finComment(fn, model.ir.types)}    def ${fn.field}(${(block ? [...signature.slice(0, -1), `${last} = nil`, "&block"] : signature).join(", ")})
      ${block ? `raise ArgumentError, "Pass a callable or a block, not both" if !${last}.nil? && block\n      ${last} = block if ${last}.nil?` : ""}
      Native.call${index}(${parameters.join(", ")})
    end`;
}).join("\n")}
  end
end
require_relative "${model.surface.prefix}/native"
LeanBridge::${model.componentName}.private_constant :Native
`;
const nativeSource = (model, evidence, checks) => `# frozen_string_literal: true
require "fiddle"
require "digest"
require "digest/sha2"
${model.surface.callbacks.size ? 'require "monitor"\nraise LoadError, "Lean callables require Ruby 1:1 threads; unset RUBY_MN_THREADS" unless ENV.fetch("RUBY_MN_THREADS", "0").to_i.zero?\n' : ""}\
module LeanBridge
  module ${model.componentName}
    module Native
      extend self
${copiedRubyAssets(model, evidence)}
${model.surface.functions.map((fn, index) => `      CALL${index} = ::Fiddle::Function.new(LIBRARY["${fn.name}"], [${fn.declaration.parameters.map(site => `::Fiddle::TYPE_${rubyValue(model, site.type).ffi}`).concat(fn.resultType === "void" ? [] : ["::Fiddle::TYPE_VOIDP"]).concat("::Fiddle::TYPE_VOIDP").join(", ")}], ::Fiddle::TYPE_INT${model.surface.callbacks.size ? ", need_gvl: true" : ""})`).join("\n")}
${rubyCallableTypes(model)}
${model.surface.copies.filter(copy => copy.aggregate).map(copy => `      CLEAR${copy.index} = ::Fiddle::Function.new(LIBRARY["${copy.name}_clear"], [::Fiddle::TYPE_VOIDP], ::Fiddle::TYPE_VOID)`).join("\n")}
${copiedRubyHelpers}
${copiedRubyConversions(model)}
${checks.native}${model.surface.callbacks.size ? rubyCallableSupport(model) : ""}
${model.surface.functions.map((fn, index) => {
	if(model.surface.callbacks.size) return rubyNativeCall(model, { ...fn.declaration, name: `call${index}`, symbol: `CALL${index}` });
	const copy = model.surface.copy(fn.declaration.result.type), unit = fn.resultType === "void";
	return `      def call${index}(${args(fn).join(", ")})
        if (reason = NativeCopiedRuntimeV1.context_error)
          raise LeanBridgeError, reason
        end
        ::Thread.handle_interrupt(Exception => :never) do
          scope = Scope.new
          begin
${fn.declaration.parameters.map((site, n) => `            input${n} = to${model.surface.copy(site.type).index}(arg${n}${model.surface.copy(site.type).aggregate ? ", scope" : ""})`).join("\n")}
            ${unit ? "" : `output = scope.allocate(${copy.size})`}
            error = scope.allocate(24)
            begin
              check(CALL${index}.call(${args(fn).map((_, n) => `input${n}`).concat(unit ? [] : ["output"]).concat("error").join(", ")}), error)
              ${unit ? "UNIT" : `from${copy.index}(${readRubyValue(copy, "output")})`}
            ensure
              ${copy.aggregate ? `CLEAR${copy.index}.call(output)` : ""}
            end
          ensure
            scope.close
          end
        end
      end`;
}).join("\n")}
    end
  end
end
`;

/**
 * Render public Ruby values and private scoped native calls.
 *
 * @param model - Admitted Ruby model.
 * @param evidence - Optional compiled library evidence.
 */
export const renderCopiedRubyPackage = (model, evidence = null) => {
	const entry = `lib/${model.requirePath}.rb`, internal = `lib/${model.requirePath}/native.rb`;
	const shared = "lib/lean_bridge/native_copied_runtime_v1.rb";
	const checks = rubyChecks(model, publicArgs);
	const files = { [entry]: publicSource(model, checks)
		, [internal]: nativeSource(model, evidence, checks)
		, [shared]: copiedRubyRuntime
		, "README.md": `# ${model.namespace}\n\nRequire "${model.requirePath}" and call ${model.namespace} functions. Prepared gems include the native component and shared runtime, which load automatically. Requires MRI Ruby 3.3 on Linux x86-64. No Lean compiler or extension build is needed by consumers.\n\nUnit is ${model.namespace}::UNIT in every position. Integers remain exact; fixed-width values are range checked and Nat rejects negatives. Float32 rounds to binary32. Strings require valid UTF-8 or US-ASCII, including embedded NUL; ByteArray uses binary String. Arrays and generated keyword-initialized record values are copied at each call. Nil is rejected outside Option positions; implicit numeric coercions are rejected. Copied types must be pure, acyclic and at most 32 levels deep. Native input/output copies share a 16 MiB budget; input scratch is separately bounded. Native buffers are freed on failure. Compatible gems share one runtime for the process lifetime. Ractors and native-library unloading are not supported.\n\n${model.surface.functions.map(fn => `- ${model.namespace}.${fn.field}: ${fn.declaration.id}`).join("\n")}\n` };
	const rbs = rubySignatures(model, checks.factories);
	const publicFiles = [entry];
	if(rbs)
	{
		const path = `sig/${model.requirePath}.rbs`;
		files[path] = rbs;
		publicFiles.push(path);
	}
	const finFunctions = model.surface.functions.filter(fn => finBounds(fn, model.ir.types));
	if(finFunctions.length) files["README.md"] += `\n${nativeRefinementReadme(finFunctions.map(fn => fn.declaration), `Lean Fin n parameters and results are exact Integer values below n. The bundled native library compares each argument with its exact bound, including bounds wider than 64 bits, before any Lean code runs. A non-Integer argument raises TypeError and a negative Integer raises RangeError, as for Nat; an Integer at or above its bound raises RangeError whose message names the Lean parameter and bound. Fin 0 has no values, so every call to a function taking one is rejected. Results are Integer values below their declared bound. ${dependentFin(finFunctions, model.ir.types) ? "A bound listed below as an earlier parameter name, from a Lean signature such as (n : Nat) → Fin n → α, is that argument's value in the same call: both Integers are checked as Nat first, and the RangeError message names the value and its bound parameter, such as \"arg1 is not below its dependent Fin bound arg0\". " : ""}${nativeFinContainerNote(finFunctions.map(fn => fn.declaration), "Ruby gems", model.ir.types)}`, "Ruby gems", model.ir.types)}\n\n${finFunctions.map(fn => `- ${model.namespace}.${fn.field}: ${finBounds(fn, model.ir.types)}`).join("\n")}\n`;
	if(model.surface.callbacks.size) files["README.md"] += "\nSynchronous primitive callbacks accept callable objects or a final Ruby block. Borrowed callbacks expire when the exporting call returns. Returned LeanClosure values support call, close, closed?, and with { |closure| ... } for scoped cleanup. Invoke them on their creating thread. Exceptions are re-raised after native cleanup; non-local block exits raise LocalJumpError. Re-entry is limited to 64 native calls. Closures cannot be copied or serialized. Forked children, Ractors and RUBY_MN_THREADS are unsupported.\n";
	if(model.surface.copies.some(copy => copy.compound === "option")) files["README.md"] += model.taggedOptions
		? "\nAt nullable payload sites, only the compiler-authenticated HostNull wrapper uses nil; Unit remains the generated UNIT object. Options use None.new or Some.new(value). Some.new(nil) is a present HostNull.null, while None.new is Option.none. HostNull(Option T) uses nil for HostNull.null and None.new for its Option.none payload.\n"
		: "\nOptions use nil or Some.new(value). Some.new(nil) is an outer Some containing an inner None; Some.new(UNIT) retains presence for Unit. Nil is admitted only at Option positions.\n";
	if(model.surface.copies.some(copy => copy.compound === "result")) files["README.md"] += "\nResults use Ok.new(value) or Err.new(error). Domain errors return Err; bridge failures raise.\n";
	if(model.surface.copies.some(copy => ["option", "result"].includes(copy.compound))) files["README.md"] += "\nBranch wrappers are frozen Data classes with value equality and pattern matching. Wrapper fields are frozen, but nested strings and arrays remain mutable.\n";
	if(model.surface.copies.some(copy => copy.compound === "tuple")) files["README.md"] += "\nProducts use exactly two Array elements and preserve nesting.\n";
	if(model.surface.copies.some(copy => copy.compound)) files["README.md"] += "\nPayloads are checked against the concrete Lean type when called; no implicit coercion is used. Returned values own independent storage.\n";
	files["README.md"] += "\nConversions use builtin exact-type checks and bounded snapshots of String bytes and Array slots. Overridden instance methods cannot change the native allocation size, copy length or element selection. Generated record and constructor fields are read from stored values, not overridden accessors. Inputs must not be mutated concurrently if a consistent snapshot of the entire nested value is required.\n";
	if(model.surface.copies.some(copy => copy.record || copy.variant))
		files["README.md"] += "\nGenerated records and variant constructors support field-by-field ==, eql?, hash and deconstruct_keys. Equality requires the same Ruby class and follows the contained values' Ruby semantics, including floating-point behavior. Objects are frozen; nested arrays and strings remain mutable. Do not mutate a nested payload while using its containing value as a Hash key.\n";
	files["binding-manifest.json"] = `${JSON.stringify({ schemaVersion: 1, generator: "ruby-copied-v1", target: "ruby", component: model.ir.component.id, bindingIrSha256: hashBindingIr(model.ir), namespace: model.namespace, files: Object.keys(files), publicFiles, internalFiles: [internal, shared], packageFiles: [], supportedFeatures: ["direct-functions", "copied-values", "deterministic-close", ...model.surface.callbacks.size ? ["primitive-callbacks", "returned-closures"] : []], capabilityGaps: [{ feature: "identity-and-effects", reason: "Ordinary RubyGems admits copied values and synchronous primitive callables; resource identities, compound callables and async effects remain unsupported." }, { feature: "additional-platforms", reason: "The compiled profile is MRI Ruby 3.3 on Linux x86-64." }] }, null, 2)}\n`;
	if(model.surface.copies.some(copy => copy.ref.kind === "apply" && copy.ref.constructor === "list"))
		files["README.md"] += "\nLean List inputs, results and record fields use copied Ruby Array values. Exact Array instances are required; no implicit to_ary conversion is used. Empty Lists, order, duplicates and nesting are preserved. Returned arrays and mutable payloads own independent storage. List and Array retain distinct IR/native identities. Native sequence lengths, missing buffers and alignment are checked before allocation or reads. List callback payloads remain unsupported.\n";
	files["README.md"] += rubyAliasReadme(model);
	if(model.surface.copies.some(copy => copy.variant))
		files["README.md"] += "\nConcrete copied Lean variants use named constructor classes such as Signal::Data.new(count: 42, label: \"ready\"). Constructor payloads use required keyword arguments and read-only accessors; deconstruct_keys supports Ruby pattern matching. Constructor objects are frozen, but contained strings and arrays remain mutable and are copied at the boundary. The abstract family cannot be constructed with new. Unknown subclasses, nil cases, wrong field values and invalid native tags reject. Only the active payload is converted. Empty constructors and UNIT payloads remain distinct. Ruby does not check match exhaustiveness. Generic, indexed, recursive, proof-bearing, callable and identity-bearing payloads remain unsupported.\n";
	if(model.surface.aliases.length)
		files["binding-manifest.json"] = `${JSON.stringify({ ...JSON.parse(files["binding-manifest.json"]), aliases: rubyCopiedAliases(model) }, null, 2)}\n`;
	const structured = [...model.surface.callbacks.values()].some(callback => [...callback.type.callable.parameters, callback.type.callable.result].some(site => model.surface.copy(site.type).ref.kind !== "primitive"));
	if(structured)
	{
		files["README.md"] = files["README.md"]
			.replace("Synchronous primitive callbacks", "Synchronous primitive and acyclic copied structured callbacks")
			.replace("List callback payloads remain unsupported.", "List callback arguments and results use independent copied Array values.")
			.replace("Recursion, compound callable payloads and identity-bearing targets remain unsupported.", "Acyclic copied aliases work in callback and closure payloads. Recursive callable payloads and identity-bearing alias targets remain unsupported.")
			.replace("recursive, proof-bearing, callable and identity-bearing payloads remain unsupported.", "proof-bearing payloads, callback identities and resources cannot be copied fields; recursive callable payloads remain unsupported.");
		files["README.md"] += "\nCallback arguments and results own independent copied values, including nested arrays, Lists, options, results, products, records, variants and aliases. Returned closures copy their arguments, results and captured values. UNIT retains presence inside Some. Callback exceptions propagate after native cleanup. Scoped owners retain nested callback result buffers until native copying finishes. Recursive callback payloads and resource-containing aggregates remain unsupported.\n";
		files["binding-manifest.json"] = files["binding-manifest.json"].replace("Ordinary RubyGems admits copied values and synchronous primitive callables; resource identities, compound callables and async effects remain unsupported.", "Ordinary RubyGems admits copied values and synchronous primitive or acyclic structured callables; recursive callable payloads, resource-containing aggregates and asynchronous operations remain unsupported.");
	}
	// Escaped reserved members keep their exact Lean field identity in the manifest.
	const memberNames = model.surface.copies.flatMap(copy => [
		...copy.record ? copy.fields.map(field => [copy.publicName, field]) : []
		, ...copy.variant ? copy.cases.flatMap(branch => branch.fields.map(field => [branch.publicName, field])) : []
	]).filter(([, field]) => field.rubyName !== field.name)
		.map(([type, field]) => ({ type, field: field.name, ruby: field.rubyName }));
	if(memberNames.length)
	{
		files["README.md"] += `\nLean fields named like reserved Ruby members gain one trailing underscore: ${memberNames.map(item => `${item.type}#${item.ruby} is Lean field ${item.field}`).join(", ")}. Diagnostics name the Lean field.\n`;
		files["binding-manifest.json"] = `${JSON.stringify({ ...JSON.parse(files["binding-manifest.json"]), memberNames }, null, 2)}\n`;
	}
	return Object.freeze(files);
};

/**
 * Generate copied Ruby bindings from their canonical semantic model.
 *
 * @param ir - Authoritative Binding IR.
 * @param evidence - Optional compiled native evidence.
 */
export const generateCopiedRubyPackage = (ir, evidence = null) => renderCopiedRubyPackage(compileCopiedRubyModel(ir), evidence);
