/** Instrument the consumer only, after archive and caller admission. */
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";
const [client, runner] = process.argv.slice(2);
const source = f => readFileSync(join(import.meta.dirname,"../browser",f),"utf8");
function patch(text,old,replacement) {
    assert.equal(text.split(old).length,2,old);
    return text.replace(old,()=>replacement);
}
const collect=`
    const bytes=[];
    const arenas=new Set();
    const original={};
    for (const name of ["instantiate","instantiateStreaming"]) {
        if (!WebAssembly[name]) continue;
        original[name]=WebAssembly[name];
        WebAssembly[name]=async (...args)=>{
            const created=await original[name](...args);
            const instance=created.instance??created;
            for (const scope of [instance.exports,...Object.values(args[1]??{})]) {
                for(const value of Object.values(scope)) {
                    if(value instanceof WebAssembly.Memory) arenas.add(value);
                }
            }
            return created;
        };
    }
    const point=()=>bytes.push({
        wasm:[...arenas].map(m=>m.buffer.byteLength),
        js:performance.memory?.usedJSHeapSize??null
    });
    const session=await open().finally(()=>{ Object.assign(WebAssembly,original); });
    check(arenas.size===1);
    const {route,views:s,copies:api}=session;
    point();`;
let measured=patch(source("measure.mjs"),"const {route,views:s,copies:api}=await open();",collect);
measured=patch(measured,"const release=now();","point(); const release=now();");
measured=patch(measured,"return {route,open:", "point(); return {bytes,route,open:");
writeFileSync(join(client,"measure.mjs"),measured);
let caller=patch(source("exercise.mjs"),"const start=performance.now();",
    "const access=await measure();\n    const start=performance.now();");
caller=patch(caller,"ms:{open:","ms:{access,open:");
writeFileSync(join(client,"exercise.mjs"),'import {measure} from "./measure.mjs";\n'+caller);
writeFileSync(runner,patch(source("browser.mjs"),"const browser=await",
    'if(engine==="chromium") options.args=["--enable-precise-memory-info"];\n        const browser=await'));
