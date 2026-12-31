/** Serve a relocated, verified package and a local React client on loopback. */
import { createRequire } from "node:module";
import { copyFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const [route,root,out] = process.argv.slice(2);
const require = createRequire(resolve(process.env.TOOLS_ROOT || "/app","package.json"));
const { build, preview } = await import(pathToFileURL(require.resolve("vite")));
const playwright = require("playwright");
const alias = Object.fromEntries(["react-dom/client","react-dom","react"].map(k=>[k, require.resolve(k)]));
copyFileSync(join(import.meta.dirname,"page.mjs"),join(root,"page.mjs"));
const config = {root, configFile:false, logLevel:"error", build:{target:"esnext"}, resolve:{alias}};
await build(config);
const server = await preview({...config,preview:{host:"127.0.0.1",port:0}});
const sessions = [];
try {
    for (const engine of ["chromium","firefox","webkit"]) {
        const options = engine==="webkit" && process.env.WEBKIT_BIN ? {executablePath:process.env.WEBKIT_BIN}:{};
        const browser = await playwright[engine].launch(options);
        try {
            const page = await browser.newPage();
            const errors = [];
            page.on("pageerror", e=>errors.push(e.message));
            await page.goto("http://127.0.0.1:"+server.httpServer.address().port+"/");
            await page.waitForFunction(()=>typeof globalThis.selectRows==="function");
            const result = await page.evaluate(()=>globalThis.selectRows());
            assert.equal(result.route,route);
            assert.equal(result.commits,900);
            assert.deepEqual(errors,[]);
            sessions.push({engine,version:browser.version(),...result});
            console.log(route,engine,result.commits,"checked DOM commits",result.final);
        } finally { await browser.close(); }
    }
} finally { await server.close(); }
writeFileSync(out, JSON.stringify(sessions,null,2)+"\n");
