/** @file Collect actual fresh original/repaired WIT replay records under the pinned strict application and worker guards. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {witProcessAuditKeys,witProcessAuditBaselines,readWitProcessAuditSources,checkWitProcessAudit} from "./lib/stock-wit-process-audit.mjs";
const [root,destination,...extra]=process.argv.slice(2);assert.ok(root&&destination&&!extra.length);const records={};
for(const key of witProcessAuditKeys)
{
	const raw=await readFile(join(root,key+".json")),receipt=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(receipt));records[key]={sha256: sha256(raw),receipt};
}
const result={schemaVersion: 1,scope: "strict-stock-wit-terminal-process-replays",sources: readWitProcessAuditSources(),baselines: witProcessAuditBaselines,records};
checkWitProcessAudit(result,true);const raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});
console.log("Verified ten complete original/repaired WIT guarded replay records "+sha256(raw));
