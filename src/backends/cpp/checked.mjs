/** @file C++20 editor documentation and move-only checked copies of function inputs. */
import { publicSlots, cComment } from "../c/editor.mjs";
import { parameterNamesKey } from "../../binding-ir/public-parameters.mjs";
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { constraints, editorOverview, editorText } from "../../binding-ir/editor-docs.mjs";
import { nativeFinRefinements } from "../native/fin-refinements.mjs";
import { copiedCppType } from "./copied-values.mjs";

/**
 * Name live arguments without hiding the enclosing namespace, a type or an adapter helper.
 *
 * @param surface - Compiled C++ surface.
 * @param fn - Exported operation.
 */
export function cppSlots(surface, fn)
{
	return publicSlots(fn.declaration, surface.prefix, false, [
		"detail", "checked", "std", "boost", "call", "make", "try_new"
		, "uintptr_t", "intptr_t", ...surface.copies.map(copy => copy.name)
		, ...surface.copies.map(copy => copy.record?.name ?? copy.variant?.name)
		, ...surface.aliases.map(alias => alias.definition.name)
	]);
}

/**
 * Describe only live arguments. Doxygen commands come from the generator.
 *
 * @param surface - Compiled C++ surface.
 * @param fn - Operation and its compiler provenance.
 * @param names - Escaped arguments, or null for legacy inputs.
 */
export function cppHelp(surface, fn, names)
{
	const d = fn.declaration;
	if(!names && (d.parameters.length || !d.source.extensions["lean-lang.org/source-position"])) return null;
	const lines = editorOverview(surface.ir, d, names ?? []);
	const rules = d.source.extensions["lean-lang.org/refinements"];
	for(const [i, name] of (names ?? []).entries())
	{
		const rule = rules?.parameters[i];
		const facts = constraints(rule, names, "this argument");
		const note = surface.callbacks.has(d.parameters[i].type.id) ? "Called synchronously during this operation."
			: rule?.constructor && Object.hasOwn(rule, "constructor") && facts.length === 1
				? "Checked by " + editorText(rule.constructor) + " before the operation runs."
				: facts.length ? "Required: " + editorText(facts.join("; ")) + "." : "Read during the call.";
		lines.push("@param " + name + " " + note);
	}
	if(surface.callbacks.has(d.result.type.id)) lines.push("@return A move-only Lean function. Destruction releases the closure.");
	else if(fn.resultType !== "void") lines.push("@return A value owned by the caller.");
	lines.push("@throws Error if the input is invalid or the native call fails.");
	return cComment(lines);
}

// The native entry returns a private tuple, never the text of an exception.
// Decode only the exact grammar the generator emits and cap dynamic storage.
const support = p => String.raw`
namespace checked {
enum class Kind { rejected, conversion, budget, runtime, allocation, malformed };
using PathPart = std::variant<size_t, std::string>;
/** Only rejected means that a Lean predicate failed. Positions start at zero. */
struct Issue {
  Kind kind;
  ${p}_status status;
  size_t argument{};
  std::string code{};
  std::vector<PathPart> path{};
  std::optional<std::string> bound{};
  std::optional<size_t> bound_argument{};
};
class Failure final : public std::runtime_error {
public:
  Issue issue;
  explicit Failure(Issue reason)
    : std::runtime_error(reason.code.empty() ? "Could not check Lean inputs" : reason.code),
      issue(std::move(reason)) {}
};
}
namespace detail {
inline checked::Issue decode_issue(const char* raw, size_t count,
    std::initializer_list<std::pair<std::string_view, std::string_view>> labels) {
  const checked::Issue malformed{checked::Kind::malformed, ${p.toUpperCase()}_STATUS_UNEXPECTED_ERROR};
  if (!raw) return malformed;
  size_t length = 0;
  while (length < 16384 && raw[length]) ++length;
  if (length == 16384) return malformed;
  std::string_view text(raw, length);
  const auto eat = [&](std::string_view token) {
    if (!text.starts_with(token)) return false;
    text.remove_prefix(token.size());
    return true;
  };
  const auto digits = [&]() {
    const auto end = text.find_first_not_of("0123456789");
    auto value = text.substr(0, end);
    text.remove_prefix(value.size());
    if (value.size() > 1 && value.front() == '0') return std::string_view{};
    return value;
  };
  const auto index = [&](size_t& value) {
    auto number = digits();
    return !number.empty() && std::from_chars(number.data(), number.data() + number.size(), value).ec == std::errc{};
  };
  const auto quoted = [&]() {
    if (!eat("\"")) return std::string_view{};
    const auto end = text.find('"');
    if (end == std::string_view::npos) return std::string_view{};
    const auto word = text.substr(0, end);
    text.remove_prefix(end + 1);
    return word;
  };
  checked::Issue issue{checked::Kind::rejected, ${p.toUpperCase()}_STATUS_INVALID_ARGUMENT};
  if (!eat("[") || !index(issue.argument) || issue.argument >= count || !eat(",")) return malformed;
  issue.code = quoted();
  if (issue.code.empty() || !eat(",[")) return malformed;
  if (!eat("]")) {
    do {
      if (text.starts_with('"')) {
        const auto word = quoted();
        if (word.empty() || (word.front() >= '0' && word.front() <= '9') ||
            word.find_first_not_of("_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") != std::string_view::npos)
          return malformed;
        issue.path.emplace_back(std::string(word));
      } else {
        size_t n{};
        if (!index(n)) return malformed;
        issue.path.emplace_back(n);
      }
    } while (eat(","));
    if (!eat("]")) return malformed;
  }
  if (!eat(",{")) return malformed;
  if (issue.code == "validation.fin") {
    if (eat("\"bound\":\"")) {
      auto limit = digits();
      if (limit.empty() || !eat("\"")) return malformed;
      issue.bound = limit;
    } else {
      size_t slot{};
      if (!eat("\"boundArgument\":") || !index(slot) || slot >= issue.argument) return malformed;
      issue.bound_argument = slot;
    }
  } else if (issue.code != "validation.rejected") {
    if (issue.path.empty()) return malformed;
    auto field = std::get_if<std::string>(&issue.path.back());
    bool known = false;
    for (const auto& pair : labels) if (field && pair.first == issue.code && pair.second == *field) known = true;
    if (!known) return malformed;
  }
  if (text != "}]") return malformed;
  return issue;
}
}
`;

const factory = (surface, fn, symbol) => {
	const p = surface.prefix, m = p.toUpperCase(), ns = "::lean_bridge::" + p + "::";
	const names = cppSlots(surface, fn);
	const args = fn.declaration.parameters.map(site => surface.copy(site.type));
	const result = surface.copy(fn.declaration.result.type);
	const unit = result.scalarName === "unit";
	const inputs = args.map(c => copiedCppType(c, ns));
	const signature = inputs.map((t, i) => t + (args[i].aggregate ? " const& " : " ") + names[i]).join(", ");
	const views = args.map((c, i) => (c.aggregate ? "&" : "") + "_lb_view" + i + ".value");
	const raw = ["nullptr", ...views
		, ...unit ? [] : ["nullptr"], "&_lb_error", "1", "&_lb_detail"];
	const labels = fn.declaration.source.extensions["lean-lang.org/rejections"] ?? [];
	const accepted = labels.map(item => "{" + JSON.stringify(item.code) + ", " + JSON.stringify(item.field) + "}").join(", ");
	const name = fn.field + "_input";
	return `namespace detail {
extern "C" ${p}_status ${symbol}(${fn.signature}, int, const char**);
}
namespace checked {
/** A private copy of the arguments to ${fn.field}. Move it to transfer ownership. */
class ${name} final {
  using Storage = std::tuple<${inputs.join(", ")}>;
  std::unique_ptr<const Storage> saved_;
  explicit ${name}(std::unique_ptr<const Storage> saved) noexcept : saved_(std::move(saved)) {}
public:
  ${name}(const ${name}&) = delete;
  ${name}& operator=(const ${name}&) = delete;
  ${name}(${name}&&) noexcept = default;
  ${name}& operator=(${name}&&) noexcept = default;
  ~${name}() = default;
  /** Check the inputs without calling ${fn.field}. Returns an Issue on failure. */
  [[nodiscard]] static std::variant<${name}, Issue> try_new(${signature}) noexcept;
  /** Check and copy the inputs or throw Failure with the same issue. */
  [[nodiscard]] static ${name} make(${signature});
  /** False after the contents have moved to another object. */
  [[nodiscard]] explicit operator bool() const noexcept { return bool(saved_); }
  /** Call ${fn.field} on the saved values. Throws std::logic_error after a move. */
  ${unit ? "void" : copiedCppType(result, ns)} call() const {
    if (!saved_) throw std::logic_error("Checked input has been moved");
    return ${ns}${fn.field}(${args.map((_, i) => "std::get<" + i + ">(*saved_)").join(", ")});
  }
};
inline std::variant<${name}, Issue> ${name}::try_new(${signature}) noexcept {
  size_t _lb_budget = 16u * 1024u * 1024u;
  try {
${args.map((c, i) => "    detail::check" + c.index + "(" + names[i] + ", _lb_budget);").join("\n")}
    auto _lb_values = std::make_unique<const Storage>(${names.join(", ")});
${args.map((c, i) => "    detail::View" + c.index + " _lb_view" + i + "{std::get<" + i + ">(*_lb_values)};").join("\n")}
    ${p}_error _lb_error{};
    const char* _lb_detail = nullptr;
    auto _lb_status = detail::${symbol}(${raw.join(", ")});
    if (_lb_detail) {
      if (_lb_status != ${m}_STATUS_INVALID_ARGUMENT) return Issue{Kind::malformed, ${m}_STATUS_UNEXPECTED_ERROR};
      return detail::decode_issue(_lb_detail, ${args.length}, {${accepted}});
    }
    if (_lb_status == ${m}_STATUS_OK) return ${name}(std::move(_lb_values));
    return Issue{_lb_status == ${m}_STATUS_INVALID_ARGUMENT ? Kind::conversion : Kind::runtime, _lb_status};
  } catch (const Error& _lb_failure) {
    return Issue{_lb_budget == SIZE_MAX ? Kind::budget : Kind::conversion, _lb_failure.status};
  } catch (const std::bad_alloc&) {
    return Issue{Kind::allocation, ${m}_STATUS_UNEXPECTED_ERROR};
  } catch (...) {
    return Issue{Kind::runtime, ${m}_STATUS_UNEXPECTED_ERROR};
  }
}
inline ${name} ${name}::make(${signature}) {
  auto _lb_result = try_new(${names.join(", ")});
  if (auto* _lb_failure = std::get_if<Issue>(&_lb_result)) throw Failure(std::move(*_lb_failure));
  return std::get<${name}>(std::move(_lb_result));
}
}
`;
};

/**
 * Add factories only for exports with an authenticated validation-only entry.
 *
 * @param surface - Copied C++ package model.
 */
export function checkedCpp(surface)
{
	const entries = [];
	for(const fn of surface.functions)
	{
		const d = fn.declaration;
		if(!d.source.extensions[parameterNamesKey]
			|| [...d.parameters, d.result].some(site => surface.callbacks.has(site.type.id))) continue;
		const symbol = checkedCallSymbol(fn, nativeFinRefinements(d, surface.ir.types));
		if(symbol) entries.push(factory(surface, fn, symbol));
	}
	if(!entries.length) return "";
	if(surface.functions.some(fn => fn.field === "checked") || surface.aliases.some(a => a.definition.name === "checked")
		|| surface.copies.some(c => (c.record ?? c.variant)?.name === "checked"))
		throw new TypeError("C++ export collides with the checked namespace");
	return support(surface.prefix) + entries.join("\n");
}
