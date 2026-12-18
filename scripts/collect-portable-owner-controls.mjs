/** @file Collect only actual offline stock executions from every historical Claim API and host. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {fieldHosts,fieldRoutes} from "./lib/candidate-portable-owned-fields.mjs";
import {portableOwnerOriginal,portableOwnerOriginalHash,checkPortableOwnerControls} from "./lib/portable-owner-controls.mjs";
const [root,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);const old=portableOwnerOriginal(),routes={},read=async p=>JSON.parse(await readFile(p));
for(const route of fieldRoutes)
{const origin=await read(join(root,route+"-control/origin.json"));assert.deepEqual([origin.product,origin.route],[corpusCandidate,route]);assert.deepEqual(origin.origin,{...old.hosted,log: old.log,comparison: old.comparison});
	const hosts={};for(const host of fieldHosts)hosts[host]=await read(join(root,route+"-"+host+".json"));routes[route]={authority: origin.authority,receipt: origin.rows.first.packageSetReceipt,dependencies: origin.dependencies,opened: origin.opened,hosts};
}
const result={schemaVersion: 1,scope: "stock-original-portable-claim-fields",product: corpusCandidate,original: portableOwnerOriginalHash,inputs: old.inputs,origin: {...old.hosted,log: old.log,comparison: old.comparison},routes};checkPortableOwnerControls(result);const raw=canonicalJson(result);await writeFile(resolve(out),raw,{flag: "wx"});console.log("Verified all stock portable Claim controls "+sha256(raw));
