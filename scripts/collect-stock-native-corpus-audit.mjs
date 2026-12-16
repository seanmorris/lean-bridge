/** @file Retain a compact comparison only after checking the entire selected replay family. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeCorpusAudit,nativeValueAudit} from "./lib/stock-native-corpus-audit.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";

const values=process.argv[2]==="--values";
const [directory,output,...extra]=process.argv.slice(values?3:2);
assert.ok(directory&&output&&!extra.length,"Expected [--values] FRESH_REPORT_DIRECTORY NEW_AUDIT");
const audit=values?nativeValueAudit:nativeCorpusAudit;
if(values)measureStockNativeCompilers();
const {record,positions}=await audit(name=>readFile(join(directory,name+".json")));
const raw=canonicalJson(record);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"additional indexed positions, no new installed credit",sha256(raw));
