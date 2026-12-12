/** @file Observe demand, overlapping pulls, pending cancellation and finalization through the installed public API. */
import {withHosts} from "@lean-bridge/workshop-host-example";
import {taskRuntimeStats,waitTaskRuntimeIdle} from "@lean-bridge/runtime";
/** Application-owned object. Reads mean Lean produced a value; a write means its finalizer actually ran. */
export class Meter
{
	/**
	 * Create an untouched application meter.
	 *
	 * @param level - Initial meter reading.
	 */
	constructor(level){this.value=level;this.reads=0;this.writes=0;}
	/** Current reading of this object. */
	get level(){return this.value;}
	/**
	 * Record a finalizer write even if it writes the same value twice.
	 *
	 * @param n - Value supplied to the host setter by Lean.
	 */
	set level(n){this.value=n;this.writes++;}
	/** Count actual demands. */
	read(){this.reads++;return this.level;}
	/** Return this exact application object. */
	identity(){return this;}
}
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const rejection=p=>p.then(()=>{throw Error("Unexpected fulfilled pull");},e=>e);
/**
 * No timers: request twice and cancel within one owner event-loop turn before completion can be delivered.
 *
 * @param alternate - Smoke-test another reading in React and the worker.
 * @param open - Open a real cursor; the strict TypeScript caller supplies its own typed entry point.
 */
export async function observe(alternate,open)
{
	const level=alternate?17:13,first=new Meter(level),later=new Meter(level+1);
	const cursor=open(first),fresh=open(later);
	check(cursor[Symbol.asyncIterator]()===cursor&&!cursor[Symbol.iterator]&&!first.reads&&!later.reads,"Cursor must wait for demand");
	const outstanding=cursor.next();check(taskRuntimeStats().pending===1,"First pull was not registered");
	const cancelled=rejection(outstanding),busy=rejection(cursor.next());
	check(taskRuntimeStats().pending===1,"Second next admitted another pull");
	const closing=cursor.return("stopped");
	const [reason,overlap,closed]=await Promise.all([cancelled,busy,closing]);
	check(reason?.code==="operation-cancelled"&&overlap instanceof Error&&/outstanding pull/u.test(overlap.message),"Cancellation and competing demand were not distinct");
	check(closed.done&&closed.value==="stopped"&&first.level===0&&first.writes===1&&!later.reads&&!later.writes,"Closing did not drain exactly one cursor");
	check((await cursor.next()).done&&(await cursor.return()).done&&first.writes===1,"Closed cursor resumed or finalized twice");
	const delivered=fresh.next(),extra=rejection(fresh.next()),item=await delivered,refusal=await extra;
	check(!item.done&&item.value===later&&later.level===level+1&&later.reads===1&&!later.writes,"Outstanding demand lost its result");
	check(refusal instanceof Error&&/outstanding pull/u.test(refusal.message),"Second next was queued or yielded");
	check((await fresh.next()).done&&(await fresh.return()).done&&later.level===0&&later.reads===1&&later.writes===1,"Terminal cleanup did not run exactly once");
	return {level,busy: true,reason: reason.code,returned: closed.value,delivered: later.reads,writes: [first.writes,later.writes]};
}
/**
 * Close the application and verify the runtime drained without shutting down its other clients.
 *
 * @param api - Installed host binding.
 */
export async function finish(api)
{
	await api.dispose();await waitTaskRuntimeIdle();const s=taskRuntimeStats();
	check(["pending","frames","notifications","nativeOwners","allocations","hostPins","hostErrors"].every(k=>s[k]===0),"Cursor leaked native or host state");
}
/**
 * Bind the installed component to the application's meter.
 *
 * @param alternate - Run the second input from React and the worker.
 */
export async function exercise(alternate)
{
	const api=withHosts({Box: Meter});
	try
	{return await observe(alternate,b=>api.open_cursor(b));}
	finally
	{await finish(api);}
}
