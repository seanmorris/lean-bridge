/** @file Retain a compact comparison only after checking the entire selected replay family. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeContractAudit,nativeCorpusAudit,nativeDeploymentAudit,nativeEffectAudit,nativeSignatureAudit,nativeSiteAudit,nativeValueAudit} from "./lib/stock-native-corpus-audit.mjs";
import {measureStockNativeCompilers} from "./lib/stock-native-compiler.mjs";

const options=new Map([
	["--values",nativeValueAudit],["--sites",nativeSiteAudit]
	, ["--contracts",nativeContractAudit],["--effects",nativeEffectAudit]
	, ["--signatures",nativeSignatureAudit],["--deployments",nativeDeploymentAudit]
]);
const audit=options.get(process.argv[2])??nativeCorpusAudit;
const [directory,output,...extra]=process.argv.slice(audit===nativeCorpusAudit?2:3);
assert.ok(directory&&output&&!extra.length,"Expected [--values|--sites|--contracts|--effects|--signatures|--deployments] FRESH_REPORT_DIRECTORY NEW_AUDIT");
if(audit!==nativeCorpusAudit&&audit!==nativeSignatureAudit)measureStockNativeCompilers();
const {record,positions}=await audit(name=>readFile(join(directory,name+".json")));
const raw=canonicalJson(record);
await writeFile(output,raw,{flag: "wx"});
console.log(positions.length,"additional indexed positions, no new installed credit",sha256(raw));
