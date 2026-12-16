/** @file Compare the guarded PHP, scripting and managed application files with the authenticated releases. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {exactInstallAudit} from "./lib/stock-exact-install-audit.mjs";

const [dir,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length,"Expected REPLAY_DIRECTORY NEW_AUDIT");
const {record,positions}=await exactInstallAudit(name=>readFile(join(dir,name)));
const raw=canonicalJson(record);
await writeFile(out,raw,{flag: "wx"});
console.log(Object.keys(record.reports).length,"reports",positions.length,"existing positions",sha256(raw));
