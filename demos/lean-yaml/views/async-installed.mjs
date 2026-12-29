/** @file Exercise worker affinity and retirement in a source-free YAML install. */
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { connectYamlViews } from "./async.mjs";

const start = options => connectYamlViews(new Worker(new URL("./worker-node.mjs", import.meta.url)), options);
const a = start(), b = start();
try
{
	const [left, right] = await Promise.all([
		a.parse("tasks: [lint, test]\nretries: 9007199254740993\nother: 7\n")
		, b.parse("99\n")
	]);
	const doc = await left.at(0);
	const [tasks, again, replacement] = await Promise.all([doc.get("tasks"), doc.get("tasks"), doc.get("other")]);
	assert.equal(again, tasks);
	assert.equal(await doc.get("tasks"), tasks);
	assert.equal(await left.at(0), doc);
	assert.equal(await doc.keyAt(0), await doc.keyAt(0));
	assert.equal(await tasks.size(), 2);
	assert.equal(await tasks.kind(), "seq");
	assert.equal((await (await doc.keyAt(0)).snapshot()).s, "tasks");
	const keys = [];
	for await(const [key] of doc.entries()) keys.push((await key.snapshot()).s);
	assert.deepEqual(keys, ["tasks", "retries", "other"]);
	assert.equal(await doc.get("absent"), undefined);
	assert.equal(await tasks.at(2), undefined);
	await assert.rejects(tasks.at(-1), RangeError);
	const retries = await doc.get("retries");
	(await retries.snapshot()).n = 0n;
	assert.equal((await retries.snapshot()).n, 9007199254740993n);
	const stopped = AbortSignal.abort();
	await assert.rejects(tasks.kind({ signal: stopped }), { name: "AbortError" });
	await assert.rejects(tasks.size({ signal: stopped }), { name: "AbortError" });
	await assert.rejects(retries.snapshot({ signal: stopped }), { name: "AbortError" });
	await assert.rejects(doc.get("tasks", { signal: stopped }), { name: "AbortError" });
	await assert.rejects(doc.get("absent", { signal: stopped }), { name: "AbortError" });
	assert.equal(await doc.get("tasks"), tasks);
	await assert.rejects(doc.withKey("x", await right.at(0)), TypeError);
	await assert.rejects(doc.withKey("x", {}), TypeError);
	await assert.rejects(a.parse("["), TypeError);
	const [retained, edited, changed] = await Promise.all([
		tasks.retain()
		, doc.withKey("retries", replacement)
		, tasks.withIndex(1, replacement)
	]);
	assert.equal((await (await doc.get("retries")).snapshot()).n, 9007199254740993n);
	assert.equal((await (await edited.get("retries")).snapshot()).n, 7n);
	assert.equal((await (await changed.at(1)).snapshot()).n, 7n);
	assert.equal(await left.dispose(), true);
	assert.equal(await left.dispose(), false);
	await assert.rejects(tasks.snapshot(), ReferenceError);
	await assert.rejects(tasks.size(), ReferenceError);
	await assert.rejects(tasks.kind(), ReferenceError);
	await assert.rejects(retries.snapshot(), ReferenceError);
	await assert.rejects(doc.get("tasks"), ReferenceError);
	await assert.rejects(doc.get("absent"), ReferenceError);
	await assert.rejects(edited.withKey("expired", replacement), ReferenceError);
	assert.equal((await (await retained.at(0)).snapshot()).s, "lint");
	const abort = new AbortController();
	abort.abort();
	await assert.rejects(retained.snapshot({ signal: abort.signal }), { name: "AbortError" });
	assert.equal(await retained.dispose(), true);
	assert.equal(await a.close(), true);
	await assert.rejects(edited.kind(), ReferenceError);
	await assert.rejects(edited.get("retries"), ReferenceError);
	const controller = new AbortController();
	const waiting = right.snapshot({ signal: controller.signal });
	const queued = right.size();
	controller.abort();
	await assert.rejects(waiting, { name: "AbortError" });
	await assert.rejects(queued, { name: "AbortError" });
	await assert.rejects(right.kind(), ReferenceError);
}
finally
{
	await Promise.all([a.close(), b.close()]);
}
const slow = start({ timeoutMs: 1 });
await assert.rejects(slow.parse("1"), { name: "TimeoutError" });
await assert.rejects(slow.parse("2"), ReferenceError);
console.log("Installed YAML worker checks passed");
