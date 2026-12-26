/**
 * Typed Java 22 and Kotlin 2.2 projections of compiler-elaborated IO, tasks and cursors.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { nativeOnceWireStatus } from "../c/task-wire.mjs";
import { copiedJvmAssets } from "./copied-assets.mjs";
import { jvmDocs, jvmParameterNames } from "./editor.mjs";
import { jvmLeaseModels, jvmLeaseSource, verifyJvmLeaseSites } from "./io-resources.mjs";

const types = { unit: ["Unit", "Unit"], bool: ["boolean", "Boolean"]
	, char: ["int", "Int"], uint8: ["int", "Int"], uint16: ["int", "Int"]
	, uint32: ["long", "Long"], int8: ["byte", "Byte"], int16: ["short", "Short"]
	, int32: ["int", "Int"], int64: ["long", "Long"], isize: ["long", "Long"]
	, float32: ["float", "Float"], float64: ["double", "Double"]
	, string: ["String", "String"], bytes: ["byte[]", "ByteArray"] };
for(const t of ["nat", "int", "uint64", "usize"]) types[t] = ["java.math.BigInteger", "java.math.BigInteger"];
const boxed = { boolean: "Boolean", int: "Integer", long: "Long", byte: "Byte", short: "Short", float: "Float", double: "Double" };
const words = new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record sealed permits var yield _ getClass clone finalize notify notifyAll wait hashCode toString equals".split(" "));
const camel = s => s.replace(/_([a-z0-9])/gu, (_, c) => c.toUpperCase());
/**
 * Project a Lean name to the public Java method spelling.
 *
 * @param s - Source name.
 */
const ident = s => words.has(camel(s)) ? camel(s) + "_" : camel(s);
/**
 * Test a namespace segment or public member against Java's reserved names.
 *
 * @param s - Candidate Java identifier.
 */
export const jvmIOReserved = s => words.has(s);
export { types as jvmIOScalarTypes, ident as jvmIOIdentifier };
const insertAt = (source, marker, replacement) => {
	if(!source.includes(marker) || source.indexOf(marker) !== source.lastIndexOf(marker)) throw new Error("Missing or ambiguous JVM template hook: " + marker);
	return source.replace(marker, () => replacement);
};
// Keep the previously installed copied-only Java source byte-for-byte. In a
// lease package, native publication has a separate path from user completion.
const renderDelivery = (text, owned) => {
	const src = text.replace(/^\/\/ @leases\n([\s\S]*?)^\/\/ @end\n/gmu, (_, block) => {
		const parts = block.split("// @otherwise\n");
		if(parts.length > 2 || parts.some(s => s.includes("// @"))) throw new TypeError("Invalid JVM ownership template");
		return owned ? parts[0] : parts[1] ?? "";
	});
	if(src.includes("// @")) throw new TypeError("Unmatched JVM ownership template");
	return src;
};
/**
 * Render a public JVM value type.
 *
 * @param {any} t Scalar tag, result pair, or lease descriptor.
 * @param {string} ns Generated component class name.
 * @param {boolean} k Use Kotlin source spelling.
 * @param {boolean} nest Use boxed Java types in generic arguments.
 */
const spelling = (t, ns, k, nest = false) => {
	if(t?.leaseClass) return t.leaseClass;
	if(Array.isArray(t) && t.length === 2)
		return (k ? ns + "." : "") + "Result<" + t.map(a => spelling(a, ns, k, true)).join(", ") + ">";
	if(!Object.hasOwn(types, t)) throw new TypeError("Unsupported JVM IO value: " + t);
	if(k && t === "unit") return ns + ".Unit";
	const s = types[t][k ? 1 : 0]; return !k && nest ? boxed[s] ?? s : s;
};
/**
 * Emit the frame write for one argument.
 *
 * @param {any} t Scalar tag or lease descriptor.
 * @param {number} i Argument slot in the frame.
 * @param {string} v Java expression for the argument.
 */
const argument = (t, i, v) => {
	if(t?.leaseClass) return `Resources.K${t.index}.borrow(f, ${i}, ${v});`;
	const call = (f, arg) => `f.${f}(${i}, ${arg});`;
	if(["uint8", "uint16", "uint32"].includes(t)) return call("bounded", v + ", " + ({ uint8: "255", uint16: "65535", uint32: "0xffffffffL" })[t]);
	if(t === "uint64" || t === "usize") return call("unsigned64", v);
	if(t === "nat" || t === "int") return call("integer", v + ", " + (t === "nat"));
	if(["bytes", "string"].includes(t)) return call(t === "bytes" ? "bytes" : "text", v);
	if(t === "unit") return `java.util.Objects.requireNonNull(${v}); ` + call("word", "0");
	const value = { bool: v + " ? 1 : 0", char: `Wire.codePoint(${v})`
		, float32: `Float.floatToRawIntBits(${v})`
		, float64: `Double.doubleToRawLongBits(${v})` };
	return call("word", value[t] ?? v);
};
/**
 * Emit the expression that decodes a frame result.
 *
 * @param {any} t Scalar tag, nested result pair, or lease descriptor.
 * @param {number} d Tag depth in a nested result.
 */
const result = (t, d = 0) => {
	if(t?.leaseClass) return `Resources.K${t.index}.take(f)`;
	if(Array.isArray(t)) return `(f.tag(${d}) ? new Result.Ok<>(${result(t[0], d + 1)}) : new Result.Err<>(${result(t[1], d + 1)}))`;
	const read = { unit: "f.unit()", bool: "Wire.bool(f.scalar())"
		, char: "f.charValue()", bytes: "f.bytes()", string: "f.text()"
		, uint64: "Wire.unsigned(f.scalar())", usize: "Wire.unsigned(f.scalar())"
		, nat: "f.integer(true)", int: "f.integer(false)"
		, float64: "Double.longBitsToDouble(f.scalar())"
		, float32: "Float.intBitsToFloat((int)f.scalar())" };
	return read[t] ?? "(" + types[t][0] + ") f.scalar()";
};

export { argument as jvmWorkerScalarInput, result as jvmWorkerScalarOutput, spelling as jvmWorkerScalarType };

const callbackSpecs = (api, m, decl, ns) => {
	const slots = new Map(), spec = m.callbacks ?? [], once = [];
	for(const [j, a, b] of spec)
	{
		const param = decl.parameters[j], ref = api.types?.find(t => t.id === param?.type?.id), cb = ref?.callable;
		if(!Number.isSafeInteger(j) || j < 0 || m.args[j] !== "callback" || slots.has(j) || m.delivery !== "task"
			|| param?.ownership !== "lease" || param.lifetime?.scope !== "explicit" || ref?.kind !== "callback"
			|| ref.source?.extensions?.["lean-bridge.dev/callback-scheduler"] !== "jvm-virtual-thread"
			|| !["once","many"].includes(cb?.invocation) || cb.reentry !== "same-agent" || cb.selfDisposal !== "defer" || cb.resultMode !== "value"
			|| cb.parameters?.length !== 1 || cb.parameters[0].type?.kind !== "primitive" || cb.parameters[0].type.name !== a
			|| cb.result?.type?.kind !== "primitive" || cb.result.type.name !== b || cb.failure?.unexpected !== "poison-runtime"
			|| cb.failure.errors?.length !== 1 || cb.failure.errors[0] !== "error:JvmCallbackException")
			throw new TypeError("Invalid compiler-selected JVM callback contract");
		if(cb.invocation === "once") once.push(j);
		const ja = spelling(a, ns, false, true), jb = spelling(b, ns, false, true), input = a !== "unit", output = b !== "unit";
		const java = input ? output ? `java.util.function.Function<${ja}, ${jb}>` : `java.util.function.Consumer<${ja}>`
			: output ? `java.util.function.Supplier<${jb}>` : "Runnable";
		const kotlin = "(" + (input ? spelling(a, ns, true) : "") + ") -> " + (output ? spelling(b, ns, true) : "kotlin.Unit");
		const invoke = "a" + j + "." + (input ? output ? "apply(v)" : "accept(v)" : output ? "get()" : "run()");
		const body = output ? invoke : "{ " + invoke + "; return Unit.INSTANCE; }";
		const bind = `CallbackPort.<${ja}, ${jb}>bind(f -> ${result(a)}, v -> ${body}, (f,v) -> { ${argument(b, 0, "v")} })`;
		slots.set(j, { java, kotlin, bind });
	}
	if(m.args.some((t, j) => (t === "callback") !== slots.has(j))) throw new TypeError("Missing compiler-selected JVM callback slot");
	if(m.once !== (once.length ? true : undefined) || JSON.stringify(m.onceSlots) !== JSON.stringify(once.length ? once : undefined))
		throw new TypeError("Unverified JVM callback allowance");
	return slots;
};

/**
 * Add the shared reactor, task, callback and Flow machinery to a generated
 * package. The caller supplies the checked wire codecs and native symbols.
 *
 * @param o - Prepared Java frame/source map and compiler-selected delivery options.
 */
export const installJvmTaskRuntime = async o => {
	const { files, ns, dir, retained, owned, java, options } = o;
	const path = `src/main/java/${dir}/Wire.java`;
	files[path] = files[path].replace("    int call(int op)", "    int task(TaskPort<?> port, int op) { return port.call(op, arena, args, out, tags); }\n    int call(int op)");
	const assets = [["TaskReactor", "task-reactor"], ["TaskPort", "task-port"], ["Delivery", "task-delivery"]];
	if(retained) assets.push(["CallbackPort", "callback-port"], ["RetainedCallback", "retained-callback"]);
	for(const [name, asset] of assets) files[`src/main/java/${dir}/${name}.java`] = (await readFile(new URL("./" + asset + ".java", import.meta.url), "utf8"))
		.replace("__PACKAGE__", ns).replace("__WATCH__", options.watch).replace("__TASK__", options.task);
	const deliveryPath = `src/main/java/${dir}/Delivery.java`;
	files[deliveryPath] = renderDelivery(files[deliveryPath], owned);
	if(retained)
	{
		// Keep copied-only packages free of callback classes or callback policy.
		const port = `src/main/java/${dir}/TaskPort.java`, delivery = `src/main/java/${dir}/Delivery.java`;
		files[port] = insertAt(files[port], "final class TaskPort", "class TaskPort");
		files[path] = insertAt(files[path], "private static IllegalStateException corrupt", `static void retireCallbackRuntime() {
        try { Native.RETIRE.invokeExact(); } catch (Throwable e) { throw new IllegalStateException("Cannot retire Lean runtime", e); }
    }
    static IllegalStateException corrupt`);
		files[delivery] = insertAt(files[delivery], "        @Override public boolean cancel", `        private void checkWait() { if (!isDone()) CallbackPort.checkWait(port); }
        @Override public T join() { checkWait(); return super.join(); }
        @Override public T get() throws InterruptedException, ExecutionException { checkWait(); return port instanceof CallbackPort<?> cb ? cb.checkedGet(this) : super.get(); }
        @Override public T get(long t, TimeUnit unit) throws InterruptedException, ExecutionException, TimeoutException { checkWait(); return port instanceof CallbackPort<?> cb ? cb.checkedGet(this,t,unit) : super.get(t,unit); }
        @Override public boolean cancel`);
	}
	java("TaskIOException", `public final class TaskIOException extends java.io.UncheckedIOException {
    private final String declaration;
    TaskIOException(String decl, String message) { super(decl + ": " + message, new java.io.IOException(message)); declaration = decl; }
    public String declaration() { return declaration; }
}\n`);
	files[`src/main/kotlin/${dir}/kotlin/TaskFlow.kt`] = (await readFile(new URL("./task-flow.kt", import.meta.url), "utf8")).replace("__PACKAGE__", ns);
};

/**
 * Generate both language projections over the same private native ABI.
 *
 * @param options - Checked Binding IR, wire methods, owner entry and native library evidence.
 */
export const generateJvmIO = async options => {
	const { api, wire, invoke, retire, evidence } = options, tasks = Boolean(wire.wait);
	const direct = wire.methods.some(m => m.delivery === "iterator");
	if(direct !== Boolean(options.cursor) || direct && (tasks || !invoke.endsWith("_jvm_invoke")
		|| options.cursor !== invoke.slice(0, -6) + "cursor")) throw new TypeError("Inconsistent JVM immediate cursor entry");
	const retained = wire.methods.some(m => m.callbacks?.length);
	if(tasks !== Boolean(options.task && options.watch) || retained && !tasks) throw new TypeError("Inconsistent JVM task delivery");
	const slug = api.component.name.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "_");
	if(!/^[a-z][a-z0-9_]*$/u.test(slug) || words.has(slug)) throw new TypeError("Invalid JVM IO component namespace");
	const ns = "org.leanbridge." + slug, pkg = "package " + ns + ";\n";
	const files = {}, dir = ns.replaceAll(".", "/");
	const java = (name, source) => { files[`src/main/java/${dir}/${name}.java`] = pkg + source; };
	const leases = jvmLeaseModels(api, wire, evidence, words);
	const shape = t => leases.get(t) ?? t;
	const names = new Set(), classes = new Set(["Api", "Wire", "Unit", "NativeAssets", "Result", "LeanEIOError", "LeanIOException"]);
	const methods = [], kotlin = [], ownedErrors = [];
	if(wire.methods.some(m=>m.once)) java("CallbackAlreadyInvokedException", `/** The task and parameter already used their single admission. */
public final class CallbackAlreadyInvokedException extends IllegalStateException {
    private final String declaration;
    CallbackAlreadyInvokedException(String decl) { super("callback-already-invoked"); declaration = decl; }
    public String declaration() { return declaration; }
}\n`);
	const typedError = (ex, shape, decl) => {
		if(classes.has(ex)) throw new TypeError("Colliding JVM IO exception: " + ex);
		classes.add(ex);
		const et = spelling(shape, ns, false, true);
		if(shape?.leaseClass) ownedErrors.push(ex);
		java(ex, `public final class ${ex} extends LeanEIOError {
    private final ${et} value;
    ${ex}(${et} value) { super(${decl}); this.value = value; }
    @Override public ${et} payload() { return value; }
}\n`);
		return `if (status == 3) throw new ${ex}(${result(shape)});`;
	};
	for(const [i, raw] of wire.methods.entries())
	{
		const m = leases.size ? { ...raw, args: raw.args.map(shape), result: shape(raw.result), error: shape(raw.error), terminal: shape(raw.terminal) } : raw;
		const decl = api.declarations.find(d => d.name === m.name);
		const cursor = m.delivery === "iterator";
		const mode = m.delivery === "task" ? "promise" : cursor || m.delivery === "async-iterator" ? m.delivery : "value";
		if(!decl || decl.source.declaration !== m.declaration || decl.parameters.length !== m.args.length || decl.resultMode !== mode
			|| (m.delivery && !cursor && (!tasks || mode === "value"))) throw new TypeError("JVM delivery must match the compiler-checked Lean declarations");
		verifyJvmLeaseSites(leases, raw, decl, api);
		const name = ident(m.name);
		if(!/^[a-z][A-Za-z0-9_]*$/u.test(name) || names.has(name)) throw new TypeError("Colliding JVM IO method: " + name);
		names.add(name);
		const binders = options.editor && decl.source.extensions ? jvmParameterNames(decl) : null;
		const params = binders ?? decl.parameters.map((p, j) => {
			const key = ident(p.name);
			return /^[a-zA-Z][A-Za-z0-9_]*$/u.test(key) ? key : "arg" + j;
		});
		if(new Set(params).size !== params.length) throw new TypeError("Colliding JVM IO parameter names: " + name);
		const slots = callbackSpecs(api, m, decl, ns);
		const types = m.args.map((t, j) => slots.get(j)?.java ?? spelling(t, ns, false));
		const nativeArgs = types.map((t, j) => t + " a" + j).join(", ");
		// The host export model stores live binders on the parameters themselves.
		// Retained releases without an editor attachment replay their original files.
		const doc = kotlin => options.editor ? jvmDocs(api, decl, params, kotlin) : "";
		// Keep the author's binders out of the scope of our locals and lambda parameters.
		const signature = output => {
			const prefix = doc(false) + "    public static " + output + " " + name + "(";
			if(!options.editor || !params.length) return prefix + nativeArgs + ")";
			const inputs = types.map((t, j) => t + " " + params[j]).join(", ");
			const forward = (output === "void" ? "" : "return ") + "_call" + i + "(" + params.join(", ") + ");";
			return prefix + inputs + ") { " + forward + " }\n    private static " + output + " _call" + i + "(" + nativeArgs + ")";
		};
		const init = m.args.map((t, j) => slots.has(j) ? `java.util.Objects.requireNonNull(a${j});` : argument(t, j, "a" + j)).join("\n            ");
		const declaration = JSON.stringify(m.declaration), jt = m.result === "unit" ? "void" : spelling(m.result, ns, false);
		let error = "";
		if(m.effect === "IO") error = `if (status == 4) throw new LeanIOException(${declaration}, f.text());`;
		if(m.effect === "EIO")
		{
			const ex = name[0].toUpperCase() + name.slice(1) + "Error";
			error = typedError(ex, m.error, declaration);
		}
		const back = s => "\u0060" + s + "\u0060";
		const kp = m.args.map((t, j) => back(params[j]) + ": " + (slots.get(j)?.kotlin ?? spelling(t, ns, true))).join(", ");
		const kt = m.result === "unit" ? "kotlin.Unit" : spelling(m.result, ns, true);
		const call = `${ns}.Api.${back(name)}(${params.map(back).join(", ")})`;
		const owns = Boolean(m.result?.leaseClass || m.error?.leaseClass || m.terminal?.leaseClass);
		const awaiter = owns ? ".awaitLeanLease()" : ".await()";
		if(slots.size)
		{
			const value = spelling(m.result, ns, false, true), unit = m.result === "unit";
			const startError = m.effect === "IO" ? `if (status == 13) throw new LeanIOException(${declaration}, f.text());` : error;
			const late = decl.source.extensions?.["lean-bridge.dev/task-failure"] === "IO.Error"
				? `if (status == 4) throw new TaskIOException(${declaration}, f.text());` : "";
			methods.push(`${signature(`java.util.concurrent.CompletableFuture<${value}>`)} {
        return Delivery.task(new CallbackPort<${value}>(${i}, ${m.args.length}, ${m.tagBytes},
            f -> { ${init} }, (f,status,state) -> {
                ${m.once ? `if (status == ${nativeOnceWireStatus}) throw new CallbackAlreadyInvokedException(${declaration});\n                ` : ""}if (status == 14) throw state.original(f.scalar()); ${startError} ${late}
                Wire.success(status); return ${result(m.result)};
            }, new CallbackPort.Slot[]{${m.args.map((_, j) => slots.get(j)?.bind ?? "null").join(", ")}}));
    }`);
			kotlin.push(`${doc(true)}    @JvmStatic suspend fun ${back(name)}(${kp}): ${kt}${unit ? " { " + call + awaiter + " }" : " = " + call + awaiter}`);
			continue;
		}
		if(cursor)
		{
			const terminal = m.stepIO ? `if (status == 4) throw new LeanIOException(${JSON.stringify(m.stepDeclaration)}, f.text());`
				: m.terminal ? typedError(name[0].toUpperCase() + name.slice(1) + "StepError", m.terminal, JSON.stringify(m.stepDeclaration)) : "";
			const value = spelling(m.result, ns, false, true);
			methods.push(`${signature(`LeanCursor<${value}>`)} {
        return new LeanCursor<>(${i}, ${m.args.length}, ${m.tagBytes}, f -> { ${init} },
            (f,status) -> { ${error} Wire.success(status); },
            (f,status) -> { ${terminal} Wire.success(status); return ${result(m.result)}; },
            ${m.result?.leaseClass ? "v -> v.close()" : "v -> {}"});
    }`);
			kotlin.push(`${doc(true)}    @JvmStatic fun ${back(name)}(${kp}): LeanSequence<${kt}> = LeanSequence(${call}) { ${m.result === "unit" ? "kotlin.Unit" : "it"} }`);
			continue;
		}
		if(m.delivery)
		{
			const stream = mode === "async-iterator", value = spelling(m.result, ns, false, true);
			const output = stream ? "java.util.concurrent.Flow.Publisher" : "java.util.concurrent.CompletableFuture";
			const terminal = !m.terminal ? "" : stream
				? typedError(name[0].toUpperCase() + name.slice(1) + "StepError", m.terminal, JSON.stringify(m.stepDeclaration))
				: `if (status == 4) throw new TaskIOException(${declaration}, f.text());`;
			const blobs = m.args.flatMap((t, j) => t === "bytes" ? [j] : []);
			const capture = stream && blobs.length ? "int remaining = 16 * 1024 * 1024; "
				+ blobs.map(j => `if (a${j}.length > remaining) throw new IllegalArgumentException("Lean conversion limit exceeded"); remaining -= a${j}.length;`).join(" ")
				+ " " + blobs.map(j => `byte[] copy${j} = a${j}.clone();`).join(" ") + " " : "";
			const input = m.args.map((t, j) => argument(t, j, (stream && t === "bytes" ? "copy" : "a") + j)).join(" ");
			methods.push(`${signature(`${output}<${value}>`)} {
        ${capture}return Delivery.${stream ? "stream(() -> " : "task("}new TaskPort<${value}>(${i}, ${m.args.length}, ${m.tagBytes},
            f -> { ${input} }, (f,status) -> { ${error} Wire.success(status); },
            (f,status) -> { ${stream ? "if (status == 2) return null;" : ""} ${terminal} Wire.success(status); return ${result(m.result)}; }));
    }`);
			const unit = m.result === "unit", tail = stream ? (owns ? ".asLeanLeaseFlow()" : ".asLeanFlow()") + (unit ? ".map { kotlin.Unit }" : "") : awaiter;
			kotlin.push(`${doc(true)}    @JvmStatic ${stream ? "" : "suspend "}fun ${back(name)}(${kp}): ${stream ? "kotlinx.coroutines.flow.Flow<" + kt + ">" : kt}${!stream && unit ? " { " + call + tail + " }" : " = " + call + tail}`);
			continue;
		}
		methods.push(`${signature(jt)} {
        try (var f = new Wire(${m.args.length}, ${m.tagBytes})) {
            ${init}
            int status = f.call(${i}); ${error}
            Wire.success(status); ${m.result === "unit" ? "f.unit();" : "return " + result(m.result) + ";"}
        }
    }`);
		kotlin.push(`${doc(true)}    @JvmStatic fun ${back(name)}(${kp}): ${kt} = ${call}`);
	}
	java("Api", "public final class Api {\n    private Api() {}\n" + methods.join("\n") + "\n}\n");
	java("Unit", "public enum Unit { INSTANCE }\n");
	java("Result", `public sealed interface Result<V,E> {
    record Ok<V,E>(V value) implements Result<V,E> { }
    record Err<V,E>(E error) implements Result<V,E> { }
}\n`);
	java("LeanIOException", `public final class LeanIOException extends java.io.UncheckedIOException {
    private final String declaration;
    LeanIOException(String decl, String message) { super(decl + ": " + message, new java.io.IOException(message)); declaration = decl; }
    public String declaration() { return declaration; }
}\n`);
	java("LeanEIOError", `public abstract class LeanEIOError extends RuntimeException {
    private final String declaration;
    LeanEIOError(String decl) { super(decl + " failed"); declaration = decl; }
    public String declaration() { return declaration; }
    public abstract Object payload();
}\n`);
	files[`src/main/java/${dir}/NativeAssets.java`] = copiedJvmAssets({ namespace: ns }, evidence);
	files[`src/main/java/${dir}/Wire.java`] = (await readFile(new URL("./io-wire.java", import.meta.url), "utf8"))
		.replace("__PACKAGE__", ns).replace("__INVOKE__", invoke).replace("__CLEAR__", wire.clear).replace("__RETIRE__", retire);
	if(direct)
	{
		const wirePath = `src/main/java/${dir}/Wire.java`;
		files[wirePath] = insertAt(files[wirePath], "    int call(int op)", `    MemorySegment cursorArgs() { return args; }
    MemorySegment cursorOut() { return out; }
    MemorySegment cursorTags() { return tags; }
    int call(int op)`);
		files[`src/main/java/${dir}/LeanCursor.java`] = (await readFile(new URL("./sync-cursor.java", import.meta.url), "utf8"))
			.replace("__PACKAGE__", ns).replace("__CURSOR__", options.cursor);
		files[`src/main/kotlin/${dir}/kotlin/LeanSequence.kt`] = `package ${ns}.kotlin
class LeanSequence<T> private constructor(private val source: AutoCloseable, private val items: Iterator<T>) : Sequence<T>, AutoCloseable {
    override fun iterator(): Iterator<T> = items
    override fun close() = source.close()
    internal companion object {
        operator fun <V,T> invoke(cursor: ${ns}.LeanCursor<V>, convert: (V) -> T): LeanSequence<T> =
            LeanSequence(cursor, object : Iterator<T> {
                override fun hasNext() = cursor.hasNext()
                override fun next() = convert(cursor.next())
            })
    }
}
`;
	}
	if(leases.size)
	{
		const ports = [];
		for(const r of leases.values())
		{
			files["src/main/java/" + r.leaseClass.replaceAll(".", "/") + ".java"] = jvmLeaseSource(r);
			ports.push(`    static final ResourcePort<${r.leaseClass}> K${r.index} = new ResourcePort<>(${r.leaseClass}.class, "${r.ledger}", ${r.index}, ${r.tag});`);
		}
		if(tasks)
		{
			ports.push("    static void discardValue(Object value) {"
				, ...[...leases.values()].map(r => `        if (value instanceof ${r.leaseClass} v) v.close();`)
				, "    }", "    static void discardError(Throwable error) {"
				, ...ownedErrors.map(ex => `        if (error instanceof ${ex} e) e.payload().close();`), "    }");
			files[`src/main/kotlin/${dir}/LeaseDelivery.kt`] = (await readFile(new URL("./lease-delivery.kt", import.meta.url), "utf8")).replace("__PACKAGE__", ns);
		}
		java("Resources", "final class Resources {\n    private Resources() {}\n" + ports.join("\n") + "\n}\n");
		java("ResourcePort", (await readFile(new URL("./resource-port.java", import.meta.url), "utf8")).split("package __PACKAGE__;\n")[1]);
		const path = `src/main/java/${dir}/Wire.java`;
		files[path] = insertAt(files[path], `        static final MethodHandle CLEAR = bind("${wire.clear}", FunctionDescriptor.ofVoid(ADDRESS));\n`, "");
		files[path] = insertAt(files[path], "Native.CLEAR.invokeExact(out)", "success(call(Integer.MIN_VALUE))");
		files[path] = insertAt(files[path], "            case 5:", '            case 6: throw new IllegalStateException("Lean resource is closed");\n            case 5:');
		files[path] = insertAt(files[path], "    long scalar()", `    void leaseWords(int slot, long id, long scope) {
        word(slot, id); args.set(JAVA_LONG, 24L * slot + 8, scope);
    }
    long leaseId(int tag) {
        long id = out.get(JAVA_LONG, 0);
        if (out.get(JAVA_LONG, 24) != tag || id == 0 || leaseDomain() == 0 || out.get(JAVA_LONG, 16) != 0)
            throw corrupt("Invalid Lean resource identity");
        return id;
    }
    long leaseDomain() { return out.get(JAVA_LONG, 8); }
    void disownLease() { out.set(JAVA_LONG, 24, 0L); }
    long scalar()`);
	}
	const imports = (tasks ? "import kotlinx.coroutines.future.await\nimport kotlinx.coroutines.flow.map\n" : "")
		+ (tasks && leases.size ? `import ${ns}.awaitLeanLease\nimport ${ns}.asLeanLeaseFlow\n` : "");
	files[`src/main/kotlin/${dir}/kotlin/Api.kt`] = `package ${ns}.kotlin\n${imports}object Api {\n${kotlin.join("\n")}\n}\n`;
	if(tasks) await installJvmTaskRuntime({ files, ns, dir, retained, owned: leases.size, java, options });
	files["binding-manifest.json"] = JSON.stringify({ generator: tasks ? "jvm-tasks-v1" : "jvm-sync-io-v1", namespace: ns, kotlin: { namespace: ns + ".kotlin" } });
	return { namespace: ns, files };
};
