/**
 * Bundle only admitted client inputs. Browser binaries and the runner's
 * React, TypeScript, Vite and Playwright dependencies come from the host.
 *
 * @file
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [route, location, destination, ...subset] = process.argv.slice(2);
const root = resolve(location);
const require = createRequire(resolve(process.env.TOOLS_ROOT || "/app", "package.json"));
const { build, preview } = await import(pathToFileURL(require.resolve("vite")));
const playwright = require("playwright");
const alias = Object.fromEntries(["react-dom/client","react-dom","react"].map(k=>[k,require.resolve(k)]));
const config = {root,configFile:false,logLevel:"error",worker:{format:"es"},
    build:{target:"esnext",minify:false},resolve:{alias}};
await build(config);
const server=await preview({...config,preview:{host:"127.0.0.1",port:0}});
const results=[],timings=[];
try {
    const address="http://127.0.0.1:"+server.httpServer.address().port+"/";
    for (const engine of subset.length?subset:["chromium","firefox","webkit"]) {
        const options=engine==="webkit" && process.env.WEBKIT_BIN ? {executablePath:process.env.WEBKIT_BIN}:{};
        const browser=await playwright[engine].launch(options);
        try {
            const errors=[], workers=[];
            const page=await browser.newPage();
            page.on("pageerror",e=>{console.error(e.message);errors.push(e.message);});
            page.on("worker",w=>workers.push(w.url()));
            page.on("console",m=>{ if(m.type()==="error") console.error(engine,m.text().slice(0,260)); });
            await page.goto(address);
            await page.waitForFunction(()=>typeof globalThis.qualify==="function");
            const observed=await page.evaluate(route=>Promise.race([
                globalThis.qualify(route),
                new Promise((_,reject)=>setTimeout(()=>reject(new Error("client deadline")),100000))
            ]),route);
            assert.deepEqual(observed.map(o=>o.role),["page","react","worker"]);
            assert.equal(workers.length,2);
            const profiles={};
            for(const {role,ms,detached,...result} of observed) {
                assert.equal(result.route,route);
                assert.deepEqual(detached,{kind:"leaf",n:127n});
                assert.equal(result.refused,true);
                profiles[role]=result;
                timings.push({route,engine,role,ms});
            }
            // Change only the Wasm response, leaving the admitted JavaScript intact.
            const challenge=await browser.newPage();
            let intercepted=0;
            await challenge.route("**/*.wasm",async request=>{
                intercepted++;
                const res=await request.fetch();
                const body=await res.body();
                body[body.length-1]^=1;
                await request.fulfill({response:res,body});
            });
            await challenge.goto(address);
            await challenge.waitForFunction(()=>typeof globalThis.tryOpen==="function");
            assert.equal(await challenge.evaluate(()=>globalThis.tryOpen()),"Wasm digest mismatch");
            assert.equal(intercepted,1);
            assert.deepEqual(errors,[]);
            results.push({engine,version:browser.version(),profiles,workers:workers.length,changedWasmRejected:true});
            console.log(route,engine,browser.version(),JSON.stringify(profiles.page));
        } finally { await browser.close(); }
    }
} finally { await server.close(); }
writeFileSync(destination+".json",JSON.stringify(results,null,2)+"\n");
writeFileSync(destination+"-times.json",JSON.stringify(timings,null,2)+"\n");
