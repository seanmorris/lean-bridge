/** @file Combine the guarded direct-call witnesses with both complete npm replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {directProcessAudit} from "./lib/stock-direct-process-audit.mjs";

const [dir,out,...extra]=process.argv.slice(2);
assert.ok(out&&!extra.length,"Expected REPLAY_DIRECTORY NEW_AUDIT");
const {record,positions}=await directProcessAudit(name=>readFile(join(dir,name)));
const raw=canonicalJson(record);
await writeFile(out,raw,{flag: "wx"});
console.log(positions.length,"existing positions",sha256(raw));
