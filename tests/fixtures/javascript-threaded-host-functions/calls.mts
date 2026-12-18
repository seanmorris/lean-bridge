/** @file Check retained function identity and disposal against the public declarations. */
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
	identity() { return this; }
}
const w=withHosts({Box}), x=new Box(7), f=w.remember(x);
const y:Box=f(x), n:number=w.reader(x)(1), b:boolean=f.dispose();
const p:Promise<Box>=w.map_box(y,f);
// @ts-expect-error -- immediate Lean IO returns a function, not a JS promise
w.remember(x).then(()=>{});
// @ts-expect-error -- capture leases and their native identities are not exposed
f.retain();
// @ts-expect-error -- the argument is a Box, not its level
f(n);
void b;
await p; await w.dispose();
