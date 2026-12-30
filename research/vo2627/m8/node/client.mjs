import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
const [host,order]=process.argv.slice(2);
const start=performance.now();
const modules=["@vo/probe","@vo/live-probe"];
if (order==="view-first") modules.reverse();
for(const name of modules) await import(name);
const importMs=performance.now()-start;
const runtime=import.meta.resolve("@vo/live-runtime");
assert.equal(fileURLToPath(runtime),process.cwd()+"/node_modules/@vo/live-runtime/runtime.mjs");
const children=()=>readFileSync("/proc/self/task/"+process.pid+"/children","utf8").trim().split(/\s+/).filter(Boolean);
const sample=()=>{
    globalThis.gc();
    const pids=children();
    const native=pids.map(pid=>{
        const text=readFileSync("/proc/"+pid+"/smaps_rollup","utf8");
        return Number(text.match(/^Rss:\s+(\d+) kB$/m)[1])*1024;
    });
    const {rss,heapUsed,external}=process.memoryUsage();
    return {rss,heapUsed,external,native};
};
const {measure}=await import("./compiled/measure.mjs");
const result=await measure(sample);
for(const name of ["copies","dictionaries","views"]){
    await import((host==="js"?"./":"./compiled/")+name+".mjs");
}
assert.deepEqual(children(),[]);
console.log(JSON.stringify({importMs,...result}));
