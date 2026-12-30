/* global Worker */
/**
 * Exercise dedicated module workers. The harness can withhold a real reply
 * or replay it on another connection. The installed client has no test hooks.
 *
 * @file
 */
import { connect as tickets } from "@vo/ticket-browser/client";
import { connect as yaml } from "@vo/yaml-browser/client";

const start = role => role === "ticket"
	? new Worker(new URL("./ticket.mjs", import.meta.url), { type: "module" })
	: new Worker(new URL("./yaml.mjs", import.meta.url), { type: "module" });

/**
 * Open a real worker. Attach observation before the connection listener.
 *
 * @param role - Browser component.
 * @param timeout - Request timeout.
 */
export function launch(role, timeout = 30000)
{
	const worker = start(role);
	const recorded = { count: 0, last: null, intercept: null };
	worker.addEventListener("message", event => {
		++recorded.count;
		recorded.last = event.data;
		if(recorded.intercept)
		{
			event.stopImmediatePropagation();
			const hook = recorded.intercept;
			recorded.intercept = null;
			hook(event.data);
		}
	});
	const api = (role === "ticket" ? tickets : yaml)(worker, timeout);
	const replay = data => worker.dispatchEvent(new MessageEvent("message", { data }));
	return { worker, api, recorded, replay };
}
const aborted = () => {
	const controller = new AbortController();
	controller.abort();
	return { signal: controller.signal };
};
const create = (role, api, n) => role === "ticket" ? api.make(BigInt(n), "gate" + n) : api.parse("n: " + n);
const borrow = async(role, root) => role === "ticket" ? root.primary() : (await root.at(0)).get("n");
const number = (role, copy) => role === "ticket" ? copy.serial : copy.n;
const exercise = async(role, check, refuse) => {
	const test = (name, passed) => check(role + " worker " + name, passed);
	const deny = (name, fn, error) => refuse(role + " worker " + name, fn, error);
	const a = launch(role), b = launch(role);
	let oldReply;
	try
	{
		const [root, foreign] = await Promise.all([create(role, a.api, 42), create(role, b.api, 99)]);
		oldReply = b.recorded.last;
		const child = await borrow(role, root), other = await borrow(role, foreign);
		const kept = await child.retain();
		test("cached handle", child === await borrow(role, root));
		const copy = await child.snapshot();
		test("matching copy", number(role, copy) === 42n);
		test("data only", !Object.hasOwn(a.recorded.last, "handle") && !Object.hasOwn(copy, "dispose"));
		await deny("cannot clone proxy", () => structuredClone(child), "DataCloneError");
		const stats = await a.api.stats(), before = a.recorded.count;
		await deny("abort warmed snapshot", () => child.snapshot(aborted()), "AbortError");
		test("cancel before send", a.recorded.count === before);
		if(role === "ticket")
		{
			await deny("abort repeated primary", () => root.primary(aborted()), "AbortError");
			test("live label", await kept.label() === "gate42" && await child.serial() === 42n);
		}
		else
		{
			const doc = await root.at(0);
			test("warm hit and miss", await doc.get("n") === child && await doc.get("none") === undefined);
			test("warm scalar fields", await doc.kind() === "map" && await doc.size() === 1n);
			const count = a.recorded.count;
			await deny("abort cached kind", () => doc.kind(aborted()), "AbortError");
			await deny("abort cached size", () => doc.size(aborted()), "AbortError");
			await deny("abort cached hit", () => doc.get("n", aborted()), "AbortError");
			await deny("abort cached miss", () => doc.get("none", aborted()), "AbortError");
			test("aborted lookups send nothing", count === a.recorded.count);
			await deny("foreign worker", () => doc.withKey("n", other), "TypeError");
			await deny("unregistered proxy", () => doc.withKey("n", { ...child }), "TypeError");
			await deny("bad syntax", () => a.api.parse("["), "TypeError");
			const replacement = await a.api.parse("9"), item = await replacement.at(0);
			const edited = await doc.withKey("n", item);
			const sequence = await a.api.parse("[1, 2]"), items = await sequence.at(0);
			await deny("bad index", () => items.withIndex(2, item), "TypeError");
			const changed = await items.withIndex(1, item);
			test("edit plus recovery", (await (await edited.get("n")).snapshot()).n === 9n
				&& (await (await changed.at(1)).snapshot()).n === 9n
				&& (await (await items.at(1)).snapshot()).n === 2n && (await child.snapshot()).n === 42n);
			for(const value of [edited, changed, sequence, replacement]) await value.dispose();
		}
		test("two owners", stats.owners === 2);
		test("double close", await root.dispose() && !await root.dispose());
		await deny("expired borrow", child.snapshot, "ReferenceError");
		test("independent survivor", number(role, await kept.snapshot()) === 42n);
		await kept.dispose();
		const after = await a.api.stats();
		test("balanced", after.owners === 0 && after.leases === 0);
		const stranded = await create(role, a.api, 11);
		const borrowed = await borrow(role, stranded);
		test("shutdown", await a.api.close() && !await a.api.close());
		await deny("post-close child", borrowed.snapshot, "ReferenceError");
		await deny("post-close root", () => create(role, a.api, 1), "ReferenceError");

		const controller = new AbortController();
		const waiting = other.snapshot({ signal: controller.signal }), queued = b.api.stats();
		const active = deny("in-flight abort", () => waiting, "AbortError");
		const pending = deny("queued abort", () => queued, "AbortError");
		controller.abort();
		await Promise.all([active, pending]);
		await deny("retired after cancellation", other.snapshot, "ReferenceError");
	}
	finally
	{
		await Promise.all([a.api.close(), b.api.close()]);
	}

	const delayed = launch(role, 100);
	delayed.recorded.intercept = () => {};
	try
	{
		await deny("deadline", () => create(role, delayed.api, 17), "TimeoutError");
		await deny("after deadline", () => create(role, delayed.api, 18), "ReferenceError");
	}
	finally
	{ await delayed.api.close(); }

	const replacement = launch(role);
	try
	{
		const pending = create(role, replacement.api, 71);
		replacement.replay({ ...oldReply, value: 4095 });
		const renewed = await pending;
		const current = await borrow(role, renewed);
		test("new connection identity", oldReply.token !== replacement.recorded.last.token);
		const prior = replacement.recorded.last;
		const reading = current.snapshot();
		replacement.replay({ ...prior, value: 4095 });
		test("late replies ignored", number(role, await reading) === 71n);
		await renewed.dispose();
		test("replacement shutdown", await replacement.api.close());
		await deny("replacement expired", current.retain, "ReferenceError");
	}
	finally
	{ await replacement.api.close(); }

	const wrong = start(role === "ticket" ? "yaml" : "ticket");
	const mismatched = (role === "ticket" ? tickets : yaml)(wrong);
	try
	{
		await deny("wrong component", () => create(role, mismatched, 5), /Wrong worker reply/u);
		await deny("wrong component retired", mismatched.stats, "ReferenceError");
	}
	finally
	{ await mismatched.close(); }

	const altered = launch(role);
	altered.recorded.intercept = reply => altered.replay({ ...reply, op: "different" });
	try
	{
		await deny("wrong operation reply", () => create(role, altered.api, 3), "TypeError");
		await deny("bad reply retires", () => altered.api.stats(), "ReferenceError");
	}
	finally
	{ await altered.api.close(); }
	return { original: "42", replacement: "71", leases: 0 };
};

/**
 * Check both worker implementations in sequence.
 *
 * @param check - Assertion collector.
 * @param refuse - Expected rejection collector.
 */
export async function runWorker(check, refuse)
{
	const ticket = await exercise("ticket", check, refuse);
	const document = await exercise("yaml", check, refuse);
	return { ticket, document };
}
