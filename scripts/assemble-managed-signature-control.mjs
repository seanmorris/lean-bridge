/** @file Preserve the replayed historical controls without attributing any position to the repaired release. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalManagedControl} from "./lib/managed-signature-controls.mjs";
import {checkManagedSignatureApplication} from "./lib/repaired-managed-signature-inventory.mjs";
const [stage,suite,dest,...extra]=process.argv.slice(2);assert.ok(stage&&dest&&!extra.length);
const get=async file=>{const b=await readFile(join(stage,file)),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;};
const history=await originalManagedControl(suite),producer=await get("control-"+suite+"/control.json"),applications={};
for(const group of ["dotnet","jvm"])
{const application=await get("control-"+suite+"-"+group+".json");checkManagedSignatureApplication(suite,group,history,"control",{producer,application});applications[group]=application;}
const bytes=canonicalJson({suite,producer,applications});await writeFile(dest,bytes,{flag: "wx"});console.log(suite,sha256(bytes));
