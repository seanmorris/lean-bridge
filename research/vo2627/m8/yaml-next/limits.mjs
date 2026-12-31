/** Run the unmodified size and recovery assertions against the actual installed exports. */
import {readFileSync,copyFileSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
import {root} from "./cases.mjs";
const client=resolve(process.argv[2]);
const source=join(root,"demos/lean-yaml");
const demo=name=>readFileSync(join(source,name),"utf8");
const text=demo("test.mjs");
const start=text.indexOf('test("each limit accepts'),end=text.indexOf('test("a stream of several');
assert.ok(start>0 && end>start);
const limits=demo("runtime.mjs").match(/export const limits = Object.freeze\(.+\);/)[0];
for(const [,name,n] of demo("Yaml.lean").matchAll(/^def max(Bytes|Depth|Tokens|Nodes) : Nat := (\d+)$/gm))
    assert.ok(limits.includes(name.toLowerCase()+": "+n));
copyFileSync(join(source,"view.mjs"),join(client,"view.mjs"));
writeFileSync(join(client,"limits.test.mjs"),[
    'import {parse,normalize,canonical} from "@lean-bridge/yaml";',
    'import {countValues} from "./view.mjs";',
    'import test from "node:test";',
    'import assert from "node:assert/strict";',
    'const refusal=result=>result.error;',limits,text.slice(start,end)
].join("\n"));
const output=execFileSync(process.execPath,["--test","--test-reporter=tap","limits.test.mjs"],{cwd:client,encoding:"utf8"});
assert.match(output,/# pass 2\b/);
process.stdout.write(output);
