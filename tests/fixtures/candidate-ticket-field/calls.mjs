/** @file Submit and receive a real Lean-owned Ticket in the primary field, independently of its neighbors. */
import {observeTariff} from "./observer.mjs";
const {api,live}=await observeTariff(()=>import("owned-aggregates"));
const check=(ok,message)=>{if(!ok)throw new Error(message);};
/**
 * Swap two distinct live Tickets; then replace only the target field with an invalid or released lease.
 *
 * @param alternate - The mounted React and worker clients use their own wide value.
 * @param echo - Strict TypeScript can interpose its statically checked public call.
 */
export function exercise(alternate,echo=api.echoRecord)
{
	const start=live(),owners=new Set(),own=v=>{owners.add(v);return v;};
	const wide=(1n<<130n)+(alternate?9n:7n),zero=own(api.newTicket(0n,"zero")),large=own(api.newTicket(wide,"wide"));
	const row=(primary,neighbor)=>({primary,peers: [neighbor],spare: {tag: "none"},history: [],payload: {count: 0n,bytes: new Uint8Array()}});
	const inspect=(primary,neighbor)=>{
		const result=echo(row(primary,neighbor));own(result.primary);for(const v of result.peers)own(v);
		check(result.peers.length===1 && api.serial(result.peers[0])===api.serial(neighbor),"lost or substituted neighbor");
		check(api.label(result.primary)===api.label(primary),"substituted resource field");
		return api.serial(result.primary).toString();
	};
	let zeroValue,wideValue,recovery;const rejected=[];
	try
	{
		zeroValue=inspect(zero,large);wideValue=inspect(large,zero);
		const dead=api.newTicket(3n,"released");dead.dispose();
		for(const [tag,value,pattern] of [["lookalike",{serial: wide},/foreign|wrong.type|resource|lease/i],["released",dead,/disposed|expired/i]])
		{
			let failure;try
			{echo(row(value,zero));}catch(error)
			{failure=error;}
			check(failure instanceof Error && pattern.test(failure.message),"missing field-specific rejection: "+tag+" "+String(failure));rejected.push(tag);
		}
		recovery=inspect(large,zero);
	}
	finally
	{for(const v of owners)if(!v.disposed)v.dispose();}
	check(live()===start,"resource field leaked a lease");return {zero: zeroValue,wide: wideValue,rejected,recovery,after: live()};
}
