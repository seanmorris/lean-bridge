import { createElement, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { exercise } from "./exercise.mjs";
import { open } from "@vo/browser-probe";
import { assert } from "./assert.mjs";

const runWorker=(route,hold)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});
    const timeout=setTimeout(()=>{worker.terminate();reject(new Error("worker timeout"));},60000);
    worker.onerror=e=>{ clearTimeout(timeout);worker.terminate();reject(new Error(e.message)); };
    worker.onmessage=({data})=>{
        clearTimeout(timeout);
        worker.terminate();
        if (data.failure) reject(new Error(data.failure));
        else resolve(data);
    };
    worker.postMessage({route,hold});
});

async function react(route) {
    const target=document.querySelector("main");
    const ui=createRoot(target);
    const mounted=Promise.withResolvers(), current=Promise.withResolvers(), done=Promise.withResolvers();
    let cleanup, commits=0;
    function Panel({previous}) {
        const [text,setText]=useState("pending");
        useEffect(()=>{
            let active=true, session;
            if(previous) {
                open().then(async client=>{
                    session=client.views;
                    const root=await session.tree({kind:"leaf",n:23n});
                    mounted.resolve(root);
                    await current.promise;
                    if (active) {
                        commits++;
                        setText("stale");
                    }
                }).catch(mounted.reject);
            } else {
                exercise("react",route).then(value=>{
                    if (!active) throw new Error("current effect unmounted early");
                    flushSync(()=>setText(value.detached.n.toString()));
                    commits++;
                    done.resolve(value);
                }).catch(done.reject);
            }
            return ()=>{
                active=false;
                if(session) cleanup=session.close();
            };
        },[previous]);
        return createElement("output",null,text);
    }
    try {
        flushSync(()=>ui.render(createElement(Panel,{key:1,previous:true})));
        const root=await mounted.promise;
        flushSync(()=>ui.render(createElement(Panel,{key:2,previous:false})));
        await cleanup;
        await assert.rejects(root.snapshot(),/retired/);
        current.resolve();
        const result=await done.promise;
        assert.deepEqual([commits,target.textContent],[1,"127"]);
        return {...result,commits,oldSessionClosed:true};
    } finally { ui.unmount(); }
}

globalThis.qualify=async route=>{
    const page=await exercise("page",route);
    const component=await react(route);
    const {held}=await runWorker(route,true);
    assert.deepEqual(held,{kind:"leaf",n:41n});
    const {result}=await runWorker(route,false);
    assert.deepEqual(result.detached,{kind:"leaf",n:127n});
    return [page,component,{...result,restarted:true}];
};
globalThis.tryOpen=async()=>{
    try { const {views}=await open();await views.close();return "accepted"; }
    catch(e) { return e.message; }
};
