/**
 * Check a package's public type and function names against one host profile
 * before any generator runs, and say how that host spells each of them.
 *
 * Scope. The profiles are the 17 in research/vo2662/evidence/profiles.json.
 * Each one follows the name handling of the generator that profile names
 * under src/backends: the spelling it gives a type or a function, the words it
 * refuses, the names it generates beside each public name, and which names
 * share a namespace. Every native profile first passes the C layout, as the
 * generators do, so a C collision is a collision for all twelve of them.
 *
 * An entry carries only a kind, a name and a site. Fields, constructors,
 * parameters, the component name and whether a type is an alias, a record or
 * a variant are not known here. Where a generated name depends on one of
 * those, the check reserves it for every type (for example the C `_tag` and
 * `_select` helpers, and the JavaScript validator of an array of the type).
 * That can refuse a set of names a generator would accept; it never accepts
 * one a generator refuses for a reason visible in the entries.
 *
 * No generator limits the length of a name. The limits here are the hosts'
 * own: 251 characters for a Perl identifier, 241 for a JVM class whose
 * builder file must fit a 255-byte file name, and 255 elsewhere, the length
 * of one file name. Every native name also passes the C layout at 255.
 *
 * Out of scope: the closed-key binding map, overrides, the typed review
 * schema, package coordinates, and replaying the real generators.
 *
 * @file
 */

const words = text => new Set(text.split(" "));

// Copied from the generators named beside each list. The test compares every
// list with its source file, so a change there fails until it is copied here.
// src/backends/c/generate.mjs, cKeywords
const cKeywords = words("alignas alignof and and_eq asm atomic_cancel atomic_commit atomic_noexcept auto bitand bitor bool break case catch char char8_t char16_t char32_t class compl concept const consteval constexpr constinit const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while xor xor_eq restrict _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert _Thread_local");
// src/backends/rust/copied-graph-values.mjs, keywords and reserved
const rustKeywords = words("as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while abstract become box do final gen macro override priv typeof unsized virtual yield try union");
const rustReserved = words("std num_bigint __runtime Error Result Ok Err Vec String BigUint BigInt Sign Option Some None Box Drop Copy Clone Send Sync Default GraphError GraphBudget GraphScope GraphOwner GraphOutput GraphLifecycle bool u8 u16 u32 u64 u128 i8 i16 i32 i64 i128 f32 f64 str usize isize char");
// src/backends/python/copied-graph-values.mjs, reserved
const pythonReserved = words("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case type list tuple str bytes bytearray int float bool object dict set frozenset len range super property staticmethod classmethod isinstance getattr setattr dataclass abs ord chr sum min max enumerate callable BaseException Exception RuntimeError TypeError ValueError MemoryError ImportError LeanBridgeError LeanClosure Some Option Ok Err Result invoke dispatch handle token");
// src/backends/ruby/copied-graph-values.mjs, reservedConstants and reservedMembers
const rubyConstants = words("Native GraphValues Unit UNIT LeanBridgeError LeanClosure Some Ok Err Object BasicObject String Array Integer Float Fiddle Gem File Digest Thread Mutex Ractor Encoding RangeError TypeError StandardError Exception Kernel Struct Module Class Scope Lease Monitor Process ObjectSpace ArgumentError LocalJumpError EncodingError NoMemoryError LoadError NativeCopiedRuntimeV1 NativeResourceLeaseV1 RUBY_ENGINE RUBY_VERSION RUBY_PLATFORM");
const rubyMembers = words("nil true false self super class module def end begin rescue ensure return yield alias and or not if unless while until case when then else elsif for in do break next redo retry undef defined initialize initialize_copy new send public_send method_missing object_id freeze frozen hash eql equal dup clone tap inspect to_s respond_to const_get const_set module_function private_constant deconstruct deconstruct_keys raise");
// src/backends/perl/copied-graph-values.mjs, reserved
const perlReserved = words("new DESTROY CLONE CLONE_SKIP can isa DOES VERSION import unimport AUTOLOAD BEGIN UNITCHECK CHECK INIT END");
// src/backends/php/copied-names.mjs, keywords and the rest of reservedPhpNames
const phpKeywords = words("__halt_compiler abstract and array as bool break callable case catch class clone const continue declare default die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile enum eval exit extends false final finally float fn for foreach from function global goto if implements include include_once instanceof insteadof int interface isset iterable list match mixed namespace never new null object or parent print private protected public readonly require require_once resource return self static string switch throw trait true try unset use var void while xor yield");
const phpReserved = words("bigint biginteger bytes leanbridgeerror leanclosure withrecovery internal this globals dispatch invoke");
// src/backends/dotnet/copied-graph-values.mjs, reserved and members
const dotnetReserved = words("Api Unit Option Result LeanBridgeException LeanClosure Interop GraphValues IGraphValue GraphScope GraphBudget GraphOwner GraphOutput GraphLifecycle Scope Native Runtime NativeError Equals GetHashCode GetType ToString ReferenceEquals MemberwiseClone Clone EqualityContract PrintMembers Deconstruct");
const dotnetMembers = words("Equals GetHashCode GetType ToString ReferenceEquals MemberwiseClone Clone EqualityContract PrintMembers Deconstruct");
// src/backends/jvm/copied-graph-values.mjs, keywords, reserved and members
const jvmKeywords = words("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record sealed permits var yield");
const jvmReserved = words("Api Unit Option Result Pair Runtime NativeAssets Scope GraphValues GraphScope GraphBudget GraphOwner GraphOutput GraphLifecycle LeanBridgeException Object Class String StringBuilder System Record Throwable Error Exception RuntimeException IllegalArgumentException IllegalStateException NullPointerException IndexOutOfBoundsException Boolean Byte Short Integer Long Float Double Character Builder");
const jvmMembers = words("equals hashCode toString getClass clone finalize notify notifyAll wait bridgeField builder java");
// src/backends/wit/copied-model.mjs, reserved
const witKeywords = words("as async bool borrow char constructor enum export f32 f64 flags from func future import include interface list option own package record resource result s8 s16 s32 s64 static stream string tuple type u8 u16 u32 u64 use variant with world");

// The generators hold these words inside larger lists. They are the words of
// the language itself, so a refusal can say `keyword` and not `reserved-name`.
const pythonKeywords = words("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case type");
const rubyKeywords = words("nil true false self super class module def end begin rescue ensure return yield alias and or not if unless while until case when then else elsif for in do break next redo retry undef defined");
// A function in a strict ES module cannot take one of these names.
const javascriptKeywords = words("arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof var void while with yield");
// TypeScript refuses a declared type with one of these names.
const typescriptTypes = words("any bigint boolean never null number object string symbol undefined unknown void");
// src/backends/javascript/generate.mjs: bindings of the generated module, and
// the validators it emits beside `assert<Type>` for every named type.
const javascriptBindings = words("runtime validate translateDeclaredError withRecovery");
const javascriptValidators = words("assertBigInt assertBool assertBytes assertChar assertFin assertFloat32 assertFloat64 assertInt assertInt16 assertInt32 assertInt64 assertInt8 assertIsize assertNat assertNestedFin assertNumber assertString assertUint16 assertUint32 assertUint64 assertUint8 assertUnit assertUsize");

/** The lists above by source, for the test that compares them with the generators. */
export const hostNameTables = Object.freeze({
	"c.keywords": cKeywords
	, "rust.keywords": rustKeywords
	, "rust.reserved": rustReserved
	, "python.reserved": pythonReserved
	, "ruby.constants": rubyConstants
	, "ruby.members": rubyMembers
	, "perl.reserved": perlReserved
	, "php.keywords": phpKeywords
	, "php.reserved": phpReserved
	, "dotnet.reserved": dotnetReserved
	, "dotnet.members": dotnetMembers
	, "jvm.keywords": jvmKeywords
	, "jvm.reserved": jvmReserved
	, "jvm.members": jvmMembers
	, "wit.reserved": witKeywords
	, "javascript.validators": javascriptValidators
});

const identifier = /^[A-Za-z][A-Za-z0-9_]*$/u;
const lowerIdentifier = /^[a-z][a-z0-9_]*$/u;
// src/binding-ir/contract.mjs, NAME
const bindingName = /^[A-Za-z_][A-Za-z0-9_]*$/u;

const capital = part => part[0].toUpperCase() + part.slice(1);
// src/backends/c/generate.mjs, snake
const snake = value => value
	.replace(/([a-z0-9])([A-Z])/gu, "$1_$2")
	.replace(/[^A-Za-z0-9]+/gu, "_")
	.replace(/^_+|_+$/gu, "")
	.toLowerCase();
// src/backends/dotnet and jvm copied-graph-values.mjs, pascal and camel
const pascal = value => value.split(/[^A-Za-z0-9]+/u).filter(Boolean).map(capital).join("");
const camel = value => {
	const name = pascal(value);
	return name && name[0].toLowerCase() + name.slice(1);
};
// src/backends/ruby/copied-graph-values.mjs, constant
const rubyConstant = value => value.split("_").filter(Boolean).map(capital).join("") + (value.match(/_+$/u)?.[0] ?? "");
// src/backends/perl/naming.mjs, perlExportName
const perlExport = value => value.replace(/([a-z0-9])([A-Z])/gu, "$1_$2").toLowerCase();
// src/backends/wit/copied-model.mjs, kebab
const kebab = value => value.replace(/([a-z0-9])([A-Z])/gu, "$1-$2").replaceAll("_", "-").toLowerCase();
// src/backends/php/copied-names.mjs, phpClassName
const phpEscape = value => phpKeywords.has(value.toLowerCase()) ? `${value}_` : value;

/**
 * Judge one spelled name by itself. The answer is null, or the error code and
 * the reserved word or rule that refused the name.
 *
 * @param layer - Rule set, used to label the word or rule.
 * @param symbol - Host spelling to judge.
 * @param rules - Pattern, word lists, generated-name shapes and length limit.
 */
const judge = (layer, symbol, rules) => {
	const { pattern, shape = "identifier", plain = false, keywords, reserved, allowed, generated = [], max = 255, folded = false } = rules;
	const probe = folded ? symbol.toLowerCase() : symbol;
	if(pattern && !pattern.test(symbol)) return ["invalid-name", `rule:${layer}:${shape}`];
	if(plain && symbol.includes("__")) return ["invalid-name", `rule:${layer}:no-double-underscore`];
	if(!allowed?.has(probe))
	{
		if(keywords?.has(probe)) return ["keyword", `keyword:${layer}:${probe}`];
		if(reserved?.has(probe)) return ["reserved-name", `reserved:${layer}:${probe}`];
	}
	for(const [id, form] of generated) if(form.test(symbol)) return ["reserved-name", `rule:${layer}:${id}`];
	if(symbol.length > max) return ["name-too-long", `rule:${layer}:max-length-${max}`];
	return null;
};

// One name in one namespace of one layer. `role` is `main` for the name the
// author chose and `helper` for a name the generator adds beside it.
const claim = (space, symbol, role = "main", folded = false) =>
	({ space, symbol, key: folded ? symbol.toLowerCase() : symbol, role });

// The C runtime names every native layout reserves, then those the C and C++
// package adds. src/backends/c/copied-graph-layout.mjs and graph-package.mjs.
const layoutReserved = words("status error error_code initialize runtime runtime_v1");
const packageReserved = words("graph_finish graph_ready graph_retire graph_initialize graph_error graph_finish_with_message");

// The C layout every native generator compiles first. Functions and types
// share one symbol table, written here without the package prefix. A package
// adds function names it keeps for itself, helper suffixes beside each type,
// and for C a `gmp_` entry point beside each function.
const cLayout = ({ reserved, suffixes, gmp }) => (kind, name) => {
	const member = snake(name);
	const rules = { pattern: lowerIdentifier, plain: true, keywords: cKeywords };
	if(kind === "function")
		return {
			symbol: member
			, refusal: judge("c", member, { ...rules, reserved })
			, claims: [claim("symbol", member), ...gmp ? [claim("symbol", `gmp_${member}`, "helper")] : []]
		};
	const symbol = `${member}_t`;
	return {
		symbol
		, refusal: identifier.test(name) ? judge("c", member, rules) : ["invalid-name", "rule:c:nominal-name"]
		, claims: [claim("symbol", symbol), ...suffixes.map(suffix => claim("symbol", `${symbol}_${suffix}`, "helper"))]
	};
};
const nativeLayout = cLayout({ reserved: layoutReserved, suffixes: ["init", "clear", "tag"], gmp: false });
const cppLayout = cLayout({
	reserved: new Set([...layoutReserved, ...packageReserved])
	, suffixes: ["init", "clear", "tag"]
	, gmp: false
});
const cPackage = cLayout({
	reserved: new Set([...layoutReserved, ...packageReserved, "gmp_initialize"])
	, suffixes: ["init", "clear", "tag", "copy", "dispose", "destroy_inline", "select"]
	, gmp: true
});

// A host layer where types and functions share one namespace and a function
// takes its C spelling. Rust, C++ and Python work this way.
const sharedItems = (layer, rules) => (kind, name) => {
	const symbol = kind === "function" ? snake(name) : name;
	return {
		symbol
		, refusal: judge(layer, symbol, { pattern: identifier, plain: true, ...rules })
		, claims: [claim("item", symbol)]
	};
};
// Container types take the first 20 hex digits of a digest as their name.
const container = ["generated-container", /^Graph[0-9a-f]{20}$/u];

const rust = sharedItems("rust", {
	keywords: rustKeywords
	, reserved: rustReserved
	, generated: [container, ["generated-graph-item", /^Graph(?:Raw\d+|Union\d+|Case\d+_\d+)$/u]]
});
const cpp = sharedItems("cpp", {
	keywords: cKeywords
	, reserved: words("Box Ok Err Result Nat Int Error detail std boost")
	, generated: [container]
});
const python = sharedItems("python", { keywords: pythonKeywords, reserved: pythonReserved });

// Ruby constants and module methods are separate namespaces.
const ruby = (kind, name) => {
	if(kind === "function")
	{
		const symbol = snake(name);
		return {
			symbol
			, refusal: judge("ruby", symbol, { keywords: rubyKeywords, reserved: rubyMembers, allowed: words("next inspect") })
			, claims: [claim("method", symbol)]
		};
	}
	const symbol = rubyConstant(name);
	return {
		symbol
		, refusal: judge("ruby", symbol, { pattern: /^[A-Z][A-Za-z0-9_]*$/u, shape: "constant", reserved: rubyConstants })
		, claims: [claim("constant", symbol)]
	};
};

// Perl spells an export from the leaf of its Lean declaration. The same rule
// is applied to the entry's name. Packages and subs are separate namespaces.
const perlSubs = new Set([...perlReserved, ..."true false close closed DESTROY CLONE CLONE_SKIP".split(" ")]);
const perl = (kind, name) => {
	if(kind === "function")
	{
		const symbol = perlExport(name);
		return {
			symbol
			, refusal: judge("perl", symbol, { pattern: lowerIdentifier, shape: "sub", reserved: perlSubs, max: 251 })
			, claims: [claim("sub", symbol)]
		};
	}
	return {
		symbol: name
		, refusal: judge("perl", name, { pattern: identifier, reserved: words("Some Ok Err Runtime"), max: 251 })
		, claims: [claim("package", name)]
	};
};

// PHP compares class and function names without case and keeps the two apart.
// A keyword gains one underscore instead of being refused.
const phpClasses = new Set([...phpKeywords, ...phpReserved, "some", "ok", "err"]);
const php = (kind, name) => {
	if(kind === "function")
	{
		const member = snake(name), symbol = phpEscape(member);
		return { symbol, escaped: symbol !== member, refusal: null, claims: [claim("function", symbol, "main", true)] };
	}
	const symbol = phpEscape(name);
	return {
		symbol
		, escaped: symbol !== name
		, refusal: judge("php", symbol, { pattern: identifier, reserved: phpClasses, folded: true })
		, claims: [claim("class", symbol, "main", true)]
	};
};

const dotnetMethods = new Set([...dotnetMembers, "Api"]);
const dotnet = (kind, name) => {
	if(kind === "function")
	{
		const symbol = pascal(snake(name));
		return {
			symbol
			, refusal: judge("dotnet", symbol, { reserved: dotnetMethods })
			, claims: [claim("method", symbol)]
		};
	}
	const symbol = pascal(name);
	return {
		symbol
		, refusal: judge("dotnet", symbol, {
			pattern: identifier
			, reserved: dotnetReserved
			, generated: [["generated-interop-type", /^(?:N|B|V|GraphRaw)\d+$/u]]
		})
		, claims: [claim("type", symbol)]
	};
};

// Kotlin sources quote every identifier and reuse the Java model, so the
// Kotlin profile has the Java names and no refusals of its own.
const jvm = (kind, name) => {
	if(kind === "function")
	{
		const symbol = camel(snake(name));
		return {
			symbol
			, refusal: judge("jvm", symbol, { keywords: jvmKeywords, reserved: jvmMembers })
			, claims: [claim("method", symbol)]
		};
	}
	const symbol = pascal(name);
	return {
		symbol
		, refusal: judge("jvm", symbol, { pattern: identifier, reserved: jvmReserved, max: 241 })
		, claims: [claim("class", symbol)]
	};
};

// WIT gives types and functions kebab-case labels in one namespace. The graph
// model publishes every source type as an alias, and the generator keeps a
// function's label by prefixing `alias-` to a type that would take it, as
// often as needed. src/backends/wit/copied-model.mjs, admitAlias. The new
// label is still a claim, so another name can meet it.
const witFunctions = new WeakMap();
const wit = (kind, name, items) => {
	let functions = witFunctions.get(items);
	if(functions === undefined)
	{
		functions = new Set(items.filter(item => item.kind === "function").map(item => kebab(item.name)));
		witFunctions.set(items, functions);
	}
	const label = kebab(name);
	let symbol = label;
	if(kind === "type") while(functions.has(symbol)) symbol = `alias-${symbol}`;
	return {
		symbol
		, escaped: symbol !== label
		, refusal: judge("wit", symbol, { pattern: /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u, shape: "label", keywords: witKeywords })
		, claims: [claim("label", symbol)]
	};
};

// The npm package exports functions by their own names and declares types in
// index.d.ts. A TypeScript type and a function may share a name. Each named
// type also gets a validator, and so does an array of it.
const javascriptTypeWords = new Set([...javascriptKeywords, ...typescriptTypes]);
const javascript = (kind, name) => {
	if(kind === "function")
		return {
			symbol: name
			, refusal: judge("javascript", name, { keywords: javascriptKeywords, reserved: javascriptBindings })
			, claims: [claim("value", name)]
		};
	const validator = `assert${name}`;
	return {
		symbol: name
		, refusal: judge("javascript", name, { keywords: javascriptTypeWords })
			?? (javascriptValidators.has(validator) ? ["reserved-name", `reserved:javascript:${validator}`] : null)
		, claims: [claim("type", name), claim("validator", validator), claim("validator", `assertArrayOf${name}`, "helper")]
	};
};

const profiles = new Map([
	["perl", [nativeLayout, perl]]
	, ["node-javascript", [javascript]]
	, ["node-typescript", [javascript]]
	, ["browser-javascript", [javascript]]
	, ["browser-react", [javascript]]
	, ["browser-worker", [javascript]]
	, ["php-native", [nativeLayout, php]]
	, ["php-wasm", [nativeLayout, php]]
	, ["dotnet", [nativeLayout, dotnet]]
	, ["java", [nativeLayout, jvm]]
	, ["kotlin", [nativeLayout, jvm]]
	, ["ruby", [nativeLayout, ruby]]
	, ["python", [nativeLayout, python]]
	, ["rust", [nativeLayout, rust]]
	, ["c", [cPackage]]
	, ["cpp", [cppLayout, cpp]]
	, ["wit-wasi", [nativeLayout, wit]]
]);

/** The profile IDs this module knows, in the order of profiles.json. */
export const hostProfiles = Object.freeze([...profiles.keys()]);

const fail = (code, path, otherPath, message) => {
	throw Object.assign(new Error(`${path}: ${message}`), { code, path, otherPath });
};

const quote = text => JSON.stringify(text.length > 64 ? `${text.slice(0, 61)}...` : text);

const order = (left, right) => left < right ? -1 : left > right ? 1 : 0;

/**
 * Check the main public names of one package for one host profile.
 *
 * Returns `[{ kind, name, site, symbol }]`, where `symbol` is the host's
 * spelling of the name without any package prefix, sorted by kind, then name,
 * then site, in UTF-16 code unit order. The result and any error are the same
 * for every order of `entries`.
 *
 * Throws an Error with `code`, `path` and `otherPath`.
 * - A name refused by itself: `path` is its site and `otherPath` names the
 *   word or rule, as `keyword:<layer>:<word>`, `reserved:<layer>:<name>` or
 *   `rule:<layer>:<rule>`. Codes: `invalid-name`, `keyword`, `reserved-name`
 *   and `name-too-long`.
 * - Two names that meet: `path` is the later site in the result order and
 *   `otherPath` the earlier. Codes: `duplicate-name` for equal names,
 *   `case-collision` for names equal without case, `escape-collision` when
 *   one spelling came from escaping a keyword, and `normalization-collision`
 *   for the rest.
 * - A name that meets a generated helper: code `helper-collision`, `path` is
 *   the site of the chosen name and `otherPath` the site the helper comes
 *   from.
 * - Malformed input: `unknown-profile`, `invalid-entries`, `invalid-entry`
 *   and `duplicate-entry`, with a `rule:` in `otherPath`.
 *
 * @param profile - One of the 17 profile IDs.
 * @param entries - `{ kind: "type" | "function", name, site }` for each public name.
 */
export const checkHostNames = (profile, entries) => {
	const layers = typeof profile === "string" ? profiles.get(profile) : undefined;
	if(layers === undefined) fail("unknown-profile", "profile", "rule:known-profile", "expected one of the 17 host profiles");
	if(!Array.isArray(entries)) fail("invalid-entries", "entries", "rule:entry-list", "expected an array");
	const items = [];
	for(let i = 0; i < entries.length; i++)
	{
		const entry = entries[i], path = `entries[${i}]`;
		if(entry === null || typeof entry !== "object" || Array.isArray(entry))
			fail("invalid-entry", path, "rule:entry-shape", "expected an object");
		const { kind, name, site } = entry;
		if(kind !== "type" && kind !== "function")
			fail("invalid-entry", `${path}.kind`, "rule:entry-kind", "expected type or function");
		if(typeof site !== "string" || site === "")
			fail("invalid-entry", `${path}.site`, "rule:entry-site", "expected a non-empty string");
		if(typeof name !== "string") fail("invalid-entry", `${path}.name`, "rule:entry-name", "expected a string");
		items.push({ kind, name, site });
	}
	items.sort((left, right) => order(left.kind, right.kind) || order(left.name, right.name) || order(left.site, right.site));
	for(let i = 0; i < items.length; i++)
	{
		const item = items[i], earlier = items[i - 1];
		if(earlier && earlier.kind === item.kind && earlier.name === item.name && earlier.site === item.site)
			fail("duplicate-entry", item.site, item.site, `${item.kind} ${quote(item.name)} is listed twice at this site`);
		if(!bindingName.test(item.name))
			fail("invalid-name", item.site, "rule:binding-ir:name", `${item.kind} ${quote(item.name)} is not a Binding IR name`);
	}
	let plans = [];
	for(const layer of layers)
	{
		plans = items.map(item => layer(item.kind, item.name, items));
		for(let i = 0; i < items.length; i++)
		{
			const refusal = plans[i].refusal;
			if(refusal === null) continue;
			const [code, other] = refusal, item = items[i];
			fail(code, item.site, other, `${item.kind} ${quote(item.name)}, spelled ${quote(plans[i].symbol)}, is refused by ${other}`);
		}
		// Chosen names first, then generated helpers, so a helper is reported
		// against the name it meets and never the other way round.
		const queue = [];
		for(const role of ["main", "helper"])
			for(let i = 0; i < items.length; i++)
				for(const taken of plans[i].claims) if(taken.role === role) queue.push({ index: i, taken });
		const spaces = new Map();
		for(const { index, taken } of queue)
		{
			let space = spaces.get(taken.space);
			if(space === undefined) spaces.set(taken.space, space = new Map());
			const held = space.get(taken.key);
			if(held === undefined)
			{
				space.set(taken.key, { index, taken });
				continue;
			}
			if(held.index === index) continue;
			const first = items[held.index], second = items[index], symbol = quote(taken.symbol);
			if(taken.role === "helper")
			{
				const [chosen, origin] = held.taken.role === "main" ? [first, second] : [second, first];
				fail("helper-collision", chosen.site, origin.site, `${chosen.kind} ${quote(chosen.name)} meets ${symbol}, generated for ${origin.kind} ${quote(origin.name)}`);
			}
			const escaped = plans[held.index].escaped || plans[index].escaped;
			const code = first.name === second.name ? "duplicate-name"
				: first.name.toLowerCase() === second.name.toLowerCase() ? "case-collision"
					: escaped ? "escape-collision" : "normalization-collision";
			fail(code, second.site, first.site, `${second.kind} ${quote(second.name)} and ${first.kind} ${quote(first.name)} are both spelled ${symbol}`);
		}
	}
	return items.map((item, i) => ({ ...item, symbol: plans[i].symbol }));
};
