/**
 * External strict caller. Compile every refusal and run emitted JS.
 *
 * @file
 */
import { createViews, type Session, type TreeView, type HashTreesView,
	type NestedTreesView, type NestedView, type EntryTreesView } from "@vo/live-probe";
import { tree, type Tree } from "@vo/probe";

/**
 * Check invalid calls without executing them.
 *
 * @param s - Active View session.
 * @param t - Live tree.
 * @param n - Raw nested root.
 * @param selected - Selected nested root.
 * @param h - Hash projection.
 * @param entries - Entries projection.
 */
function typeChecks(s: Session, t: TreeView, n: NestedView,
	selected: NestedTreesView, h: HashTreesView, entries: EntryTreesView){
	// @ts-expect-error Arrays do not grant dictionary access.
	t.lookup("x");
	// @ts-expect-error A dictionary is not a raw array.
	h.replaceElement(0, t);
	// @ts-expect-error Closed carriers with different projections cannot mix.
	selected.replaceVariant(n);
	// @ts-expect-error Dictionary values must be compatible live values.
	h.insert("key", { kind: "leaf", n: 1n });
	// @ts-expect-error Hash and entry projections have different brands.
	const wrong: HashTreesView = entries;
	// @ts-expect-error Transfer requires a ticket.
	s.take(t);
	// @ts-expect-error A natural is a bigint.
	s.checked({ item: 1n, count: 1 });
	// @ts-expect-error No unchecked constructor.
	s.checkedRaw({ item: 1n, count: 0n });
	void wrong;
	}
void typeChecks;

let checks = 0;
/**
 * Record a successful assertion.
 *
 * @param ok - Required condition.
 */
function check(ok: boolean): asserts ok
{
	if(!ok) throw new Error("Installed View assertion failed");
	++checks;
}
const session = await createViews();
try
{
	const value: Tree = tree({ kind: "leaf", n: 81n });
	const leaf = await session.tree(value);
	const root = await session.tree({ kind: "children", xs: [value] });
	const borrowed = await root.child(0);
	check(borrowed !== undefined);
	const kept = await borrowed.retain();
	const edited = await root.replaceElement(0, leaf);
	const replaced = await edited.replaceVariant(kept);
	const passed: TreeView = await replaced.passBack();
	check((await session.stats()).snapshots === 0);
	const copy: Tree = await passed.snapshot();
	check(copy.kind === "leaf" && copy.n === 81n);
	await root.close();
	let stale = false;
	try
	{ await borrowed.info(); }
	catch(error)
	{ stale = error instanceof Error && error.message.includes("stale"); }
	check(stale);
	const moved: TreeView = await session.take(await kept.transfer());
	check((await moved.info()).kind === "leaf");
	const checked = await session.checked({ item: 1n, count: 1n });
	const changed = await checked.replaceFields({ item: 88n, count: 2n });
	check((await changed.snapshot()).count === 2n);
	const raw = await session.entries({ pairs: [] });
	const hash = await session.hashTrees(await raw.snapshot());
	const added = await hash.insert("key", moved);
	const got = await added.lookup("key");
	check(got !== undefined && (await got.info()).kind === "leaf");
	const empty = await added.remove("key");
	check((await empty.lookup("key")) === undefined);
	const pairs = await session.entryTrees(await added.snapshot());
	check((await pairs.snapshot()).pairs[0][0] === "key");
	const nested = await session.nested({ kind: "branch", children: { pairs: [["x", { kind: "leaf", n: 2n }]] } } as const);
	const selected = await session.nestedTrees(await nested.snapshot());
	const inner = await selected.lookup("x");
	check(inner !== undefined && (await inner.snapshot()).kind === "leaf");
	for(const v of [leaf, edited, replaced, passed, moved, checked, changed, raw
		, hash, added, empty, pairs, nested, selected]) await v.close();
	const stats = await session.stats();
	check(stats.live === 0 && stats.owners === 0 && stats.allocations === 0);
	console.log(JSON.stringify({ host: "ts", checks, expectedErrors: 8, stats }));
}
finally
{
	await session.close();
}
