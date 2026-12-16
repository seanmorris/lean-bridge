/** @file Retain a compact comparison only after checking all twelve complete replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeCorpusAudit} from "./lib/stock-native-corpus-audit.mjs";

const [directory,output,...extra]=process.argv.slice(2);
assert.ok(directory&&output&&!extra.length,"Expected FRESH_REPORT_DIRECTORY NEW_AUDIT");
const {record,positions}=await nativeCorpusAudit(name=>readFile(join(directory,name+".json")));
const raw=canonicalJson(record);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"additional indexed positions, no new installed credit",sha256(raw));
