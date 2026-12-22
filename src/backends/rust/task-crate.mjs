/**
 * Render Rust's public task, stream, error and resource types over the exact
 * word ABI compiled by the native adapter. No symbol or raw value is public.
 *
 * @file
 */
import { readFile } from "node:fs/promises";
import { taskResourceTypes } from "../c/task-resources.mjs";
import { cTaskValues } from "../c/task-values.mjs";
import { retainedTask } from "../c/task-callback-exports.mjs";
import { rustRetainedEntry } from "./task-callback.mjs";
import { copiedRustAssets } from "./copied-assets.mjs";
import { editorOverview } from "../../binding-ir/editor-docs.mjs";
import { rustDoc } from "./checked.mjs";
import { hostExportSummary } from "../../analyze/host-export-model.mjs";

const reserved = new Set("as async await break const continue dyn else enum extern false fn for gen if impl in let loop match mod move mut pub ref return static struct super trait true type unsafe use where while yield abstract become box do final macro override priv try typeof unsized virtual".split(" "));
const ident = s => {
	if(!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(s) || s === "_") throw new TypeError("Invalid Rust identifier");
	if(["self", "Self", "super", "crate"].includes(s)) return s + "_";
	return reserved.has(s) ? "r#" + s : s;
};
const widths = { unit: ["()", "u8"], bool: ["bool", "bool"], char: ["char", "u32"], usize: ["usize", "usize"], isize: ["isize", "isize"], float32: ["f32", "f32"], float64: ["f64", "f64"] };
for(const n of [8, 16, 32, 64])
	for(const [p, r] of [["u", "u"], ["", "i"]]) widths[p + "int" + n] = [r + n, r + n];
const quote = JSON.stringify;

/**
 * Explain when a call can fail and who owns the values it returns.
 *
 * @param options - Release model and delivery policies.
 * @param declaration - Public signature with reviewed prose.
 * @param e - Compiled entry with the actual error and delivery modes.
 * @param args - Escaped names from the generated Rust signature.
 */
export const rustEntryDocs = (options, declaration, e, args = e.parameters.map(p => ident(p.name))) => {
	if(!declaration || declaration.name !== e.name || declaration.parameters.length !== args.length
		|| declaration.parameters.some((p, i) => p.name !== e.parameters[i].name))
		throw new TypeError("Rust task signature differs from the public declaration: " + e.declaration);
	const lines = editorOverview(options.api, declaration, args);
	// Replace the host-export model's stock summary with specific instructions.
	// A reviewed author's own summary and details always come through.
	if(declaration.documentation.summary === hostExportSummary(e)) lines.shift();
	if(lines.length) lines.push("");
	if(e.delivery === "iterator") lines.push("Call next() to read one item. Use close() or drop the cursor to stop early.");
	if(e.delivery === "async-iterator") lines.push("Use next().await to request one item. Use close() or drop the stream to stop early.");
	if(e.stepError || e.stepIO) lines.push("A failed pull returns one error, then the sequence ends.");
	if(e.delivery === "task")
	{
		lines.push("Await the task on the main thread. Use cancel() or drop the task to stop waiting.");
		if(retainedTask(e))
		{
			lines.push("Callbacks run on the main thread. The task releases them on completion or cancellation."
				, "If Lean fails to start the work, you receive the error on await.");
			for(const slot of options.onceByDeclaration?.get(e.declaration) ?? [])
				lines.push("Lean can call " + args[slot] + " at most once per task, even if that call fails.");
		}
		else if(e.effect === "IO" || e.effect === "EIO")
			lines.push("If Lean fails to start the task, the call returns an error before you can await it.");
		if(e.taskIO) lines.push("If the running task reports an IO error, awaiting it returns Fault::TaskIo inside Error::Boundary.");
	}
	else if(!e.delivery)
	{
		lines.push("Call this function on the main thread. It finishes before returning, so there is no future to await.");
		const error = options.hostObjects ? "HostCallError" : options.synchronousIO ? "CallError" : null;
		if(e.effect === "EIO") lines.push((error ? error + "::Declared" : "Error::Start") + " contains the error value that Lean threw.");
		if(e.effect === "IO") lines.push((error ? error + "::Io" : "Fault::Io") + " contains the Lean error message.");
	}
	if(e.result.constructor === "result") lines.push("Lean returns Except as a nested Result. An inner Err is data, not a failure of the call.");
	for(const [i, p] of e.parameters.entries())
		if(p.type.kind === "named") lines.push("This call borrows " + args[i] + ". You keep the handle.");
	if(options.hostObjects)
	{
		if(e.delivery) lines.push("Keep the binding open until you finish. Closing it cancels outstanding work.");
		if(e.result.kind === "named") lines.push("Keep the returned HostRef to keep the object and any parent it borrows from alive.");
		if(e.result.kind === "io-closure") lines.push("Call the returned function on the binding thread. Closing the binding also closes the function.");
	}
	else if(e.result.kind === "named") lines.push("Use try_clone() for another handle to the same object. Close or drop each handle separately.");
	if(lines.length && lines.at(-1)) lines.push("");
	lines.push("Lean: " + e.declaration + ".");
	return lines.map(rustDoc).join("\n");
};

/**
 * Generate from authenticated entries and the verified native library inventory.
 *
 * @param options - Native symbol prefix, checked entries, resource identities and compiled evidence.
 */
export const generateRustTaskSources = async options => {
	const { prefix, entries, resources = [], evidence } = options;
	const synchronous = options.synchronousIO === true, errorType = synchronous ? "CallError" : "Error";
	if(options.onceByDeclaration?.size && (!Number.isSafeInteger(options.onceStatus) || options.onceStatus<=0))
		throw new TypeError("Rust one-call callbacks require the compiled admission status");
	const cursors = entries.some(e => e.delivery === "iterator");
	if(cursors && !synchronous || synchronous && (entries.some(e => (e.delivery && e.delivery !== "iterator") || e.taskIO) || !(cursors || entries.some(e => ["IO", "EIO", "BaseIO"].includes(e.effect)))))
		throw new TypeError("Invalid standalone Rust IO delivery contract");
	if(!/^lbc_[a-z0-9_]+$/u.test(prefix) || evidence?.library !== "lib" + prefix + ".so"
		|| !/^[a-f0-9]{64}$/u.test(evidence.runtimeIdentity) || !/^[a-f0-9]{64}$/u.test(evidence.libraries?.[evidence.library]))
		throw new TypeError("Rust task generation requires its checked native adapter identity");
	const ffi = new Map(), models = new Map(), raw = [], funcs = [], pub = [];
	const names = new Set(["native", "abi", "Task", "Items", "Stream", "Error", "Fault", "BigInt", "BigUint", "CallbackTask", "CallbackTaskError", "CallbackError", "RetainedCallback", ...synchronous ? ["CallError"] : []]);
	if(cursors) names.add("Cursor");
	const rs = taskResourceTypes(resources), c = cTaskValues(prefix, false, rs);
	const sym = (name, args, out = "i32") => {
		const sig = 'unsafe extern "C" fn(' + args.join(",") + ")->" + out;
		const prev = ffi.get(name);
		if(prev && prev.sig !== sig) throw new TypeError("Inconsistent Rust FFI signature: " + name);
		if(!prev) ffi.set(name, { field: "f" + ffi.size, sig });
		return ffi.get(name).field;
	};
	const bufFree = sym(prefix + "_buffer_dispose", ["*mut Buffer"], "()");
	for(const r of rs)
	{
		if(names.has(r.name) || ["Option", "Result", "String", "Vec", "Infallible", "Resource"].includes(r.name)) throw new TypeError("Rust resource type collides: " + r.name);
		names.add(r.name);
		pub.push(`pub type ${ident(r.name)} = lean_bridge_task_runtime::Resource<${r.hash.match(/.{16}/gu).map(v => "0x" + v).join(",")}>;`);
		const base = prefix + "_resource_" + r.slug;
		r.ops = [sym(base + "_retain", ["abi::Lease", "*mut abi::Lease"]), sym(base + "_same", ["abi::Lease", "abi::Lease", "*mut bool"]), sym(base + "_release", ["*mut abi::Lease"])];
	}
	const shape = t => {
		const key = JSON.stringify(t); if(models.has(key)) return models.get(key);
		const cc = c.codec(t), n = t.name;
		let v;
		const res = rs.find(r => t.kind === "named" && r.id === t.id);
		if(res)
		{
			const [keep, eq, drop] = res.ops;
			v = { host: ident(res.name), input: "&" + ident(res.name)
				, raw: "abi::Lease", clear: `Clear::Status(a.${drop})`
				, prepare: x => ["", `unsafe{abi::borrow(${x})?}`]
				, decode: x => `Ok(unsafe{abi::attach(std::mem::take(${x}), abi::Ops{retain:a.${keep},same:a.${eq},release:a.${drop}})})` };
		} else if(t.kind === "primitive" && Object.hasOwn(widths, n))
		{
			const [host, type] = widths[n];
			v = { host, raw: type
				, prepare: x => ["", n === "unit" ? "0" : n === "char" ? x + " as u32" : x]
				, decode: x => n === "unit" ? `if *${x}==0{Ok(())}else{Err(Fault::Protocol)}` : n === "char" ? `char::from_u32(*${x}).ok_or(Fault::Protocol)` : `Ok(*${x})` };
		} else if(t.kind === "primitive" && ["bytes", "string"].includes(n))
		{
			const str = n === "string";
			v = { host: str ? "String" : "Vec<u8>"
				, input: str ? "&str" : "&[u8]", raw: "Buffer", arg: "View"
				, clear: `Clear::Void(a.${bufFree})`
				, prepare: x => ["", "view(" + x + (str ? ".as_bytes()" : "") + ")"]
				, decode: x => (str ? "text" : "bytes") + "(" + x + ")" };
		} else if(t.kind === "primitive" && ["nat", "int"].includes(n))
		{
			const signed = n === "int", type = signed ? "BigInt" : "BigUint";
			const drop = sym(prefix + "_integer_dispose", ["*mut Words"], "()");
			v = { host: type, input: "&" + type, raw: "Words", arg: "WordView"
				, clear: `Clear::Void(a.${drop})`
				, prepare: x => [`if ${x}.bits()>LIMIT as u64*8{return Err(Fault::Limit.into());} let words_${x}=${x}${signed ? ".magnitude()" : ""}.to_u64_digits();`, `WordView{words:words_${x}.as_ptr(),len:words_${x}.len(),negative:${signed ? x + ".sign()==num_bigint::Sign::Minus" : "false"}}`]
				, decode: x => signed ? `magnitude(${x}).map(|m|BigInt::from_biguint(if ${x}.negative {num_bigint::Sign::Minus}else{num_bigint::Sign::Plus},m))` : `if ${x}.negative{Err(Fault::Protocol)}else{magnitude(${x})}` };
		} else if(t.kind === "apply" && t.constructor === "result")
		{
			const [ok, err] = t.arguments.map(shape), type = "R" + models.size;
			raw.push(`#[derive(Clone,Copy)] #[repr(C)] union ${type}U {ok:${ok.raw},err:${err.raw}}
#[derive(Clone,Copy)] #[repr(C)] struct ${type} {ok:bool,payload:${type}U}`);
			v = { host: `Result<${ok.host},${err.host}>`, raw: type
				, clear: cc.dispose ? `Clear::Void(a.${sym(cc.dispose, ["*mut " + type], "()")})` : "Clear::None"
				, decode: x => `if ${x}.ok { ${ok.read}(a,unsafe{&mut ${x}.payload.ok}).map(Ok) } else { ${err.read}(a,unsafe{&mut ${x}.payload.err}).map(Err) }` };
		} else throw new TypeError("Unsupported compiler-authenticated Rust task carrier " + key);
		v.clear ??= "Clear::None"; v.input ??= v.host; v.arg ??= v.raw;
		v.read = "read" + models.size;
		funcs.push(`fn ${v.read}(a:&Api,v:&mut ${v.raw})->Result<${v.host},Fault>{${v.decode("v")}}`);
		models.set(key, v); return v;
	};
	const guard = (v, name) => `let mut ${name}:Guard<${v.raw}>=unsafe{Guard::zero(${v.clear})};`;
	const declarations = new Map(options.api?.declarations.map(d => [d.source.declaration, d]));
	for(const [i, e] of entries.entries())
	{
		const docs = options.api && rustEntryDocs(options, declarations.get(e.declaration), e);
		if(retainedTask(e))
		{
			const name = ident(e.name);
			if(names.has(name)) throw new TypeError("Rust export name collides: " + name);
			names.add(name);
			const onceStatus=options.onceByDeclaration?.has(e.declaration)?options.onceStatus:undefined;
			rustRetainedEntry({ e, i, name, prefix, ident, shape, guard, sym, bufFree, pub, funcs, onceStatus, docs }); continue;
		}
		// Match the C generator's traversal (including nested Except) so aggregate
		// disposers and their ABI layouts agree with the compiled component.
		const args = e.parameters.map(x => shape(x.type)), value = shape(e.result);
		const error = e.effect === "EIO" ? shape(e.error) : null, step = e.stepError ? shape(e.stepError) : null;
		const direct = e.delivery === "iterator", handle = Boolean(e.delivery), stream = e.delivery === "async-iterator", io = e.effect === "IO", base = prefix + "_" + e.name;
		if(!["task", "iterator", "async-iterator", undefined].includes(e.delivery)) throw new TypeError("Unsupported Rust delivery");
		const stepType = step?.host ?? "std::convert::Infallible";
		const out = direct ? `Cursor<${value.host},${stepType}>` : handle ? stream ? `Items<${value.host},${stepType}>` : `Task<${value.host}>` : value.host;
		const returnType = `Result<${out},${errorType}${error ? "<" + error.host + ">" : ""}>`;
		const fn = ident(e.name);
		if(names.has(fn)) throw new TypeError("Rust export name collides: " + fn); names.add(fn);
		const argNames = e.parameters.map(p => ident(p.name));
		if(new Set(argNames).size !== argNames.length) throw new TypeError("Colliding Rust parameter names");
		pub.push(`${docs ?? `/// Lean declaration: \`${e.declaration}\`.`}\npub fn ${fn}(${args.map((x, j) => argNames[j] + ":" + x.input).join(",")})->${returnType}{native::call${i}(${argNames.join(",")})}`);
		const start = sym(base + (direct ? "_open" : handle ? "_start" : "_call"), [...args.map(x => x.arg), "*mut " + (handle ? "Handle" : value.raw), ...error ? ["*mut " + error.raw] : io ? ["*mut Buffer"] : []]);
		const prepared = args.map((v, j) => v.prepare("v" + j));
		const call = `let s=unsafe{(a.${start})(${[...prepared.map(p => p[1]), handle ? "&mut h" : "&mut out.v", ...error || io ? ["&mut err.v"] : []].join(",")})};`;
		let success;
		if(direct)
		{
			const release = sym(base + "_close", ["*mut Handle"]);
			const next = sym(base + "_next", ["*mut Handle", "*mut " + value.raw, ...step ? ["*mut " + step.raw] : [], ...e.stepIO ? ["*mut Buffer"] : []]);
			funcs.push(`fn next${i}(a:&Api,h:&mut Handle)->Result<Option<${value.host}>,CallError<${stepType}>> {
    ${guard(value, "out")} ${step ? guard(step, "err") : ""}
    ${e.stepIO ? `let mut msg:Guard<Buffer>=unsafe{Guard::zero(Clear::Void(a.${bufFree}))};` : ""}
    let s=unsafe{(a.${next})(h,&mut out.v${step ? ",&mut err.v" : ""}${e.stepIO ? ",&mut msg.v" : ""})};
    if s==2 {return Ok(None);}
    ${step ? `if s==3 {return Err(CallError::Declared{declaration:${quote(e.protocol.next)},payload:${step.read}(a,&mut err.v)?});}` : ""}
    ${e.stepIO ? `if s==4 {return Err(CallError::Io{declaration:${quote(e.protocol.next)},message:text(&msg.v)?});}` : ""}
    abi::status(s)?; Ok(Some(${value.read}(a,&mut out.v)?))
}`);
			success = `Ok(Cursor::new(a,h,next${i},a.${release}))`;
		}
		else if(handle)
		{
			const pull = stream && sym(base + "_pull", ["Handle"]);
			const poll = sym(base + "_poll", ["Handle", "*mut i32"]), close = sym(base + "_close", ["*mut Handle"]);
			const take = sym(base + "_take", ["*mut Handle", "*mut " + value.raw, ...step ? ["*mut " + step.raw] : [], ...e.taskIO ? ["*mut Buffer"] : []]);
			funcs.push(`fn take${i}(a:&Api,h:&mut Handle,_:&[CallbackError])->Result<Option<${value.host}>,Error<${step?.host ?? "Infallible"}>> {
    ${guard(value, "out")} ${step ? guard(step, "err") : ""}
    ${e.taskIO ? `let mut msg:Guard<Buffer>=unsafe{Guard::zero(Clear::Void(a.${bufFree}))};` : ""}
    let s=unsafe{(a.${take})(h,&mut out.v${step ? ",&mut err.v" : ""}${e.taskIO ? ",&mut msg.v" : ""})};
    ${e.taskIO ? `if s==4{return Err(Fault::TaskIo{declaration:${quote(e.declaration)},message:text(&msg.v)?}.into());}` : ""}
    ${step ? `if s==3{return Err(Error::Step(${step.read}(a,&mut err.v)?));}` : ""}
    ${stream ? "if s==2{return Ok(None);}" : ""} abi::status(s)?; Ok(Some(${value.read}(a,&mut out.v)?))
}`);
			success = `Ok(${stream ? "Items" : "Task"}::from_source(Channel{api:a,h,poll:a.${poll},close:a.${close},pull:${pull ? "Some(a." + pull + ")" : "None"},take:take${i},callbacks:None}))`;
		} else success = `Ok(${value.read}(a,&mut out.v)?)`;
		funcs.push(`pub(super) fn call${i}(${args.map((x, j) => "v" + j + ":" + x.input).join(",")})->${returnType} {
    let a=runtime()?; ${prepared.map(p => p[0]).join("\n")} ${handle ? "let mut h=Handle::default();" : guard(value, "out")}
    ${error ? guard(error, "err") : io ? `let mut err:Guard<Buffer>=unsafe{Guard::zero(Clear::Void(a.${bufFree}))};` : ""} ${call}
    ${error ? `if s==3{let payload=${error.read}(a,&mut err.v)?;return Err(${synchronous ? `CallError::Declared{declaration:${quote(e.declaration)},payload}` : "Error::Start(payload)"});}` : ""}
    ${io ? `if s==4{return Err(Fault::Io{declaration:${quote(e.declaration)},message:text(&err.v)?}.into());}` : ""}
    abi::status(s)?; ${success}
}`);
	}
	const driver = await readFile(new URL("./task-native.rs", import.meta.url), "utf8");
	const delivery = cursors ? await readFile(new URL("./sync-iterator.rs", import.meta.url), "utf8") : synchronous ? "" : await readFile(new URL("./task-channel.rs", import.meta.url), "utf8");
	if(cursors) pub.unshift("pub use native::Cursor;");
	const fields = [...ffi.values()].map(x => x.field + ":" + x.sig);
	const loads = [...ffi].map(([n, x]) => `${x.field}:sym!(${quote(n)},${x.sig})`);
	return { "src/lib.rs": `//! Generated bindings to compiled Lean. All native calls belong on the process main thread.\npub use lean_bridge_task_runtime::{${synchronous ? "CallError,Fault" : "Task,Items,Error,Fault,Stream,CallbackTask,CallbackTaskError,CallbackError,RetainedCallback"}};\npub use num_bigint::{BigUint,BigInt};\nmod native;\n${pub.join("\n")}\n`
		, "src/native.rs": `#![allow(dead_code,unused_imports,unused_variables)]\n${driver.replace("/* GENERATED_DELIVERY */", delivery).replace("/* GENERATED_SYMBOLS */", loads.join(",\n"))}\nstruct Api{${fields.join(",\n")}}\n${raw.join("\n")}\n${funcs.join("\n")}\n`
		, "src/assets.rs": copiedRustAssets(evidence, { task: true }) };
};
