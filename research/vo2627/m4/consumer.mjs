/**
 * An independent JavaScript caller for the installed "@vo/probe" package. It
 * knows only the published declarations and the Lean definitions behind them:
 * every operation returns its argument, except that `ordered`, `repeated` and
 * `twice` return both arguments, `swapAliases` returns its second, and
 * `resultOnly n` builds a CheckedNat with item and count n when n is positive.
 *
 * It prints one JSON line, `{"host":"js","checks":…,"rejected":…}`, or throws
 * at the first failed check. It never looks at an error's type or message.
 *
 * @file
 */
import bindings, {
	bare, both, box, checked, directChain, entries, first, inherited, left, natChain, nested, nestedBox, ordered, outline
	, phantom, repeated, resultOnly, right, second, standard, swapAliases, textChain, tree, twice, width3, width4
} from "@vo/probe";

const operations = {
	bare, both, box, checked, directChain, entries, first, inherited, left
	, natChain, nested, nestedBox, ordered, outline, phantom, repeated
	, resultOnly, right, second, standard, swapAliases, textChain, tree, twice
	, width3, width4
};
const names = Object.keys(operations).sort();
const used = new Set();
let checks = 0, rejected = 0;

const check = (passed, label) => {
	if(passed !== true) throw new Error(`check ${checks + 1} failed: ${label}`);
	checks++;
};

const call = (name, ...args) => {
	used.add(name);
	return operations[name](...args);
};

// Compare values by content only. A result may be frozen or have no
// prototype, and neither is part of the contract.
const same = (leftValue, rightValue) => {
	const pending = [[leftValue, rightValue]];
	while(pending.length)
	{
		const [one, other] = pending.pop();
		if(typeof one !== typeof other) return false;
		if(one === null || other === null || typeof one !== "object")
		{
			if(!Object.is(one, other)) return false;
			continue;
		}
		if(Array.isArray(one) !== Array.isArray(other)) return false;
		const keys = Object.keys(one);
		if(keys.length !== Object.keys(other).length) return false;
		for(const key of keys)
		{
			if(!Object.hasOwn(other, key)) return false;
			pending.push([one[key], other[key]]);
		}
	}
	return true;
};

// Every object reachable from a value that has no cycle.
const parts = value => {
	const found = new Set(), pending = [value];
	while(pending.length)
	{
		const item = pending.pop();
		if(item === null || typeof item !== "object" || found.has(item)) continue;
		found.add(item);
		for(const key of Object.keys(item)) pending.push(item[key]);
	}
	return found;
};

const detached = (result, ...inputs) => {
	const given = new Set(inputs.flatMap(input => [...parts(input)]));
	for(const part of parts(result)) if(given.has(part)) return false;
	return true;
};

// Call an operation that returns its argument: the content comes back, in
// objects of its own, and a second call gives another copy.
const echo = (name, value) => {
	const result = call(name, value);
	check(same(result, value), `${name} returns the value it was given`);
	check(detached(result, value), `${name} returns objects of its own`);
	const again = call(name, value);
	check(same(again, result) && detached(again, result), `${name} gives a fresh copy on a second call`);
	return result;
};

const none = () => ({ tag: "none" });
const some = value => ({ tag: "some", value });

// After a refusal the next ordinary call must still work.
const recover = () => {
	const item = BigInt(rejected) * 1000003n + 7n;
	check(same(call("bare", { item }), { item }), "a valid call works after a rejection");
	const text = `after ${rejected}\u0000`;
	check(same(call("textChain", { item: text, tail: none() }), { item: text, tail: none() }), "a valid text call works after a rejection");
};

const rejects = (label, attempt) => {
	let threw = false;
	try
	{ attempt(); }
	catch
	{ threw = true; }
	check(threw, `${label} is rejected`);
	rejected++;
	recover();
};

// Builders. Each call makes new objects, so two builds are equal and unshared.
const chain = items => items.reduceRight((tail, item) => some({ item, tail }), none());
const linked = items => chain(items).value;
const leaf = n => ({ kind: "leaf", n });
const kids = (...xs) => ({ kind: "children", xs });
const tip = n => ({ kind: "tip", n });
const node = (...items) => ({ kind: "node", children: { items } });
const branch = (...pairs) => ({ kind: "branch", children: { pairs } });
const even = depth => ({ next: depth ? some(odd(depth - 1)) : none() });
const odd = depth => ({ next: depth ? some(even(depth - 1)) : none() });
const leftOf = (depth, value = 0n) => ({ value, next: depth ? some(rightOf(depth - 1, value + 1n)) : none() });
const rightOf = (depth, value = 0n) => ({ next: depth ? some(leftOf(depth - 1, value + 1n)) : none() });
const child = payloads => payloads.reduceRight((next, payload) => some({ toParent: { payload }, next }), none()).value;
const deepTree = depth => {
	let value = leaf(1n);
	for(let i = 0; i < depth; i++) value = kids(value);
	return value;
};
const deepOutline = depth => {
	let value = tip(1n);
	for(let i = 0; i < depth; i++) value = node(value);
	return value;
};
const deepNested = depth => {
	let value = leaf(1n);
	for(let i = 0; i < depth; i++) value = branch([`k${i}`, value]);
	return value;
};
const range = (size, from = 0n) => Array.from({ length: size }, (_, i) => from + BigInt(i));

// The package offers exactly the 26 operations, by name and as its default.
check(names.length === 26, "26 operations are imported by name");
check(names.every(name => typeof operations[name] === "function"), "every named import is a function");
check(same(Object.keys(bindings).sort(), names), "the default export lists the same 26 operations");

// Natural numbers of every size cross unchanged.
const naturals = [0n, 1n, 255n, 2n ** 31n, 2n ** 32n - 1n, 2n ** 53n + 1n, 2n ** 63n, 2n ** 64n - 1n, 2n ** 64n, 2n ** 521n - 1n, 10n ** 100n + 7n];
for(const item of naturals)
{
	for(const name of ["bare", "first", "second", "width3", "width4"]) echo(name, { item });
	echo("phantom", { count: item });
	echo("nestedBox", { item: { item } });
	echo("checked", { item, count: item + 1n });
}

// Text crosses code unit for code unit, including NUL and unnormalized forms.
const composed = "é", decomposed = "é";
const texts = ["", "plain", "a\u0000b", "\u0000", "\u0000\u0000tail", composed, decomposed, "\u{1F600}", "\u{10FFFF}", "�", "שלום", "a‍b", "line\nbreak\ttab", `${"x".repeat(10000)}\u0000end`];
for(const item of texts)
{
	const result = echo("standard", { item });
	check(result.item.length === item.length, "a string keeps its length");
	echo("textChain", { item, tail: none() });
}
check(call("standard", { item: decomposed }).item !== call("standard", { item: composed }).item, "composed and decomposed text stay different");
echo("textChain", linked(texts));

// Tuples keep each argument in its own place.
check(same(call("ordered", [5n, "five\u0000"], ["six", 6n]), [[5n, "five\u0000"], ["six", 6n]]), "ordered returns both pairs in order");
check(same(call("ordered", [2n ** 100n, ""], ["", 0n]), [[2n ** 100n, ""], ["", 0n]]), "ordered keeps empty text and a large number");

// A and B are two names for one shape. Both keep their own values.
check(same(call("repeated", { item: 1n }, { item: 2n }), [{ item: 1n }, { item: 2n }]), "repeated returns both arguments in order");
const shared = { item: 9n };
const twiceShared = call("repeated", shared, shared);
check(same(twiceShared, [{ item: 9n }, { item: 9n }]) && detached(twiceShared, shared), "one object passed twice comes back as two values");
check(same(call("swapAliases", [{ item: 1n }, { item: 2n }], [{ item: 3n }, { item: 4n }]), [{ item: 3n }, { item: 4n }]), "swapAliases returns its second pair");
check(same(call("first", call("second", { item: 12n })), { item: 12n }), "a B result is a valid A argument");
check(same(call("bare", call("first", { item: 13n })), { item: 13n }), "an A result is a valid unnamed Box argument");
check(same(call("width4", call("width3", { item: 14n })), { item: 14n }), "the two widths share one shape");

// Checked records: the constructor needs a positive count.
check(same(call("resultOnly", 0n), none()), "resultOnly 0 has no value");
for(const item of [1n, 2n, 2n ** 64n, 2n ** 200n])
	check(same(call("resultOnly", item), some({ item, count: item })), "resultOnly builds a record from a positive number");
check(same(call("twice", { item: 0n, count: 1n }, { item: 5n, count: 2n ** 70n }), [{ item: 0n, count: 1n }, { item: 5n, count: 2n ** 70n }]), "twice returns both checked records in order");
rejects("a checked record with count 0", () => call("checked", { item: 5n, count: 0n }));
rejects("a zero count in the first argument", () => call("twice", { item: 5n, count: 0n }, { item: 5n, count: 1n }));
rejects("a zero count in the second argument", () => call("twice", { item: 5n, count: 1n }, { item: 5n, count: 0n }));
rejects("a zero count in both arguments", () => call("twice", { item: 5n, count: 0n }, { item: 5n, count: 0n }));

// Recursive values: chains, trees, wrapped children and keyed entries.
for(const size of [1, 2, 5, 16])
{
	echo("natChain", linked(range(size)));
	echo("directChain", linked(range(size, 2n ** 64n)));
	echo("textChain", linked(range(size).map(n => `item ${n}\u0000`)));
}
check(same(call("directChain", call("natChain", linked(range(4)))), linked(range(4))), "a named chain result is a valid unnamed chain argument");
const trees = [leaf(0n), kids(), kids(leaf(1n)), kids(kids(), kids(kids(leaf(2n ** 80n))), leaf(3n)), kids(...range(200).map(leaf)), deepTree(16)];
for(const value of trees)
{
	echo("tree", value);
	echo("box", { item: value });
}
const repeatedChild = leaf(4n);
check(same(call("tree", kids(repeatedChild, repeatedChild)), kids(leaf(4n), leaf(4n))), "a child used twice is copied in both places");
for(const value of [tip(0n), node(), node(tip(1n), node(), node(tip(2n), tip(3n))), deepOutline(16)]) echo("outline", value);

// Entries keep their order and their duplicate keys.
const pairs = () => [["b", leaf(1n)], ["a", kids(leaf(2n))], ["b", leaf(3n)], ["", kids()], ["a\u0000", leaf(4n)], ["a", leaf(5n)], ["b", leaf(1n)]];
const kept = echo("entries", { pairs: pairs() });
check(kept.pairs.length === 7, "all seven entries come back, duplicates included");
check(same(kept.pairs.map(pair => pair[0]), ["b", "a", "b", "", "a\u0000", "a", "b"]), "entry keys keep their order");
echo("entries", { pairs: [] });
echo("entries", { pairs: [[composed, leaf(1n)], [decomposed, leaf(2n)]] });
const nestedPairs = () => branch(["z", leaf(1n)], ["a", branch(["z", leaf(2n)], ["z", leaf(3n)])], ["z", branch()], ["", leaf(4n)]);
const keptNested = echo("nested", nestedPairs());
check(same(keptNested.children.pairs.map(pair => pair[0]), ["z", "a", "z", ""]), "nested entry keys keep their order");
echo("nested", leaf(2n ** 90n));
echo("nested", deepNested(8));

// Mutual records, with and without a type argument, and a record with a parent.
for(const depth of [0, 1, 2, 7])
{
	echo("both", even(depth));
	echo("left", leftOf(depth, 2n ** 65n));
	echo("right", rightOf(depth));
}
for(const payloads of [[0n], [1n, 2n], range(12, 2n ** 64n)]) echo("inherited", child(payloads));

// A result owes nothing to its argument: changing the argument later changes nothing.
const mutable = kids(leaf(1n), kids(leaf(2n)));
const before = call("tree", mutable);
mutable.xs[0].n = 99n;
mutable.xs.push(leaf(3n));
mutable.xs[1].xs.length = 0;
check(same(before, kids(leaf(1n), kids(leaf(2n)))), "changing the argument afterwards leaves the result alone");
const entryInput = { pairs: [["k", leaf(1n)]] };
const entryResult = call("entries", entryInput);
entryInput.pairs[0][0] = "changed";
entryInput.pairs.push(["new", leaf(2n)]);
check(same(entryResult, { pairs: [["k", leaf(1n)]] }), "changing entry pairs afterwards leaves the result alone");

// Malformed arguments are refused, and the package keeps working.
/** A record built by a class, which is not a plain object. */
class Boxed
{
	/** Set the one field a Box has. */
	constructor()
	{
		this.item = 1n;
	}
}
const inheritedItem = Object.create({ item: 1n });
const computed = Object.defineProperty({}, "item", { enumerable: true, get: () => 1n });
const holes = [leaf(1n), leaf(2n), leaf(3n)];
delete holes[1];
const malformed = [
	["a missing argument", () => call("bare")]
	, ["undefined for a record", () => call("bare", undefined)]
	, ["null for a record", () => call("bare", null)]
	, ["a number for a record", () => call("bare", 5)]
	, ["text for a record", () => call("bare", "item")]
	, ["an array for a record", () => call("bare", [1n])]
	, ["an empty record", () => call("bare", {})]
	, ["a number where a Nat belongs", () => call("bare", { item: 5 })]
	, ["text where a Nat belongs", () => call("bare", { item: "5" })]
	, ["a negative Nat", () => call("bare", { item: -1n })]
	, ["a negative Nat as the whole argument", () => call("resultOnly", -1n)]
	, ["a number for resultOnly", () => call("resultOnly", 1)]
	, ["an unknown extra field", () => call("bare", { item: 1n, extra: 1n })]
	, ["a misspelled field", () => call("phantom", { Count: 1n })]
	, ["a class instance", () => call("bare", new Boxed())]
	, ["an inherited field", () => call("bare", inheritedItem)]
	, ["a computed field", () => call("bare", computed)]
	, ["a Map for a record", () => call("bare", new Map([["item", 1n]]))]
	, ["a number where text belongs", () => call("standard", { item: 5 })]
	, ["a record where the inner record's number belongs", () => call("nestedBox", { item: { item: { item: 1n } } })]
	, ["a number where the inner record belongs", () => call("nestedBox", { item: 1n })]
	, ["a missing second argument", () => call("repeated", { item: 1n })]
	, ["a short tuple", () => call("ordered", [1n], ["a", 1n])]
	, ["a long tuple", () => call("ordered", [1n, "a", 1n], ["a", 1n])]
	, ["a tuple in the other order", () => call("ordered", ["a", 1n], ["a", 1n])]
	, ["a record for a tuple", () => call("ordered", { 0: 1n, 1: "a", length: 2 }, ["a", 1n])]
	, ["a pair of the wrong records", () => call("swapAliases", [{ item: 1n }, { count: 2n }], [{ item: 3n }, { item: 4n }])]
	, ["an option with no tag", () => call("natChain", { item: 1n, tail: {} })]
	, ["an unknown option tag", () => call("natChain", { item: 1n, tail: { tag: "maybe" } })]
	, ["some with no value", () => call("natChain", { item: 1n, tail: { tag: "some" } })]
	, ["none with a value", () => call("natChain", { item: 1n, tail: { tag: "none", value: { item: 2n, tail: none() } } })]
	, ["null for an option", () => call("natChain", { item: 1n, tail: null })]
	, ["a chain with no tail", () => call("natChain", { item: 1n })]
	, ["text in a number chain", () => call("directChain", { item: "1", tail: none() })]
	, ["a number in a text chain", () => call("textChain", { item: 1n, tail: none() })]
	, ["a malformed link far down a chain", () => call("natChain", linked([1n, 2n, 3n, 4n, -5n]))]
	, ["an unknown constructor", () => call("tree", { kind: "twig", n: 1n })]
	, ["a constructor with no kind", () => call("tree", { n: 1n })]
	, ["a leaf with another constructor's field", () => call("tree", { kind: "leaf", xs: [] })]
	, ["a leaf with both fields", () => call("tree", { kind: "leaf", n: 1n, xs: [] })]
	, ["children that are not an array", () => call("tree", { kind: "children", xs: { 0: leaf(1n), length: 1 } })]
	, ["an array with a hole", () => call("tree", { kind: "children", xs: holes })]
	, ["a malformed child inside an array", () => call("tree", kids(leaf(1n), { kind: "leaf", n: 1 }))]
	, ["an outline constructor on a tree", () => call("tree", tip(1n))]
	, ["a tree constructor on an outline", () => call("outline", leaf(1n))]
	, ["bare children on an outline node", () => call("outline", { kind: "node", children: [tip(1n)] })]
	, ["a tree where a boxed tree belongs", () => call("box", leaf(1n))]
	, ["entries that are not pairs", () => call("entries", { pairs: [leaf(1n)] })]
	, ["an entry with a number key", () => call("entries", { pairs: [[1n, leaf(1n)]] })]
	, ["an entry with three parts", () => call("entries", { pairs: [["k", leaf(1n), leaf(2n)]] })]
	, ["an entry record in place of a pair", () => call("entries", { pairs: [{ key: "k", value: leaf(1n) }] })]
	, ["a Map for entries", () => call("entries", { pairs: new Map([["k", leaf(1n)]]) })]
	, ["a malformed tree under a nested entry", () => call("nested", branch(["k", { kind: "leaf" }]))]
	, ["a mutual record with the peer's field", () => call("both", { next: some({ value: 1n, next: none() }) })]
	, ["a left record with no value", () => call("left", { next: none() })]
	, ["a right record with a value", () => call("right", { value: 1n, next: none() })]
	, ["a child with a flattened parent", () => call("inherited", { payload: 1n, next: none() })]
	, ["a child with no parent", () => call("inherited", { next: none() })]
	, ["a checked record with no count", () => call("checked", { item: 1n })]
	, ["a checked record with a negative count", () => call("checked", { item: 1n, count: -1n })]
];
for(const [label, attempt] of malformed) rejects(label, attempt);

// A value that contains itself is refused wherever the loop closes.
const selfChain = { item: 1n, tail: none() };
selfChain.tail = some(selfChain);
const longLoop = linked(range(6));
longLoop.tail.value.tail.value.tail.value.tail = some(longLoop);
const selfTree = kids(leaf(1n));
selfTree.xs.push(selfTree);
const deepLoop = kids(kids(kids(leaf(1n))));
deepLoop.xs[0].xs[0].xs.push(deepLoop.xs[0]);
const selfOutline = node(tip(1n));
selfOutline.children.items.push(selfOutline);
const selfEntries = { pairs: [["k", kids()]] };
selfEntries.pairs[0][1].xs.push(selfEntries.pairs[0][1]);
const selfNested = branch(["k", leaf(1n)]);
selfNested.children.pairs.push(["again", selfNested]);
const selfEven = even(1);
selfEven.next.value.next = some(selfEven);
const selfLeft = leftOf(1);
selfLeft.next.value.next = some(selfLeft);
const selfChild = child([1n, 2n]);
selfChild.next.value.next = some(selfChild);
const selfBox = { item: kids() };
selfBox.item.xs.push(selfBox.item);
const cyclic = [
	["a chain that is its own tail", () => call("natChain", selfChain)]
	, ["the same loop through the unnamed chain", () => call("directChain", selfChain)]
	, ["a chain that returns to its head after several links", () => call("natChain", longLoop)]
	, ["a tree that is its own child", () => call("tree", selfTree)]
	, ["a tree that loops below its root", () => call("tree", deepLoop)]
	, ["an outline that is its own child", () => call("outline", selfOutline)]
	, ["entries whose tree loops", () => call("entries", selfEntries)]
	, ["nested entries that contain their own tree", () => call("nested", selfNested)]
	, ["mutual records that loop", () => call("both", selfEven)]
	, ["generic mutual records that loop", () => call("left", selfLeft)]
	, ["the same loop entered from the other side", () => call("right", selfLeft.next.value)]
	, ["a child chain that loops", () => call("inherited", selfChild)]
	, ["a boxed tree that loops", () => call("box", selfBox)]
];
for(const [label, attempt] of cyclic) rejects(label, attempt);

// Values far deeper than the limit of 128 levels are refused, not truncated.
const tooDeep = [
	["a chain of 300 links", () => call("natChain", linked(range(300)))]
	, ["an unnamed chain of 300 links", () => call("directChain", linked(range(300)))]
	, ["a text chain of 300 links", () => call("textChain", linked(range(300).map(String)))]
	, ["a tree 300 levels deep", () => call("tree", deepTree(300))]
	, ["a boxed tree 300 levels deep", () => call("box", { item: deepTree(300) })]
	, ["an outline 300 levels deep", () => call("outline", deepOutline(300))]
	, ["nested entries 300 levels deep", () => call("nested", deepNested(300))]
	, ["entries holding a tree 300 levels deep", () => call("entries", { pairs: [["ok", leaf(1n)], ["deep", deepTree(300)]] })]
	, ["300 mutual records", () => call("both", even(300))]
	, ["300 generic mutual records", () => call("left", leftOf(300))]
	, ["300 generic mutual records from the right", () => call("right", rightOf(300))]
	, ["300 children with parents", () => call("inherited", child(range(300)))]
];
for(const [label, attempt] of tooDeep) rejects(label, attempt);

// After every refusal above, the recursive paths still work end to end.
echo("natChain", linked(range(16)));
echo("tree", deepTree(16));
echo("entries", { pairs: pairs() });
echo("both", even(7));
echo("inherited", child(range(12)));
check(same(call("resultOnly", 3n), some({ item: 3n, count: 3n })), "resultOnly still builds a record at the end");

check(same([...used].sort(), names), "all 26 operations were called");
console.log(JSON.stringify({ host: "js", checks, rejected }));
