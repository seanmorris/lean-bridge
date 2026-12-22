/**
 * Render ordinary PHP functions, immutable records, and private native calls.
 *
 * @file
 */
import { hashBindingIr } from "../../binding-ir/canonical.mjs";
import { canonicalJson, sha256 } from "../../capsule/node.mjs";
import { compileCopiedPhpModel } from "./copied-model.mjs";
import { parameterNamesKey } from "../../binding-ir/public-parameters.mjs";
import { phpOverview } from "./copied-names.mjs";
import { phpCopiedAliases, phpAliasCatalogDocs, phpAliasContract, phpAliasReadme } from "./copied-aliases.mjs";
import { copiedPhpAssets, copiedPhpLoader } from "./copied-assets.mjs";
import { copiedPhpValues, copiedPhpHelpers } from "./copied-support.mjs";
import { phpValueMethods, phpValueSemantics, phpValueReadme } from "./copied-equality.mjs";
import { copiedPhpChecks, copiedPhpConversions, copiedPhpDefinitions, phpCheckedSymbol } from "./copied-conversions.mjs";
import { phpVariantClasses, phpVariantReadme } from "./copied-variants.mjs";
import { phpValue, phpClosurePublic, phpCallableState, phpCallableRuntime, phpNativeCall } from "./callables.mjs";
import {
	nativeFinSummary, nativeFinContainerNote, nativeFinRefinements
	, nativeRefinementReadme
} from "../native/fin-refinements.mjs";

const phpString = value => `'${String(value)
	.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;

const resolveDefaultType = (model, ref, seen = new Set()) => {
	if(ref.kind !== "named") return ref;
	if(seen.has(ref.id))
		throw new TypeError(`PHP default type alias cycle at ${ref.id}`);
	const type = model.ir.types.find(item => item.id === ref.id);
	if(type?.kind !== "alias") return ref;
	return resolveDefaultType(model, type.target, new Set([...seen, ref.id]));
};

const copiedPhpDefault = (model, value, ref) => {
	const resolved = resolveDefaultType(model, ref);
	if(resolved.kind === "apply" && resolved.constructor === "option")
	{
		if(value.kind === "option-none") return { signature: "null" };
		if(value.kind !== "option-some")
			throw new TypeError("PHP Option default requires none or some");
		const child = copiedPhpDefault(model, value.value, resolved.arguments[0]);
		return {
			signature: "null"
			, omitted: `new Some(${child.omitted ?? child.signature})`
		};
	}
	if(resolved.kind !== "primitive")
		throw new TypeError("PHP defaults require primitive or Option values");
	if(value.kind === "unit") return { signature: "null" };
	if(value.kind === "boolean")
		return { signature: value.value ? "true" : "false" };
	if(value.kind === "string" || value.kind === "char")
		return { signature: phpString(value.value) };
	if(value.kind === "integer")
	{
		const projected = phpValue(model, ref);
		return projected.publicType === "\\Brick\\Math\\BigInteger"
			? {
				signature: "null"
				, omitted: `\\Brick\\Math\\BigInteger::of(${phpString(value.value)})`
			} : { signature: value.value };
	}
	throw new TypeError(`Unsupported canonical PHP default kind: ${value.kind}`);
};

const copiedParameterDefault = (model, declaration, index) => {
	const parameter = declaration.parameters[index];
	return parameter.optional
		? copiedPhpDefault(model, parameter.default, parameter.type) : null;
};

const copiedParameterCode = (model, fn, parameter, index) => {
	const value = copiedParameterDefault(model, fn.declaration, index);
	const type = phpValue(model, fn.declaration.parameters[index].type).publicType;
	// Scalar type hints coerce arguments in weak callers. A class hint cannot.
	const exact = !value && type === "\\Brick\\Math\\BigInteger" && fn.declaration.source.extensions[parameterNamesKey];
	return `${exact ? type : "mixed"} $${parameter.name}${value ? ` = ${value.signature}` : ""}`;
};

const copiedDefaultLines = (model, fn) => fn.parameters.flatMap(
	(parameter, index) => {
		const value = copiedParameterDefault(model, fn.declaration, index);
		return value?.omitted
			? [`    if (\\func_num_args() <= ${index}) { $${parameter.name} = ${value.omitted}; }`]
			: [];
	}
);

const inputName = fn => fn.publicName[0].toUpperCase() + fn.publicName.slice(1) + "Input";
const checkedInputs = model => {
	const parent = "\\" + model.namespace + "\\";
	const names = new Set(["Bytes", ...model.branches, ...model.surface.copies.map(copy => copy.publicName)]);
	const qualify = type => type.replace(/[\\\w]+/gu, part => names.has(part) ? parent + part : part);
	const classes = model.surface.functions.flatMap((fn, index) => {
		if(!phpCheckedSymbol(model, fn)) return [];
		const defaults = copiedDefaultLines(model, fn).map(line => "    " + line.replaceAll("new Some(", "new " + parent + "Some("));
		const args = fn.parameters.map(p => "$" + p.name).join(", ");
		const params = fn.parameters.map((p, i) => copiedParameterCode(model, fn, p, i)).join(", ");
		const docs = fn.parameters.map((p, i) => {
			const type = phpValue(model, fn.declaration.parameters[i].type).docType;
			return "     * @param " + qualify(type) + " $" + p.name;
		}).join("\n");
		const result = phpValue(model, fn.declaration.result.type);
		// Keep the original, validated inputs private. A normalizing constructor
		// must never receive its own output in place of the caller's input.
		return [String.raw`/** Inputs accepted by the Lean checks for ${fn.publicName}. */
final class ${inputName(fn)}
{
    private static ?\WeakMap $inputs = null;
    private function __construct() {}
    private function __clone() {}
    public function __serialize(): array { throw new \LogicException('Checked inputs cannot be serialized'); }
    public function __unserialize(array $data): void { throw new \LogicException('Checked inputs cannot be restored'); }

    /** Check the inputs without running ${fn.publicName}. Throws LeanBridgeError if Lean rejects them.
${docs}
     */
    public static function create(${params}): self {
${defaults.length ? defaults.join("\n") + "\n" : ""}        return self::save(${parent}Internal\Native::probe${index}(${args}));
    }

    /** Return the rejection instead of throwing it. Type and runtime errors still throw.
${docs}
     */
    public static function tryCreate(${params}): self|${parent}LeanBridgeError {
${defaults.length ? defaults.join("\n") + "\n" : ""}        try { return self::create(${args}); }
        catch (${parent}LeanBridgeError $error) {
            if ($error->issue === null) throw $error;
            return $error;
        }
    }

    private static function save(array $inputs): self {
        $key = new self();
        self::$inputs ??= new \WeakMap();
        self::$inputs[$key] = $inputs;
        return $key;
    }

    /** Run ${fn.publicName} with a private copy of the inputs.
     * @return ${qualify(result.docType)}
     */
    public function run(): ${qualify(result.publicType)} {
        if (!isset(self::$inputs[$this])) throw new \LogicException('Unrecognized checked input');
        return ${parent}${fn.publicName}(...self::$inputs[$this]);
    }
}`];
	});
	return classes.length ? "\nnamespace " + model.namespace + "\\Checked;\n\n" + classes.join("\n\n") + "\n" : "";
};

const withIssue = copiedPhpValues.replace("extends \\RuntimeException {}", String.raw`extends \RuntimeException
{
    /** A rejected Lean input, or null for other failures. The argument and list indexes start at zero.
     * @var array{status:int,kind:string,code:string,argument:int,path:list<int|string>,parameters:array}|null */
    public readonly ?array $issue;
    public function __construct(string $message = '', int $code = 0, ?\Throwable $previous = null, ?array $issue = null) {
        parent::__construct($message, $code, $previous);
        $this->issue = $issue;
    }
}`);

const issueReader = String.raw`
    private static function issue(int $status, mixed $pointer, int $arity, array $labels): ?array {
        if ($pointer === null || (!is_string($pointer) && \FFI::isNull($pointer))) return null;
        $json = is_string($pointer) ? $pointer : \FFI::string($pointer);
        $invalid = new \UnexpectedValueException('Invalid native input diagnostic');
        if ($status !== 1 || strlen($json) > 65536) throw $invalid;
        $data = json_decode($json, false, 8, JSON_THROW_ON_ERROR);
        if (!is_array($data) || count($data) !== 4) throw $invalid;
        [$argument, $code, $path, $params] = $data;
        if (!is_int($argument) || $argument < 0 || $argument >= $arity || !is_string($code)
            || !is_array($path) || count($path) > 128 || !$params instanceof \stdClass) throw $invalid;
        foreach ($path as $part) {
            if (is_int($part) && $part >= 0 && $part < 16777216) continue;
            if (!is_string($part) || !preg_match('/^[a-zA-Z_]\w*$/D', $part)) throw $invalid;
        }
        $parameters = get_object_vars($params);
        if ($code === 'validation.fin') {
            $fixed = array_keys($parameters) === ['bound'] && is_string($params->bound)
                && preg_match('/^(0|[1-9][0-9]*)$/D', $params->bound);
            $dependent = array_keys($parameters) === ['boundArgument'] && is_int($params->boundArgument)
                && $params->boundArgument >= 0 && $params->boundArgument < $argument;
            if (!$fixed && !$dependent) throw $invalid;
        } elseif ($parameters || ($code !== 'validation.rejected' && !in_array([$code, end($path)], $labels, true))) {
            throw $invalid;
        }
        return ['status' => $status, 'kind' => 'validation', 'code' => $code,
            'argument' => $argument, 'path' => $path, 'parameters' => $parameters];
    }`;

const hasChecks = model => model.surface.functions.some(fn => phpCheckedSymbol(model, fn));
const nativeMethods = (model, fn, index) => {
	const checked = phpCheckedSymbol(model, fn);
	const labels = fn.declaration.source.extensions["lean-lang.org/rejections"] ?? [];
	const reasons = labels.map(row => "[" + phpString(row.code) + ", " + phpString(row.field) + "]");
	const call = { name: "call" + index, symbol: fn.name
		, parameters: fn.declaration.parameters
		, result: fn.declaration.result, checked
		, labels: "[" + reasons.join(", ") + "]" };
	const method = phpNativeCall(model, call);
	return !checked ? method : method + "\n" + phpNativeCall(model, { ...call, name: "probe" + index, probe: true });
};

/**
 * Render the public value API shared by the FFI and Zend transports.
 *
 * @param model - Admitted copied PHP projection.
 * @param diagnostics - Add details from the native validation companion.
 */
export const copiedPhpPublicSource = (model, diagnostics = false) => `<?php
declare(strict_types=1);
namespace ${model.namespace};

${phpAliasCatalogDocs(model)}${diagnostics ? withIssue : copiedPhpValues}
${model.branches.map(name => name === "None" ? `final readonly class None
{
    public function __construct() {
        if (func_num_args() !== 0) throw new \\ArgumentCountError('None requires no payload');
    }
${phpValueMethods}
}` : `/** @template T */
final readonly class ${name}
{
    /** @var T */
    public mixed $value;
    /** @param T $value */
    public function __construct(mixed $value) {
        if (func_num_args() !== 1) throw new \\ArgumentCountError('${name} requires one payload');
        $this->value = $value;
    }
${phpValueMethods}
}`).join("\n\n")}
${model.surface.callbacks.size ? phpClosurePublic : ""}
${model.surface.copies.some(copy => copy.variant) ? phpVariantClasses(model) + "\n" : ""}${model.surface.copies.filter(copy => copy.record).map(copy => `final readonly class ${copy.publicName}
{
${copy.fields.map((field, index) => `    /** @var ${field.type.docType}${model.surface.aliases.length ? `\n     * @lean-bridge-contract ${phpAliasContract(model, copy.record.fields[index].type)}\n    ` : " "}*/\n    public ${field.type.publicType} $${field.publicName};`).join("\n")}
    public function __construct(${copy.fields.map(field => `mixed $${field.publicName}`).join(", ")}) {
        if (func_num_args() !== ${copy.fields.length}) throw new \\ArgumentCountError('${copy.publicName} requires exactly ${copy.fields.length} fields');
        $__lbBudget = new Internal\\Budget();
${copy.fields.map(field => `        $this->${field.publicName} = Internal\\Checks::check${field.type.index}($${field.publicName}, $__lbBudget);`).join("\n")}
    }
${phpValueMethods}
}`).join("\n\n")}

require_once __DIR__ . '/Internal/Native.php';

${model.surface.functions.map((fn, index) => {
	const defaults = copiedDefaultLines(model, fn);
	const overview = phpOverview(model.ir, fn.declaration, fn.parameters.map(p => p.name));
	return `/**
${overview || finDoc(fn, model.ir.types)}${fn.parameters.map((parameter, i) => ` * @param ${phpValue(model, fn.declaration.parameters[i].type).docType} $${parameter.name}${model.surface.aliases.length ? `\n * @lean-bridge-param ${phpAliasContract(model, fn.declaration.parameters[i].type)} $${parameter.name}` : ""}`).join("\n")}
 * @return ${phpValue(model, fn.declaration.result.type).type?.callable ? "LeanClosure" : phpValue(model, fn.declaration.result.type).docType}${model.surface.aliases.length ? `\n * @lean-bridge-return ${phpAliasContract(model, fn.declaration.result.type)}` : ""}
 */
function ${fn.publicName}(${fn.parameters.map((parameter, i) => copiedParameterCode(model, fn, parameter, i)).join(", ")}): ${phpValue(model, fn.declaration.result.type).type?.callable ? "LeanClosure" : phpValue(model, fn.declaration.result.type).publicType} {
${defaults.length ? `${defaults.join("\n")}\n` : ""}    return Internal\\Native::call${index}(${fn.parameters.map(parameter => `$${parameter.name}`).join(", ")});
}`;
}).join("\n\n")}
`;

const finBounds = (fn, types) => nativeFinSummary(fn.declaration, fn.parameters.map(parameter => `$${parameter.name}`), types);
// A dependent Fin bound is an earlier Nat argument of the same call, not a constant.
const dependentFin = (functions, types) => functions.some(fn =>
	nativeFinRefinements(fn.declaration, types)?.parameters
		.some(site => site?.kind === "fin-parameter"));
const finDoc = (fn, types) => {
	const bounds = finBounds(fn, types);
	return bounds ? ` * Checked Lean Fin bounds: ${bounds}.\n *\n` : "";
};
const nativeSource = (model, evidence) => `<?php
declare(strict_types=1);
namespace ${model.namespace}\\Internal;

require_once __DIR__ . '/Runtime.php';

${copiedPhpHelpers}
${phpValueSemantics(model)}
${model.surface.callbacks.size ? phpCallableState : ""}
final class Checks
{
${copiedPhpChecks(model)}
}

final class Native
{
    private const DEFINITIONS = <<<'CDEFS'
${copiedPhpDefinitions(model)}
CDEFS;
    private static ?\\FFI $ffi = null;
    private static function load(): \\FFI {
        ${copiedPhpAssets(evidence)}
    }
${copiedPhpConversions(model)}

${phpCallableRuntime(model)}${hasChecks(model) ? issueReader : ""}
${model.surface.functions.map((fn, index) => nativeMethods(model, fn, index)).join("\n\n")}
}
`;

/**
 * Render the complete source projection; native package assembly adds libraries.
 *
 * @param model - Admitted PHP copied projection.
 * @param evidence - Optional verified compiled library identities.
 */
export const renderCopiedPhpPackage = (model, evidence = null) => {
	const files = { "src/Api.php": copiedPhpPublicSource(model, hasChecks(model)) + checkedInputs(model)
		, "src/Internal/Native.php": nativeSource(model, evidence)
		, "src/Internal/Runtime.php": copiedPhpLoader
		, "README.md": `# ${model.namespace}\n\nInstall the prepared Composer archive and require vendor/autoload.php. Call the generated ${model.namespace} functions. The package includes the compiled Lean libraries and loads its runtime automatically. Consumers do not compile Lean or configure a package-specific Zend extension.\n\nRequires PHP 8.2+ (below 9), NTS CLI, Linux x86-64, the packaged glibc floor, and FFI enabled. This copied-value profile does not cover FPM, Apache, cli-server, ZTS or PHP-Wasm. Compatible packages share one process runtime; post-fork calls and an already loaded foreign Lean runtime are rejected. No per-package or shared runtime files are written during use.\n\nUnit is null. Fixed-width integers use range-checked PHP int except UInt64, which uses BigInteger. Nat and Int also use Brick\\Math\\BigInteger::of with decimal text. Composer installs brick/math 1.0.0 automatically. Lean Bridge accepts integer objects up to 16384 decimal digits. String requires UTF-8, including NUL. ByteArray uses Bytes::fromString. Floats require PHP float; Float32 rounds to binary32 and preserves NaN classification, infinities and signed zero. Arrays are consecutive-key lists; records are final readonly value classes.\n\nInput parameters deliberately use mixed with precise PHPDoc: generated checks reject coercion even if the caller omits strict_types. Records and lists have independent copied results. Copied types must be pure and acyclic, at most 32 levels deep. Validation, FFI scratch/output conversion, and native input/output copies each have a 16 MiB limit; PHP lists account for at least 32 bytes per element. These budgets do not bound the Lean algorithm's working memory. Native output owners are released in finally.\n\n${model.surface.functions.map(fn => `- ${model.namespace}\\${fn.publicName}: ${fn.declaration.id}`).join("\n")}\n` };
	if(model.surface.copies.some(copy => copy.compound))
	{
		files["README.md"] += `\n## Options, results and products\n\n${model.taggedOptions ? "Because this package exposes HostNull, Option is fully tagged: new None() for None or new Some($value) for Some. This keeps HostNull.value(Option.none) distinct from HostNull.null and keeps Option.none distinct from Option.some(HostNull.null)." : "Option uses null for None or new Some($value) for Some. Unit is null, so new Some(null) preserves a present Unit or an outer Some containing None, according to the declared type."} Except uses new Ok($value) or new Err($error); both expose a readonly value property. Branch classes are final readonly classes in this component's namespace${model.taggedOptions ? "." : " and require one payload."} PHPDoc records the payload type; every call checks it recursively, including weak-mode callers. Domain errors return Err; bridge failures throw. Prod uses an exact two-element list, retaining nested binary products. These types compose with arrays and records. Returned values are independently copied. PHP === compares wrapper identity, while == follows PHP's property-comparison rules. Readonly wrappers do not make arbitrary constructor payloads deeply immutable; only values accepted by the declared copied type may cross a call. Compound callbacks, identity-bearing copied values and recursive copied schemas remain unsupported.\n`;
	}
	if(model.hostNull)
		files["README.md"] += "\n## Explicit host null\n\nOnly the compiler-authenticated HostNull wrapper uses PHP null as its null branch. Its value branch is the declared PHP payload directly, without a wrapper. Option, omitted/default arguments, Unit, erased proofs and unsupported values do not acquire HostNull semantics. Payloads whose direct PHP representation would itself be null are rejected.\n";
	if(model.surface.callbacks.size)
	{
		files["README.md"] += "\n## Primitive callbacks and returned functions\n\nPass a PHP callable directly. Generated PHPDoc records its primitive signature. The adapter validates values in both weak and strict callers, contains Throwable failures until native cleanup, then rethrows the same object. Reference parameters, reference returns and generators reject. Callbacks borrow one synchronous call and cannot be retained by Lean. One FFI trampoline per signature is cached until request shutdown; completed calls release their callback targets and buffers.\n\nReturned LeanClosure objects are invokable with exactly the declared positional arguments. Call close in finally; close is idempotent and defers native release while active. isClosed reports explicit closure. Destruction is a fallback. Saved callable aliases retain the same lease. Cloning, serialization and direct construction reject. Callable operations require the main NTS CLI execution context, not a Fiber. Use a fresh process after fork. No async or compound callables are admitted. Each native adapter allows 64 nested invocations per thread and the shared runtime allows 4096 closure identities.\n";
	}
	if(model.surface.copies.some(copy => copy.ref.kind === "apply" && copy.ref.constructor === "list"))
		files["README.md"] += "\n## Lean Lists\n\nList inputs, results and record fields use consecutive-key PHP arrays with precise list<T> PHPDoc. Empty Lists, order, duplicates and nesting are preserved. Mutable array values and Bytes results are independently copied. List and Array keep distinct IR/native identities. Weak and strict callers get the same element and copy-budget checks. Native sequence lengths, missing buffers and alignment are checked before allocation or reads. List callback payloads remain unsupported.\n";
	files["README.md"] += phpAliasReadme(model) + phpVariantReadme(model) + phpValueReadme;
	const inputs = model.surface.functions.filter(fn => phpCheckedSymbol(model, fn));
	if(inputs.length)
	{
		files["README.md"] += "\n## Check inputs before running a function\n\nPass the same arguments to tryCreate as to the ordinary function. If Lean rejects an input, the returned LeanBridgeError has an issue with a code, a zero-based argument number, and a path of field names and indexes. Other errors still throw. Call run() on a successful result. To throw on rejection instead, use create().\n\n";
		for(const fn of inputs)
			files["README.md"] += `- ${model.namespace}\\Checked\\${inputName(fn)}::tryCreate for ${fn.publicName}\n`;
	}
	const finFunctions = model.surface.functions.filter(fn => finBounds(fn, model.ir.types));
	if(finFunctions.length) files["README.md"] += `\n## Bounded integers\n\n${nativeRefinementReadme(finFunctions.map(fn => fn.declaration), `Lean Fin n parameters and results are Brick\\Math\\BigInteger values below n. The bundled native library compares each argument with its exact bound, including bounds wider than 64 bits, before any Lean code runs. A non-BigInteger argument throws TypeError and a negative value throws ValueError, as for Nat; a value at or above its bound throws LeanBridgeError with code 1 whose message names the Lean parameter and bound. Fin 0 has no values, so every call to a function taking one is rejected. Results are BigInteger values below their declared bound. ${dependentFin(finFunctions, model.ir.types) ? "A bound listed below as an earlier parameter name, from a Lean signature such as (n : Nat) → Fin n → α, is that argument's value in the same call: both BigInteger arguments are checked as Nat first, and the LeanBridgeError message names the value and its bound parameter, such as \"arg1 is not below its dependent Fin bound arg0\". " : ""}${nativeFinContainerNote(finFunctions.map(fn => fn.declaration), "native PHP packages", model.ir.types)}`, "native PHP packages", model.ir.types)}\n\n${finFunctions.map(fn => `- ${model.namespace}\\${fn.publicName}: ${finBounds(fn, model.ir.types)}`).join("\n")}\n`;
	const structuredCallbacks = [...model.surface.callbacks.values()].some(({ type }) =>
		[...type.callable.parameters, type.callable.result].some(site => site.type.kind !== "primitive"));
	if(structuredCallbacks)
	{
		files["README.md"] = files["README.md"]
			.replace("## Primitive callbacks and returned functions", "## Callbacks and returned functions")
			.replace("Generated PHPDoc records its primitive signature.", "Generated PHPDoc records its copied-value signature.")
			.replace("Compound callbacks, identity-bearing copied values and recursive copied schemas remain unsupported.", "Identity-bearing copied values and recursive callback payloads remain unsupported.")
			.replace("No async or compound callables are admitted.", "Callbacks support primitives and acyclic copied payloads. Async callables are not admitted.")
			.replace("List callback payloads remain unsupported.", "Lists can also be passed to and returned from synchronous callbacks.")
			.replace("Recursive copied types, compound callable payloads and identity-bearing alias targets remain unsupported.", "Recursive callback payloads and identity-bearing alias targets remain unsupported.");
		files["README.md"] += "\n## Structured callback values\n\nArrays, Lists, Option, Except, nested products, records, variants and aliases use the same public PHP values in ordinary calls and callbacks. All callback inputs and replies are independent copies. Each enclosing call retains its reply buffers until Lean finishes reading them, then releases its scratch allocations and callback references. Returned Lean functions own captured copies and keep the existing explicit close and deferred-release rules. Callback identities and resource identities cannot be copied fields or elements.\n";
	}
	files["binding-manifest.json"] = canonicalJson({ schemaVersion: 1, generator: { id: "lean-wasm/php-copied", version: 1 }, component: model.ir.component.id, bindingIrSha256: hashBindingIr(model.ir), namespace: model.namespace, publicFiles: ["src/Api.php"], ...(model.surface.aliases.length ? { aliases: phpCopiedAliases(model) } : {}), exports: ["Bytes", "LeanBridgeError", ...model.branches, ...model.surface.callbacks.size ? ["LeanClosure"] : [], ...model.surface.copies.filter(copy => copy.record).map(copy => copy.publicName), ...model.surface.copies.filter(copy => copy.variant).flatMap(copy => [copy.publicName, ...copy.cases.map(branch => branch.publicName)]), ...model.surface.functions.map(fn => fn.publicName), ...inputs.map(fn => "Checked\\" + inputName(fn))].map(name => `${model.namespace}\\${name}`), files: [...Object.keys(files), "binding-manifest.json"], filesSha256: Object.fromEntries(Object.entries(files).map(([path, source]) => [path, sha256(source)])) });
	return Object.freeze(files);
};

/**
 * Generate a closed ordinary PHP API from authoritative semantics.
 *
 * @param ir - Compiler-derived Binding IR.
 * @param evidence - Optional compiled native library inventory.
 */
export const generateCopiedPhpPackage = (ir, evidence = null) => renderCopiedPhpPackage(compileCopiedPhpModel(ir, { structuredCallables: true, lists: true, variants: true }), evidence);
