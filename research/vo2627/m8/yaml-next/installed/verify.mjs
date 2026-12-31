/** Require byte-level parity with the native corpus and inspect successful rereads. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {read,all,streams,indexed,corpus,expected} from "./samples.mjs";

const [folder,...names]=process.argv.slice(2);
const base=resolve(folder);
const json=path=>JSON.parse(readFileSync(join(base,path)));
const lines=path=>readFileSync(path,"utf8").trim().split("\n").map(s=>JSON.parse(s));
const digest=data=>createHash("sha256").update(JSON.stringify(data)).digest("hex");
assert.deepEqual([corpus.length,streams.length,indexed.length,all.length],[1566,48,1727,1799]);
const sources=["control","writeronly","ordinary","reviewed","python","base-python","indexed","base-indexed"];
const checkStream=(file,count,refused)=>{
    const rows=lines(join(base,file+".jsonl"));
    assert.equal(rows.length,48);
    for(const [i,r] of rows.entries()){
        assert.equal(r.input,streams[i].input);
        assert.deepEqual(r.before,streams[i].wanted);
    }
    assert.equal(rows.filter(r=>!isDeepStrictEqual(r.before,r.after)).length,count);
    assert.equal(rows.filter(r=>r.guarded[0]==="error").length,refused);
    return rows;
};
const native=[checkStream("base-streams",36,36),checkStream("streams",0,36),checkStream("fixed-streams",0,0)];
assert.deepEqual(native[1].map(r=>r.dump),native[2].map(r=>r.dump));
const summary=[];
for(const name of names.length?names:sources){
    assert.ok(sources.includes(name));
    const rows=json(name+"-node.json");
    const isBase=name==="control"||name.startsWith("base-");
    const isPilot=name.includes("python")||name.includes("indexed");
    const isTyped=!isPilot;
    const fixtures=isBase?"../evidence/":"../followup/fixed/";
    const raw=lines(new URL("../followup/"+(isBase?"upstream":"fixed/observed")+".jsonl",import.meta.url));
    const original=read(fixtures+(isTyped?"direct":"indexed")+".json");
    const start=original.length;
    const control=name==="control"?0:name==="writeronly"?1:2;
    assert.equal(rows.length,isTyped?1799:1727);
    let blocked=0;
    if(isTyped){
        assert.deepEqual(rows.map(r=>r.input),all);
        for(const [i,r] of rows.entries()){
            assert.deepEqual(r.parse,r.view,"View mismatch at "+i);
            if(r.normalize[0]==="error")assert.equal(r.normalRead,null);
            if(i<start){
                const {view,normalRead,canonicalRead,...rest}=r;
                assert.deepEqual(rest,original[i],name+" demo "+i);
            }
        }
        const drift=rows.flatMap((r,i)=>r.normalRead&&!isDeepStrictEqual(r.parse,r.normalRead)?[i]:[]);
        assert.deepEqual(drift,[3,6,23]);
        for(const [i,r] of rows.slice(-48).entries()){
            const ref=native[control][i];
            assert.deepEqual(r.normalize,ref.guarded);
            assert.deepEqual(r.parse,["ok",ref.before.map((v,j)=>r.input.includes("v: ") &&
                !["alpha","beta"].includes(v)?{map:[["v",v]]}:v)]);
            assert.deepEqual(r.canonicalRead,r.parse);
        }
    }else assert.deepEqual(rows.slice(0,start),original);
    for(const [i,input] of corpus.entries()){
        const r=rows[start+i], [result,ix]=raw[i];
        assert.deepEqual(result,ix);
        const value=expected[i];
        assert.equal(result.value,value);
        if(isTyped){
            const v=input.startsWith("k: ")?{map:input.includes("b: y")?[["k",value],["b","y"]]:[["k",value]]}:input.startsWith("- ")?[value]:value;
            assert.deepEqual(r.parse,["ok",[v]],name+" #"+i);
            assert.deepEqual(r.canonicalRead,r.parse);
        }
        const changed=result.again!==value;
        const want=changed?["error",isTyped?"written text reads back with different content":
            "normalized text reads back with different content"]:["ok",result.dump];
        if(changed)blocked++;
        if(isTyped)assert.deepEqual(r.normalize,want,name+" #"+i);
        else assert.deepEqual(r,[...want,changed?"":"stable"],name+" #"+i);
    }
    assert.equal(blocked,isBase?495:0);
    const hash=digest(rows);
    const web=name+"-browsers.json";
    if(!name.includes("python")&&(!names.length||existsSync(join(base,web)))){
        const runs=json(web);
        assert.deepEqual(runs.map(r=>r.engine),["chromium","firefox","webkit"]);
        for(const run of runs){
            assert.equal(run.inputs,rows.length);
            assert.equal(run.digest,hash);
            if(isTyped)assert.deepEqual(run.worker,{stale:true,cancel:true,interrupted:true,retired:true,value:"\n"});
        }
    }
    summary.push({name,inputs:rows.length,corpusRefusals:blocked,streamRefusals:isTyped?[36,36,0][control]:null,digest:hash});
}
if(!names.length){
    const get=k=>summary.find(r=>r.name===k).digest;
    for(const [a,b] of [["ordinary","reviewed"],["indexed","python"],["base-indexed","base-python"]])
        assert.equal(get(a),get(b));
}
console.log(JSON.stringify(summary,null,2));
