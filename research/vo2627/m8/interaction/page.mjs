/** Read one selection and commit its values to a React list. */
import { createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { open } from "@vo/browser-probe";

const now = () => performance.now();
const check = ok => { if (!ok) throw Error("invalid selection or cleanup"); };
const input = {kind:"children", xs:Array.from({length:128}, (_,n)=>({kind:"leaf",n:BigInt(n)}))};
const List = ({values}) => h("ol", null, values.map((n,i)=>h("li",{key:i},String(n)+" ")));

globalThis.selectRows = async () => {
    const target = document.querySelector("main");
    const ui = createRoot(target);
    const started = now();
    const {route,views:s,copies:api} = await open();
    const ready = now();
    const root = await s.tree(input);
    const opened = now();
    let commits = 0;
    const results = [];
    const actions = {
        copy: ids => {
            const data = api.tree(input);
            return ids.map(i=>data.xs[i].n);
        },
        snapshot: async ids => {
            const data = await root.snapshot();
            return ids.map(i=>data.xs[i].n);
        },
        children: async ids => {
            const values = [];
            for (const i of ids) {
                const v = await root.child(i);
                try { values.push((await v.snapshot()).n); }
                finally { await v.close(); }
            }
            return values;
        }
    };
    async function batch(op, width, count) {
        let read = 0, total = 0;
        for (let i=0; i<count; ++i) {
            const ids = Array.from({length:width}, (_,j)=>(127-i*7-j)&127);
            const before = now();
            const values = await actions[op](ids);
            const loaded = now();
            flushSync(()=>ui.render(h(List,{values})));
            const end = now();
            read += loaded-before;
            total += end-before;
            check(target.querySelectorAll("li").length === width && target.textContent === ids.join(" ")+" ");
            commits++;
        }
        return {op,read,total};
    }
    try {
        for (const width of [1,16,128]) {
            const order = Object.keys(actions);
            for (const op of order) await batch(op,width,4);
            for (let run=0; run<6; run++) {
                const rows = [];
                for (const op of order) rows.push(await batch(op,width,16));
                results.push({width,run,rows});
                order.push(order.shift());
            }
        }
    } finally {
        ui.unmount();
        await root.close();
    }
    const final = await s.stats();
    check(final.live===0 && final.owners===0 && final.allocations===0 && target.textContent==="");
    await s.close();
    return {route,open:ready-started,root:opened-ready,commits,results,final};
};
