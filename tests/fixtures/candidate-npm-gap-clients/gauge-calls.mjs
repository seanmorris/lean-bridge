/** @file Exercise the installed Gauge and Inspector packages through their public application-object fields. */
import {Pair,withHosts} from "@example/gauge-records";
import {withHosts as inspect} from "@example/record-peer";
import {exercise as original,Meter} from "./original.mjs";

/**
 * Reject bad object fields at the binding, then recover and pass a real field to an independent package.
 *
 * @param alternate - Bind in the opposite order and use a different meter reading.
 */
export function exercise(alternate)
{
	const baseline=original(alternate),api=withHosts({Box: Meter}),peer=inspect({Box: Meter});
	const first=new Meter(alternate?17:5),second=new Meter(91),rejected=[];
	/** Same visible methods as Meter, without its nominal JS class. */
	class ForeignMeter {}
	const fake={level: 3,reads: 0,read: Meter.prototype.read,identity: Meter.prototype.identity};
	for(const [name,other] of [["lookalike",fake],["wrong-class",Object.assign(new ForeignMeter(),fake)]])
	{
		const row=new Pair(first,new Uint8Array(),0n,other);
		try
		{
			let caught;try
			{api.flip(row);} catch(e)
			{caught=e;}
			if(!(caught instanceof TypeError) || first.reads!==0) throw Error("Invalid spare field reached the meter: "+name);
			rejected.push(name);
		}
		finally
		{row.dispose();}
	}
	const good=new Pair(first,new Uint8Array(),0n,second),out=api.flip(good);
	if(out.lead!==second || out.spare!==first || first.reads!==1) throw Error("The valid record did not recover");
	const kept=out.spare;good.dispose();out.dispose();api.dispose();
	if(peer.increment(kept)!==first || !peer.dispose()) throw Error("Independent package lost the application object");
	return {baseline,rejected,recovered: kept.level};
}
