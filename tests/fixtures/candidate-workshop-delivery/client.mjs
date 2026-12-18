/** @file JavaScript application's real installed Workshop binding. */
import {withHosts,JavaScriptCallbackError} from "@lean-bridge/workshop-host-example";
import {taskRuntimeStats,waitTaskRuntimeIdle} from "@lean-bridge/runtime";
import {observe} from "./observe.mjs";

/** The application, rather than Lean, owns these objects. */
class Meter
{
	/**
	 * Store an initial reading.
	 *
	 * @param level - Initial application value.
	 */
	constructor(level){this.level=level;}
	/** Read the value through the application's own object. */
	read(){return this.level;}
	/** Return the same application object. */
	identity(){return this;}
}
/** Start an independent binding in the current realm. */
export async function open()
{
	const api=withHosts({Box: Meter}),input=await api.start(7),result=new Meter(42);
	return {
		input
		, result
		, run: fn=>api.map_box(input,fn)
		, read: ()=>api.identity(input)
		, wasCallbackError: (e,cause)=>e instanceof JavaScriptCallbackError && e.cause===cause
		, dispose: async()=>{await api.dispose();await waitTaskRuntimeIdle();const stats=taskRuntimeStats();for(const key of ["frames","pending","nativeOwners","notifications","hostPins","hostErrors"]) if(stats[key]!==0) throw new Error("unreleased "+key);}
	};
}
/** Drive the public JavaScript API. */
export async function run(){return observe(await open());}
