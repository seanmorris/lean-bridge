import { exercise } from "./exercise.mjs";
import { open } from "@vo/browser-probe";

let held;
self.onmessage=async({data:{route,hold}})=>{
    try {
        if(hold) {
            const client=await open();
            held=await client.views.tree({kind:"leaf",n:41n});
            self.postMessage({held:await held.snapshot()});
            return;
        }
        const result=await exercise("worker",route);
        self.postMessage({result});
    } catch(e) { self.postMessage({failure:String(e)+" "+e.stack}); }
};
