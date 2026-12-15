/** @file Only assemble a certificate once both independent name-based installs and the original job agree. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalManagedControl} from "./lib/managed-signature-controls.mjs";
import {managedSignatureOrigin} from "./lib/installed-managed-signature-origin.mjs";
import {managedSignatureControlReceipts,managedSignaturePositions,readManagedSignatureControl} from "./lib/repaired-managed-signature-inventory.mjs";
const [stage,suite,group,destination,...extra]=process.argv.slice(2);assert.ok(stage&&destination&&!extra.length);
const history=await originalManagedControl(suite),{hosted,comparison}=managedSignatureOrigin(suite,undefined,group);
const get=async path=>{const b=await readFile(join(stage,path)),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;};
const control=readManagedSignatureControl(await readFile(new URL("../docs/evidence/package-repair-f3376a0/managed-"+suite+"-install-controls.json",import.meta.url)),suite,group,history);
const base="repaired-"+suite,repaired={producer: await get(base+"/producer.json"),application: await get(base+"-"+group+".json")};
const positions=managedSignaturePositions(suite,group,history,{control,repaired},{hosted,comparison},new Set()),raw=canonicalJson({suite,group,control: managedSignatureControlReceipts[suite],repaired,positions});
await writeFile(destination,raw,{flag: "wx"});console.log(suite,group,positions.length,sha256(raw));
