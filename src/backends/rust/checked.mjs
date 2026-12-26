/** @file Rustdoc and operation-specific immutable borrows of validated copied inputs. */
import { constraints, editorOverview } from "../../binding-ir/editor-docs.mjs";
import { parameterNamesKey, publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { checkedCallSymbol } from "../c/fin-diagnostic.mjs";
import { nativeFinBoundPaths, nativeFinRefinements } from "../native/fin-refinements.mjs";
import { rustSignature, rustSite } from "./callables.mjs";

// Escape Markdown in authored text. Only the generator adds intra-doc links.
const prose = line => line.trim().replace(/[\\`*_[\]<>#|~!]/gu, "\\$&");
const typeName = field => field.split("_").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join("") + "Input";

/**
 * Escape Rust keywords before assigning collision suffixes to public parameters.
 *
 * @param declaration - Compiler-checked export.
 * @param reserved - Rust keywords and generated names.
 */
export const rustNames = (declaration, reserved) => publicParameterNames(declaration, raw => {
	const id = raw.replace(/[^a-zA-Z0-9_]/gu, "_").replace(/^(?=\d|_$)/u, "p_");
	return reserved.has(id) || id === "super" || id === "checked" ? id + "_" : id;
});

/**
 * Render a single line of Rustdoc, keeping authored Markdown literal.
 *
 * @param line - One line of prose.
 */
export const rustDoc = line => "///" + (line.trim() ? " " + prose(line) : "");

/**
 * Use authenticated binders only in public signatures. C transport names stay positional.
 *
 * @param model - Copied Rust model.
 * @param fn - Compiled function.
 * @param reserved - Rust keywords and generated names.
 */
export function rustEditor(model, fn, reserved)
{
	const declaration = fn.declaration;
	const names = rustNames(declaration, reserved);
	const legacy = "/// Lean export: " + declaration.id + ".\n";
	if(!names && (fn.parameters.length || !model.ir.declarations.some(d => d.source.extensions[parameterNamesKey])))
		return { names: fn.parameters.map(p => p.name), docs: legacy, legacy: true };
	const slots = names ?? [];
	const rules = nativeFinRefinements(declaration, model.ir.types);
	const callable = [...declaration.parameters, declaration.result].some(site => model.surface.callbacks.has(site.type.id));
	const symbol = !callable && checkedCallSymbol(fn, rules);
	const lines = editorOverview(model.ir, declaration, slots);
	if(!lines.length) lines.push("Lean export: " + declaration.source.declaration + ".");
	for(const [i, rule] of (rules?.parameters ?? []).entries())
		for(const fact of constraints(editorRule(rule), slots, slots[i])) lines.push("", fact + ".");
	for(const fact of nativeFinBoundPaths(rules?.result ?? null, "result", true, slots))
		lines.push("", fact.replace(" < ", " is below ") + ".");
	if(callable) lines.push("", "Callbacks run on this thread. A callback error stops the call. Close returned closures or let them drop.");
	const docs = lines.map(rustDoc).join("\n") + "\n";
	if(!symbol) return { names: slots, docs };
	const type = typeName(fn.field);
	return { names: slots, symbol, type, docs: docs + "///\n/// To check the inputs before calling, use [`checked::" + type + "::try_new`].\n" };
}

// Native nominal rules keep field names and their checks in parallel arrays.
const editorRule = rule => {
	if(!rule) return null;
	if(rule.fields) return { ...rule, arguments: undefined
		, fields: rule.fields.map((name, i) => ({ name, refinement: editorRule(rule.arguments[i]) })) };
	if(rule.cases) return { ...rule, cases: rule.cases.map(editorRule) };
	return { ...rule, arguments: rule.arguments?.map(editorRule) };
};

export const rustCheckErrors = String.raw`
    /// One step from a function argument to the rejected value.
    #[derive(Debug, Clone, PartialEq, Eq)]
    pub enum PathPart { Field(String), Index(usize) }

    /// An exclusive upper bound, or the position of the argument that supplies it.
    #[derive(Debug, Clone, PartialEq, Eq)]
    pub enum Bound { Decimal(String), Argument(usize) }

    /// Only Rejected means an input failed a Lean check.
    #[derive(Debug, Clone, PartialEq, Eq)]
    pub enum CheckError {
        /// Argument and collection indexes start at zero. No input values are included.
        Rejected { code: String, argument: usize, path: Vec<PathPart>, bound: Option<Bound> },
        /// Loading, conversion, and malformed diagnostics are not predicate failures.
        Bridge(super::Error),
    }
    impl From<super::Error> for CheckError {
        fn from(error: super::Error) -> Self { Self::Bridge(error) }
    }
    impl std::fmt::Display for CheckError {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
            match self {
                Self::Rejected { code, argument, path, .. } => write!(f, "{code} at argument {argument}: {path:?}"),
                Self::Bridge(error) => std::fmt::Display::fmt(error, f),
            }
        }
    }
    impl std::error::Error for CheckError {}
`;

// Parse only the restricted tuple emitted by checkedRejection, not free-form messages.
const decoder = String.raw`
fn rejection(detail: &str, count: usize, labels: &[(&str, &str)]) -> Option<crate::checked::CheckError> {
    use crate::checked::{Bound, CheckError, PathPart};
    fn decimal(s: &str) -> bool {
        !s.is_empty() && (s == "0" || !s.starts_with('0')) && s.bytes().all(|b| b.is_ascii_digit())
    }
    fn index(s: &str) -> Option<usize> { if decimal(s) { s.parse().ok() } else { None } }
    let (slot, rest) = detail.strip_prefix('[')?.strip_suffix("}]")?.split_once(",\"")?;
    let argument = index(slot)?;
    if argument >= count { return None; }
    let (code, rest) = rest.split_once("\",[")?;
    let (fields, params) = rest.split_once("],{")?;
    let mut path = Vec::new();
    if !fields.is_empty() {
        for field in fields.split(',') {
            path.push(if let Some(n) = index(field) { PathPart::Index(n) } else {
                let key = field.strip_prefix('"')?.strip_suffix('"')?;
                if key.is_empty() || key.as_bytes()[0].is_ascii_digit()
                    || !key.bytes().all(|b| b == b'_' || b.is_ascii_alphanumeric()) { return None; }
                PathPart::Field(key.into())
            });
        }
    }
    let bound = if code == "validation.fin" {
        Some(if let Some(limit) = params.strip_prefix("\"bound\":\"") {
            let digits = limit.strip_suffix('"')?;
            if !decimal(digits) { return None; }
            Bound::Decimal(digits.into())
        } else {
            let other = index(params.strip_prefix("\"boundArgument\":")?)?;
            if other >= argument { return None; }
            Bound::Argument(other)
        })
    } else {
        if !params.is_empty() { return None; }
        if code != "validation.rejected" {
            let PathPart::Field(last) = path.last()? else { return None; };
            if !labels.contains(&(code, last.as_str())) { return None; }
        }
        None
    };
    Some(CheckError::Rejected { code: code.into(), argument, path, bound })
}
`;

/**
 * Generate only where the C adapter exports the corresponding validation-only entry.
 *
 * @param model - Package model.
 * @param publicType - Public type renderer, preserving aliases.
 * @param reserved - Reserved type names.
 */
export function checkedRust(model, publicType, reserved)
{
	const fields = [], symbols = [], validators = [], types = [];
	const used = new Set(["Bound", "CheckError", "PathPart"]);
	const editors = model.surface.functions.map(fn => rustEditor(model, fn, reserved));
	for(const [index, fn] of model.surface.functions.entries())
	{
		const { names, type, symbol } = editors[index];
		if(!symbol) continue;
		if(used.has(type)) throw new TypeError("Rust checked input name collides: " + type);
		used.add(type);
		const inputs = fn.declaration.parameters.map(p => rustSite(model, p.type));
		const publicInputs = fn.declaration.parameters.map(p => publicType(model, p.type, true));
		const result = publicType(model, fn.declaration.result.type);
		const lifetime = publicInputs.some(t => t.startsWith("&")) ? "<'a>" : "";
		const stored = publicInputs.map(t => t.replace(/^&/u, "&'a "));
		const signature = rustSignature(model, fn, true);
		const labels = fn.declaration.source.extensions["lean-lang.org/rejections"] ?? [];
		fields.push(`    validate${index}: ${signature},`);
		symbols.push(`            validate${index}: symbol!("${symbol}", ${signature}),`);
		// Unlike the public C wrapper, the private entry takes a context before the inputs.
		const args = ["std::ptr::null_mut()", ...inputs.map((value, i) => (value.aggregate ? "&" : "") + "input" + i)];
		if(rustSite(model, fn.declaration.result.type).scalarName !== "unit") args.push("std::ptr::null_mut()");
		args.push("&mut error", "1", "&mut issue");
		validators.push(`pub(super) fn validate${index}(${inputs.map((v, i) => "arg" + i + ": " + v.inputType).join(", ")}) -> Result<(), crate::checked::CheckError> {
    let native = runtime()?;
    let mut scope = Scope::new();
    let mut error = NativeError::default();
    let mut issue = std::ptr::null();
${inputs.map((v, i) => `    let input${i} = to${v.index}(&arg${i}, &mut scope)?;`).join("\n")}
    let status = unsafe { (native.validate${index})(${args.join(", ")}) };
    if issue.is_null() { return Ok(check(status, &error)?); }
    if status != 1 { return Err(Error::InvalidNative.into()); }
    // The adapter owns this NUL-terminated pointer until the next call on this thread.
    let detail = unsafe { std::ffi::CStr::from_ptr(issue) };
    if detail.to_bytes().len() > 65536 { return Err(Error::InvalidNative.into()); }
    let labels = &[${labels.map(x => "(" + JSON.stringify(x.code) + ", " + JSON.stringify(x.field) + ")").join(", ")}];
    Err(rejection(detail.to_str().map_err(|_| Error::InvalidNative)?, ${names.length}, labels)
        .ok_or(Error::InvalidNative)?)
}`);
		types.push(`    /// Inputs for [super::${fn.field}]. Borrowed values cannot change while this check is in use.
    // No Debug implementation: the inputs can contain private application data.
    pub struct ${type}${lifetime}(${stored.join(", ")});
    impl${lifetime} ${type}${lifetime} {
        /// Check all arguments together without running the operation.
        pub fn try_new(${stored.map((t, i) => names[i] + ": " + t).join(", ")}) -> Result<Self, CheckError> {
            super::__runtime::validate${index}(${names.join(", ")})?;
            Ok(Self(${names.join(", ")}))
        }
        /// Run [super::${fn.field}] with the original inputs. The ordinary checks still apply.
        pub fn call(&self) -> Result<${result}, super::Error> {
            super::${fn.field}(${names.map((_, i) => "self." + i).join(", ")})
        }
    }`);
	}
	if(!types.length) return { editors, api: "", fields: "", symbols: "", validators: "" };
	for(const name of [...model.surface.copies.map(c => c.publicName), ...model.surface.aliases.map(a => a.definition.name)])
		if(used.has(name) || name === "checked") throw new TypeError("Rust checked type name collides: " + name);
	return {
		editors
		, api: `
/// Validate copied arguments without running the operation.
pub mod checked {
    use super::*;
${rustCheckErrors}
${types.join("\n\n")}
}
`
		, fields: "\n" + fields.join("\n"), symbols: "\n" + symbols.join("\n")
		, validators: decoder + validators.join("\n") + "\n"
	};
}
