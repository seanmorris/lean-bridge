/** Runs unchanged in Node and in an installed Vite browser build. */
import * as copy from "@lean-bridge/yaml";
import bindings from "@lean-bridge/yaml-views";
import {yamlViews} from "./demos/lean-yaml/views/api.mjs";
import {typed,text} from "./demos/lean-yaml/oracle-results.mjs";

const views=yamlViews(bindings);
const requireValue=ok=>{if(!ok)throw Error("YAML lifetime or read mismatch");};
export function exercise(inputs){
    const rows=[];
    for(const input of inputs){
        const parse=typed(copy.parse(input));
        const owner=views.parse(input);
        let child, view;
        try {
            if(parse[0]==="ok"){
                const list=owner.unwrap();
                const snapshot=list.snapshot();
                requireValue(snapshot.kind==="seq");
                view=typed({ok:snapshot.items});
                child=list.at(0);
                if(child && child.kind==="map" && input.startsWith("v: ")){
                    const leaf=child.get("v");
                    requireValue(leaf.snapshot().s===parse[1][0].map[0][1]);
                }
            }else{
                let message;
                try { owner.unwrap(); } catch(e){message=e.message;}
                requireValue(message===parse[1]);
                view=["error",message];
            }
        }finally{owner.dispose();}
        if(child){
            let expired=false;
            try{child.snapshot();}catch(e){expired=e instanceof ReferenceError;}
            requireValue(expired);
        }
        const normalize=text(copy.normalize(input)),canonical=text(copy.canonical(input));
        const reread=([status,yaml])=>status==="ok"?typed(copy.parse(yaml)):null;
        rows.push({input,parse,view,normalize,canonical,normalRead:reread(normalize),canonicalRead:reread(canonical)});
    }
    return rows;
}
globalThis.exercise=exercise;
