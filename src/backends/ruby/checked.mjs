/** @file Checked Ruby copies use the same compiler-generated validator as ordinary calls. */
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { rubyLiteral } from "./copied-assets.mjs";
import { rubyParameters } from "./editor.mjs";

const publicTypes = `    module Checked
      Issue = ::Data.define(:kind, :argument, :code, :path, :bound, :bound_argument)
      class ValidationError < ::RangeError
        attr_reader :issue
        def initialize(issue)
          @issue = issue
          super(issue.code || issue.kind.to_s)
        end
      end
`;

const helpers = String.raw`      class InputBudget < ::RangeError; end
      class InputScope < Scope
        def charge(bytes)
          super
        rescue ::RangeError
          raise InputBudget
        end
      end

      def issue(kind, index, code = nil, path = [], params = {})
        Checked::Issue.new(kind, index, code&.freeze, path.each(&:freeze).freeze,
          params["bound"]&.freeze, params["boundArgument"])
      end

      def rejection(address, count, labels)
        invalid = LeanBridgeError.new("Malformed Lean validation detail")
        data = ::JSON.parse(::Fiddle::Pointer.new(address).to_s)
        raise invalid unless data.is_a?(::Array) && data.length == 4
        index, code, path, params = data
        raise invalid unless index.is_a?(::Integer) && index.between?(0, count - 1) &&
          code.is_a?(::String) && path.is_a?(::Array) && params.is_a?(::Hash)
        path.each do |part|
          next if part.is_a?(::Integer) && part >= 0
          raise invalid unless part.is_a?(::String) && /\A[A-Za-z_][A-Za-z0-9_]*\z/.match?(part)
        end
        if code == "validation.fin"
          bound, source = params["bound"], params["boundArgument"]
          raise invalid unless params.size == 1 && (
            (bound.is_a?(::String) && /\A[0-9]+\z/.match?(bound)) ||
            (source.is_a?(::Integer) && source.between?(0, index - 1)))
        else
          raise invalid unless params.empty? && (code == "validation.rejected" || labels.include?([code, path.last]))
        end
        issue(:rejected, index, code, path, params)
      rescue ::JSON::ParserError
        raise invalid
      end
`;

const factory = (name, signature, args, i) => `      # Validate a copy now. Each call runs Lean on the saved inputs.
      class ${name}
        private_class_method :new, :allocate
        def self.try_create(${signature})
          Native.prepare${i}(${args})
        end
        def self.create(${signature})
          _result = try_create(${args})
          raise ValidationError.new(_result) if _result.is_a?(Issue)
          _result
        end
        def call
          Native.saved${i}(self)
        end
        def initialize_copy(_)
          raise TypeError, "Cannot duplicate a checked input"
        end
      end`;

const prepare = (model, fn, symbol, name, i) => {
	const d = fn.declaration;
	const inputs = d.parameters.map(site => model.surface.copy(site.type));
	const labels = (d.source.extensions["lean-lang.org/rejections"] ?? []).map(r => [r.code, r.field]);
	const signature = inputs.map((_, n) => "arg" + n).join(", ");
	const values = inputs.map((_, n) => "input" + n);
	const unit = fn.resultType === "void";
	const abi = ["VOIDP", ...inputs.map(v => v.ffi), ...unit ? [] : ["VOIDP"], "VOIDP", "INT", "VOIDP"];
	return `      SAVED${i} = ::ObjectSpace::WeakKeyMap.new
      VALIDATE${i} = ::Fiddle::Function.new(LIBRARY["${symbol}"],
        [${abi.map(t => "::Fiddle::TYPE_" + t).join(", ")}], ::Fiddle::TYPE_INT, need_gvl: true)
      def prepare${i}(${signature})
        if (reason = NativeCopiedRuntimeV1.context_error)
          raise LeanBridgeError, reason
        end
        ::Thread.handle_interrupt(Exception => :never) do
          scope = InputScope.new
          begin
            error = scope.allocate(24)
            detail = scope.allocate(8)
            position = 0
            begin
${inputs.map((v, n) => `              position = ${n}
              input${n} = to${v.index}(arg${n}${v.aggregate ? ", scope" : ""})`).join("\n")}
            rescue InputBudget
              return issue(:budget, position)
            rescue ::TypeError, ::RangeError, ::ArgumentError, ::EncodingError
              return issue(:conversion, position)
            end
            status = VALIDATE${i}.call(0, ${values.join(", ")}${unit ? "" : ", 0"}, error, 1, detail)
            address = detail[0, 8].unpack1("Q<")
            return rejection(address, ${inputs.length}, ${rubyLiteral(labels)}) if status == 1 && !address.zero?
            check(status, error)
            item = ::Class.instance_method(:allocate).bind_call(Checked::${name}).freeze
            SAVED${i}[item] = [${inputs.map((v, n) => `from${v.index}(input${n})`).join(", ")}].freeze
            item
          ensure
            scope.close
          end
        end
      end
      def saved${i}(item)
        unless exact?(item, Checked::${name}) && same?(SAVED${i}.getkey(item), item)
          raise TypeError, "Expected a checked ${name}"
        end
        call${i}(*SAVED${i}[item])
      end`;
};

/**
 * Add factories only where the compiled adapter exports a check-only entry.
 *
 * @param model - Ruby projection and private ABI layout.
 * @param signature - Positional arguments with Ruby defaults.
 */
export function rubyChecks(model, signature)
{
	const factories = new Map(), publicMethods = [], native = [];
	for(const [i, fn] of model.surface.functions.entries())
	{
		const d = fn.declaration;
		if([...d.parameters, d.result].some(site => model.surface.callbacks.has(site.type.id))) continue;
		const symbol = checkedCallSymbol(fn, nativeFinRefinements(d, model.ir.types));
		if(!symbol) continue;
		const name = fn.field.split("_").map(s => s.slice(0, 1).toUpperCase() + s.slice(1)).join("") + "Input";
		if(!/^[A-Z][a-zA-Z0-9]*$/u.test(name) || [...factories.values()].includes(name))
			throw new TypeError("Invalid or duplicate checked Ruby input: " + name);
		factories.set(i, name);
		publicMethods.push(factory(name, signature(model, fn).join(", "), rubyParameters(d).join(", "), i));
		native.push(prepare(model, fn, symbol, name, i));
	}
	if(!factories.size) return { factories, source: "", native: "" };
	if(model.componentName === "Checked" || model.surface.copies.some(c => c.publicName === "Checked"))
		throw new TypeError("Ruby checked namespace collides with Checked");
	return {
		factories, source: publicTypes + publicMethods.join("\n") + "\n    end\n"
		, native: '      require "json"\n' + helpers + native.join("\n") + "\n"
	};
}
