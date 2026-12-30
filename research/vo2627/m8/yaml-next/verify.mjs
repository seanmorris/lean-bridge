/** An upstream change requires review even when the changed output is a fix. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {blocks,tests,root,controls,documents,expected,values} from "./cases.mjs";
const [source,pinned,...clients]=process.argv.slice(2);
const read=file=>JSON.parse(readFileSync(file,"utf8"));
const native=name=>read(join(source,name+".json"));
const rows=native("direct"), indexed=native("indexed"), scanners=native("scanners");
const reference=read(join(root,"integrations/l4yaml/reference.json")).expected;
const base=read(pinned);
const start=tests.length-blocks.length;
assert.deepEqual([expected.length,documents.length,values.length,controls.length,blocks.length],[24,7,7,22,132]);
assert.equal(indexed.length,161);
assert.deepEqual(rows.map(r=>r.input),tests);
assert.deepEqual(base.map(r=>r.input),tests);
assert.deepEqual(rows.slice(0,expected.length),expected);
assert.deepEqual(native("keys"),values.map(v=>v.pilot));
assert.deepEqual(indexed.slice(0,documents.length),documents.map(d=>[...d.pilot,"stable"]));
assert.deepEqual(indexed.slice(documents.length,documents.length+reference.length).map(v=>v.slice(0,2)),reference);
assert.deepEqual(rows.slice(expected.length,expected.length+documents.length).map(r=>r.normalize),documents.map(d=>d.pilot));
assert.equal(scanners.length,blocks.length);
for(const [tag,,again] of indexed)assert.equal(again,tag==="ok"?"stable":"");
let differences=0, guarded=0, added=0, dropped=0;
const ok=x=>["ok",x];
for(const [i,b] of blocks.entries()){
    const row=rows[start+i], [ordinary,ix,view,raw,rawIx]=scanners[i];
    const wanted=ok(b.value);
    const old=base[start+i].parse;
    assert.equal(old[0],"ok");
    const previous=b.field?old[1][0].map[0][1]:old[1][0];
    if(previous!==b.value){
        if(previous==="\n" && b.value==="")added++;
        else if(previous==="" && /^\n+$/.test(b.value))dropped++;
        else assert.fail("unexpected baseline difference");
    }
    for(const response of [ordinary,ix,view])assert.deepEqual(response,wanted,b.input);
    assert.deepEqual(row.parse,ok([b.field?{map:[["v",b.value],["after",{int:"7"}]]}:b.value]));
    assert.deepEqual(raw,rawIx);
    assert.equal(raw[1],"ok");
    assert.equal(row.canonical[0],"ok");
    const changed=raw[2]!==b.value;
    // The candidate loses the keep indicator on newline-only and multi-break values.
    const affected=b.value.startsWith("\n")||b.value.endsWith("\n\n");
    assert.equal(changed,affected,b.input);
    const [status,output]=indexed[documents.length+controls.length+i];
    if(changed){
        guarded++;
        assert.deepEqual(row.normalize,["error","written text reads back with different content"]);
        assert.deepEqual([status,output],["error","normalized text reads back with different content"]);
    }else{
        assert.equal(row.normalize[0],"ok");
        assert.equal(status,"ok");
    }
}
for(const [i,row] of rows.entries()){
    assert.deepEqual(base[i].view,base[i].parse);
    if(i<start)for(const k of ["parse","normalize","canonical"])assert.deepEqual(row[k],base[i][k]);
    if(JSON.stringify(row.parse)!==JSON.stringify(base[i].parse))differences++;
}
assert.equal(base.slice(start).filter(r=>r.normalize[0]==="error").length,16);
assert.deepEqual([differences,added,dropped],[24,12,12]);
assert.equal(guarded,32);
for(const file of clients){
    const observed=read(file);
    assert.equal(observed.length,rows.length);
    for(const [i,r] of observed.entries()){
        const {view,normalRead,canonicalRead,...direct}=r;
        assert.deepEqual(direct,rows[i],file+" #"+i);
        assert.deepEqual(view,r.parse);
        if(i>=start){
            const k=blocks[i-start].field?v=>v[1][0].map[0][1]:v=>v[1][0];
            assert.equal(k(canonicalRead),blocks[i-start].value);
            if(r.normalize[0]==="ok")assert.equal(k(normalRead),blocks[i-start].value);
            else assert.equal(normalRead,null);
        }
    }
}
console.log("Verified 44 equations, 14 writer cases, 24 demo documents, 22 controls and 132 block scalars.");
console.log("24 corrected reads against the pin. Both readers agree. Both guards caught all 32 changes.");
console.log(clients.length,"installed comparisons with",rows.length,"inputs each.");
