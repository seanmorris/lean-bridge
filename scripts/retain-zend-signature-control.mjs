/** @file Retain a completed independent historical install only after replaying its original package and client contracts. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {readStockZendSignatureControl,zendSignatureControls} from "./lib/stock-zend-signature-keys.mjs";
import {readStockZendFinControl} from "./lib/stock-zend-direct-fin-keys.mjs";
const [suite,source,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length&&(Object.hasOwn(zendSignatureControls,suite)||suite==="direct-fin"));
const history=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/zend-"+suite+".json",import.meta.url))),raw=await readFile(source);
if(suite==="direct-fin")readStockZendFinControl(history,raw);else assert.equal(readStockZendSignatureControl(history,raw).suite,suite);
await writeFile(destination,raw,{flag: "wx"});
