/** Public ESM only. Each access returns the same BigInt checksum. */
import { open } from "@vo/browser-probe";

const check = b => { if (!b) throw new Error("measurement discarded"); };
const leaf = n => ({kind:"leaf",n:BigInt(n)});
const tree = {kind:"children",xs:Array.from({length:128},(_,n)=>leaf(n))};
const total = 127n*128n/2n;
const scan = t => t.xs.reduce((acc,x)=>acc+x.n,0n);
const now = () => performance.now();

export async function measure() {
    const t0=now();
    const {route,views:s,copies:api}=await open();
    const init=now();
    const root=await s.tree(tree);
    const opened=now();
    async function read(i) {
        const v=await root.child(i);
        try { return (await v.snapshot()).n; }
        finally { await v.close(); }
    }
    const one={
        copy:()=>api.tree(tree).xs[127].n,
        snapshot:async()=>(await root.snapshot()).xs[127].n,
        child:()=>read(127)
    };
    const all={
        copy:()=>scan(api.tree(tree)),
        snapshot:async()=>scan(await root.snapshot()),
        child:async()=>{
            let sum=0n;
            for(let i=0;i<128;i++) sum+=await read(i);
            return sum;
        }
    };
    const before=await s.stats();
    check(before.live===1 && before.owners===1 && before.allocations===0);
    const rows=[];
    for(const [name,actions,goal,count] of [["one",one,127n,64],["all",all,total,8]]) {
        const order=Object.keys(actions);
        for(const op of order) for(let i=0;i<4;i++) check(await actions[op]()===goal);
        for(let batch=0;batch<6;batch++) {
            const ms={};
            for (const op of order) {
                const start=now();
                for (let i=0;i<count;i++) check(await actions[op]()===goal);
                ms[op]=now()-start;
            }
            rows.push({name,count,ms});
            order.push(order.shift());
        }
    }
    const replacement=await s.tree(leaf(256));
    const tests={
        pass:async()=>{ const v=await root.passBack();await v.close(); },
        edit:async()=>{ const v=await root.replaceElement(0,replacement);await v.close(); },
        missing:async()=>{ check((await root.child(129))===undefined); }
    };
    const extra={};
    for(const [name,fn] of Object.entries(tests)) {
        for(let i=0;i<4;i++) await fn();
        extra[name]=[];
        for(let batch=0;batch<6;batch++) {
            const start=now();
            for(let i=0;i<64;i++) await fn();
            extra[name].push(now()-start);
        }
    }
    const edited=await root.replaceElement(0,replacement);
    check(scan(await edited.snapshot())===total+256n && scan(await root.snapshot())===total);
    await edited.close();
    await replacement.close();
    const release=now();
    await root.close();
    const released=now();
    const final=await s.stats();
    check(final.live===0 && final.owners===0 && final.allocations===0 && final.passes===388);
    const shutdown=now();
    await s.close();
    return {route,open:init-t0,root:opened-init,release:released-release,close:now()-shutdown,rows,extra,final};
}
