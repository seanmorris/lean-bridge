/** @file Adversarial checks for the M3 host name rules across all 17 profiles. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkHostNames, hostNameTables, hostProfiles } from "./host-names.mjs";

const type = (name, site = `type:${name}`) => ({ kind: "type", name, site });
const fn = (name, site = `function:${name}`) => ({ kind: "function", name, site });

const javascript = ["node-javascript", "node-typescript", "browser-javascript", "browser-react", "browser-worker"];
const native = hostProfiles.filter(profile => !javascript.includes(profile));
const only = (...profiles) => profiles;
const except = (...profiles) => hostProfiles.filter(profile => !profiles.includes(profile));

/**
 * Require one error with the expected code and both paths.
 *
 * @param run - Call expected to throw.
 * @param code - Expected `error.code`.
 * @param path - Expected `error.path`, which must also start the message.
 * @param otherPath - Expected `error.otherPath`.
 */
const rejects = (run, code, path, otherPath) => assert.throws(run, error => {
	assert.ok(error instanceof Error);
	assert.equal(error.code, code, error.message);
	assert.equal(error.path, path, error.message);
	assert.equal(error.otherPath, otherPath, error.message);
	assert.ok(error.message.startsWith(`${path}: `), error.message);
	return true;
});

const outcome = (profile, entries) => {
	try
	{ return { symbols: checkHostNames(profile, entries).map(item => item.symbol) }; }
	catch(error)
	{ return { code: error.code, path: error.path, otherPath: error.otherPath }; }
};

// A small fixed generator, so every run shuffles the same way.
const shuffler = seed => items => {
	const copy = [...items];
	for(let i = copy.length - 1; i > 0; i--)
	{
		seed = (seed * 1103515245 + 12345) % 2147483648;
		const j = seed % (i + 1);
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
};

const source = path => readFile(new URL(`../../../src/backends/${path}`, import.meta.url), "utf8");

test("the profiles are the 17 of the audit, in its order", async () => {
	const audit = JSON.parse(await readFile(new URL("../../vo2662/evidence/profiles.json", import.meta.url), "utf8"));
	assert.deepEqual(hostProfiles, audit.profiles.map(profile => profile.id));
	assert.equal(hostProfiles.length, 17);
	assert.equal(native.length, 12);
});

test("every profile spells a clean set of names its own way", () => {
	const entries = [type("TreeBox"), type("NatChain"), type("Outline"), fn("echoBox"), fn("quote"), fn("lookupEntries")];
	const functions = { snake: ["echo_box", "lookup_entries", "quote"], camel: ["echoBox", "lookupEntries", "quote"], pascal: ["EchoBox", "LookupEntries", "Quote"], kebab: ["echo-box", "lookup-entries", "quote"] };
	const types = { plain: ["NatChain", "Outline", "TreeBox"], c: ["nat_chain_t", "outline_t", "tree_box_t"], kebab: ["nat-chain", "outline", "tree-box"] };
	const expected = {
		perl: [functions.snake, types.plain]
		, "php-native": [functions.snake, types.plain]
		, "php-wasm": [functions.snake, types.plain]
		, dotnet: [functions.pascal, types.plain]
		, java: [functions.camel, types.plain]
		, kotlin: [functions.camel, types.plain]
		, ruby: [functions.snake, types.plain]
		, python: [functions.snake, types.plain]
		, rust: [functions.snake, types.plain]
		, c: [functions.snake, types.c]
		, cpp: [functions.snake, types.plain]
		, "wit-wasi": [functions.kebab, types.kebab]
	};
	for(const profile of javascript) expected[profile] = [functions.camel, types.plain];
	assert.deepEqual(Object.keys(expected).sort(), [...hostProfiles].sort());
	const shuffle = shuffler(20261230);
	for(const profile of hostProfiles)
	{
		const result = checkHostNames(profile, entries);
		// Functions sort before types, then by name.
		assert.deepEqual(result.map(item => item.name), ["echoBox", "lookupEntries", "quote", "NatChain", "Outline", "TreeBox"], profile);
		assert.deepEqual(result.map(item => item.symbol), expected[profile].flat(), profile);
		for(const item of result) assert.deepEqual(Object.keys(item), ["kind", "name", "site", "symbol"]);
		for(let round = 0; round < 20; round++) assert.deepEqual(checkHostNames(profile, shuffle(entries)), result, profile);
	}
});

test("Rust refuses the function box and accepts echoBox", () => {
	rejects(() => checkHostNames("rust", [type("TreeBox"), fn("box")]), "keyword", "function:box", "keyword:rust:box");
	assert.deepEqual(checkHostNames("rust", [type("TreeBox"), fn("echoBox")]), [
		{ kind: "function", name: "echoBox", site: "function:echoBox", symbol: "echo_box" }
		, { kind: "type", name: "TreeBox", site: "type:TreeBox", symbol: "TreeBox" }
	]);
	// Only Rust reserves the word.
	for(const profile of except("rust")) assert.equal(checkHostNames(profile, [type("TreeBox"), fn("box")]).length, 2, profile);
	// The Rust type Box is a different refusal: the generator's own pointer type.
	rejects(() => checkHostNames("rust", [type("Box")]), "reserved-name", "type:Box", "reserved:rust:Box");
});

test("names that C normalizes to one symbol collide on every native profile", () => {
	const pair = [type("TreeNode", "Alpha.TreeNode"), type("tree_node", "Beta.tree_node")];
	rejects(() => checkHostNames("c", pair), "normalization-collision", "Beta.tree_node", "Alpha.TreeNode");
	for(const profile of native)
		assert.deepEqual(outcome(profile, pair), { code: "normalization-collision", path: "Beta.tree_node", otherPath: "Alpha.TreeNode" }, profile);
	// JavaScript keeps both spellings.
	for(const profile of javascript) assert.deepEqual(outcome(profile, pair), { symbols: ["TreeNode", "tree_node"] }, profile);
	// Word boundaries matter: these two differ after normalization.
	assert.deepEqual(outcome("c", [type("HTTPServer"), type("HttpServer")]), { symbols: ["httpserver_t", "http_server_t"] });
	// A leading or trailing underscore disappears in a C function name.
	rejects(() => checkHostNames("c", [fn("quote"), fn("_quote_")]), "normalization-collision", "function:quote", "function:_quote_");
});

test("names that differ only by case collide where the host folds or recases them", () => {
	const recased = [type("TreeNode", "a"), type("treeNode", "b")];
	for(const profile of native) assert.deepEqual(outcome(profile, recased), { code: "case-collision", path: "b", otherPath: "a" }, profile);
	// These pass the C layout as tree_node_t and treenode_t. PHP folds class names.
	const folded = [type("TreeNode", "a"), type("Treenode", "b")];
	for(const profile of only("php-native", "php-wasm"))
		assert.deepEqual(outcome(profile, folded), { code: "case-collision", path: "b", otherPath: "a" }, profile);
	for(const profile of except("php-native", "php-wasm"))
		assert.equal(outcome(profile, folded).symbols?.length, 2, profile);
});

test("WIT prefixes a type that shares a function's label, and the new label can still collide", () => {
	// The real generator emits alias-nat-chain beside nat-chain, and so on.
	const real = ["NatChain", "Outline", "Tree", "TextChain"];
	const lower = name => name[0].toLowerCase() + name.slice(1);
	assert.deepEqual(checkHostNames("wit-wasi", [...real.map(name => type(name)), ...real.map(name => fn(lower(name)))]).map(item => item.symbol), [
		"nat-chain", "outline", "text-chain", "tree"
		, "alias-nat-chain", "alias-outline", "alias-text-chain", "alias-tree"
	]);
	// A type nobody shares a label with keeps it.
	assert.deepEqual(outcome("wit-wasi", [type("NatChain"), fn("quote")]), { symbols: ["quote", "nat-chain"] });
	// Another type already spelled like the prefixed label meets it. Both sites are reported.
	const taken = [type("NatChain", "chain"), fn("natChain", "function"), type("AliasNatChain", "other")];
	rejects(() => checkHostNames("wit-wasi", taken), "escape-collision", "chain", "other");
	// A function with the prefixed label moves the type one prefix further.
	assert.deepEqual(outcome("wit-wasi", [type("NatChain"), fn("natChain"), fn("aliasNatChain")])
		, { symbols: ["alias-nat-chain", "nat-chain", "alias-alias-nat-chain"] });
	// Two types, or two functions, with one label are still refused with both sites.
	rejects(() => checkHostNames("wit-wasi", [type("NatChain", "a"), type("nat_chain", "b"), fn("natChain", "f")]), "normalization-collision", "b", "a");
	rejects(() => checkHostNames("wit-wasi", [fn("natChain", "a"), fn("nat_chain", "b"), type("NatChain", "t")]), "normalization-collision", "b", "a");
	// The prefix cannot rescue a WIT keyword: the type's own label is refused first only if it stays unprefixed.
	rejects(() => checkHostNames("wit-wasi", [type("Record", "t")]), "keyword", "t", "keyword:wit:record");
	// No other profile renames: the same names are fine there too, with their own spellings.
	for(const profile of except("wit-wasi")) assert.equal(outcome(profile, [type("NatChain"), fn("natChain")]).symbols?.length, 2, profile);
});

test("equal names collide only inside one namespace", () => {
	rejects(() => checkHostNames("node-typescript", [fn("quote", "a"), fn("quote", "b")]), "duplicate-name", "b", "a");
	for(const profile of hostProfiles)
		assert.deepEqual(outcome(profile, [type("Tree", "second"), type("Tree", "first")]), { code: "duplicate-name", path: "second", otherPath: "first" }, profile);
	// A type and a function named alike: TypeScript, PHP, Ruby, Perl, .NET and the JVM keep them apart.
	const alike = [type("quote", "t"), fn("quote", "f")];
	// WIT shares one namespace too, but renames the type instead of refusing it.
	const shared = only("python", "rust", "cpp");
	for(const profile of shared) assert.deepEqual(outcome(profile, alike), { code: "duplicate-name", path: "t", otherPath: "f" }, profile);
	// Ruby cannot use a lowercase constant, so it recases the type and still keeps both.
	for(const profile of except(...shared)) assert.equal(outcome(profile, alike).symbols?.length, 2, profile);
	assert.deepEqual(outcome("wit-wasi", alike), { symbols: ["quote", "alias-quote"] });
});

test("a keyword escaped by PHP collides with the name that already has the escape", () => {
	// C sees for_each_t and foreach_t. PHP sees ForEach_ and foreach_, which it folds together.
	const pair = [type("ForEach", "a"), type("foreach_", "b")];
	for(const profile of only("php-native", "php-wasm"))
		assert.deepEqual(outcome(profile, pair), { code: "escape-collision", path: "b", otherPath: "a" }, profile);
	assert.deepEqual(outcome("python", pair), { symbols: ["ForEach", "foreach_"] });
	// Alone, a PHP keyword is escaped and accepted.
	assert.deepEqual(outcome("php-native", [type("List"), type("Array"), fn("print")]), { symbols: ["print_", "Array_", "List_"] });
});

test("a name that meets a generated helper reports the site the helper comes from", () => {
	// Every native layout generates <type>_t_init, _clear and _tag.
	for(const suffix of ["init", "clear", "tag"])
		for(const profile of native)
			assert.deepEqual(outcome(profile, [fn(`tree_t_${suffix}`, "f"), type("Tree", "t")]), { code: "helper-collision", path: "f", otherPath: "t" }, `${profile} ${suffix}`);
	// The camel-case spelling of the same function reaches the same C name.
	assert.deepEqual(outcome("java", [fn("treeT_Init", "f"), type("Tree", "t")]), { code: "helper-collision", path: "f", otherPath: "t" });
	// A function whose C name is the type's own symbol is a plain collision.
	rejects(() => checkHostNames("python", [fn("treeT", "f"), type("Tree", "t")]), "normalization-collision", "t", "f");
	// The C package adds four more helpers per type and a gmp_ entry point per function.
	for(const suffix of ["copy", "dispose", "destroy_inline", "select"])
	{
		const entries = [fn(`tree_t_${suffix}`, "f"), type("Tree", "t")];
		assert.deepEqual(outcome("c", entries), { code: "helper-collision", path: "f", otherPath: "t" }, suffix);
		for(const profile of except("c")) assert.equal(outcome(profile, entries).symbols?.length, 2, `${profile} ${suffix}`);
	}
	const entry = [fn("gmpQuote", "wrapper"), fn("quote", "plain")];
	assert.deepEqual(outcome("c", entry), { code: "helper-collision", path: "wrapper", otherPath: "plain" });
	for(const profile of except("c")) assert.equal(outcome(profile, entry).symbols?.length, 2, profile);
	// JavaScript validates an array of Tree with assertArrayOfTree.
	const arrays = [type("ArrayOfTree", "array"), type("Tree", "tree")];
	for(const profile of javascript) assert.deepEqual(outcome(profile, arrays), { code: "helper-collision", path: "array", otherPath: "tree" }, profile);
	for(const profile of native) assert.equal(outcome(profile, arrays).symbols?.length, 2, profile);
	// Without the other name, each of these is accepted everywhere.
	for(const profile of hostProfiles)
		for(const alone of [fn("tree_t_init"), fn("tree_t_select"), fn("gmpQuote"), type("ArrayOfTree")])
			assert.equal(outcome(profile, [alone]).symbols?.length, 1, `${profile} ${alone.name}`);
});

test("each host refuses its own keywords and reserved names with the word as the other path", () => {
	// Each word is refused by the listed profiles only and accepted by the other profiles.
	const cases = [
		// The C layout runs first on every native profile, with C and C++ keywords.
		[native, fn("typedef"), "keyword", "keyword:c:typedef"]
		, [native, type("Class"), "keyword", "keyword:c:class"]
		, [native, fn("status"), "reserved-name", "reserved:c:status"]
		, [native, fn("runtimeV1"), "reserved-name", "reserved:c:runtime_v1"]
		, [only("c", "cpp"), fn("graphReady"), "reserved-name", "reserved:c:graph_ready"]
		, [only("c", "cpp"), fn("graphFinishWithMessage"), "reserved-name", "reserved:c:graph_finish_with_message"]
		, [only("c"), fn("gmpInitialize"), "reserved-name", "reserved:c:gmp_initialize"]
		, [only("rust"), type("Self"), "keyword", "keyword:rust:Self"]
		, [only("rust"), fn("dyn"), "keyword", "keyword:rust:dyn"]
		, [only("rust"), type("BigUint"), "reserved-name", "reserved:rust:BigUint"]
		, [only("rust"), type("GraphUnion3"), "reserved-name", "rule:rust:generated-graph-item"]
		, [only("rust"), type("GraphCase1_2"), "reserved-name", "rule:rust:generated-graph-item"]
		, [only("cpp"), fn("detail"), "reserved-name", "reserved:cpp:detail"]
		, [only("cpp"), fn("boost"), "reserved-name", "reserved:cpp:boost"]
		, [only("python"), fn("lambda"), "keyword", "keyword:python:lambda"]
		, [only("python"), type("frozenset"), "reserved-name", "reserved:python:frozenset"]
		, [only("python"), type("dataclass"), "reserved-name", "reserved:python:dataclass"]
		, [only("ruby"), fn("rescue"), "keyword", "keyword:ruby:rescue"]
		, [only("ruby"), fn("freeze"), "reserved-name", "reserved:ruby:freeze"]
		, [only("ruby"), type("Monitor"), "reserved-name", "reserved:ruby:Monitor"]
		, [only("ruby"), type("mutex"), "reserved-name", "reserved:ruby:Mutex"]
		, [only("perl"), fn("unimport"), "reserved-name", "reserved:perl:unimport"]
		, [only("perl"), fn("closed"), "reserved-name", "reserved:perl:closed"]
		, [only("perl"), fn("isa"), "reserved-name", "reserved:perl:isa"]
		, [only("php-native", "php-wasm"), type("BigInteger"), "reserved-name", "reserved:php:biginteger"]
		, [only("php-native", "php-wasm"), type("GLOBALS"), "reserved-name", "reserved:php:globals"]
		, [only("dotnet"), fn("getHashCode"), "reserved-name", "reserved:dotnet:GetHashCode"]
		, [only("dotnet"), fn("api"), "reserved-name", "reserved:dotnet:Api"]
		, [only("dotnet"), type("Interop"), "reserved-name", "reserved:dotnet:Interop"]
		, [only("dotnet"), type("n12"), "reserved-name", "rule:dotnet:generated-interop-type"]
		, [only("java", "kotlin"), fn("synchronized"), "keyword", "keyword:jvm:synchronized"]
		, [only("java", "kotlin"), fn("hashCode"), "reserved-name", "reserved:jvm:hashCode"]
		, [only("java", "kotlin"), type("StringBuilder"), "reserved-name", "reserved:jvm:StringBuilder"]
		, [only("wit-wasi"), type("Variant"), "keyword", "keyword:wit:variant"]
		, [only("wit-wasi"), fn("borrow"), "keyword", "keyword:wit:borrow"]
		, [javascript, fn("debugger"), "keyword", "keyword:javascript:debugger"]
		, [javascript, fn("validate"), "reserved-name", "reserved:javascript:validate"]
		, [javascript, fn("withRecovery"), "reserved-name", "reserved:javascript:withRecovery"]
		, [javascript, type("unknown"), "keyword", "keyword:javascript:unknown"]
		, [javascript, type("Fin"), "reserved-name", "reserved:javascript:assertFin"]
		, [javascript, type("Number"), "reserved-name", "reserved:javascript:assertNumber"]
	];
	let refused = 0, accepted = 0;
	for(const [profiles, entry, code, otherPath] of cases)
		for(const profile of hostProfiles)
		{
			const result = outcome(profile, [entry]);
			if(!profiles.includes(profile))
			{
				assert.equal(result.symbols?.length, 1, `${profile} should accept ${entry.name}: ${JSON.stringify(result)}`);
				accepted++;
				continue;
			}
			assert.deepEqual(result, { code, path: entry.site, otherPath }, `${profile} ${entry.name}`);
			refused++;
		}
	assert.equal(refused + accepted, cases.length * 17);
	assert.ok(refused > 100 && accepted > 400, `${refused} refused, ${accepted} accepted`);
});

test("a word several hosts reserve is refused by each for its own reason", () => {
	const answers = (entry, expected) => {
		for(const profile of hostProfiles)
		{
			const result = outcome(profile, [entry]);
			const [code, otherPath] = expected[profile] ?? [];
			if(code) assert.deepEqual(result, { code, path: entry.site, otherPath }, `${profile} ${entry.name}`);
			else assert.equal(result.symbols?.length, 1, `${profile} should accept ${entry.name}: ${JSON.stringify(result)}`);
		}
	};
	const all = (profiles, answer) => Object.fromEntries(profiles.map(profile => [profile, answer]));
	// `default` is a keyword of C and of JavaScript.
	answers(fn("default"), { ...all(native, ["keyword", "keyword:c:default"]), ...all(javascript, ["keyword", "keyword:javascript:default"]) });
	// The C layout keeps `runtime`; so does the generated JavaScript module.
	answers(fn("runtime"), { ...all(native, ["reserved-name", "reserved:c:runtime"]), ...all(javascript, ["reserved-name", "reserved:javascript:runtime"]) });
	// Box is Rust's pointer type and the C++ generator's own.
	answers(type("Box"), { rust: ["reserved-name", "reserved:rust:Box"], cpp: ["reserved-name", "reserved:cpp:Box"] });
	answers(type("Runtime"), {
		perl: ["reserved-name", "reserved:perl:Runtime"]
		, dotnet: ["reserved-name", "reserved:dotnet:Runtime"]
		, java: ["reserved-name", "reserved:jvm:Runtime"]
		, kotlin: ["reserved-name", "reserved:jvm:Runtime"]
	});
	// A lowercase `string` is a TypeScript type, a WIT keyword, and String once Ruby or the JVM recases it.
	answers(type("string"), {
		...all(javascript, ["keyword", "keyword:javascript:string"])
		, ruby: ["reserved-name", "reserved:ruby:String"]
		, java: ["reserved-name", "reserved:jvm:String"]
		, kotlin: ["reserved-name", "reserved:jvm:String"]
		, "wit-wasi": ["keyword", "keyword:wit:string"]
	});
	// The container name both Rust and C++ generate from a digest.
	const container = type("Graph0123456789abcdef0123");
	answers(container, { rust: ["reserved-name", "rule:rust:generated-container"], cpp: ["reserved-name", "rule:cpp:generated-container"] });
	// Ruby lets a module method be called next or inspect.
	assert.deepEqual(outcome("ruby", [fn("next"), fn("inspect")]), { symbols: ["inspect", "next"] });
});

test("names a host cannot spell are refused with the rule that refused them", () => {
	const all = (profiles, rule) => Object.fromEntries(profiles.map(profile => [profile, rule]));
	const cases = [
		[type("9lives"), all(hostProfiles, "rule:binding-ir:name")]
		, [fn("with-dash"), all(hostProfiles, "rule:binding-ir:name")]
		, [fn("naïve"), all(hostProfiles, "rule:binding-ir:name")]
		, [type(""), all(hostProfiles, "rule:binding-ir:name")]
		, [type("_Hidden"), all(native, "rule:c:nominal-name")]
		, [fn("_"), all(native, "rule:c:identifier")]
		, [type("___"), all(native, "rule:c:nominal-name")]
		, [type("Tree_"), { "wit-wasi": "rule:wit:label" }]
		, [type("Tree__Box"), {
			python: "rule:python:no-double-underscore"
			, rust: "rule:rust:no-double-underscore"
			, cpp: "rule:cpp:no-double-underscore"
			, "wit-wasi": "rule:wit:label"
		}]
	];
	for(const [entry, rules] of cases)
		for(const profile of hostProfiles)
		{
			const result = outcome(profile, [entry]);
			if(rules[profile]) assert.deepEqual(result, { code: "invalid-name", path: entry.site, otherPath: rules[profile] }, `${profile} ${entry.name}`);
			else assert.equal(result.symbols?.length, 1, `${profile} should accept ${entry.name}: ${JSON.stringify(result)}`);
		}
	// Ruby recases a lowercase type into a constant, and joins its words.
	assert.deepEqual(outcome("ruby", [type("tree_box"), type("outline")]), { symbols: ["Outline", "TreeBox"] });
	// The same two spellings of one type meet in the C layout before Ruby sees them.
	assert.deepEqual(outcome("ruby", [type("tree_box", "a"), type("TreeBox", "b")]), { code: "normalization-collision", path: "a", otherPath: "b" });
});

test("each host's length limit applies to its own spelling", () => {
	const long = size => `T${"x".repeat(size - 1)}`;
	const cases = [
		["perl", type(long(251)), null]
		, ["perl", type(long(252)), "rule:perl:max-length-251"]
		, ["java", type(long(241)), null]
		, ["java", type(long(242)), "rule:jvm:max-length-241"]
		, ["kotlin", type(long(242)), "rule:jvm:max-length-241"]
		, ["python", type(long(255)), null]
		, ["python", type(long(256)), "rule:c:max-length-255"]
		, ["node-javascript", fn(long(255)), null]
		, ["node-javascript", fn(long(256)), "rule:javascript:max-length-255"]
		// The limit is on the host's spelling: 128 capitals become 255 characters in C.
		, ["c", fn(`a${"A".repeat(127)}`), null]
		, ["c", fn(`a${"A".repeat(128)}`), null]
		, ["c", fn(`a${"Ab".repeat(128)}`), "rule:c:max-length-255"]
	];
	for(const [profile, entry, otherPath] of cases)
	{
		const result = outcome(profile, [entry]);
		if(otherPath === null) assert.equal(result.symbols?.length, 1, `${profile} ${entry.name.length}: ${JSON.stringify(result)}`);
		else assert.deepEqual(result, { code: "name-too-long", path: entry.site, otherPath }, `${profile} ${entry.name.length}`);
	}
	// A megabyte of name is refused without quoting it back.
	assert.throws(() => checkHostNames("rust", [fn(long(1 << 20), "site")]), error => error.code === "name-too-long" && error.message.length < 400);
});

test("malformed input names the entry and a rule", () => {
	for(const profile of ["javascript", "", "C", "wit", null, undefined, 5, ["c"]])
		rejects(() => checkHostNames(profile, []), "unknown-profile", "profile", "rule:known-profile");
	for(const entries of [null, undefined, {}, "x", 3]) rejects(() => checkHostNames("c", entries), "invalid-entries", "entries", "rule:entry-list");
	rejects(() => checkHostNames("c", [fn("a"), null]), "invalid-entry", "entries[1]", "rule:entry-shape");
	rejects(() => checkHostNames("c", [[]]), "invalid-entry", "entries[0]", "rule:entry-shape");
	for(const kind of ["Type", "record", "", undefined, 1])
		rejects(() => checkHostNames("c", [{ kind, name: "a", site: "s" }]), "invalid-entry", "entries[0].kind", "rule:entry-kind");
	for(const site of ["", undefined, null, 4]) rejects(() => checkHostNames("c", [{ kind: "type", name: "A", site }]), "invalid-entry", "entries[0].site", "rule:entry-site");
	for(const name of [undefined, null, 4, ["a"]]) rejects(() => checkHostNames("c", [{ kind: "type", name, site: "s" }]), "invalid-entry", "entries[0].name", "rule:entry-name");
	rejects(() => checkHostNames("c", [type("A", "s"), fn("b", "t"), type("A", "s")]), "duplicate-entry", "s", "s");
	assert.deepEqual(checkHostNames("c", []), []);
	// The same name at one site as a type and as a function is two entries, not a duplicate.
	assert.equal(checkHostNames("node-javascript", [type("Quote", "s"), fn("Quote", "s")]).length, 2);
});

test("the result and the reported conflict do not depend on entry order", () => {
	const entries = [
		type("Tree", "t1")
		, type("TreeBox", "t2")
		, type("tree_box", "t3")
		, type("Outline", "t4")
		, fn("quote", "f1")
		, fn("tree_t_init", "f2")
		, fn("Quote", "f3")
		, fn("box", "f4")
		, fn("status", "f5")
		, fn("default", "f6")
	];
	const shuffle = shuffler(7);
	for(const profile of hostProfiles)
	{
		const expected = outcome(profile, entries);
		assert.ok(expected.code, profile);
		for(let round = 0; round < 30; round++) assert.deepEqual(outcome(profile, shuffle(entries)), expected, profile);
	}
	// The earliest refusal in result order wins: functions come before types.
	assert.deepEqual(outcome("c", entries), { code: "keyword", path: "f6", otherPath: "keyword:c:default" });
	assert.deepEqual(outcome("c", entries.slice(0, -1)), { code: "reserved-name", path: "f5", otherPath: "reserved:c:status" });
	assert.deepEqual(outcome("node-javascript", [type("Unit", "t"), fn("default", "f")]), { code: "keyword", path: "f", otherPath: "keyword:javascript:default" });
	// Input objects are read once and never changed.
	const frozen = Object.freeze([Object.freeze(type("Tree")), Object.freeze(fn("quote"))]);
	const result = checkHostNames("rust", frozen);
	result[0].symbol = "changed";
	assert.deepEqual(checkHostNames("rust", frozen).map(item => item.symbol), ["quote", "Tree"]);
});

test("the copied word lists equal the lists in the generators", async () => {
	const literal = (text, anchor) => {
		const at = text.indexOf(anchor);
		assert.ok(at >= 0, anchor);
		return /"([^"\\]*)"/u.exec(text.slice(at))[1].split(" ");
	};
	const sources = [
		["c.keywords", "c/generate.mjs", "export const cKeywords = new Set(("]
		, ["rust.keywords", "rust/copied-graph-values.mjs", "const keywords = new Set("]
		, ["rust.reserved", "rust/copied-graph-values.mjs", "const reserved = new Set([...keywords, ..."]
		, ["python.reserved", "python/copied-graph-values.mjs", "const reserved = new Set("]
		, ["ruby.constants", "ruby/copied-graph-values.mjs", "const reservedConstants = new Set("]
		, ["ruby.members", "ruby/copied-graph-values.mjs", "const reservedMembers = new Set("]
		, ["perl.reserved", "perl/copied-graph-values.mjs", "const reserved = new Set("]
		, ["php.keywords", "php/copied-names.mjs", "const keywords = new Set("]
		, ["php.reserved", "php/copied-names.mjs", "export const reservedPhpNames = new Set([...keywords, ..."]
		, ["dotnet.reserved", "dotnet/copied-graph-values.mjs", "const reserved = new Set(("]
		, ["dotnet.members", "dotnet/copied-graph-values.mjs", "const members = new Set("]
		, ["jvm.keywords", "jvm/copied-graph-values.mjs", "const keywords = new Set("]
		, ["jvm.reserved", "jvm/copied-graph-values.mjs", "const reserved = new Set("]
		, ["jvm.members", "jvm/copied-graph-values.mjs", "const members = new Set("]
		, ["wit.reserved", "wit/copied-model.mjs", "const reserved = new Set("]
	];
	assert.deepEqual(Object.keys(hostNameTables).sort(), [...sources.map(([key]) => key), "javascript.validators"].sort());
	for(const [key, path, anchor] of sources)
		assert.deepEqual([...hostNameTables[key]], literal(await source(path), anchor), key);
	const generated = await source("javascript/generate.mjs");
	const validators = [...generated.matchAll(/(?:export )?const (assert[A-Za-z0-9]+) =/gu)].map(match => match[1]);
	assert.deepEqual([...hostNameTables["javascript.validators"]].sort(), [...new Set(validators)].sort());
});

test("the generators still spell and claim names the way this module copies", async () => {
	const pinned = [
		["c/generate.mjs", "const snake = value => value\n  .replace(/([a-z0-9])([A-Z])/g, \"$1_$2\")\n  .replace(/[^A-Za-z0-9]+/g, \"_\")\n  .replace(/^_+|_+$/g, \"\")\n  .toLowerCase();"]
		, ["c/copied-graph-layout.mjs", "const safe = name => /^[a-z][a-z0-9_]*$/.test(name) && !name.includes(\"__\") && !cKeywords.has(name);"]
		, ["c/copied-graph-layout.mjs", "for(const suffix of [\"status\", \"error\", \"error_code\", \"initialize\", \"runtime\", \"runtime_v1\"])"]
		, ["c/copied-graph-layout.mjs", "if(aggregate) for(const value of [name, `${name}_init`, `${name}_clear`, ...kind === \"variant\" ? [`${name}_tag`] : []]) claim(value, id);"]
		, ["c/graph-package.mjs", "claim(`${p}_gmp_initialize`, \"initialize\");"]
		, ["c/graph-package.mjs", "for(const root of layout.roots) claim(`${p}_gmp_${root.name.slice(p.length + 1)}`, root.bindingId);"]
		, ["c/graph-package.mjs", ", \"graph_ready\", \"graph_retire\", \"graph_initialize\", \"graph_finish\"]);"]
		, ["rust/copied-graph-values.mjs", "if(typeof name !== \"string\" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || name.includes(\"__\") || occupied.has(name) || /^Graph(?:Raw\\d+|Union\\d+|Case\\d+_\\d+)$/.test(name))"]
		, ["rust/copied-graph-values.mjs", "for(const root of layout.roots) claim(root.name.slice(layout.prefix.length + 1));"]
		, ["cpp/copied-graph-values.mjs", "occupied = new Set([\"Box\", \"Ok\", \"Err\", \"Result\", \"Nat\", \"Int\", \"Error\", \"detail\", \"std\", \"boost\"]);"]
		, ["python/copied-graph-values.mjs", "if(typeof name !== \"string\" || !/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || name.includes(\"__\") || occupied.has(name))"]
		, ["ruby/copied-graph-values.mjs", "const constant = name => name.split(\"_\").filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1)).join(\"\") + (name.match(/_+$/)?.[0] ?? \"\");"]
		, ["ruby/copied-graph-values.mjs", "if(reservedMembers.has(publicName) && ![\"next\", \"inspect\"].includes(publicName))"]
		, ["perl/naming.mjs", "export const perlExportName = value => value.replace(/([a-z0-9])([A-Z])/g, \"$1_$2\").toLowerCase();"]
		, ["perl/naming.mjs", "const names = new Set([\"true\", \"false\", \"close\", \"closed\", \"DESTROY\", \"CLONE\", \"CLONE_SKIP\"]);"]
		, ["perl/copied-graph-values.mjs", "const occupied = new Set([\"Some\", \"Ok\", \"Err\", \"Runtime\"]), names = new Map();"]
		, ["php/copied-names.mjs", "export const phpClassName = name => keywords.has(name.toLowerCase()) ? `${name}_` : name;"]
		, ["php/copied-graph-values.mjs", "const occupied = new Set([...reservedPhpNames, \"some\", \"ok\", \"err\"]), names = new Map();"]
		, ["php/copied-graph-values.mjs", "if(functionNames.has(publicName.toLowerCase())) fail(`duplicate function: ${publicName}`);"]
		, ["dotnet/copied-graph-values.mjs", "const pascal = value => value.split(/[^A-Za-z0-9]+/).filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1)).join(\"\");"]
		, ["dotnet/copied-graph-values.mjs", "|| /^(?:N|B|V|GraphRaw)\\d+$/.test(name)) fail(`reserved or duplicate name: ${name}`);"]
		, ["dotnet/copied-graph-values.mjs", "const functionNames = new Set([...members, \"Api\"]);"]
		, ["jvm/copied-graph-values.mjs", "const camel = name => { const value = pascal(name); return value[0].toLowerCase() + value.slice(1); };"]
		, ["jvm/copied-graph-values.mjs", "if(functionNames.has(publicName) || keywords.has(publicName)) fail(`duplicate or reserved function: ${publicName}`);"]
		, ["jvm/copied-graph-kotlin.mjs", "const quoted = name => name.split(\".\").map(part => `\\`${part}\\``).join(\".\");"]
		, ["wit/copied-model.mjs", "const kebab = value => value.replace(/([a-z0-9])([A-Z])/g, \"$1-$2\").replaceAll(\"_\", \"-\").toLowerCase();"]
		, ["wit/copied-model.mjs", "if(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(label) || reserved.has(label) || scope.has(label)) fail(declaration, `WIT name is reserved or duplicated: ${label}`);"]
		, ["wit/copied-model.mjs", "while(functionNames.has(label)) label = `alias-${label}`;"]
		, ["wit/copied-graph-model.mjs", "Original nominal names become aliases of root values."]
		, ["javascript/generate.mjs", "`import { runtime } from \"./internal/runtime.mjs\";`"]
		, ["javascript/generate.mjs", "return `assertArrayOf${validatorName(typeRef.arguments[0], typeMap).slice(\"assert\".length)}`;"]
	];
	for(const [path, text] of pinned) assert.ok((await source(path)).includes(text), `${path}: ${text.slice(0, 60)}`);
	// Every native generator compiles the C layout before its own names.
	const graphs = ["perl", "php", "dotnet", "jvm", "ruby", "python", "rust", "cpp"].map(host => `${host}/copied-graph-values.mjs`);
	for(const path of [...graphs, "wit/copied-graph-model.mjs", "c/graph-package.mjs"])
		assert.ok((await source(path)).includes("compileCopiedCGraphLayout(ir)"), path);
});
