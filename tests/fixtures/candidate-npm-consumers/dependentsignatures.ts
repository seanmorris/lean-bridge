import {dependent} from "dependentsignatures";

// These type checks do not replace the value checks: both valid and invalid Fin values are bigint.
if(false) {
	// @ts-expect-error A second argument is required.
	dependent(1n);
	// @ts-expect-error Machine numbers cannot stand in for arbitrary-precision Nat.
	dependent(1n,0);
}
const huge=2n**130n+1n, accepted: string[]=[],refused: string[][]=[],recoveries: string[]=[];
const call=(bound: bigint,value: bigint): string=>{
	const actual: bigint=dependent(bound,value);
	if(actual!==bound+value) throw new Error("Incorrect dependent return");
	return String(actual);
};
for(const [b,v] of [[1n,0n],[10n,9n],[huge,huge-1n]]) accepted.push(call(b,v));
for(const [b,v] of [[0n,0n],[9n,9n],[8n,9n],[huge,huge]])
{
	try {dependent(b,v);}
	catch(error)
	{
		if(!(error instanceof Error) || !error.message.startsWith("dependent.") || !error.message.endsWith("must be bigint below "+b)) throw error;
		refused.push([String(b),String(v)]);recoveries.push(call(v+1n,v));continue;
	}
	throw new Error("The installed package did not check the live bound");
}
console.log(JSON.stringify({accepted,refused,recoveries}));
