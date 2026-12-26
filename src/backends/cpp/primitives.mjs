/**
 * C++20 copied-value wrappers for ordinary compiler-checked Lean functions.
 *
 * @file
 */
import { compilePrimitiveCSurface } from "../c/primitive-surface.mjs";
import { copiedCppType, cppCopiedNamespace, renderCppCopiedValues } from "./copied-values.mjs";
import { cppCallable, cppCallableHelpers, cppCallablePublic, cppClosureReturn, cppResult, cppSite, cppUnit } from "./callables.mjs";
import { renderCppDefault } from "./default-value.mjs";
import { checkedCpp, cppHelp, cppSlots } from "./checked.mjs";

const wrapper = (surface, fn) => {
	const p = surface.prefix, result = cppSite(surface, fn.declaration.result.type);
	const unit = cppUnit(result), closure = cppCallable(result);
	const names = cppSlots(surface, fn);
	const parameters = fn.parameters.map((parameter, i) => ({
		...parameter, name: names?.[i] ?? parameter.name
		, copy: cppSite(surface, fn.declaration.parameters[i].type), index: i
	}));
	const first = fn.declaration.parameters.findIndex(parameter => parameter.optional);
	if(first >= 0 && fn.declaration.parameters.slice(first).some(parameter => !parameter.optional))
		throw new TypeError(`${fn.declaration.id} has a default before a required positional parameter`);
	const callbacks = parameters.filter(({ copy }) => cppCallable(copy));
	const lines = [];
	const help = cppHelp(surface, fn, names);
	if(help) lines.push(help);
	if(callbacks.length) lines.push(`template<${callbacks.map(({ index }) => `class Function${index}`).join(", ")}>`
		, `requires (${callbacks.map(({ copy, index }) => `detail::Accepts${copy.cppIndex}<Function${index}>`).join(" && ")})`);
	lines.push(`inline ${cppResult(surface, result)} ${fn.field}(${parameters.map(({ name, copy, index }) => `${cppCallable(copy) ? `Function${index}&&` : `${copiedCppType(copy, cppCopiedNamespace(surface))}${copy.aggregate ? " const&" : ""}`} ${name}${fn.declaration.parameters[index].optional ? ` = ${renderCppDefault(fn.declaration.parameters[index].default, fn.declaration.parameters[index].type, surface)}` : ""}`).join(", ")}) {`
		, `  ${p}_error _lb_error{}; size_t _lb_budget = 16u * 1024u * 1024u; (void)_lb_budget;`);
	if(callbacks.length) lines.push("  detail::CallbackState _lb_scope;");
	for(const { name, copy } of parameters) if(!cppCallable(copy)) lines.push(`  detail::check${copy.index}(${name}, _lb_budget);`);
	const args = parameters.map(({ name, copy }, i) => {
		if(cppCallable(copy))
{
			lines.push(`  using _lb_function${i} = std::remove_reference_t<Function${i}>;`
				, `  detail::Callback${copy.cppIndex}<_lb_function${i}> _lb_context${i}(${name}, _lb_scope);`
				, `  ${copy.name} _lb_arg${i}{detail::Callback${copy.cppIndex}<_lb_function${i}>::invoke, &_lb_context${i}};`);
			return `&_lb_arg${i}`;
}
		lines.push(`  detail::View${copy.index} _lb_arg${i}{${name}};`);
		return `${copy.aggregate ? "&" : ""}_lb_arg${i}.value`;
	});
	if(closure)
	{
		const native = `${p}_owned_${result.field}`;
		lines.push(`  auto _lb_lease = std::make_shared<detail::Lease>(detail::dispose${result.cppIndex});`
			, `  ${native}* _lb_result = nullptr;`
			, `  detail::Owned<${native}*, ${native}_dispose> _lb_owner(&_lb_result);`);
		args.push("&_lb_result");
	} else if(!unit)
	{
		lines.push(`  ${result.name} _lb_result{};`);
		if(result.aggregate) lines.push(`  detail::Owned<${result.name}, ${result.name}_clear> _lb_owner{&_lb_result};`);
		args.push("&_lb_result");
	}
	lines.push(`  const auto _lb_status = ${fn.name}(${[...args, "&_lb_error"].join(", ")});`);
	if(callbacks.length) lines.push("  _lb_scope.finish();");
	lines.push("  detail::check(_lb_status, _lb_error);");
	if(closure) lines.push('  if (!_lb_result) detail::invalid("Lean returned an empty closure");'
		, "  _lb_lease->pointer = std::exchange(_lb_result, nullptr);"
		, `  return ${cppClosureReturn(surface, result)};`);
	else if(!unit) lines.push(`  return detail::from${result.index}(_lb_result);`);
	lines.push("}", "");
	return lines.join("\n");
};
/**
 * Compile a generic C++ model through the same C surface admission.
 *
 * @param ir - Canonical Binding IR.
 */
export const compilePrimitiveCppModel = ir => {
	const surface = compilePrimitiveCSurface(ir, { callables: true, structuredCallables: true, compounds: true, lists: true, variants: true });
	if(surface.copies.some(copy => ["LeanClosure", "Ok", "Err", "Result"].includes(copy.record?.name))) throw new TypeError("C++ record name collides with a generated callable or compound type");
	const occupied = new Set(["LeanClosure", "Ok", "Err", "Result", "Nat", "Int"
		, "Error", "detail", "std", "boost"
		, ...surface.copies.filter(copy => copy.record).map(copy => copy.record.name)
		, ...surface.functions.map(fn => fn.field)]);
	if(surface.aliases.some(alias => occupied.has(alias.definition.name)))
		throw new TypeError("C++ alias name collides with a generated type or namespace");
	for(const alias of surface.aliases) occupied.add(alias.definition.name);
	for(const copy of surface.copies.filter(copy => copy.variant))
	{
		if(occupied.has(copy.variant.name)) throw new TypeError("C++ variant name collides with a generated type or namespace");
		occupied.add(copy.variant.name);
		for(const branch of copy.cases)
		{
			branch.cppName = copy.variant.name + branch.name.split("_").map(part => part ? part[0].toUpperCase() + part.slice(1) : "_").join("");
			if(occupied.has(branch.cppName)) throw new TypeError("C++ variant alternative name collides with a generated type or namespace");
			occupied.add(branch.cppName);
		}
	}
	for(const [index, callback] of [...surface.callbacks.values()].entries()) callback.cppIndex = index;
	return { kind: "copied-primitives", surface };
};

/**
 * Render compiler-free C++ headers without any example-specific declarations.
 *
 * @param root0 - Compiled C++ primitive model.
 * @param root0.surface - Admitted C surface and exact generated names.
 */
export const renderPrimitiveCppPackage = ({ surface }) => {
	const p = surface.prefix;
	const checked = checkedCpp(surface);
	const values = renderCppCopiedValues(surface, Boolean(checked));
	const callbacks = cppCallableHelpers(surface);
	const bigint = surface.copies.some(copy => ["nat", "int"].includes(copy.scalarName));
	const header = `#pragma once
#include "${p}.h"
#include <stdexcept>
#include <memory>
#include <string>
#include <variant>
#include <optional>
#include <vector>
#include <utility>${checked ? `
#include <charconv>
#include <initializer_list>
#include <string_view>
#include <tuple>` : ""}
${surface.callbacks.size ? `#include <concepts>
#include <exception>
#include <functional>
#include <thread>
#include <type_traits>
#include <unistd.h>` : ""}
${bigint ? `#ifndef BOOST_MP_STANDALONE
#define BOOST_MP_STANDALONE
#endif
#include <boost/multiprecision/cpp_int.hpp>` : ""}

namespace lean_bridge::${p} {
${surface.copies.some(copy => copy.compound === "result") ? `template<class T> struct Ok { T value; friend bool operator==(const Ok&, const Ok&) = default; };
template<class E> struct Err { E value; friend bool operator==(const Err&, const Err&) = default; };
template<class T, class E> using Result = std::variant<Ok<T>, Err<E>>;` : ""}
${bigint ? "using Nat = boost::multiprecision::cpp_int;\nusing Int = boost::multiprecision::cpp_int;" : ""}
${values.records}${surface.aliases.length ? `\n${surface.aliases.map(alias => `using ${alias.definition.name} = ${copiedCppType(alias.copy, cppCopiedNamespace(surface))};`).join("\n")}` : ""}
class Error final : public std::runtime_error {
public:
  ${p}_status status;
  ${p}_error_code code;
  Error(${p}_status value, const ${p}_error& error)
    : std::runtime_error(error.message ? std::string(error.message, error.message_length) : "Lean call failed"), status(value), code(error.code) {}
};
namespace detail {
${values.helpers}
inline void check(${p}_status status, const ${p}_error& error) {
  if (status != ${p.toUpperCase()}_STATUS_OK) throw Error(status, error);
}
template<class T, void (*Clear)(T*)> struct Owned {
  T* value;
  ~Owned() { Clear(value); }
  Owned(const Owned&) = delete;
  Owned& operator=(const Owned&) = delete;
  explicit Owned(T* input) : value(input) {}
};
}
${cppCallablePublic(surface)}
${callbacks ? `namespace detail {\n${callbacks}\n}` : ""}
${surface.functions.map(fn => wrapper(surface, fn)).join("\n")}${checked}}
`;
	const files = { [`include/${p}.hpp`]: header
		, [`src/${p}.cpp`]: `#include "${p}.hpp"\n`
		, "README.md": `# ${surface.ir.component.name} C++ API\n\nC++20 wrappers over the compiled C API. Returned copied values own their memory. Nat and Int use Boost.Multiprecision cpp_int; negative Nat inputs are rejected. Prepared archives include pinned Boost 1.90.0 standalone headers. Synchronous callbacks accept typed C++ functions; returned LeanClosure values are move-only and release automatically.${surface.copies.some(copy => copy.compound === "host-null") ? " Only compiler-authenticated HostNull sites use std::optional as a nullable value; nested HostNull and Option wrappers remain nested std::optional values with every branch preserved." : ""}\n` };
	files["binding-manifest.json"] = `${JSON.stringify({ schemaVersion: 1
		, component: surface.component, bindingIrSha256: surface.bindingIrSha256
		, generator: { id: "lean-wasm/cpp", version: 3 }, languageStandard: "C++20"
		, publicHeader: `include/${p}.hpp`, implementation: `src/${p}.cpp`
		, exports: surface.functions.map(fn => fn.field), capabilityGaps: []
		, files: [...Object.keys(files), "binding-manifest.json"] }, null, 2)}\n`;
	return Object.freeze(files);
};
