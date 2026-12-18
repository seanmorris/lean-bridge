/** @file Check callback arguments and results supplied by the application against the public declarations. */
import {withHosts} from "@lean-bridge/workshop-host-example";
/** Application class supplied to the generated host bindings. */
class Box
{
	/** Value read by the host. */
	public level: number;

	/**
	 * Create a box with the level requested by the host.
	 *
	 * @param level - Value returned by the reader.
	 */
	constructor(level: number)
	{
		this.level = level;
	}

	/** Read the value passed to the constructor. */
	read() { return this.level; }

	/** Return the same application instance. */
	identity(): this { return this; }

	/** Exercise a method available only on the supplied class. */
	extra(): true { return true; }
}
const w=withHosts({Box}),b=await w.start(2);
const result:Box=await w.map_box(b,async value=>{value.extra();return value;});
const scalar:number=await w.project_box(b,value=>value.read());
const other:Box=await w.select_box(scalar,n=>new Box(n));
void [result,other];
// @ts-expect-error The callback must return the supplied class, not a scalar.
w.map_box(b,async value=>value.read());
// @ts-expect-error A callback accepting only a number cannot receive a Box.
w.project_box(b,(n:number)=>n+1);
await w.dispose();
