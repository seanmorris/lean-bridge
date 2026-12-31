/** Serve a source-free npm installation on a private loopback port. */
import {build,preview} from "vite";
import {chromium,firefox,webkit} from "playwright";
import {resolve,join} from "node:path";
import {readFileSync,writeFileSync,copyFileSync} from "node:fs";
import assert from "node:assert/strict";
const [where,mode]=process.argv.slice(2);
const root=resolve(where);
const tests=JSON.parse(readFileSync(join(root,"tests.json")));
const expected=JSON.parse(readFileSync(root+"-node.json"));
const opts={root,configFile:false,logLevel:"error",build:{target:"esnext",minify:false},worker:{format:"es"}};
copyFileSync(join(import.meta.dirname,"selection.mjs"),join(root,"selection.mjs"));
writeFileSync(join(root,"index.html"),'<!doctype html><meta charset="utf-8"><title>Read a setting</title><script type="module" src="./client.mjs"></script><script type="module" src="./selection.mjs"></script>');
await build(opts);
const server=await preview({...opts,preview:{host:"127.0.0.1",port:0}});
const cases=[];
try{
    for(const [engine,driver] of Object.entries({chromium,firefox,webkit})){
        const options=engine==="webkit"&&process.env.WEBKIT_BIN?{executablePath:process.env.WEBKIT_BIN}:{};
        const browser=await driver.launch(options);
        try{
            const page=await browser.newPage();
            const errors=[];
            page.on("pageerror",err=>{console.error(err.message.slice(0,180));errors.push(err.message);});
            page.on("console",msg=>{if(msg.type()==="error")console.error(msg.text().slice(0,180));});
            await page.goto("http://127.0.0.1:"+server.httpServer.address().port);
            await page.waitForFunction(()=>typeof globalThis.selectYaml==="function"&&typeof globalThis.exercise==="function");
            const actual=await page.evaluate(args=>globalThis.exercise(args),tests);
            assert.deepEqual(actual,expected);
            const selection=await page.evaluate(()=>globalThis.selectYaml());
            assert.equal(selection.value,"\n");
            assert.deepEqual(errors,[]);
            cases.push({engine,version:browser.version(),matched:actual.length,selection});
            console.log(mode,engine,actual.length,"matching inputs, edit, disposal, cancellation and worker restart");
        }finally{await browser.close();}
    }
}finally{await server.close();}
writeFileSync(process.argv[4]||root+"-browsers.json",JSON.stringify(cases,null,2)+"\n");
