import { open } from "@vo/browser-probe";
import { assert } from "./assert.mjs";
import { copySuite, dictionarySuite, viewSuite } from "./cases.mjs";

const leaf=n=>({kind:"leaf",n:BigInt(n)});
const checked = (value,label) => { if (!value) throw new Error(label); };
export async function exercise(role, route) {
    checked(role==="worker" ? typeof document==="undefined" && self instanceof DedicatedWorkerGlobalScope :
        typeof document==="object","wrong realm");
    const start=performance.now();
    const client=await open();
    const initialized=performance.now();
    const {copies:api,views:s}=client;
    try {
        assert.deepEqual(route,client.route);
        const tree={kind:"children",xs:Array.from({length:128},(_,i)=>leaf(i))};
        assert.deepEqual(api.tree(tree),tree);
        const first=performance.now();
        const copies=copySuite(api);
        const dictionaries=dictionarySuite(api);
        const root=await s.tree(tree);
        const saved=await root.child(127);
        let refused=false;
        try {
            if (role==="worker") self.postMessage(root);
            else structuredClone(root);
        } catch(error) { refused=error.name==="DataCloneError"; }
        checked(refused,"live handle escaped its realm");
        const measure=async fn=>{
            for(let i=0;i<8;i++) await fn();
            const t=performance.now();
            for(let i=0;i<64;i++) await fn();
            return performance.now()-t;
        };
        const copyMs=await measure(()=>assert.deepEqual(api.tree(tree).xs[127],leaf(127)));
        const snapshotMs=await measure(async()=>assert.deepEqual((await root.snapshot()).xs[127],leaf(127)));
        const borrowMs=await measure(async()=>{
            const child=await root.child(127);
            try { assert.deepEqual(await child.snapshot(),leaf(127)); } finally { await child.close(); }
        });
        const detached=await saved.snapshot();
        await root.close();
        await assert.rejects(saved.snapshot(),/stale/);
        await saved.close();
        const views=await viewSuite(client);
        assert.throws(()=>api.tree(tree),/retired/);
        return {role,route,copies,dictionaries,views,detached,refused,
            ms:{open:initialized-start,first:first-initialized,copy:copyMs,snapshot:snapshotMs,borrow:borrowMs}};
    } finally { await s.close(); }
}
