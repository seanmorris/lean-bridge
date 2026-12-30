/** Expected scalar values are specified independently of either parser. */
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
export const root=process.env.YAML_BRIDGE_INPUTS || resolve(import.meta.dirname,"../../../..");
const {scenarios}=await import(resolve(root,"site-smgen/l4yaml/scenarios.mjs"));
const read=name=>JSON.parse(readFileSync(resolve(root,name),"utf8"));
export const expected=read("demos/lean-yaml/expected.json");
export const {documents,values}=read("integrations/l4yaml/backport.json");
export const controls=[...read("integrations/l4yaml/cases.json").map(r=>r[2]),
    ...scenarios.flatMap(s=>s.variants.map(v=>v[1]))];
export const blocks=[];
for(const style of ["|",">"])for(const chomp of ["","-","+"])for(const field of [false,true]){
    for(const indent of ["","2"])for(const n of [0,1,2,3]){
        const header=(field?"v: ":"")+style+indent+chomp;
        const input=header+"\n"+"\n".repeat(n)+(field?"after: 7\n":"");
        blocks.push({input,field,value:chomp==="+"?"\n".repeat(n):""});
    }
    // Nonempty controls exercise the final content break for each policy.
    for(const n of [1,2,3]){
        const input=(field?"v: ":"")+style+chomp+"\n  text"+"\n".repeat(n)+(field?"after: 7\n":"");
        blocks.push({input,field,value:"text"+"\n".repeat(chomp==="+"?n:chomp==="-"?0:1)});
    }
}
export const tests=[...expected.map(row=>row.input),...documents.map(d=>d.input),...controls,...blocks.map(b=>b.input)];
