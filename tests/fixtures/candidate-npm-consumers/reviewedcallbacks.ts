/** @file Strict, executable TypeScript consumer of the installed bounded-callback package. */
import {counter,scaler,three,visit} from "reviewedcallbacks";

const seen: string[]=[],values: string[]=[],refused: string[]=[],recovered: string[]=[];
const reply=(v: bigint): bigint=>(v+1n)%3n;
for(const v of [0n,1n,2n])
{
	const result: bigint=three(x=>{seen.push(String(x));return reply(x);},v);
	values.push(String(result));
}
const reject=(call: ()=>bigint,bad: bigint,bound: number,site: RegExp)=>{
	try
	{call();}
	catch(error)
	{
		if(!(error instanceof Error) || !site.test(error.message) || !error.message.endsWith(bad<0n?"non-negative bigint":"bigint below "+bound)) throw error;
		return;
	}
	throw new Error("Accepted an out-of-range bigint");
};
for(const bad of [-1n,3n,2n**200n])
{
	const entries: bigint[]=[];
	reject(()=>three(x=>{entries.push(x);return x;},bad),bad,3,/^three\.(?!result )\w+ must be /u);
	if(entries.length) throw new Error("Invalid input reached callback");
	recovered.push(String(three(reply,1n)));
	reject(()=>three(x=>{entries.push(x);return bad;},2n),bad,3,/^three\.\w+\.result must be /u);
	if(entries.join()!=="2") throw new Error("Invalid reply was not supplied by our callback");
	recovered.push(String(three(reply,2n)));refused.push(String(bad));
}
const visits: string[]=[],sum: bigint=visit(x=>{visits.push(String(x));return x;});
const scale=scaler(3n),count=counter(8n);
try
{
	for(const bad of [10n,2n**200n]) reject(()=>scale(bad),bad,10,/^scaler\.result\.arg0 must be /u);
	console.log(JSON.stringify({seen,values,refused,recovered,visits,sum: String(sum),scaled: [0n,9n].map(v=>String(scale(v))),counts: [0n,1n,2n,10n,16n].map(v=>String(count(v)))}));
} finally
{count.dispose();scale.dispose();}

const staticTypeControls=()=>{
	// @ts-expect-error Fin inputs must be bigint, not number.
	three(reply,1);
	// @ts-expect-error A bounded callback cannot return number.
	three(()=>1,0n);
	// @ts-expect-error Lean returns a bigint.
	const word: number=three(reply,0n);
	void word;
};
void staticTypeControls;
