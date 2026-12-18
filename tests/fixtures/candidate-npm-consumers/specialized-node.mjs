/** @file Call closed specializations directly from application JavaScript. */
/**
 * Check concrete types, erased arguments, Lean-selected instances and recovery.
 *
 * @param request - Installed JavaScript execution request.
 * @param api - Public exports of the installed npm module.
 */
export function executeCorpus(request,api)
{
	if(request.module!=="specialized" || request.profile!=="node-javascript") throw new Error("Wrong installed client");
	const open=["echo","choose","first","duplicate"].filter(k=>k in api);
	const large=2n**200n,values=[api.echoWord(4294967295),api.echoText("λ"),String(api.echoNat(large))];
	const selected=api.chooseWord(false,9),explicit=api.firstTextWord("left",42),sum=String(api.doubleNat(large));
	let refused=0;
	for(const [fn,arg] of [[api.echoWord,-1],[api.echoWord,2**32],[api.echoText,5],[api.echoNat,-1n]])
	{
		try
		{fn(arg);}
		catch(e)
		{if(!(e instanceof Error)) throw e;refused++;continue;}
		throw new Error("Installed specialization accepted an invalid value");
	}
	return {open,values,selected,explicit,sum,refused,recovery: api.chooseWord(true,23)};
}
