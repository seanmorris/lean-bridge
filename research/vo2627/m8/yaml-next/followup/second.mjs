/** Compare normalization's scalar-text contract with typed and byte-stable round trips. */
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {isDeepStrictEqual} from "node:util";
import assert from "node:assert/strict";
import {root} from "../cases.mjs";
const [original,out]=process.argv.slice(2).map(p=>resolve(p));
const run=(cwd,source,tag)=>{
    const rows=JSON.parse(readFileSync(source));
    const selected=rows.map((r,index)=>({...r,index})).filter(r=>r.normalize[0]==="ok");
    const dest=join(out,tag);
    mkdirSync(dest);
    const paths=selected.map((r,i)=>{
        const f=join(dest,i+".yaml");
        writeFileSync(f,r.normalize[1]);return f;
    });
    const replay=execFileSync("lake",["env","lean","--run",join(root,"demos/lean-yaml/Expect.lean"),...paths],{cwd,encoding:"utf8"});
    const results=replay.trim().split("\n").map(s=>JSON.parse(s));
    assert.equal(results.length,selected.length);
    const changed=k=>results.flatMap((r,i)=>isDeepStrictEqual(r[k],selected[i][k])?[]:[selected[i].index]);
    return {tag,count:selected.length,typed:changed("parse"),text:changed("normalize")};
};
const summaries=[
    run(original,join(import.meta.dirname,"../evidence/direct.json"),"unmodified"),
    run(join(out,"port"),join(out,"fixed/direct.json"),"proposed")
];
console.log(JSON.stringify(summaries,null,2));
