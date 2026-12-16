/** @file Collect actual fresh original/repaired WIT replay records under the pinned strict application and worker guards. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {witProcessAuditKeys,witProcessAuditBaselines,readWitProcessAuditSources,checkWitProcessAudit,witSiteProcessAudit,witObjectProcessAudit} from "./lib/stock-wit-process-audit.mjs";
const args=process.argv.slice(2),audit=new Map([["--sites",witSiteProcessAudit],["--objects",witObjectProcessAudit]]).get(args[0]);
if(audit)args.shift();
const [root,destination,...extra]=args;assert.ok(root&&destination&&!extra.length);
const read=key=>readFile(join(root,key+".json"));
const sdkAudit=async()=>{
	const records={};
	for(const key of witProcessAuditKeys)
	{
		const raw=await read(key),receipt=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(receipt));records[key]={sha256: sha256(raw),receipt};
	}
	const result={schemaVersion: 1,scope: "strict-stock-wit-terminal-process-replays",sources: readWitProcessAuditSources(),baselines: witProcessAuditBaselines,records};
	return checkWitProcessAudit(result,true);
};
const result=audit?(await audit(read)).record:await sdkAudit();
const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});
console.log("Verified",Object.keys(result.reports??result.records).length,"complete WIT guarded replay records",sha256(raw));
