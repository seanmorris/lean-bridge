import {withHosts,JavaScriptCallbackError} from "@lean-bridge/workshop-host-example";
import {closeTaskRuntime,waitTaskRuntimeIdle,taskRuntimeStats} from "@lean-bridge/runtime";
import {observe,type Task} from "./observe.mjs";
class Meter {
    constructor(public level:number) {}
    read():number {return this.level;}
    identity():this {return this;}
}
const api=withHosts({Box:Meter});
try {
    const input:Meter=await api.start(7), result=new Meter(42);
    if(false) {
        // @ts-expect-error A callback may not produce an arbitrary number instead of a Meter.
        api.map_box(input,async () => 42);
    }
    const data=await observe<Meter>({
        input,result,run(fn) {
            const task:Task<Meter>=api.map_box(input,fn);
            return task;
        },
        read:()=>api.identity(input),
        wasCallbackError:(e,cause)=>e instanceof JavaScriptCallbackError && e.cause===cause,
        dispose:async()=>{
            await api.dispose();await waitTaskRuntimeIdle();
            const s=taskRuntimeStats();
            if(s.frames || s.pending || s.nativeOwners || s.notifications || s.hostPins || s.hostErrors) throw Error("bindings not drained");
        }
    });
    console.log(JSON.stringify(data));
} finally {await closeTaskRuntime();}
