/** Identical measurements beside both independently executed host suites. */
import {tree,type Tree} from "@vo/probe";
import {createViews} from "@vo/live-probe";

function check(valid:unknown):asserts valid {
    if(!valid) throw new Error("discard this measurement");
}
const sum=(t:Tree)=>{
    check(t.kind==="children" && t.xs.length===128);
    let n=0n;
    for(const leaf of t.xs){
        check(leaf.kind==="leaf");
        n+=leaf.n;
    }
    return n;
};
const input:Tree={kind:"children",xs:Array.from({length:128},(_,i)=>({kind:"leaf",n:BigInt(i)}))};
const last=(t:Tree)=>{
    check(t.kind==="children" && t.xs[127].kind==="leaf");
    return t.xs[127].n;
};
const now=()=>performance.now();
export async function measure(memory:()=>unknown){
    const before=memory();
    const start=now();
    check(sum(tree(input))===8128n);
    const first=now();
    const s=await createViews();
    const opening=now();
    const root=await s.tree(input);
    const ready=now();
    const held=memory();
    const read=async(i:number)=>{
        const child=await root.child(i);
        check(child);
        try{
            const leaf=await child.snapshot();
            check(leaf.kind==="leaf");
            return leaf.n;
        } finally { await child.close(); }
    };
    const workloads={
        one:[()=>last(tree(input)),async()=>last(await root.snapshot()),()=>read(127)],
        all:[()=>sum(tree(input)),async()=>sum(await root.snapshot()),async()=>{
            let total=0n;
            for(let i=0;i<128;i++)total+=await read(i);
            return total;
        }]
    };
    const batches=[];
    for(const name of ["one","all"] as const){
        const expected=name==="one"?127n:8128n;
        const count=name==="one"?4:2;
        const methods=workloads[name];
        for(const method of methods)check(await method()===expected);
        for(let batch=0;batch<6;batch++){
            const ms:number[]=[];
            for(let step=0;step<3;step++){
                const index=(batch+step)%3;
                const t=now();
                for(let n=0;n<count;n++)check(await methods[index]()===expected);
                ms[index]=now()-t;
            }
            batches.push({name,count,ms});
        }
    }
    const next=await s.tree({kind:"leaf",n:256n});
    const effects:Record<string,number[]>={};
    for(const [name,action] of Object.entries({
        pass:async()=>{const value=await root.passBack();await value.close();},
        edit:async()=>{const value=await root.replaceElement(0,next);await value.close();},
        miss:async()=>{check(await root.child(128)===undefined);}
    })){
        effects[name]=[];
        for(let n=0;n<6;n++){
            const t=now();
            for(let i=0;i<8;i++)await action();
            effects[name].push(now()-t);
        }
    }
    const edited=await root.replaceElement(0,next);
    check(sum(await edited.snapshot())===8384n && sum(await root.snapshot())===8128n);
    await edited.close();
    await next.close();
    const faults:string[]=[];
    async function refused(name:string,action:()=>Promise<unknown>,reason:RegExp){
        try{ await action(); }
        catch(error){
            check(error instanceof Error && reason.test(error.message));
            faults.push(name);
            return;
        }
        throw new Error("accepted "+name);
    }
    await s.failAfter(0);
    await refused("allocation",()=>root.child(5),/allocation/);
    await s.failAfter(null);
    await refused("async callback",()=>root.visit(async pin=>{
        check(sum(await pin.snapshot())===8128n);
        await Promise.resolve();
        throw Error("test callback exception");
    }),/test callback exception/);
    const recovered=await s.stats();
    check(recovered.live===1 && recovered.owners===1 && recovered.allocations===0);
    check(await read(127)===127n);
    const loaded=memory();
    const t=now();
    await root.close();
    const released=now();
    await refused("closed root",()=>root.snapshot(),/stale|closed/);
    const final=await s.stats();
    check(!final.owners&&!final.live&&!final.allocations&&final.passes===48);
    const empty=memory();
    const close=now();
    await s.close();
    const closed=now();
    await refused("retired session",()=>s.stats(),/retired/);
    const after=memory();
    return {firstCopy:first-start,open:opening-first,root:ready-opening,batches,effects,
        release:released-t,close:closed-close,faults,final,memory:{before,held,loaded,empty,after}};
}
