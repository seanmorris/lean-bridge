/** Run installed npm clients without loading project source from the dev server. */
import {build,preview} from "vite";
import {chromium,firefox,webkit} from "playwright";
import {readFileSync,writeFileSync,copyFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";

const [where,kind]=process.argv.slice(2);
assert.ok(["typed","indexed"].includes(kind));
const root=resolve(where);
const inputs=JSON.parse(readFileSync(join(root,"tests.json")));
const expected=JSON.parse(readFileSync(root+"-node.json"));
assert.equal(inputs.length,kind==="typed"?1799:1727);
assert.equal(expected.length,inputs.length);
if(kind==="typed"){
    copyFileSync(join(import.meta.dirname,"../selection.mjs"),join(root,"selection.mjs"));
    writeFileSync(join(root,"index.html"),'<!doctype html><meta charset="utf-8"><title>Installed streams</title><script type="module" src="./client.mjs"></script><script type="module" src="./selection.mjs"></script>');
}
const opts={root,configFile:false,logLevel:"error",build:{target:"esnext",minify:false},worker:{format:"es"}};
await build(opts);
const server=await preview({...opts,preview:{host:"127.0.0.1",port:0}});
const records=[];
try{
    for(const [engine,driver] of Object.entries({chromium,firefox,webkit})){
        const options=engine==="webkit"&&process.env.WEBKIT_BIN?{executablePath:process.env.WEBKIT_BIN}:{};
        const browser=await driver.launch({...options,timeout:120000});
        try{
            const page=await browser.newPage();
            page.setDefaultTimeout(90000);
            const errors=[];
            page.on("pageerror",e=>{console.error(e.message.slice(0,160));errors.push(e.message);});
            page.on("console",m=>{if(m.type()==="error")console.error(m.text().slice(0,160));});
            await page.goto("http://127.0.0.1:"+server.httpServer.address().port);
            await page.waitForFunction(k=>typeof globalThis[k]==="function",kind==="typed"?"selectYaml":"checkPilot");
            const actual=await page.evaluate(({kind,inputs})=>
                kind==="typed"?globalThis.exercise(inputs):globalThis.checkPilot(inputs),{kind,inputs});
            assert.equal(actual.length,expected.length);
            for(const [i,row] of actual.entries())assert.deepEqual(row,expected[i],engine+" #"+i);
            const digest=createHash("sha256").update(JSON.stringify(actual)).digest("hex");
            const record={engine,version:browser.version(),inputs:inputs.length,digest};
            if(kind==="typed"){
                const {stale,cancel,interrupted,retired,value}=await page.evaluate(()=>globalThis.selectYaml());
                record.worker={stale,cancel,interrupted,retired,value};
                assert.deepEqual(record.worker,{stale:true,cancel:true,interrupted:true,retired:true,value:"\n"});
            }
            assert.deepEqual(errors,[]);
            records.push(record);
            console.log(engine,kind,actual.length,"matching rows");
        }finally{await browser.close();}
    }
}finally{await server.close();}
writeFileSync(root+"-browsers.json",JSON.stringify(records,null,2)+"\n");
