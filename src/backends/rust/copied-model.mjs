/**
 * Admit concrete copied Rust APIs from the shared native semantic model.
 *
 * @file
 */
import { compilePrimitiveCSurface } from "../c/primitive-surface.mjs";

export const reserved = new Set("dispatch invoke handle token __runtime std num_bigint sha2 as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final gen macro override priv typeof unsized virtual yield try union Error Result Ok Err Vec String BigUint BigInt Sign Option Some None Drop Copy Clone Send Sync Default".split(" "));
const scalars = { char: "char", unit: "()", bool: "bool", uint8: "u8", uint16: "u16", uint32: "u32", uint64: "u64", int8: "i8", int16: "i16", int32: "i32", int64: "i64", float32: "f32", float64: "f64", string: "String", bytes: "Vec<u8>", nat: "BigUint", int: "BigInt" };
const privateTypes = new Set("Native NativeError Scope Owner Output OnceLock AtomicU32 Ordering assets LeanClosure Lease CallGuard CallbackState CallbackFailure Box FnMut bool u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64 str usize isize char".split(" "));

/**
 * Validate canonical Cargo coordinates without silently renaming them.
 *
 * @param settings - Optional Cargo name and version.
 */
export const validateOrdinaryCargoSettings = (settings = {}) => {
	if(settings.name !== undefined && (settings.name.length > 64 || !/^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*$/.test(settings.name) || reserved.has(settings.name.replaceAll("-", "_")))) throw new TypeError("Cargo name must be a lowercase crate coordinate of at most 64 characters");
	if(settings.version !== undefined && (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(settings.version) || settings.version.length > 100 || settings.version.split("+")[0].split("-").slice(1).join("-").split(".").some(part => /^0\d+$/.test(part)))) throw new TypeError("Cargo version must be an exact canonical semantic version");
};

/**
 * Derive public value types and private C-compatible layouts.
 *
 * @param ir - Compiler-derived Binding IR.
 */
export const compileCopiedRustModel = ir => {
	const fail = (declaration, message) => {
		const source = declaration.source?.extensions?.["lean-lang.org/source-position"];
		throw Object.assign(new TypeError(`${source ? `${source.path}:${source.startLine}:${source.startColumn}: ` : ""}${declaration.id}: ${message}`), { code: "unsupported-rust-signature", details: { declaration: declaration.id, source: source ?? null } });
	};
	for(const declaration of ir.declarations)
		for(const [index, parameter] of declaration.parameters.entries())
			if(parameter.optional && declaration.parameters.slice(index + 1)
				.some(item => !item.optional))
				fail(declaration
					, `Rust defaulted parameter ${parameter.name} precedes a required positional parameter`);
	const surface = compilePrimitiveCSurface(ir, { callables: true, structuredCallables: true, compounds: true, lists: true, variants: true }), names = new Set(reserved);
	if(surface.callbacks.size) names.add("LeanClosure");
	for(const copy of surface.copies)
	{
		if(copy.record || copy.variant)
		{
			copy.publicName = (copy.record || copy.variant).name;
			if(names.has(copy.publicName) || privateTypes.has(copy.publicName) || /^(?:(?:T|B|V|Context)\d+|B\d+_\d+)$/.test(copy.publicName)) fail(ir.declarations[0], `Rust ${copy.variant ? "variant" : "record"} name collides: ${copy.publicName}`);
			names.add(copy.publicName);
			for(const field of copy.fields) if(reserved.has(field.name)) fail(ir.declarations[0], `Rust field is reserved: ${field.name}`);
		}
		if(copy.variant)
		{
			const branches = new Set();
			for(const branch of copy.cases)
			{
				const name = branch.name.split("_").map(part => part ? part[0].toUpperCase() + part.slice(1) : "_").join("");
				branch.publicName = reserved.has(name) ? `${name}_` : name;
				if(branches.has(branch.publicName)) fail(ir.declarations[0], `Rust constructor name collides: ${branch.publicName}`);
				branches.add(branch.publicName);
				const members = new Set();
				for(const field of branch.fields)
				{
					field.publicName = reserved.has(field.name) ? `${field.name}_` : field.name;
					if(members.has(field.publicName)) fail(ir.declarations[0], `Rust variant field name collides: ${field.publicName}`);
					members.add(field.publicName);
				}
			}
		}
		const children = copy.fields?.map(field => field.type.publicType).join(", ");
		copy.publicType = copy.record || copy.variant ? copy.publicName : ["host-null", "option"].includes(copy.compound) ? `Option<${children}>`
			: copy.compound === "result" ? `Result<${children}>` : copy.compound === "tuple" ? `(${children})`
				: copy.element ? `Vec<${copy.element.publicType}>` : scalars[copy.scalarName];
		copy.ctype = copy.aggregate ? `T${copy.index}` : copy.scalarName === "unit" ? "u8" : copy.scalarName === "char" ? "u32" : copy.publicType;
		copy.inputType = copy.scalarName === "string" ? "&str" : copy.scalarName === "bytes" ? "&[u8]" : copy.element ? `&[${copy.element.publicType}]` : copy.aggregate ? `&${copy.publicType}` : copy.publicType;
	}
	for(const alias of surface.aliases)
	{
		const name = alias.definition.name;
		if(names.has(name) || privateTypes.has(name) || /^(?:(?:T|B|V|Context)\d+|B\d+_\d+)$/.test(name)) fail(alias.definition, `Rust alias name collides: ${name}`);
		names.add(name);
	}
	const signatures = new Map();
	for(const [index, callback] of [...surface.callbacks.values()].entries())
	{
		callback.index = index;
		callback.parameters = callback.type.callable.parameters.map(site => surface.copy(site.type));
		callback.result = surface.copy(callback.type.callable.result.type);
		callback.signature = `fn(${callback.parameters.map(copy => copy.inputType).join(", ")}) -> ${callback.result.publicType}`;
		callback.publicType = `LeanClosure<${callback.signature}>`;
		callback.inputType = `impl FnMut(${callback.parameters.map(copy => copy.publicType).join(", ")}) -> Result<${callback.result.publicType}, Error>`;
		if(!signatures.has(callback.signature)) signatures.set(callback.signature, callback);
		callback.hostIndex = signatures.get(callback.signature).index;
	}
	for(const fn of surface.functions)
	{
		if(names.has(fn.field)) fail(fn.declaration, `Rust function name collides: ${fn.field}`);
		names.add(fn.field);
		for(const parameter of fn.parameters) if(reserved.has(parameter.name)) fail(fn.declaration, `Rust parameter is reserved: ${parameter.name}`);
	}
	return { ir, surface, closureSignatures: [...signatures.values()], hasBigints: surface.copies.some(copy => ["nat", "int"].includes(copy.scalarName)) };
};
