/** Isolate the Chromium harness's error handling. No PHP or Wasm is loaded. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";

const requireTool = createRequire(resolve(process.env.TOOLS_ROOT || "/app", "package.json"));
const {chromium} = requireTool("playwright");
const source = readFileSync(process.argv[2] || new URL("page.mjs", import.meta.url), "utf8");
// The driver controls the delivery order. Both signals report the same error.
const stub = `
export class PhpWeb extends EventTarget {
    run(order) {
        const reason = Object.assign(new Error("Program terminated with exit(1)"), {name:"ExitStatus"});
        let rejectRun;
        const result = new Promise((_, reject) => { rejectRun = reject; });
        const report = () => dispatchEvent(new PromiseRejectionEvent("unhandledrejection",
            {promise:result, reason, cancelable:true}));
        const fail = () => rejectRun(reason);
        if (order === "Promise first") {
            fail();
            setTimeout(report, 0);
        } else {
            report();
            if (order === "Window first") setTimeout(fail, 0);
        }
        return result;
    }
}
`;
const browser = await chromium.launch();
try {
    for (const order of ["Promise first", "Window first", "Window only"]) {
        const p = await browser.newPage();
        await p.route("**/*", route => {
            const path = new URL(route.request().url()).pathname;
            if (path === "/") return route.fulfill({contentType:"text/html",body:'<script type="module" src="/page.mjs"></script>'});
            if (path === "/page.mjs" || path === "/php-wasm/PhpWeb.mjs") {
                return route.fulfill({contentType:"text/javascript",body:path === "/page.mjs" ? source : stub});
            }
            return route.abort();
        });
        await p.goto("https://test.invalid/");
        const observed = await p.evaluate(async order => {
            await globalThis.voStart({runtime:"test",startup:[],lazy:[],files:[]});
            return globalThis.voRun(order);
        }, order);
        assert.equal(observed.crash, "ExitStatus: Program terminated with exit(1)");
        console.log(order, JSON.stringify({escaped:observed.escaped,crash:observed.crash}));
        if (!process.argv[2]) assert.equal(observed.escaped, order !== "Promise first");
        await p.close();
    }
} finally {
    await browser.close();
}
