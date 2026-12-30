/** Exercise the installed indexed npm pilot in Node or a browser. */
import {normalize} from "@lean-bridge/l4yaml";
export function checkPilot(inputs){
    const results=[];
    for(const input of inputs){
        const row=normalize(input);
        if(typeof row.ok==="string"){
            const again=normalize(row.ok);
            results.push(["ok",row.ok,again.ok===row.ok?"stable":again.ok===undefined?"rejected":"changed"]);
        }else if(typeof row.error==="string"){
            results.push(["error",row.error,""]);
        }else throw Error("missing result");
    }
    return results;
}
globalThis.checkPilot=checkPilot;
