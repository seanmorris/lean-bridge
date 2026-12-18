/** @file Observe delivery at the public boundary; no timing threshold substitutes for a pending operation. */
/**
 * Fail an observation the public task contradicted.
 *
 * @param condition - Evaluation through the installed API.
 * @param why - Diagnostic for the missing behavior.
 */
const expect=(condition,why)=>{if(!condition) throw new Error(why);};
/**
 * Run the same settlement assertions through the caller's own generated package binding.
 *
 * @param port - Actual installed task operation, values and owner-local cleanup.
 */
export async function observe(port)
{
	const entered=Promise.withResolvers(),reply=Promise.withResolvers();
	let settled=0,visits=0,inspections=0;
	try
	{
		const task=port.run(async value=>{expect(value===port.input,"wrong host argument");visits++;entered.resolve();return reply.promise;});
		const outcome=task.then(()=>{settled++;return "unexpected-success";},e=>{settled++;return e.code;});
		await entered.promise;await new Promise(done=>setTimeout(done,0));
		expect(!settled && port.read()===port.input,"owner did not progress while the task was pending");
		expect(task.cancel()===true,"pending task did not accept cancellation");
		const reason=await outcome;expect(reason==="operation-cancelled" && task.cancel()===false,"not a single cancelled settlement");
		// Resolving now must not convert, pin or publish the stale reply.
		const stale=new Proxy(port.result,{getPrototypeOf: target=>{inspections++;return Reflect.getPrototypeOf(target);}});
		reply.resolve(stale);await Promise.resolve();await new Promise(done=>setTimeout(done,0));
		const cause={reason: "application sentinel"};
		const bad=port.run(()=>{throw cause;});
		try
		{await bad;throw new Error("expected the callback to fail");}
		catch(e)
		{expect(port.wasCallbackError(e,cause),"callback failure did not retain its original cause");}
		const fresh=port.run(async value=>{expect(value===port.input,"stale task replaced new arguments");return port.result;});
		const value=await fresh;expect(value===port.result && !fresh.cancel(),"completed task was still cancellable");
		expect(settled===1 && visits===1 && inspections===0,"late reply changed the outcome");
		return {turnWhilePending: true,reason,cancelledSettlements: settled,lateInspections: inspections,recovered: value.level,completedCancel: false};
	}
	finally
	{
		reply.resolve(port.result);await port.dispose();
	}
}
