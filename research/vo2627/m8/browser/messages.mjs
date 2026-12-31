/** Compare serial requests with one worker-side scan of the same root. */
const leaf = n => ({kind:"leaf",n:BigInt(n)});
const tree = {kind:"children",xs:Array.from({length:128},(_,n)=>leaf(n))};
const sum = t => t.xs.reduce((acc,x)=>acc+x.n,0n);
const check = value => { if (!value) throw new Error("invalid worker sample"); };

async function scan(read) {
    let total=0n;
    for (let i=0;i<128;i++) total+=await read(i);
    return total;
}

if (typeof document==="undefined") {
    let client, root;
    async function read(index) {
        const child=await root.child(index);
        try { return (await child.snapshot()).n; }
        finally { await child.close(); }
    }
    const operations={
        ping:index=>BigInt(index),
        start:async()=>{
            const {open}=await import("./index.mjs");
            client=await open();
            root=await client.views.tree(tree);
            return {route:client.route,before:await client.views.stats()};
        },
        read,
        loop:()=>scan(read),
        reduce:async()=>sum(await root.snapshot()),
        snapshot:()=>root.snapshot(),
        stop:async()=>{
            await root.close();
            const final=await client.views.stats();
            await client.views.close();
            return final;
        }
    };
    self.onmessage=async({data:{id,op,index}})=>{
        try {
            check(Object.hasOwn(operations,op));
            self.postMessage({id,value:await operations[op](index)});
        } catch(e) { self.postMessage({id,error:String(e)}); }
    };
}

export async function measureMessages() {
    const now=()=>performance.now();
    const begin=now();
    const worker=new Worker(new URL("./messages.mjs",import.meta.url),{type:"module"});
    let id=0;
    function request(op,index) {
        const current=++id;
        return new Promise((resolve,reject)=>{
            worker.onerror=e=>reject(new Error(e.message));
            worker.onmessage=({data})=>{
                if (current!==data.id || data.error) reject(new Error(data.error||"unexpected reply"));
                else resolve(data.value);
            };
            worker.postMessage({id:current,op,index});
        });
    }
    try {
        check(await request("ping",127)===127n);
        const ready=now();
        const {route,before}=await request("start");
        const opened=now();
        check(before.owners===1 && before.live===1 && before.allocations===0 && before.snapshots===0);
        const read=i=>request("read",i);
        const workloads=[
            ["one",32,127n,{ping:()=>request("ping",127),child:()=>read(127)}],
            ["all",2,8128n,{
                serial:()=>scan(read),
                loop:()=>request("loop"),
                reduce:()=>request("reduce"),
                snapshot:async()=>sum(await request("snapshot"))
            }]
        ];
        const rows=[];
        for (const [name,count,goal,actions] of workloads) {
            const order=Object.keys(actions);
            for (const op of order) for(let n=0;n<2;n++) check(await actions[op]()===goal);
            for(let batch=0;batch<6;batch++) {
                const ms={}, requests={};
                for(const op of order) {
                    const previous=id, start=now();
                    for(let n=0;n<count;n++) check(await actions[op]()===goal);
                    ms[op]=now()-start;
                    requests[op]=id-previous;
                    check(requests[op]===count*(op==="serial"?128:1));
                }
                rows.push({name,count,ms,requests});
                order.push(order.shift());
            }
        }
        const releasing=now();
        const final=await request("stop");
        const close=now()-releasing;
        check(final.owners===0 && final.live===0 && final.allocations===0 && final.snapshots===3806);
        return {route,ready:ready-begin,open:opened-ready,close,rows,final,requests:id};
    } finally { worker.terminate(); }
}
