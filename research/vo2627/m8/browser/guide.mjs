/** Execute the published snippet against only the installed ESM files. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync,writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const require=createRequire(join(process.env.TOOLS_ROOT||"/app","package.json"));
const playwright=require("playwright");
const here=import.meta.dirname;
const doc=readFileSync(process.env.OWNERSHIP_GUIDE||join(here,"../../../../docs/concepts/ownership.md"),"utf8");
const code=doc.split("## Browser View sessions\n")[1].split("```js\n")[1].split("```")[0];
const root=join(process.argv[2],"node_modules/@vo/browser-probe");
const allow=JSON.parse(readFileSync(join(here,"evidence",process.argv[3],"release.json"))).files;
const server=createServer((req,res)=>{
    if (req.url==="/") {
        res.setHeader("Content-Type","text/html");
        res.end('<!doctype html><script type="importmap">{"imports":{"@vo/browser-probe":"/index.mjs"}}</script>'+
            '<script type="module">'+code+'\nglobalThis.observed=result;</script>');
        return;
    }
    if (req.url==="/measure.mjs" || req.url==="/messages.mjs") {
        res.setHeader("Content-Type","text/javascript");
        res.end(readFileSync(join(here,req.url.slice(1))));
        return;
    }
    const name=req.url.slice(1);
    if (!Object.hasOwn(allow,name)) { res.writeHead(404);res.end();return; }
    res.setHeader("Content-Type",name.endsWith(".wasm")?"application/wasm":"text/javascript");
    res.end(readFileSync(join(root,name)));
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const samples=[], messages=[];
try {
    for(const engine of ["chromium","firefox","webkit"]) {
        const browser=await playwright[engine].launch(engine==="webkit" && process.env.WEBKIT_BIN?
            {executablePath:process.env.WEBKIT_BIN}:{});
        try {
            const page=await browser.newPage();
            page.on("pageerror",e=>console.error(engine,e.message));
            await page.goto("http://127.0.0.1:"+server.address().port);
            await page.waitForFunction(()=>globalThis.observed!==undefined);
            assert.deepEqual(await page.evaluate(()=>globalThis.observed),{kind:"leaf",n:17n});
            if(process.argv[4]) {
                const sample=await page.evaluate(async()=> (await import("/measure.mjs")).measure());
                assert.equal(sample.route,process.argv[3]);
                samples.push({engine,...sample});
            }
            if(process.argv[5]) {
                const sample=await page.evaluate(async()=>Promise.race([
                    (await import("/messages.mjs")).measureMessages(),
                    new Promise((_,reject)=>setTimeout(()=>reject(new Error("worker deadline")),90000))
                ]));
                assert.equal(sample.route,process.argv[3]);
                messages.push({engine,...sample});
            }
            console.log(process.argv[3],engine,"copied 17n after closing the root and session");
        } finally { await browser.close(); }
    }
} finally { server.close(); }
if(process.argv[5]) writeFileSync(process.argv[5],JSON.stringify(messages,null,2)+"\n");
if(process.argv[4]) writeFileSync(process.argv[4],JSON.stringify(samples,null,2)+"\n");
