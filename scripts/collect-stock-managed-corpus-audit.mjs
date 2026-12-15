/** @file Compare both guarded installed corpora against their original release-specific observations. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {managedCorpusAudit} from "./lib/stock-managed-corpus-audit.mjs";

const [oldJvm,jvm,oldNuget,nuget,output,...rest]=process.argv.slice(2);
assert.ok(output&&!rest.length,"Expected JVM_CONTROL JVM_REPAIR NUGET_CONTROL NUGET_REPAIR NEW_AUDIT");
const inputs={"jvm-historical": oldJvm,"jvm-repaired": jvm,"nuget-historical": oldNuget,"nuget-repaired": nuget};
const {record,positions}=await managedCorpusAudit(key=>readFile(inputs[key]));
const raw=canonicalJson(record);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"existing positions",sha256(raw));
