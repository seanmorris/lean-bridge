/** @file Checked Ruby copies use the same compiler-generated validator as ordinary calls. */
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { rubyLiteral } from "./copied-assets.mjs";
import { rubyParameters } from "./editor.mjs";

const checkedTypes = (parent, prefix) => `    module Checked
      Issue = ::Data.define(:kind, :argument, :code, :path, :bound, :bound_argument)
      class ValidationError < ${parent}
        attr_reader :issue
        def initialize(issue)
          @issue = issue
          super(${prefix}issue.code || issue.kind.to_s)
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
		factories
		, source: checkedTypes("::RangeError", "") + publicMethods.join("\n") + "\n    end\n"
		, native: '      require "json"\n' + helpers + native.join("\n") + "\n"
	};
}

const graphLocation = (prefix, copied) => String.raw`      LOCATION = ::Fiddle::Function.new(LIBRARY["${prefix}_${copied ? "" : "callable_"}graph_error_location"],
        [${Array(copied ? 3 : 1).fill("::Fiddle::TYPE_VOIDP").join(", ")}], ::Fiddle::TYPE_VOIDP, need_gvl: true)
      def ${copied ? "input" : "closure"}_failure(arity)
        argument = [0].pack("L<")
${copied ? `        bound = [0].pack("Q<")
        dependency = [0xffffffff].pack("L<")
        pointer = LOCATION.call(argument, bound, dependency)` : "        pointer = LOCATION.call(argument)"}
        return if pointer.null?
        data = pointer.to_s
        index = argument.unpack1("L<")
        invalid = GraphInvalidNative.new("Malformed ${copied ? "input" : "closure"} rejection")
        raise invalid if index >= arity || data.bytesize > 16384
        path = []
        at = 0
        while at < data.bytesize
          part = /\G(?:\?|\[([0-9]+)\]|\.([a-zA-Z0-9_]+))/.match(data, at)
          raise invalid unless part
          name = part[1] || part[2] || "value"
          if /\A[0-9]+\z/.match?(name)
            raise invalid if name.size > 10 || name.to_i > 2147483647
            name = name.to_i
          end
          path << name.freeze
          at = part.end(0)
        end
${copied ? String.raw`        address = bound.unpack1("Q<")
        limit = nil
        unless address.zero?
          limit = ::Fiddle::Pointer.new(address).to_s.freeze
          raise invalid if limit.bytesize > 16384 || !/\A(?:0|[1-9][0-9]*)\z/.match?(limit)
        end
        source = dependency.unpack1("L<")
        source = nil if source == 0xffffffff
        raise invalid if source && (limit || source >= index)
        code = limit || source ? "validation.fin" : "validation.rejected"
        issue = Checked::Issue.new(:rejected, index, code.freeze, path.freeze, limit, source)
        raise Checked::ValidationError.new(issue)` : '        reject_graph(index, "validation.closure.argument", path)'}
      end
`;

const recoveryCheck = `      def check_recovery(validate, pointer, index)
        status = validate.call(pointer)
        reject_graph(index, "validation.callback.recovery", ["recovery".freeze]) if status == 10
        graph_status(status)
      end
`;

const graphCopy = (parameter, i, validate) => {
	const { callback } = parameter;
	const node = callback?.result ?? parameter.node;
	const lines = ["position = " + i];
	if(callback && callback.direction !== "host")
		return [...lines, `graph_require_callback(arg${i})`, `copy${i} = arg${i}`];
	if(callback)
		lines.push(`raise TypeError unless EXACT.bind_call(arg${i}, WithRecovery)`
			, `function, recovery = DATA_FIELDS.bind_call(arg${i})`, "graph_require_callback(function)");
	lines.push(`value = graph_input${node.index}(${callback ? "recovery" : "arg" + i}, scope)`);
	if(validate) lines.push(`input${i} = ${node.aggregate ? "value" : `[value].pack("${node.pack}")`}`);
	if(callback)
	{
		const pointer = node.aggregate ? "value" : `[value].pack("${node.pack}")`;
		lines.push(`check_recovery(VALIDATE${callback.index}, ${pointer}, ${i})`);
	}
	const snapshot = `graph_output${node.index}(value, saved)`;
	lines.push(`copy${i} = ${callback ? `WithRecovery.new(function, ${snapshot})` : snapshot}`);
	return lines;
};

const graphPrepare = fn => {
	const i = fn.index;
	const args = fn.parameters.map((_, j) => "arg" + j);
	const copies = fn.parameters.map((_, j) => "copy" + j);
	const path = fn.trackPath ? "scope.path.each(&:freeze).freeze" : "[].freeze";
	const validate = fn.validate ? `      VALIDATE${i} = ::Fiddle::Function.new(LIBRARY["${fn.name}_graph_validate"],
        [${args.map(() => "::Fiddle::TYPE_VOIDP").join(", ")}], ::Fiddle::TYPE_INT, need_gvl: true)
` : "";
	return `${validate}      SAVED${i} = ::ObjectSpace::WeakKeyMap.new
      def prepare${i}(${args.join(", ")})
        graph_context
        ::Thread.handle_interrupt(Exception => :never) do
          scope = GraphScope.new${fn.trackPath ? "\n          scope.path = []" : ""}
          saved = GraphScope.new
          position = 0
          begin
${fn.parameters.flatMap((p, j) => graphCopy(p, j, fn.validate)).map(line => "            " + line).join("\n")}
${fn.validate ? `            status = VALIDATE${i}.call(${args.map((_, j) => "input" + j).join(", ")})
            input_failure(${args.length}) if status == 1
            graph_status(status)
` : ""}\
            item = ::Class.instance_method(:allocate).bind_call(Checked::${fn.inputClass}).freeze
            SAVED${i}[item] = [${copies.join(", ")}].freeze
            item
          rescue Checked::ValidationError => error
            error.issue
          rescue GraphLimit
            Checked::Issue.new(:budget, position, nil, ${path}, nil, nil)
          rescue ::TypeError, ::RangeError, ::ArgumentError, ::EncodingError
            Checked::Issue.new(:conversion, position, nil, ${path}, nil, nil)
          ensure
            scope.close
            saved.close
          end
        end
      end
      def saved${i}(item)
        unless EXACT.bind_call(item, Checked::${fn.inputClass}) && SAME.bind_call(SAVED${i}.getkey(item), item)
          raise TypeError, "Expected a checked ${fn.inputClass}"
        end
        call${i}(*SAVED${i}[item])
      end`;
};

/**
 * Generate snapshots without invoking the callback or retaining native buffers.
 *
 * @param model - Authenticated Ruby graph projection.
 */
export function rubyGraphChecks(model)
{
	const inputs = model.functions.filter(fn => fn.inputClass);
	if(!model.checks.enabled) return { source: "", native: "" };
	const methods = inputs.map(fn => {
		const params = (fn.slots ?? fn.parameters.map((_, i) => "arg" + i)).join(", ");
		return factory(fn.inputClass, params, params, fn.index);
	});
	return {
		source: checkedTypes("LeanBridgeError", "1, ") + methods.join("\n") + "\n    end\n"
		, native: (model.checks.copied ? `      def graph_context
        if (reason = NativeCopiedRuntimeV1.context_error)
          raise LeanBridgeError.new(5, reason)
        end
      end
      class GraphScope
        attr_accessor :path
      end
` : `      def reject_graph(index, code, path)
        issue = Checked::Issue.new(:rejected, index, code.freeze, path.freeze, nil, nil)
        raise Checked::ValidationError.new(issue)
      end
`) + (model.checks.recovery ? recoveryCheck : "") + (model.checks.locations ? graphLocation(model.prefix, model.checks.copied) : "")
		+ inputs.map(graphPrepare).join("\n") + "\n"
	};
}
