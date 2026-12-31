import {readFileSync} from "node:fs";
import {tests} from "../cases.mjs";
export const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
export const corpus=read("../followup/inputs.json");
export const expected=read("../followup/expected.json");
export const streams=[];
for(const style of ["|",">"])for(const field of [false,true])for(const position of [0,1,2]){
    for(const [body,value] of [["\n","\n"],["\n\n","\n\n"],["  x\n","x\n"],["  x\n\n","x\n\n"]]){
        const docs=["alpha\n","beta\n"];
        const wanted=["alpha","beta"];
        docs.splice(position,0,(field?"v: ":"")+style+"+\n"+body);
        wanted.splice(position,0,value);
        streams.push({input:"---\n"+docs.join("---\n"),wanted});
    }
}
export const streamInputs=streams.map(s=>s.input);
export const indexed=[...tests.slice(24),...corpus];
export const all=[...tests,...corpus,...streamInputs];
