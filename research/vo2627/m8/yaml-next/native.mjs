/** Record unmodified reader, guarded writer, indexed pilot and View behavior. */
import {execFileSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
import {blocks,root,tests,controls,documents} from "./cases.mjs";

const [tree,output,phase]=process.argv.slice(2);
const cwd=resolve(tree),dir=resolve(output);
const pilot=join(root,"integrations/l4yaml");
mkdirSync(dir,{recursive:true});
const paths=tests.map((input,i)=>{
    const path=join(dir,i+".yaml");
    writeFileSync(path,input);
    return path;
});
const lean=(program,args=[])=>{
    const raw=execFileSync("lake",["env","lean","--run",program,...args],{cwd,encoding:"utf8",maxBuffer:32*1024*1024});
    return raw.trim().split("\n").map(line=>JSON.parse(line));
};
const save=(name,v)=>writeFileSync(join(dir,name+".json"),JSON.stringify(v,null,2)+"\n");
if(phase!=="indexed"){
    const rows=lean(join(root,"demos/lean-yaml/Expect.lean"),paths);
    assert.deepEqual(rows.map(r=>r.input),tests);
    save("direct",rows);
    const [keys]=lean(join(pilot,"BackportValues.lean"));
    save("keys",keys);
    console.log("Captured",rows.length,"stream outcomes and",keys.length,"hand-built keys");
}
if(phase!=="direct"){
    const first=paths.length-blocks.length;
    const read=lean(join(import.meta.dirname,"Scanner.lean"),paths.slice(first));
    assert.equal(read.length,blocks.length);
    save("scanners",read);
    const rows=lean(join(pilot,"BackportPilot.lean"),paths.slice(first-controls.length-documents.length));
    assert.equal(rows.length,documents.length+controls.length+blocks.length);
    save("indexed",rows);
    console.log("Captured",read.length,"three-way comparisons and",rows.length,"indexed round trips");
}
