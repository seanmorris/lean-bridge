/**
 * Exercise accepted values and confirm a failed check leaves the next call usable.
 *
 * @param request - Host execution request.
 * @param api - Installed public package.
 * @file Public two-argument consumer shared by Node, browser pages, React and workers.
 */
export function executeCorpus(request,api)
{
	if(request.module!=="dependentsignatures" || typeof api.dependent!=="function") throw new Error("Missing dependent(bound, value)");
	const accepted=[],refused=[],recoveries=[],huge=2n**130n+1n;
	const accept=(bound,value)=>{const actual=api.dependent(bound,value);if(actual!==bound+value) throw new Error("Wrong dependent result");return String(actual);};
	const reject=(bound,value)=>{
		try
		{api.dependent(bound,value);}
		catch(error)
		{
			if(!String(error.message).startsWith("dependent.") || !String(error.message).endsWith("must be bigint below "+bound)) throw error;
			refused.push([String(bound),String(value)]);recoveries.push(accept(value+1n,value));return;
		}
		throw new Error("Accepted value outside Fin bound: "+value+"/"+bound);
	};
	accepted.push(accept(1n,0n),accept(10n,9n),accept(huge,huge-1n));
	reject(0n,0n);reject(9n,9n);reject(8n,9n);reject(huge,huge);
	return {accepted,refused,recoveries};
}
