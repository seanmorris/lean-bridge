/**
 * Independent ESM caller and worker. No private package imports.
 *
 * @file
 */
import assert from "node:assert/strict";
import { once } from "node:events";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { createViews } from "@vo/live-probe";
import * as legacy from "@vo/probe";

let checks = 0, rejected = 0;
const eq = (v, expected) => {
	assert.deepEqual(v, expected);
	++checks;
};
const reject = async(promise, pattern) => {
	await assert.rejects(promise, pattern);
	++rejected;
};
const leaf = n => ({ kind: "leaf", n: BigInt(n) });
const branch = (...pairs) => ({ kind: "branch", children: { pairs } });
const tree = (...xs) => ({ kind: "children", xs });
const close = async(...values) => {
	for(const v of values) await v.close();
};
const s = await createViews();
/**
 * Check typed pass-back before taking the first snapshot of the result.
 *
 * @param value - Source View.
 * @param expected - Expected snapshot.
 */
async function checkPass(value, expected)
{
	const before = await s.stats(), passed = await value.passBack();
	const after = await s.stats();
	eq(after.snapshots, before.snapshots);
	eq(after.passes, before.passes + 1);
	eq(await passed.snapshot(), expected);
	await passed.close();
}

/** Exercise checked and recursive roots and their independent lifetimes. */
async function roots()
{
	const value = { item: 1n << 120n, count: 2n }, invalid = { ...value, count: 0n };
	await reject(s.checked(invalid), /rejected/);
	const root = await s.checked(value);
	await reject(root.replaceFields(invalid), /rejected/);
	await reject(root.replaceFields({ ...value, item: -1n }), TypeError);
	const changed = await root.replaceFields({ ...value, count: 9n });
	eq((await changed.snapshot()).count, 9n);
	await checkPass(root, value);
	eq(await changed.child(0), undefined);
	await close(root, changed);

	const original = tree(tree(leaf(1)), leaf(2));
	const source = structuredClone(original), pending = s.tree(source);
	source.xs.length = 0;
	const owner = await pending;
	const [a, b] = await Promise.all([owner.child(0), owner.child(1)]);
	const deep = await a.child(0), kept = await deep.retain(), sibling = await b.retain();
	await reject(a.transfer(), /invalid/);
	await a.close();
	eq(await deep.snapshot(), leaf(1));
	eq(await owner.child(2), undefined);
	await reject(owner.child(-1), RangeError);
	const edited = await owner.replaceElement(1, kept);
	eq(await edited.snapshot(), tree(tree(leaf(1)), leaf(1)));
	const variant = await owner.replaceVariant(b);
	eq(await variant.snapshot(), leaf(2));
	await reject(owner.replaceElement(2, kept), /rejected/);
	await reject(owner.replaceElement(0, {}), /Foreign/);
	const alien = await createViews();
	try
	{
		const foreign = await alien.tree(leaf(9));
		await reject(owner.replaceVariant(foreign), /Foreign/);
		await reject(s.take(await foreign.transfer()), /Foreign/);
	}
	finally
	{
		await alien.close();
	}
	const snapshot = await owner.snapshot();
	snapshot.xs[1].n = 0n;
	await checkPass(owner, original);
	await close(owner, owner);
	await reject(deep.info(), /stale/);
	await reject(b.snapshot(), /stale/);
	await reject(b.retain(), /stale/);
	await reject(owner.passBack(), /stale/);
	await close(deep, b);
	eq(await kept.snapshot(), leaf(1));
	eq(await sibling.snapshot(), leaf(2));
	const borrow = await edited.child(0), ticket = await edited.transfer();
	await reject(borrow.info(), /stale/);
	await reject(edited.snapshot(), /stale/);
	const moved = await s.take(ticket);
	await reject(s.take(ticket), /stale/);
	await ticket.close();
	await moved.visit(async pin => {
		await moved.close();
		await reject(s.close(), /busy/);
		eq((await pin.info()).size, 2);
	});
	await reject(variant.visit(() => { throw new Error("callback"); }), /callback/);
	await close(kept, sibling, variant);
}

/** Compare raw pairs, entries, hash maps and nested projections. */
async function dictionaries()
{
	const bad = { pairs: [["dup", leaf(1)], ["dup", leaf(2)]] };
	const raw = await s.entries(bad), next = await s.tree(leaf(7));
	eq(Object.hasOwn(raw, "lookup"), false);
	const changed = await raw.replaceElement(0, next);
	eq((await changed.snapshot()).pairs[0], ["dup", leaf(7)]);
	await checkPass(raw, bad);
	const nested = await s.nested(branch(...bad.pairs)), n = await s.nested(leaf(4));
	const edited = await nested.replaceElement(1, n), variant = await nested.replaceVariant(n);
	eq((await edited.snapshot()).children.pairs[1], ["dup", leaf(4)]);
	eq(await variant.snapshot(), leaf(4));
	await checkPass(nested, branch(...bad.pairs));
	await reject(next.replaceVariant(n), /invalid/);
	for(const name of ["entryTrees", "hashTrees"])
	{
		await reject(s[name](bad), /rejected/);
		const input = { pairs: [["z", leaf(1)], ["", leaf(2)]] };
		const dict = await s[name](input);
		eq(Object.hasOwn(dict, "replaceElement"), false);
		eq(await dict.lookup("absent"), undefined);
		eq(await (await dict.lookup("")).snapshot(), leaf(2));
		await reject(dict.insert("z", next), /rejected/);
		await reject(dict.remove("absent"), /missing/);
		await reject(dict.insert("new", n), /invalid/);
		await reject(dict.lookup("\ud800"), TypeError);
		const inserted = await dict.insert("é\0🧪", next);
		eq(await (await inserted.lookup("é\0🧪")).snapshot(), leaf(7));
		eq(await inserted.lookup("e\u0301\0🧪"), undefined);
		const removed = await inserted.remove("z");
		eq(await removed.lookup("z"), undefined);
		await checkPass(dict, { pairs: input.pairs.slice().reverse() });
		await close(dict, inserted, removed);
	}
	await reject(s.nestedTrees(branch(["inner", branch(...bad.pairs)])), /rejected/);
	const selected = await s.nestedTrees(branch(["one", leaf(1)]));
	const child = await selected.lookup("one");
	await reject(child.lookup("bad"), /invalid/);
	await reject(selected.replaceVariant(n), /invalid/);
	const added = await selected.insert("two", child);
	const dropped = await added.remove("one"), replaced = await added.replaceVariant(child);
	eq(await dropped.snapshot(), branch(["two", leaf(1)]));
	eq(await replaced.snapshot(), leaf(1));
	await checkPass(selected, branch(["one", leaf(1)]));
	await close(raw, changed, next, nested, n, edited, variant, selected, added, dropped, replaced);
}

/** Verify recovery on rejection and terminal retirement after a crash. */
async function faults()
{
	let invoked = 0;
	const trap = () => { ++invoked; throw new Error("invoked"); };
	await reject(s.tree({ kind: "leaf", /** Reject accidental property reads. */ get n() { return trap(); } }), TypeError);
	await reject(s.tree(new Proxy(leaf(2), { get: trap, ownKeys: trap })), TypeError);
	eq(invoked, 0);
	const cycle = tree();
	cycle.xs.push(cycle);
	await reject(s.tree(cycle), TypeError);
	let chain = leaf(1);
	for(let i = 0; i < 63; ++i) chain = tree(chain);
	const deep = await s.tree(chain);
	let cursor = deep;
	for(let i = 0; i < 63; ++i) cursor = await cursor.child(0);
	eq(await cursor.snapshot(), leaf(1));
	await reject(s.tree(tree(chain)), TypeError);
	await reject(deep.replaceElement(0, deep), /limit/);
	eq(await deep.snapshot(), chain);
	await deep.close();

	const root = await s.tree(tree(leaf(4), leaf(5)));
	const baseline = await s.stats();
	await s.failAfter(0);
	await reject(root.retain(), /allocation/);
	await reject(root.passBack(), /allocation/);
	await reject(root.replaceVariant(root), /allocation/);
	await reject(root.snapshot(), /allocation/);
	await s.failAfter(1);
	await reject(root.snapshot(), /allocation/);
	await s.failAfter(null);
	eq(await s.stats(), baseline);
	eq(await root.snapshot(), tree(leaf(4), leaf(5)));
	await root.close();
	const doomed = await createViews();
	const stranded = await doomed.tree(leaf(9));
	const request = stranded.snapshot();
	const outcome = reject(request, /retired/);
	await doomed.retire();
	await outcome;
	await reject(stranded.info(), /retired/);
	await reject(doomed.tree(leaf(1)), /retired/);
}

/** Prove that a worker can only export a detached value. */
async function worker()
{
	const owner = await s.tree(tree(leaf(42)));
	assert.throws(() => parentPort.postMessage(owner), { name: "DataCloneError" });
	const child = await owner.child(0), kept = await child.retain();
	await owner.close();
	await reject(child.info(), /stale/);
	const value = await kept.snapshot();
	await kept.close();
	const stats = await s.stats();
	await s.close();
	parentPort.postMessage({ value, live: stats.live, owners: stats.owners });
}

try
{
	if(!isMainThread) await worker();
	else
	{
		eq(Object.hasOwn(legacy, "createViews"), false);
		eq(legacy.tree(leaf(4)), leaf(4));
		await roots();
		await dictionaries();
		await faults();
		const thread = new Worker(new URL(import.meta.url)), exit = once(thread, "exit");
		const [result] = await once(thread, "message");
		eq(result, { value: leaf(42), live: 0, owners: 0 });
		eq(await exit, [0]);
		const stats = await s.stats();
		eq([stats.owners, stats.live, stats.allocations], [0, 0, 0]);
		await s.close();
		await reject(s.stats(), /retired/);
		console.log(JSON.stringify({ host: "js", checks, rejected, stats, worker: "closed" }));
	}
}
finally
{
	await s.close();
}
