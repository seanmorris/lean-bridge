/** Public, strict TypeScript client of the installed HostNull release. */
import * as api from "host-null-demo";

function same(a: unknown,b: unknown): void {
	if(JSON.stringify(a)!==JSON.stringify(b)) throw Error("HostNull value changed");
}
let invalid=0;
function refused(f: ()=>unknown): void {
	try { f(); } catch { invalid++;return; }
	throw Error("Invalid HostNull value was accepted");
}
same(api.echo(null),null);same(api.echo(0xffffffff),0xffffffff);
same(api.nullableOption(null),null);same(api.nullableOption({tag:"none"}),{tag:"none"});
same(api.optionalNullable({tag:"some",value:null}),{tag:"some",value:null});
const packet: api.Packet={direct:null,nullableOption:{tag:"none"},optionalNullable:{tag:"some",value:null}};
same(api.echoPacket(packet),packet);
let calls=0;
same(api.callHost(null,v=>{same(v,null);calls++;return {tag:"some",value:42};}),{tag:"some",value:42});
same(api.callHost(42,v=>{same(v,42);calls++;return null;}),null);
const f=api.makeClosure(null);same(f(0),null);same(f.dispose(),true);refused(()=>f(null));
// @ts-expect-error An explicit undefined is not a nullable UInt32.
refused(()=>api.echo(undefined));
// @ts-expect-error The outer Option must be tagged even if its contained value is null.
refused(()=>api.optionalNullable(null));
// @ts-expect-error Undefined is not a valid field value.
refused(()=>api.echoPacket({...packet,direct:undefined}));
// @ts-expect-error Invalid input must be refused before callback entry.
refused(()=>api.callHost(undefined,()=>{calls++;return null;}));
// @ts-expect-error Undefined is not a valid nullable callback reply.
refused(()=>api.callHost(null,()=>undefined));
same(calls,2);same(api.echo(17),17);
console.log(JSON.stringify({positions:5,nestedOptionDistinct:true,calls,invalid,recovered:17}));
