/**
 * Run the same public calls in Node, a page, a React component and a dedicated worker.
 *
 * @param request - Requested module.
 * @param api - The installed package's public exports.
 * @file Installed JavaScript caller for bounded arguments and replies.
 */
export function executeCorpus(request,api)
{
	if(request.module!=="reviewedcallbacks") throw new Error("Wrong bounded-callback package");
	const reply=v=>(v+1n)%3n,seen=[],values=[],refused=[],recovered=[];
	for(const input of [0n,1n,2n])
		values.push(String(api.three(v=>{seen.push(String(v));return reply(v);},input)));
	const rejects=(call,bad,bound,site)=>{
		try
		{call();}
		catch(error)
		{
			const message=String(error.message);
			if(!site.test(message) || !message.endsWith(bad<0n?"non-negative bigint":"bigint below "+bound)) throw error;
			return;
		}
		throw new Error("Accepted "+bad+" outside Fin "+bound);
	};
	for(const bad of [-1n,3n,2n**200n])
	{
		let calls=0;
		rejects(()=>api.three(v=>{calls++;return v;},bad),bad,3,/^three\.(?!result )\w+ must be /u);
		if(calls!==0) throw new Error("Invalid argument reached application code");
		recovered.push(String(api.three(reply,1n)));
		rejects(()=>api.three(v=>{if(v!==2n) throw new Error("Wrong callback argument");calls++;return bad;},2n),bad,3,/^three\.\w+\.result must be /u);
		if(calls!==1) throw new Error("Did not reject the application's reply");
		refused.push(String(bad));recovered.push(String(api.three(reply,2n)));
	}
	const visits=[],sum=api.visit(v=>{visits.push(String(v));return v;});
	const scale=api.scaler(3n),counter=api.counter(8n);
	try
	{
		for(const bad of [10n,2n**200n]) rejects(()=>scale(bad),bad,10,/^scaler\.result\.arg0 must be /u);
		return {seen,values,refused,recovered,visits,sum: String(sum),scaled: [0n,9n].map(v=>String(scale(v))),counts: [0n,1n,2n,10n,16n].map(v=>String(counter(v)))};
	}
	finally
	{counter.dispose();scale.dispose();}
}
