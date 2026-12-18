/** @file Exercise the installed asynchronous cursor with application-owned JavaScript meters. */
import {withHosts} from "@lean-bridge/workshop-host-example";
import {taskRuntimeStats,waitTaskRuntimeIdle} from "@lean-bridge/runtime";
import {failedPullCleanup} from "./terminal-delivery.mjs";

/** JavaScript owner whose reads and finalization writes are observable. */
class Meter
{
	/**
	 * Initialize the application's meter.
	 *
	 * @param level - Initial reading.
	 */
	constructor(level){this.level=level;this.reads=0;}
	/** Count one real host callback. */
	read(){this.reads++;return this.level;}
	/** Return the original owner. */
	identity(){return this;}
}
/**
 * Open two independent cursors, explicitly demand values, and observe ordinary and failed finalization.
 *
 * @param alternate - Vary the observed meter from the page and Node cases.
 */
export async function exercise(alternate)
{
	const api=withHosts({Box: Meter}),level=alternate?17:13;
	let cleanup,observedFailure;
	try
	{
		const early=new Meter(level),drain=new Meter(21),a=api.open_cursor(early),b=api.open_cursor(drain);
		if(a[Symbol.asyncIterator]()!==a || a[Symbol.iterator] || early.reads!==0 || drain.reads!==0) throw Error("Cursor was not lazy and asynchronous");
		const pending=a.next();if(typeof pending.then!=="function") throw Error("Pull was delivered synchronously");
		const yielded=await pending;if(yielded.done || yielded.value!==early || early.level!==level) throw Error("Lost the application meter");
		await a.return();await a.return();if(!(await a.next()).done || early.reads!==1 || early.level!==0 || drain.reads!==0) throw Error("Early close affected the other cursor");
		const item=await b.next();if(item.done || item.value!==drain || !(await b.next()).done || drain.level!==0 || drain.reads!==1) throw Error("Exhaustion did not close");
		cleanup=await failedPullCleanup(new Meter(99),m=>api.open_cursor(m));
		const recovery=new Meter(level),c=api.open_cursor(recovery);
		for await(const v of c)
		{if(v!==recovery) throw Error("Lost identity after rejection");break;}
		if(recovery.level!==0 || recovery.reads!==1) throw Error("Failed cursor contaminated the next call");
	}
	catch(error)
	{observedFailure=error;}
	try
	{await api.dispose();await waitTaskRuntimeIdle();}
	catch(error)
	{if(observedFailure) throw new AggregateError([observedFailure,error],"Cursor execution and cleanup both failed",{cause: error});throw error;}
	if(observedFailure) throw observedFailure;
	const stats=taskRuntimeStats();
	if(["pending","nativeOwners","hostPins","frames","notifications","hostErrors","allocations"].some(k=>stats[k]!==0)) throw Error("Cursor did not drain");
	return {level,early: true,exhausted: true,recovered: true,drained: true,cleanup};
}
