/** Compile the original independent M4, M5 and M6 callers for a browser realm. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = file => readFileSync(join(import.meta.dirname,file),"utf8");
function between(source,from,to) {
    const a=source.indexOf(from), b=source.indexOf(to,a);
    assert.ok(a>=0 && b>a);
    return source.slice(a,b);
}

export function cases() {
    const m4=read("../../m4/consumer.mjs");
    const m5=read("../../m5/consumer.mjs");
    const m6=read("../../m6/live/consumer.mjs");
    const copies=between(m4,"import bindings,","console.log(JSON.stringify")
        .replace("import bindings, {","const {default:bindings,")
        .replace('from "@vo/probe"',"= api");
    // Browser reflection can invoke a Proxy trap. Count it separately from getters.
    const dictionaries=between(m5,"import { badEntries","console.log(JSON.stringify")
        .replace("import {","const {").replace('from "@vo/probe"',"= api")
        .replace("const proxy = new Proxy([], { get: trap, ownKeys: trap, getPrototypeOf: trap });",
            "let proxyTraps = 0;\nconst stop = () => { ++proxyTraps; throw new TypeError('Proxy trap'); };\n"+
            "const proxy = new Proxy([], { get: stop, ownKeys: stop, getPrototypeOf: stop });");
    const views=between(m6,"let checks = 0","/** Prove that a worker")
        .replace("const s = await createViews();","const s = client.views;")
        .replace("await reject(s.tree(new Proxy(leaf(2), { get: trap, ownKeys: trap })), TypeError);",
            "let proxyTraps = 0;\n"+
            "    const stop = () => { ++proxyTraps; throw new TypeError('Proxy trap'); };\n"+
            "    await reject(s.tree(new Proxy(leaf(2), { get: stop, ownKeys: stop })), TypeError);\n"+
            "    eq(proxyTraps, 1);");
    assert.doesNotMatch(copies+dictionaries+views,/node:|from "@vo\/probe"|parentPort/);
    return [
        'import { open } from "@vo/browser-probe";',
        'import { assert } from "./assert.mjs";',
        'export function copySuite(api) {',copies,
        'return {checks,rejected,operations:used.size}; }',
        'export function dictionarySuite(api) {',dictionaries,
        'equal(proxyTraps,6); return {checks,rejected,getters:traps,proxyTraps}; }',
        'export async function viewSuite(client) {',
        'const createViews = async () => (await open()).views;',
        views,
        'await roots(); await dictionaries(); await faults();',
        'const {live,owners,allocations}=await s.stats();',
        'eq([live,owners,allocations],[0,0,0]);',
        'await s.close(); await reject(s.stats(), /retired/);',
        'return {checks,rejected,live,owners,allocations}; }'
    ].join("\n");
}
