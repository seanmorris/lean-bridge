/**
 * Generate source-named Java APIs and private FFM copied-value calls.
 *
 * @file
 */
import { jvmDocs } from "./editor.mjs";
import { jvmCheckedSymbol, validationException } from "./checked.mjs";
import { parameterNamesKey } from "../../binding-ir/public-parameters.mjs";
import { hashBindingIr } from "../../binding-ir/canonical.mjs";
import {
	compileCopiedJvmModel, copiedJvmFieldNeedsNullCheck
} from "./copied-model.mjs";
import { copiedJvmAssets } from "./copied-assets.mjs";
import { copiedJvmScope } from "./copied-conversions.mjs";
import { jvmCopiedAliases, jvmAliasCatalogDocs, jvmAliasSiteDocs, jvmAliasReadme } from "./copied-aliases.mjs";
import { jvmValue, jvmResult, jvmCallablePublic } from "./callables.mjs";
import { renderJvmDefault } from "./default-value.mjs";
import { renderCopiedJvmRuntime } from "./copied-runtime.mjs";
import { nativeFinSummary, nativeFinContainerNote, nativeFinRefinements, nativeRefinementReadme } from "../native/fin-refinements.mjs";

const finBounds = (fn, types) => nativeFinSummary(fn.declaration, fn.parameterNames, types);
// A dependent Fin bound is an earlier Nat argument of the same call, not a constant.
const dependentFin = (functions, types) => functions.some(fn =>
	nativeFinRefinements(fn.declaration, types)?.parameters.some(site => site?.kind === "fin-parameter"));
const withFinDocs = (fn, docs, ir) => {
	if(fn.declaration.source.extensions[parameterNamesKey]) return jvmDocs(ir, fn.declaration, fn.parameterNames, false, docs);
	const types = ir.types;
	const bounds = finBounds(fn, types);
	if(!bounds) return docs;
	const line = ` * Checked Lean Fin bounds: ${bounds.replaceAll("<", "&lt;")}.`;
	return docs ? docs.replace("/**\n", `/**\n${line}\n *\n`) : `/**\n${line}\n */\n`;
};
const valueEquality = (name, fields, parameters = "") => `    @Override public boolean equals(Object candidate) {
        if (this == candidate) return true;
        return candidate instanceof ${name}${parameters} other${fields.map(field => `\n            && java.util.Objects.deepEquals(this.${field}, other.${field})`).join("")};
    }
    @Override public int hashCode() {
        return java.util.Arrays.deepHashCode(new Object[] { ${[`${name}.class`, ...fields.map(field => `this.${field}`)].join(", ")} });
    }`;
const nullBoundary = (model, name, fields) => {
	const checked = fields.filter(field => copiedJvmFieldNeedsNullCheck(model, field));
	return checked.length ? `    public ${name} {
${checked.map(field => `        java.util.Objects.requireNonNull(${field.publicName});`).join("\n")}
    }
` : "";
};

const parameters = (model, fn, count = fn.declaration.parameters.length) =>
	fn.declaration.parameters.slice(0, count).map((site, index) =>
		`${model.publicType(jvmValue(model, site.type))} ${fn.parameterNames[index]}`).join(", ");
const resultType = (model, fn) => jvmResult(model, jvmValue(model, fn.declaration.result.type));
const defaultOverloads = (model, fn, index) => {
	const sites = fn.declaration.parameters;
	const first = sites.findIndex(site => site.optional);
	if(first < 0) return [];
	if(sites.slice(first).some(site => !site.optional))
		throw new TypeError(`${fn.declaration.id} has a default before a required positional parameter`);
	return sites.slice(first).map((_, offset) => {
		const supplied = first + offset;
		const prefix = fn.parameterNames.slice(0, supplied);
		const defaults = sites.slice(supplied).map(site =>
			renderJvmDefault(site.default, site.type, model));
		return `    public static ${resultType(model, fn)} ${fn.publicName}(${parameters(model, fn, supplied)}) { ${fn.resultType === "void" ? "" : "return "}Runtime.call${index}(${[...prefix, ...defaults].join(", ")}); }`;
	});
};

const checkedApi = model => {
	const factories = model.surface.functions.flatMap((fn, index) => {
		if(!jvmCheckedSymbol(model, fn)) return [];
		const name = fn.publicName[0].toUpperCase() + fn.publicName.slice(1) + "Input";
		const args = fn.declaration.parameters.map((site, i) =>
			`(${model.publicType(jvmValue(model, site.type))}) saved[${i}]`).join(", ");
		return [`
    /** Inputs checked by Lean before ${fn.publicName} runs. */
    public static final class ${name} {
        private final Object[] saved;
        private ${name}(Object[] inputs) { saved = inputs; }
        /** Validate a private copy. Throws ValidationException if Lean rejects it. */
        public static ${name} create(${parameters(model, fn)}) {
            return new ${name}(Runtime.probe${index}(${fn.parameterNames.join(", ")}));
        }
        /** Call ${fn.publicName} with the inputs that passed validation. */
        @SuppressWarnings("unchecked")
        public ${resultType(model, fn)} run() {
            ${fn.resultType === "void" ? "" : "return "}Runtime.call${index}(${args});
        }
    }
`];
	});
	return factories.length ? validationException + factories.join("") : "";
};

/**
 * Render public Java types, private conversions and binding evidence.
 *
 * @param model - Closed JVM projection.
 * @param evidence - Optional compiled library evidence.
 */
export const renderCopiedJvmPackage = (model, evidence = null) => {
	const prefix = `src/main/java/${model.namespace.replaceAll(".", "/")}`;
	const files = {
		[`${prefix}/Unit.java`]: `package ${model.namespace};\npublic enum Unit { INSTANCE }\n`
		, [`${prefix}/LeanBridgeException.java`]: `package ${model.namespace};\npublic final class LeanBridgeException extends RuntimeException {\n    private static final long serialVersionUID = 1L;\n    LeanBridgeException(String message, Throwable cause) { super(message, cause); }\n}\n`
		, [`${prefix}/Api.java`]: `package ${model.namespace};\n${jvmAliasCatalogDocs(model)}public final class Api {\n    private Api() { }\n${checkedApi(model)}${model.surface.functions.map((fn, index) => `${withFinDocs(fn, jvmAliasSiteDocs(model, fn.declaration.parameters.map((site, n) => ({ name: fn.parameterNames[n], type: site.type })), fn.declaration.result.type, fn.resultType === "void"), model.ir)}    public static ${resultType(model, fn)} ${fn.publicName}(${parameters(model, fn)}) { ${fn.resultType === "void" ? "" : "return "}Runtime.call${index}(${fn.parameterNames.join(", ")}); }
${defaultOverloads(model, fn, index).join("\n")}`).join("\n")}\n}\n`
	};
	for(const copy of model.surface.copies.filter(copy => copy.record))
		files[`${prefix}/${copy.publicName}.java`] = `package ${model.namespace};\n${jvmAliasSiteDocs(model, copy.record.fields.map((field, index) => ({ name: copy.fields[index].publicName, type: field.type })))}public record ${copy.publicName}(${copy.fields.map(field => `${model.publicType(field.type)} ${field.publicName}`).join(", ")}) {\n${nullBoundary(model, copy.publicName, copy.fields)}${valueEquality(copy.publicName, copy.fields.map(field => field.publicName))}\n}\n`;
	for(const copy of model.surface.copies.filter(copy => copy.variant))
	{
		files[`${prefix}/${copy.publicName}.java`] = `package ${model.namespace};\npublic sealed interface ${copy.publicName} permits ${copy.cases.map(branch => branch.publicName).join(", ")} { }\n`;
		for(const [index, branch] of copy.cases.entries())
			files[`${prefix}/${branch.publicName}.java`] = `package ${model.namespace};\n${jvmAliasSiteDocs(model, copy.variant.cases[index].fields.map((field, i) => ({ name: branch.fields[i].publicName, type: field.type })))}public record ${branch.publicName}(${branch.fields.map(field => `${model.publicType(field.type)} ${field.publicName}`).join(", ")}) implements ${copy.publicName} {\n${nullBoundary(model, branch.publicName, branch.fields)}${valueEquality(branch.publicName, branch.fields.map(field => field.publicName))}\n}\n`;
	}
	for(const callback of model.surface.callbacks.values())
		files[`${prefix}/${callback.publicName}.java`] = jvmCallablePublic(model, callback);
	if(model.surface.copies.some(copy => copy.compound))
		for(const [name, source] of Object.entries(compoundTypes)) files[`${prefix}/${name}.java`] = `package ${model.namespace};\n${source}`;
	const publicFiles = Object.keys(files), internalFiles = [`${prefix}/Runtime.java`, `${prefix}/NativeAssets.java`, `${prefix}/Scope.java`];
	files[internalFiles[0]] = renderCopiedJvmRuntime(model); files[internalFiles[1]] = copiedJvmAssets(model, evidence);
	files[internalFiles[2]] = `package ${model.namespace};\nimport java.lang.foreign.*;\n${copiedJvmScope}\n`;
	files["README.md"] = `# ${model.namespace}\n\nCall ${model.namespace}.Api from Java or Kotlin. Requires Java 22 or newer with --enable-native-access=ALL-UNNAMED on Linux x86-64. Prepared Maven JARs contain their native adapter, component and shared Lean runtime. No compiler, JNI declarations or runtime-path settings are needed by the consumer.\n\nUInt8/UInt16 use checked int, UInt32 uses checked long, and UInt64/Nat/Int use java.math.BigInteger. Signed values use corresponding JVM primitives. Unit parameters use Unit.INSTANCE; Unit results return void. Arrays, byte arrays and record contents are copied on calls. Null is accepted only for a declared HostNull branch; other nulls, invalid unsigned ranges and malformed UTF-16 reject before invoking Lean. Pure acyclic copied values are bounded to 32 type levels and a 16 MiB native input/output conversion budget. Native assets are verified and extracted into private process-lifetime temporary directories, removed at normal JVM shutdown.\n`;
	files["README.md"] += "\nGenerated records compare nested arrays and records by contents and produce matching hash codes. Nominal record and constructor identities remain distinct. Floating-point equality follows Java: NaNs compare equal and signed zeros differ. Standalone arrays retain JVM reference equality; use Arrays.deepEquals/Arrays.equals in Java or contentDeepEquals/contentEquals in Kotlin. Nested arrays remain mutable. Do not mutate their contents while a containing value is a map key or set member. Record accessors preserve distinguishing trailing underscores and escape Java keywords.\n";
	if(model.surface.copies.some(copy => copy.compound)) files["README.md"] += "\nHostNull T uses the direct boxed Java payload with null as its null branch; Kotlin metadata exposes the same value as T?. HostNull (Option T) is a nullable Option<T>, while Option (HostNull T) retains None, Some(null), and Some(value). Directly nested HostNull rejects because one JVM null cannot retain both branches. Option<T> is a sealed None/Some hierarchy with none()/some(value) factories and isSome()/value(). Result<T,E> preserves Lean Except through ok(value)/err(error), isOk()/value()/error(). Pair<A,B> retains binary product nesting. Generic wrappers permit a null payload so nested HostNull remains representable; conversion rejects that null whenever the declared payload is not HostNull. Inactive payload access throws. Nested Unit options remain distinct. Domain errors return Err; bridge failures throw exceptions. These generic types box primitive payloads and compose with copied arrays and records. Import the generated Pair explicitly in Kotlin; it is not kotlin.Pair. Equality and hashing compare active payloads by contents, including nested arrays.\n";
	files["README.md"] += jvmAliasReadme(model);
	const finFunctions = model.surface.functions.filter(fn => finBounds(fn, model.ir.types));
	if(finFunctions.length) files["README.md"] += `\n${nativeRefinementReadme(finFunctions.map(fn => fn.declaration), `Lean Fin n parameters and results are java.math.BigInteger values below n. The bundled native library compares each argument with its exact bound, including bounds wider than 64 bits, before any Lean code runs. A null argument throws NullPointerException; a negative value throws IllegalArgumentException("Nat cannot be negative"), as for Nat; a value at or above its bound throws IllegalArgumentException whose message names the Lean parameter and bound. Fin 0 has no values, so every call to a method taking one is rejected. Results are BigInteger values below their declared bound. ${dependentFin(finFunctions, model.ir.types) ? "A bound listed below as an earlier parameter name, from a Lean signature such as (n : Nat) → Fin n → α, is that argument's value in the same call: both BigInteger arguments are checked as Nat first, and the IllegalArgumentException message names the value and its bound parameter, such as \"arg1 is not below its dependent Fin bound arg0\". " : ""}${nativeFinContainerNote(finFunctions.map(fn => fn.declaration), "Maven packages", model.ir.types)}`, "Maven packages", model.ir.types)}\n\n${finFunctions.map(fn => `- ${model.namespace}.Api.${fn.publicName}: ${finBounds(fn, model.ir.types)}`).join("\n")}\n`;
	if(model.surface.copies.some(copy => copy.variant))
		files["README.md"] += "\nConcrete copied Lean variants export a sealed interface and one named record per constructor. Java switch and Kotlin when expressions can match all cases without a numeric tag or native layout. Constructor names use PascalCase; payload accessors use camelCase, preserve distinguishing trailing underscores and escape Java keywords. Name collisions reject before compilation. Only the active payload is converted. Empty cases and Unit payloads remain distinct. Null cases, active null payloads and invalid native tags reject. Record components are final, while array elements remain mutable. Returned arrays contain independent copies. Recursive, callable and identity-bearing payloads remain unsupported.\n";
	files["binding-manifest.json"] = `${JSON.stringify({ schemaVersion: 1, generator: "jvm-copied-v1", target: "jvm", component: model.ir.component.id, bindingIrSha256: hashBindingIr(model.ir), namespace: model.namespace, files: Object.keys(files), publicFiles, internalFiles, packageFiles: [], supportedFeatures: ["direct-functions", "copied-values", "deterministic-close", ...model.surface.callbacks.size ? ["primitive-callbacks", "owned-closures"] : []], capabilityGaps: [{ feature: "identity-and-effects", reason: "Ordinary Maven admits copied values and synchronous primitive callables, not resources, compound callables or async delivery." }, { feature: "additional-platforms", reason: "The compiled native profile is Linux x86-64 with glibc." }] }, null, 2)}\n`;
	if(model.surface.copies.some(copy => copy.ref.kind === "apply" && copy.ref.constructor === "list"))
		files["README.md"] += "\nLean Lists use copied Java arrays and the corresponding Kotlin array types in inputs, results and record fields. Primitive arrays retain their primitive element type. Empty Lists, order, duplicates and nesting are preserved; returned arrays own independent storage. List and Array retain distinct IR/native identities. Native sequence lengths, missing buffers and alignment are checked before allocation or reads. List callback payloads remain unsupported.\n";
	if(model.surface.aliases.length)
		files["binding-manifest.json"] = `${JSON.stringify({ ...JSON.parse(files["binding-manifest.json"]), aliases: jvmCopiedAliases(model) }, null, 2)}\n`;
	if([...model.surface.callbacks.values()].some(callback => callback.structured))
	{
		files["README.md"] = files["README.md"]
			.replace("List callback payloads remain unsupported.", "List callback arguments and results use independent typed arrays.")
			.replace("Recursive values, identity-bearing targets and compound callable payloads remain unsupported.", "Copied alias targets work in callback and closure payloads. Recursive callable payloads and identity-bearing alias targets remain unsupported.")
			.replace("Recursive, callable and identity-bearing payloads remain unsupported.", "Recursive callable payloads remain unsupported. Callback identities and resources cannot be copied fields.");
		files["README.md"] += "\nSynchronous callbacks accept and return acyclic copied arrays, Lists, Option, Result, binary products, records, variants and aliases. Returned LeanClosure values use the same typed payloads and independent copied captures; invoke them on their creating platform thread and close them after use. A close from another thread defers release during an active invocation. Callback exceptions retain their original identity after native cleanup. Nested mutable storage is copied independently. Java and Kotlin have separate typed adapters and share the native loader, process guards and owned closure leases. Recursive callable payloads, resource-containing aggregates and asynchronous delivery remain unsupported.\n";
		files["binding-manifest.json"] = files["binding-manifest.json"].replace("Ordinary Maven admits copied values and synchronous primitive callables, not resources, compound callables or async delivery.", "Ordinary Maven admits copied values and synchronous primitive or acyclic structured callables; recursive callable payloads, resource-containing aggregates and asynchronous delivery remain unsupported.");
	}
	return Object.freeze(files);
};

/**
 * Generate a copied-value Java package from its canonical model.
 *
 * @param ir - Canonical Binding IR.
 * @param evidence - Optional compiled library evidence.
 */
export const generateCopiedJvmPackage = (ir, evidence = null) => renderCopiedJvmPackage(compileCopiedJvmModel(ir), evidence);

const compoundTypes = {
	Option: `/** A copied Lean Option. None and Some(Unit) are distinct. */
public sealed interface Option<T> permits Option.None, Option.Some {
    boolean isSome();
    T value();
    static <T> Option<T> none() { return new None<>(); }
    static <T> Option<T> some(T value) { return new Some<>(value); }
    record None<T>() implements Option<T> {
        public boolean isSome() { return false; }
        public T value() { throw new IllegalStateException("None has no value"); }
    }
    record Some<T>(T value) implements Option<T> {
        public boolean isSome() { return true; }
${valueEquality("Some", ["value"], "<?>")}
    }
}
`
	, Result: `/** A copied Lean Except. Domain errors are values; bridge failures throw. */
public sealed interface Result<T, E> permits Result.Ok, Result.Err {
    boolean isOk();
    T value();
    E error();
    static <T, E> Result<T, E> ok(T value) { return new Ok<>(value); }
    static <T, E> Result<T, E> err(E error) { return new Err<>(error); }
    record Ok<T, E>(T value) implements Result<T, E> {
        public boolean isOk() { return true; }
        public E error() { throw new IllegalStateException("Ok has no error"); }
${valueEquality("Ok", ["value"], "<?, ?>")}
    }
    record Err<T, E>(E error) implements Result<T, E> {
        public boolean isOk() { return false; }
        public T value() { throw new IllegalStateException("Err has no success value"); }
${valueEquality("Err", ["error"], "<?, ?>")}
    }
}
`
	, Pair: `/** A copied binary Lean product. Nested products retain their structure. */
public record Pair<A, B>(A first, B second) {
${valueEquality("Pair", ["first", "second"], "<?, ?>")}
}
`
};
