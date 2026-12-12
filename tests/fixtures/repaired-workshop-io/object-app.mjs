/** @file Call the immediate Lean IO binding from the installed component in the current realm. */
import {withHosts} from "@lean-bridge/workshop-host-example";
import {Meter,observe} from "./observe.mjs";
export async function exerciseObjects()
{
	const api=withHosts({Box: Meter});
	try{return observe(value=>api.identity(value));}
	finally{await api.dispose();}
}
