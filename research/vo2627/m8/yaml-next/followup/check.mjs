/** Verify the exploratory writer separately. Never feed these results to the unmodified build. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {blocks} from "../cases.mjs";
const file=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const read=path=>JSON.parse(file(path));
const inputs=read("inputs.json"),expected=read("expected.json");
assert.equal(inputs.length,1566);
assert.equal(expected.length,inputs.length);
for(const [name,count] of [["upstream.jsonl",495],["fixed/observed.jsonl",0]]){
    const rows=file(name).trim().split("\n").map(s=>JSON.parse(s));
    assert.equal(rows.length,inputs.length);
    let changed=0;
    for(const [i,pair] of rows.entries()){
        assert.equal(pair.length,2);
        assert.deepEqual(pair[0],pair[1]);
        assert.equal(pair[0].value,expected[i],inputs[i]);
        changed+=Number(pair[0].again!==expected[i]);
    }
    assert.equal(changed,count);
}
assert.ok(file("fixed/report.txt").trim().endsWith("=== Results: 306/306 passed ==="));
assert.deepEqual(read("fixed/keys.json"),read("../evidence/keys.json"));
const original=read("../evidence/direct.json"),fixed=read("fixed/direct.json");
const indexed=read("fixed/indexed.json"),scanners=read("fixed/scanners.json");
assert.equal(fixed.length,185);
assert.equal(indexed.length,161);
assert.equal(scanners.length,blocks.length);
assert.deepEqual(indexed.slice(0,29),read("../evidence/indexed.json").slice(0,29));
for(const [i,r] of fixed.entries()){
    const {normalize,...rest}=original[i];
    const {normalize:next,...after}=r;
    assert.deepEqual(after,rest);
    if(i<53){
        if(i===1||i===2)assert.deepEqual(next,["ok",normalize[1].replace("\n\n","\n")]);
        else assert.deepEqual(next,normalize);
    }else{
        const j=i-53;
        assert.equal(next[0],"ok");
        const [a,b,view,raw,other]=scanners[j];
        assert.deepEqual(raw,other);
        for(const row of [a,b,view,raw.slice(1)])assert.deepEqual(row,["ok",blocks[j].value]);
        assert.deepEqual(indexed[29+j],["ok",raw[0],"stable"]);
    }
}
console.log("Separate native writer trial. Both readers, 1,566 inputs. Changes fell from 495 to zero.");
console.log("306 focused checks passed. All 132 scalar writes succeeded. Two demo outputs lost a separator line.");
assert.deepEqual(read("second.json"),[
    {tag:"unmodified",count:141,typed:[3,6,23],text:[21,23]},
    {tag:"proposed",count:173,typed:[3,6,23],text:[21,23]}
]);
for(const build of ["pinned","ordinary","reviewed"]){
    const data=read("../evidence/"+build+"-node.json");
    assert.deepEqual(data.flatMap((r,i)=>r.normalRead &&
        JSON.stringify(r.normalRead)!==JSON.stringify(r.parse)?[i]:[]),[3,6,23]);
}
