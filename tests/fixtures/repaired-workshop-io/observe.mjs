/** @file Check the order and synchronous failure boundary of a real application-owned IO member. */
export class Meter
{
	constructor(level){this.level=level;this.calls=0;this.raise=null;}
	read(){return this.level;}
	identity()
	{
		this.calls++;if(this.raise)this.raise();return this;
	}
}
/** Exercise the public export, including an application exception and an unrelated invalid argument. */
export function observe(call)
{
	const meter=new Meter(0),upper=new Meter(0xffffffff),levels=[],order=[];
	if(call(meter)!==meter||meter.calls!==1)throw Error("IO did not run synchronously");
	levels.push(meter.read());order.push("return");
	const sentinel=new Error("meter disconnected");meter.raise=()=>{throw sentinel;};
	let failure;try{call(meter);}catch(error){failure=error;}
	if(failure!==sentinel||meter.calls!==2)throw Error("IO replaced or postponed the application exception");order.push("throw");
	let invalid;try{call({});}catch(error){invalid=error;}
	if(!(invalid instanceof TypeError)||invalid===sentinel||meter.calls!==2)throw Error("foreign object was not rejected before the IO member");order.push("refused");
	meter.raise=null;
	if(call(meter)!==meter||meter.calls!==3||call(upper)!==upper||upper.calls!==1)throw Error("same binding did not recover");
	order.push("recover");levels.push(upper.read());return {levels,order,calls: [meter.calls,upper.calls]};
}
