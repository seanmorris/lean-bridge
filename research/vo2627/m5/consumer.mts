/** @file Strict external consumer of the installed declarations. */
import {
	entryTrees, hashTrees, nestedTrees, badEntries, badNested, entries, nested,
	dictionary, fromObject, type Dictionary, type DictionaryTree, type Tree,
	type TreeEntries, type NestedTree, type Pairs
} from "@vo/probe";

let checks = 0, rejected = 0;
/**
 * Record one successful assertion.
 *
 * @param ok - Condition established by the installed operation.
 */
function check(ok: boolean): asserts ok
{
	if(!ok) throw new Error("dictionary mismatch");
	++checks;
}
/**
 * Check the expected failure and a subsequent successful conversion.
 *
 * @param call - Operation with an invalid argument or result.
 */
function refuse(call: () => unknown): void
{
	try
	{
		call();
	}
	catch(error)
	{
		check(error instanceof TypeError);
		++rejected;
		check(entryTrees({ pairs: [] }).entries.length === 0);
		return;
	}
	throw new Error("unexpected acceptance");
}
const nat = 2n ** 4096n + 91n;
const leaf = { kind: "leaf", n: nat } as const;
const keys = ["", "\0", "10", "2", "__proto__", "constructor", "e\u0301", "é", "\ue000", "\u{10000}"];
const pairs: Pairs<Tree> = [...keys].reverse().map(key => [key, { kind: "children", xs: [leaf] }]);
const input: TreeEntries = { pairs };
const duplicate: TreeEntries = { pairs: [...pairs, pairs[0]] };
for(const op of [hashTrees, entryTrees])
{
	const copy: Dictionary<Tree> = op(input);
	check(Object.getPrototypeOf(copy.object) === null);
	check(!copy.lookup("absent").found);
	for(const [i, key] of keys.entries())
	{
		check(copy.entries[i][0] === key);
		const item = copy.lookup(key);
		check(item.found && item.value.kind === "children");
		check(item.value.xs[0].kind === "leaf" && item.value.xs[0].n === nat);
	}
	refuse(() => op(duplicate));
	refuse(() => op({ pairs: [["\udfff", leaf]] }));
}
const branch = (pairs: Pairs<NestedTree>): NestedTree => ({ kind: "branch", children: { pairs } });
const tree = branch([["", branch([["é", leaf], ["e\u0301", leaf]])]]);
const projected: DictionaryTree = nestedTrees(tree);
check(projected.kind === "branch");
const first = projected.children.lookup("");
check(first.found && first.value.kind === "branch");
check(first.value.children.entries[0][0] === "e\u0301");
const found = first.value.children.lookup("é");
check(found.found && found.value.kind === "leaf" && found.value.n === nat);
const invalid = branch([["x", branch([["y", leaf], ["y", leaf]])]]);
refuse(() => nestedTrees(invalid));
refuse(() => badNested(tree));
refuse(() => badEntries(input));
const raw = entries(duplicate);
check(raw.pairs.length === pairs.length + 1 && raw.pairs[0][0] === raw.pairs[pairs.length][0]);
const original = nested(invalid);
check(original.kind === "branch" && original.children.pairs[0][1].kind === "branch"
  && original.children.pairs[0][1].children.pairs.length === 2);
const present = dictionary<bigint | undefined | null>([["u", undefined], ["n", null]]);
check(present.lookup("u").found && present.lookup("n").found && !present.lookup("absent").found);
check(fromObject({ ["__proto__"]: nat }).object.__proto__ === nat);
let getters = 0;
const hostile = Object.defineProperty({}, "bad", {
	enumerable: true, get: () => ++getters
});
refuse(() => fromObject(hostile));
check(getters === 0);

/** Check the public type errors without executing invalid calls. */
function typeRejections(): void
{
	// @ts-expect-error Raw results grant no dictionary capability.
	raw.lookup("x");
	// @ts-expect-error Canonical rows cannot be reordered through this declaration.
	present.entries.reverse();
	// @ts-expect-error Tree payloads preserve Lean naturals as bigint.
	hashTrees({ pairs: [["k", { kind: "leaf", n: 7 }]] });
	// @ts-expect-error String keys only.
	entryTrees({ pairs: [[3, leaf]] });
	// @ts-expect-error Nested recursive values and ordinary trees are distinct.
	nestedTrees(input);
}
console.log(JSON.stringify({ host: "ts", checks, rejected }));
void typeRejections;
