/**
 * An independent strict TypeScript caller for the installed "@vo/probe"
 * package. It builds every published shape with the package's own types,
 * calls all 26 operations, and shows with `@ts-expect-error` that the
 * declarations refuse the malformed calls the runtime also refuses.
 *
 * It needs only the ES2022 and DOM libraries and uses no syntax that has to
 * be compiled, so its types can be stripped or checked as is. It prints one
 * JSON line, `{"host":"ts","checks":…,"rejected":…}`, or throws at the first
 * failed check. It never looks at an error's type or message.
 *
 * @file
 */
import bindings, {
	bare, both, box, checked, directChain, entries, first, inherited, left, natChain, nested, nestedBox, ordered, outline
	, phantom, repeated, resultOnly, right, second, standard, swapAliases, textChain, tree, twice, width3, width4
} from "@vo/probe";
import type {
	A, B, CheckedNat, Even, LeftNat, NatChain, NatChild, NestedTree, Odd, Outline, RightNat, TextChain, Tree, TreeBox
	, TreeEntries, TreeTag
} from "@vo/probe";

// The shapes the package names only with a generated suffix, taken from the
// operations that use them.
/** The unnamed Box of a Nat. */
type BareBox = Parameters<typeof bare>[0];
/** A Box holding a Box of a Nat. */
type NestedBox = Parameters<typeof nestedBox>[0];
/** The unnamed Chain of Nat. */
type DirectChain = Parameters<typeof directChain>[0];
/** The Box of text that needs a BEq instance. */
type TextBox = Parameters<typeof standard>[0];
/** The record indexed by the value 3. */
type Width3 = Parameters<typeof width3>[0];
/** The record indexed by the value 4. */
type Width4 = Parameters<typeof width4>[0];
/** The value an option holds when it is present. */
type Inner<T> = T extends Readonly<Record<"value", infer V>> ? V : never;
/** The Right record reached from a named Left. */
type RightOfLeft = Inner<LeftNat["next"]>;
/** The Left record reached from a named Right. */
type LeftOfRight = Inner<RightNat["next"]>;
/** A published shape whose fields can be assigned, to close a loop. */
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

let checks = 0, rejected = 0;

const check = (passed: boolean, label: string): void => {
	if(!passed) throw new Error(`check ${checks + 1} failed: ${label}`);
	checks++;
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

// Compare values by content only. A result may be frozen or have no
// prototype, and neither is part of the contract.
const same = (leftValue: unknown, rightValue: unknown): boolean => {
	const pending: Array<[unknown, unknown]> = [[leftValue, rightValue]];
	while(pending.length > 0)
	{
		const pair = pending.pop();
		if(pair === undefined) break;
		const [one, other] = pair;
		if(!isObject(one) || !isObject(other))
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
const parts = (value: unknown): Set<object> => {
	const found = new Set<object>(), pending: unknown[] = [value];
	while(pending.length > 0)
	{
		const item = pending.pop();
		if(!isObject(item) || found.has(item)) continue;
		found.add(item);
		for(const key of Object.keys(item)) pending.push(item[key]);
	}
	return found;
};

const detached = (result: unknown, input: unknown): boolean => {
	const given = parts(input);
	for(const part of parts(result)) if(given.has(part)) return false;
	return true;
};

// Only this function's type is used: it describes an operation that returns
// its argument without a function type that would name an unused parameter.
const returned = <T,>(value: T): T => value;
/** An operation that returns a value of its argument's type. */
type Echo<T> = typeof returned<T>;

// Call an operation that returns its argument: the content comes back, in
// objects of its own, and a second call gives another copy.
const echo = <T,>(label: string, operation: Echo<T>, value: T): T => {
	const result = operation(value);
	check(same(result, value), `${label} returns the value it was given`);
	check(detached(result, value), `${label} returns objects of its own`);
	const again = operation(value);
	check(same(again, result) && detached(again, result), `${label} gives a fresh copy on a second call`);
	return result;
};

// After a refusal the next ordinary call must still work.
const recover = (): void => {
	const item = BigInt(rejected) * 1000003n + 7n;
	check(same(bare({ item }), { item }), "a valid call works after a rejection");
	const text = `after ${rejected}\u0000`;
	check(same(textChain({ item: text, tail: { tag: "none" } }), { item: text, tail: { tag: "none" } }), "a valid text call works after a rejection");
};

const rejects = (label: string, attempt: () => unknown): void => {
	let threw = false;
	try
	{ attempt(); }
	catch
	{ threw = true; }
	check(threw, `${label} is rejected`);
	rejected++;
	recover();
};

// Typed builders. Each call makes new objects.
const range = (size: number, from = 0n): bigint[] => Array.from({ length: size }, (_, i) => from + BigInt(i));
const natLinks = (items: readonly bigint[]): NatChain["tail"] =>
	items.reduceRight<NatChain["tail"]>((tail, item) => ({ tag: "some", value: { item, tail } }), { tag: "none" });
const textLinks = (items: readonly string[]): TextChain["tail"] =>
	items.reduceRight<TextChain["tail"]>((tail, item) => ({ tag: "some", value: { item, tail } }), { tag: "none" });
const natChainOf = (head: bigint, rest: readonly bigint[]): NatChain => ({ item: head, tail: natLinks(rest) });
const textChainOf = (head: string, rest: readonly string[]): TextChain => ({ item: head, tail: textLinks(rest) });
const leaf = (n: bigint): Tree => ({ kind: "leaf", n });
const kids = (...xs: Tree[]): Tree => ({ kind: "children", xs });
const tip = (n: bigint): Outline => ({ kind: "tip", n });
const node = (...items: Outline[]): Outline => ({ kind: "node", children: { items } });
const nestedLeaf = (n: bigint): NestedTree => ({ kind: "leaf", n });
const branch = (...pairs: Array<readonly [string, NestedTree]>): NestedTree => ({ kind: "branch", children: { pairs } });
const even = (depth: number): Even => ({ next: depth > 0 ? { tag: "some", value: odd(depth - 1) } : { tag: "none" } });
const odd = (depth: number): Odd => ({ next: depth > 0 ? { tag: "some", value: even(depth - 1) } : { tag: "none" } });
const leftOf = (depth: number, value: bigint): LeftNat =>
	({ value, next: depth > 0 ? { tag: "some", value: rightInLeft(depth - 1, value + 1n) } : { tag: "none" } });
const rightInLeft = (depth: number, value: bigint): RightOfLeft =>
	({ next: depth > 0 ? { tag: "some", value: leftOf(depth - 1, value) } : { tag: "none" } });
const rightOf = (depth: number, value: bigint): RightNat =>
	({ next: depth > 0 ? { tag: "some", value: leftInRight(depth - 1, value) } : { tag: "none" } });
const leftInRight = (depth: number, value: bigint): LeftOfRight =>
	({ value, next: depth > 0 ? { tag: "some", value: rightOf(depth - 1, value + 1n) } : { tag: "none" } });
const child = (head: bigint, rest: readonly bigint[]): NatChild => ({
	toParent: { payload: head }
	, next: rest.reduceRight<NatChild["next"]>((next, payload) => ({ tag: "some", value: { toParent: { payload }, next } }), { tag: "none" })
});
const deepTree = (depth: number): Tree => {
	let value = leaf(1n);
	for(let i = 0; i < depth; i++) value = kids(value);
	return value;
};
const deepOutline = (depth: number): Outline => {
	let value = tip(1n);
	for(let i = 0; i < depth; i++) value = node(value);
	return value;
};
const deepNested = (depth: number): NestedTree => {
	let value = nestedLeaf(1n);
	for(let i = 0; i < depth; i++) value = branch([`k${i}`, value]);
	return value;
};

// Readers that only compile if the declared unions narrow as published.
const total = (value: Tree): bigint => value.kind === "leaf" ? value.n : value.xs.reduce((sum, item) => sum + total(item), 0n);
const tips = (value: Outline): number => value.kind === "tip" ? 1 : value.children.items.reduce((sum, item) => sum + tips(item), 0);
const entryKeys = (value: NestedTree): string[] => value.kind === "leaf" ? [] : value.children.pairs.flatMap(([key, item]) => [key, ...entryKeys(item)]);
const links = (value: NatChain): number => {
	let count = 1;
	for(let tail = value.tail; tail.tag === "some"; tail = tail.value.tail) count++;
	return count;
};

// The default export offers the same 26 operations as the named imports.
const named = {
	bare, both, box, checked, directChain, entries, first, inherited, left
	, natChain, nested, nestedBox, ordered, outline, phantom, repeated
	, resultOnly, right, second, standard, swapAliases, textChain, tree, twice
	, width3, width4
};
check(Object.keys(named).length === 26, "26 operations are imported by name");
check(same(Object.keys(bindings).sort(), Object.keys(named).sort()), "the default export lists the same 26 operations");

// Records over a Nat, under every name the package gives that shape.
const naturals = [0n, 1n, 2n ** 53n + 1n, 2n ** 64n - 1n, 2n ** 64n, 2n ** 521n - 1n, 10n ** 100n + 7n];
for(const item of naturals)
{
	const plain: BareBox = { item }, a: A = { item }, b: B = { item };
	const three: Width3 = { item }, four: Width4 = { item };
	echo("bare", bare, plain);
	echo("first", first, a);
	echo("second", second, b);
	echo("width3", width3, three);
	echo("width4", width4, four);
	const tag: TreeTag = { count: item };
	echo("phantom", phantom, tag);
	const wrapped: NestedBox = { item: { item } };
	echo("nestedBox", nestedBox, wrapped);
	const valid: CheckedNat = { item, count: item + 1n };
	echo("checked", checked, valid);
}

// A and B are two names for one shape, so each result is a valid argument for the other.
const fromB: A = second({ item: 12n });
check(same(first(fromB), { item: 12n }), "a B result is a valid A argument");
const fromA: BareBox = first({ item: 13n });
check(same(bare(fromA), { item: 13n }), "an A result is a valid unnamed Box argument");
const pairOfA: readonly [A, A] = repeated({ item: 1n }, { item: 2n });
check(same(pairOfA, [{ item: 1n }, { item: 2n }]), "repeated returns both arguments in order");
const swapped: readonly [B, A] = swapAliases([{ item: 1n }, { item: 2n }], [{ item: 3n }, { item: 4n }]);
check(same(swapped, [{ item: 3n }, { item: 4n }]), "swapAliases returns its second pair");

// Text, including NUL and unnormalized forms, alone and in tuples.
const composed = "é", decomposed = "é";
const texts = ["", "plain", "a\u0000b", "\u0000", composed, decomposed, "\u{1F600}", "\u{10FFFF}", "שלום", `${"x".repeat(10000)}\u0000end`];
for(const item of texts)
{
	const boxed: TextBox = { item };
	check(echo("standard", standard, boxed).item.length === item.length, "a string keeps its length");
}
check(standard({ item: decomposed }).item !== standard({ item: composed }).item, "composed and decomposed text stay different");
echo("textChain", textChain, textChainOf("head\u0000", texts));
const both2: readonly [readonly [bigint, string], readonly [string, bigint]] = ordered([5n, "five\u0000"], ["six", 6n]);
check(same(both2, [[5n, "five\u0000"], ["six", 6n]]), "ordered returns both pairs in order");

// Options and checked records.
const absent = resultOnly(0n);
check(absent.tag === "none", "resultOnly 0 has no value");
const present = resultOnly(2n ** 70n);
check(present.tag === "some" && present.value.item === 2n ** 70n && present.value.count === 2n ** 70n, "resultOnly builds a record from a positive number");
const two: readonly [CheckedNat, CheckedNat] = twice({ item: 0n, count: 1n }, { item: 5n, count: 2n ** 70n });
check(same(two, [{ item: 0n, count: 1n }, { item: 5n, count: 2n ** 70n }]), "twice returns both checked records in order");
rejects("a checked record with count 0", () => checked({ item: 5n, count: 0n }));
rejects("a zero count in the first argument", () => twice({ item: 5n, count: 0n }, { item: 5n, count: 1n }));
rejects("a zero count in the second argument", () => twice({ item: 5n, count: 1n }, { item: 5n, count: 0n }));

// Recursive records and variants.
for(const size of [0, 1, 4, 15])
{
	check(links(echo("natChain", natChain, natChainOf(7n, range(size)))) === size + 1, "a chain keeps its length");
	const unnamed: DirectChain = natChainOf(2n ** 64n, range(size));
	echo("directChain", directChain, unnamed);
	echo("textChain", textChain, textChainOf("head", range(size).map(n => `item ${n}\u0000`)));
}
const fromNamed: DirectChain = natChain(natChainOf(1n, [2n, 3n]));
check(same(directChain(fromNamed), natChainOf(1n, [2n, 3n])), "a named chain result is a valid unnamed chain argument");
const wide = kids(kids(), kids(kids(leaf(2n ** 80n))), leaf(3n), ...range(50).map(leaf));
check(total(echo("tree", tree, wide)) === total(wide), "a tree keeps the sum of its leaves");
echo("tree", tree, deepTree(16));
const boxedTree: TreeBox = { item: wide };
check(total(echo("box", box, boxedTree).item) === total(wide), "a boxed tree keeps the sum of its leaves");
const plan = node(tip(1n), node(), node(tip(2n), tip(3n)));
check(tips(echo("outline", outline, plan)) === 3, "an outline keeps its tips");
echo("outline", outline, deepOutline(16));

// Entries keep their order and their duplicate keys.
const pairs = (): TreeEntries => ({ pairs: [["b", leaf(1n)], ["a", kids(leaf(2n))], ["b", leaf(3n)], ["", kids()], ["a\u0000", leaf(4n)], ["a", leaf(5n)], ["b", leaf(1n)]] });
const kept = echo("entries", entries, pairs());
check(kept.pairs.length === 7, "all seven entries come back, duplicates included");
check(same(kept.pairs.map(([key]) => key), ["b", "a", "b", "", "a\u0000", "a", "b"]), "entry keys keep their order");
const empty: TreeEntries = { pairs: [] };
echo("entries", entries, empty);
const keyed = branch(["z", nestedLeaf(1n)], ["a", branch(["z", nestedLeaf(2n)], ["z", nestedLeaf(3n)])], ["z", branch()], ["", nestedLeaf(4n)]);
check(same(entryKeys(echo("nested", nested, keyed)), ["z", "a", "z", "z", "z", ""]), "nested entry keys keep their order at every level");
echo("nested", nested, deepNested(8));

// Mutual records, with and without a type argument, and a record with a parent.
for(const depth of [0, 1, 2, 7])
{
	echo("both", both, even(depth));
	echo("left", left, leftOf(depth, 2n ** 65n));
	echo("right", right, rightOf(depth, 0n));
}
const family = echo("inherited", inherited, child(2n ** 64n, range(11)));
check(family.toParent.payload === 2n ** 64n && family.next.tag === "some", "a child keeps its parent and its next child");
echo("inherited", inherited, child(0n, []));

// A result owes nothing to its argument: changing the argument later changes nothing.
const leaves: Tree[] = [leaf(1n), leaf(2n)];
const changing: Tree = { kind: "children", xs: leaves };
const before = tree(changing);
leaves.push(leaf(3n));
leaves[0] = leaf(99n);
check(same(before, kids(leaf(1n), leaf(2n))), "changing the argument afterwards leaves the result alone");

// Calls the declarations refuse are refused at run time too.
const refused: Array<[string, () => unknown]> = [
	// @ts-expect-error a Nat is a bigint
	["a number where a Nat belongs", () => bare({ item: 5 })]
	// @ts-expect-error the record needs its field
	, ["an empty record", () => bare({})]
	// @ts-expect-error the record has no other field
	, ["an unknown extra field", () => bare({ item: 1n, extra: 1n })]
	// @ts-expect-error the argument is a Nat
	, ["a number for resultOnly", () => resultOnly(1)]
	// @ts-expect-error the box holds text
	, ["a Nat where text belongs", () => standard({ item: 5n })]
	// @ts-expect-error the inner value is a record
	, ["a Nat where the inner record belongs", () => nestedBox({ item: 1n })]
	// @ts-expect-error both arguments are required
	, ["a missing second argument", () => repeated({ item: 1n })]
	// @ts-expect-error the tuple has two parts
	, ["a short tuple", () => ordered([1n], ["a", 1n])]
	// @ts-expect-error the first tuple starts with the Nat
	, ["a tuple in the other order", () => ordered(["a", 1n], ["a", 1n])]
	// @ts-expect-error an option is none or some
	, ["an unknown option tag", () => natChain({ item: 1n, tail: { tag: "maybe" } })]
	// @ts-expect-error some carries a value
	, ["some with no value", () => natChain({ item: 1n, tail: { tag: "some" } })]
	// @ts-expect-error the chain needs its tail
	, ["a chain with no tail", () => natChain({ item: 1n })]
	// @ts-expect-error a text chain holds text
	, ["a Nat in a text chain", () => textChain({ item: 1n, tail: { tag: "none" } })]
	// @ts-expect-error the tree has two constructors
	, ["an unknown constructor", () => tree({ kind: "twig", n: 1n })]
	// @ts-expect-error a leaf holds a Nat
	, ["a leaf with another constructor's field", () => tree({ kind: "leaf", xs: [] })]
	// @ts-expect-error an outline is not a tree
	, ["an outline constructor on a tree", () => tree(tip(1n))]
	// @ts-expect-error the box holds the tree in a field
	, ["a tree where a boxed tree belongs", () => box(leaf(1n))]
	// @ts-expect-error entries are key and tree pairs
	, ["entries that are not pairs", () => entries({ pairs: [leaf(1n)] })]
	// @ts-expect-error an entry key is text
	, ["an entry with a number key", () => entries({ pairs: [[1n, leaf(1n)]] })]
	// @ts-expect-error Even holds Odd, which has no value field
	, ["a mutual record with the peer's field", () => both({ next: { tag: "some", value: { value: 1n, next: { tag: "none" } } } })]
	// @ts-expect-error the parent is a field, not flattened
	, ["a child with a flattened parent", () => inherited({ payload: 1n, next: { tag: "none" } })]
	// @ts-expect-error a checked record has a count
	, ["a checked record with no count", () => checked({ item: 1n })]
];
for(const [label, attempt] of refused) rejects(label, attempt);

// Values the types allow and the runtime refuses: negative numbers, loops and excess depth.
rejects("a negative Nat", () => bare({ item: -1n }));
rejects("a negative count", () => checked({ item: 1n, count: -1n }));
const selfChain: Mutable<NatChain> = { item: 1n, tail: { tag: "none" } };
selfChain.tail = { tag: "some", value: selfChain };
rejects("a chain that is its own tail", () => natChain(selfChain));
rejects("the same loop through the unnamed chain", () => directChain(selfChain));
const loopChildren: Tree[] = [leaf(1n)];
const selfTree: Tree = { kind: "children", xs: loopChildren };
loopChildren.push(selfTree);
rejects("a tree that is its own child", () => tree(selfTree));
rejects("a boxed tree that loops", () => box({ item: selfTree }));
rejects("entries whose tree loops", () => entries({ pairs: [["ok", leaf(1n)], ["loop", selfTree]] }));
const loopItems: Outline[] = [tip(1n)];
const selfOutline: Outline = { kind: "node", children: { items: loopItems } };
loopItems.push(selfOutline);
rejects("an outline that is its own child", () => outline(selfOutline));
const selfOdd: Mutable<Odd> = { next: { tag: "none" } };
const selfEven: Even = { next: { tag: "some", value: selfOdd } };
selfOdd.next = { tag: "some", value: selfEven };
rejects("mutual records that loop", () => both(selfEven));
const selfChild: Mutable<NatChild> = { toParent: { payload: 1n }, next: { tag: "none" } };
selfChild.next = { tag: "some", value: selfChild };
rejects("a child that is its own next", () => inherited(selfChild));
rejects("a chain of 300 links", () => natChain(natChainOf(0n, range(300))));
rejects("a text chain of 300 links", () => textChain(textChainOf("", range(300).map(String))));
rejects("a tree 300 levels deep", () => tree(deepTree(300)));
rejects("an outline 300 levels deep", () => outline(deepOutline(300)));
rejects("nested entries 300 levels deep", () => nested(deepNested(300)));
rejects("300 mutual records", () => both(even(300)));
rejects("300 generic mutual records", () => left(leftOf(300, 0n)));
rejects("300 generic mutual records from the right", () => right(rightOf(300, 0n)));
rejects("300 children with parents", () => inherited(child(0n, range(300))));

// After every refusal above, the recursive paths still work end to end.
echo("natChain", natChain, natChainOf(0n, range(15)));
echo("tree", tree, deepTree(16));
echo("entries", entries, pairs());
echo("both", both, even(7));
const last = resultOnly(3n);
check(last.tag === "some" && last.value.count === 3n, "resultOnly still builds a record at the end");

console.log(JSON.stringify({ host: "ts", checks, rejected }));
