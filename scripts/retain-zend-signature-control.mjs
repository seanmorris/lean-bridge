/** Retain a completed independent historical install only after replaying its original package and client contracts. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {readStockZendSignatureControl,zendSignatureControls} from "./lib/stock-zend-signature-keys.mjs";
const [suite,source,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length&&Object.hasOwn(zendSignatureControls,suite));
const history=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/zend-"+suite+".json",import.meta.url))),raw=await readFile(source);
assert.equal(readStockZendSignatureControl(history,raw).suite,suite);
await writeFile(destination,raw,{flag:"wx"});
