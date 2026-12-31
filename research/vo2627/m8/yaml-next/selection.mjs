/** Client workload. Switch between two keys in a 64-setting configuration. */
import {parse} from "@lean-bridge/yaml";
import api from "@lean-bridge/yaml-views";
import {yamlViews} from "./demos/lean-yaml/views/api.mjs";
import {connectYamlViews} from "./demos/lean-yaml/views/async.mjs";
const now=()=>performance.now();
const ensure=condition=>{ if(!condition)throw Error("selection result or recovery"); };
const views=yamlViews(api);
const config=Array.from({length:64},(_,i)=>"setting"+i+": "+(i+1)+"\n").join("");
const toText=n=>n.toString();
export async function run(){
    const output=document.createElement("output");
    document.body.append(output);
    const started=now(), copy=parse(config).ok[0], copied=now();
    const owner=views.parse(config), doc=owner.unwrap().at(0), opened=now();
    const value=(map,k)=>map.pairs.find(([s])=>s.s===k)[1].n;
    const operations={
        copy:k=>value(copy,k),
        view:k=>doc.get(k).snapshot().n,
        snapshot:k=>value(doc.snapshot(),k)
    };
    const rows=[], builds=[];
    for(const [name,action] of Object.entries(operations))ensure(action("setting63")===64n);
    const order=Object.keys(operations);
    for(let b=0;b<9;b++){
        const actions=[];
        for(const name of order){
            const access=operations[name];
            let read=0,total=0,sum=0n;
            const before=now();
            for(let i=0;i<128;i++){
                const key=i%2?"setting63":"setting31";
                const t0=now(), n=access(key), t1=now();
                output.textContent=key+" = "+toText(n);
                const t2=now();
                read+=t1-t0;
                total+=t2-t0;
                sum+=n;
            }
            const elapsed=now()-before;
            ensure(output.textContent==="setting63 = 64" && sum===6144n);
            actions.push({name,read,total,elapsed});
        }
        rows.push(actions);
        order.push(order.shift());
    }
    // Include parse, one read, DOM update and disposal, with no held inputs reused.
    const fresh={
        copy:()=>value(parse(config).ok[0],"setting63"),
        view:()=>{
            const result=views.parse(config);
            try{return result.unwrap().at(0).get("setting63").snapshot().n;}
            finally{result.dispose();}
        }
    };
    for(let b=0;b<6;b++){
        const block={};
        for(const name of b%2?["view","copy"]:["copy","view"]){
            let sum=0n;
            const t0=now();
            for(let i=0;i<4;i++){
                const n=fresh[name]();
                output.textContent=toText(n);
                sum+=n;
            }
            block[name]=now()-t0;
            ensure(output.textContent==="64"&&sum===256n);
        }
        builds.push(block);
    }
    const old=doc.get("setting63");
    const changed=doc.withKey("setting63",doc.get("setting31"));
    ensure(changed.get("setting63").snapshot().n===32n && old.snapshot().n===64n);
    changed.dispose();
    owner.dispose();
    let stale=false;
    try{old.snapshot();}catch(e){stale=e instanceof ReferenceError;}
    ensure(stale);
    const client=()=>connectYamlViews(new Worker(new URL("./demos/lean-yaml/views/worker.mjs",import.meta.url),{type:"module"}));
    let worker=client();
    let cancel=false,interrupted=false,retired=false;
    try{
        const root=await worker.parse(config);
        const held=await (await root.at(0)).get("setting63");
        ensure((await held.snapshot()).n===64n);
        try{await held.snapshot({signal:AbortSignal.abort()});}catch(e){cancel=e.name==="AbortError";}
        ensure(cancel && (await held.snapshot()).n===64n);
        // Cancel a posted request before the reply is delivered. Both pending
        // requests must reject and a previously readable child must expire.
        const controller=new AbortController();
        const calls=Promise.allSettled([worker.parse(config,{signal:controller.signal}),root.snapshot()]);
        controller.abort();
        interrupted=(await calls).every(r=>r.status==="rejected" && r.reason.name==="AbortError");
        try{await held.snapshot();}catch(e){retired=e instanceof ReferenceError;}
        ensure(interrupted && retired && (await worker.close())===false);
    }finally{await worker.close();}
    worker=client();
    try{
        const root=await worker.parse("v: |+\n\nafter: 7\n");
        const v=await (await root.at(0)).get("v");
        const value=(await v.snapshot()).s;
        await root.dispose();
        return {copied:copied-started,opened:opened-copied,rows,builds,stale,cancel,interrupted,retired,value};
    }finally{await worker.close();output.remove();ensure(api.close()===true);}
}
globalThis.selectYaml=run;
