/** @file Exercise the proof-backed Interval through the public installed JavaScript API. */
/**
 * Return observations, including non-enumerable and symbol keys. A width of zero after a rejected
 * reply is a new successful call, not an exception swallowed by the application.
 *
 * @param api - Installed callbackcheckedrecords package.
 */
export function checkIntervalProof(api)
{
	const keys=value=>{
		const props=Reflect.ownKeys(value);
		if(props.length!==2 || !props.includes("lo") || !props.includes("hi"))throw Error("Interval exposed non-payload fields");
		return props.sort();
	};
	const upper=(1n<<128n)+1n,zero={lo: 0n,hi: 0n};let argument,entries=0;
	const replyWidth=api.callHost(api.withRecovery(v=>{
		argument=keys(v);++entries;if(v.lo!==1n || v.hi!==3n)throw Error("Wrong callback projection");
		return {lo: upper,hi: upper+7n};
	},zero));
	let rejected=false;
	try
	{api.callHost(api.withRecovery(()=>({lo: upper+1n,hi: upper}),zero));}
	catch(e)
	{if(!/failed \(5\)/u.test(String(e)))throw e;rejected=true;}
	const recovery=api.callHost(api.withRecovery(()=>zero,zero)),echo=api.makeMixedClosure(0n);
	try
	{
		const v=echo(0n,{lo: upper,hi: upper});if(v.lo!==upper || v.hi!==upper)throw Error("Wrong returned interval");
		return {argument,result: keys(v),entries,replyWidth: String(replyWidth),rejected,recovery: String(recovery)};
	}
	finally
	{echo.dispose();}
}
